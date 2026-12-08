import { promises as fs } from "node:fs";
import path from "node:path";
import { assertServerOnly } from "@/lib/utils/server-guard";
import type { Db } from "./types";

assertServerOnly("lib/db/store");

const emptyDb = (): Db => ({
  version: 1,
  sellers: [],
  handoffs: [],
  orders: [],
  sessions: [],
  events: [],
});

export function resolveDbPath(dataDir: string): string {
  return path.resolve(process.cwd(), dataDir, "db.json");
}

/** Key used when the store lives in Redis/KV instead of a file. */
const REMOTE_KEY = "handoff:db";

export type RemoteStoreConfig = {
  /** REST endpoint, e.g. `https://xxx.upstash.io` (KV_REST_API_URL). */
  url: string;
  token: string;
};

export class JsonStore {
  private writeChain: Promise<void> = Promise.resolve();

  constructor(
    private readonly filePath: string,
    private readonly remote: RemoteStoreConfig | null = null,
  ) {}

  /**
   * A serverless host has no shared disk: `/tmp` is per instance and disappears on
   * a cold start. When a KV/Redis REST endpoint is configured, the whole document
   * is stored under one key instead, so every instance sees the same data.
   */
  private async remoteCommand<T>(command: string[]): Promise<T> {
    const remote = this.remote;
    if (!remote) throw new Error("remote store is not configured");
    const response = await fetch(remote.url, {
      method: "POST",
      headers: {
        authorization: `Bearer ${remote.token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(command),
      cache: "no-store",
    });
    if (!response.ok) {
      throw new Error(`KV ${command[0]} failed with HTTP ${response.status}`);
    }
    const payload = (await response.json()) as { result?: T; error?: string };
    if (payload.error) throw new Error(`KV ${command[0]} failed: ${payload.error}`);
    return payload.result as T;
  }

  async read(): Promise<Db> {
    if (this.remote) {
      const raw = await this.remoteCommand<string | null>(["GET", REMOTE_KEY]);
      if (!raw) return emptyDb();
      return this.parse(raw);
    }

    try {
      const raw = await fs.readFile(this.filePath, "utf8");
      return this.parse(raw);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return emptyDb();
      throw error;
    }
  }

  private parse(raw: string): Db {
    try {
      const parsed = JSON.parse(raw) as Partial<Db>;
      // `RUSD` is the legacy name of the single UDT rail; normalise it on read so a
      // stored row and the configured rail compare equal. Only an explicit UDT name
      // maps to UDT: rows written before the token rail existed carry `CKB` (or no
      // asset at all), and defaulting those to UDT would reject them as a mismatch.
      const rail = (asset: string | undefined): "CKB" | "UDT" =>
        asset === "UDT" || asset === "RUSD" ? "UDT" : "CKB";
      return {
        version: 1,
        sellers: parsed.sellers ?? [],
        handoffs: (parsed.handoffs ?? []).map((handoff) => ({
          ...handoff,
          asset: rail(handoff.asset),
        })),
        orders: (parsed.orders ?? []).map((order) => ({ ...order, asset: rail(order.asset) })),
        sessions: parsed.sessions ?? [],
        events: parsed.events ?? [],
      };
    } catch (error) {
      if (error instanceof SyntaxError) {
        // A corrupt data blob is an operator problem, not a client error. Say so
        // explicitly instead of letting a bare SyntaxError surface as bad input.
        throw new Error(
          `Stored data is not valid JSON (${this.remote ? REMOTE_KEY : this.filePath}). Fix or remove it before retrying.`,
        );
      }
      throw error;
    }
  }

  async mutate<T>(fn: (db: Db) => Promise<T> | T): Promise<T> {
    const run = this.writeChain.then(async () => {
      const db = await this.read();
      const result = await fn(db);
      await this.write(db);
      return result;
    });
    this.writeChain = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  private async write(db: Db): Promise<void> {
    const body = JSON.stringify(db, null, 2);
    if (this.remote) {
      await this.remoteCommand(["SET", REMOTE_KEY, body]);
      return;
    }

    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    const tempPath = `${this.filePath}.${process.pid}.tmp`;
    await fs.writeFile(tempPath, body, "utf8");
    await fs.rename(tempPath, this.filePath);
  }
}
