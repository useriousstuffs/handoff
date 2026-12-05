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

export class JsonStore {
  private writeChain: Promise<void> = Promise.resolve();

  constructor(private readonly filePath: string) {}

  async read(): Promise<Db> {
    try {
      const raw = await fs.readFile(this.filePath, "utf8");
      const parsed = JSON.parse(raw) as Partial<Db>;
      return {
        version: 1,
        sellers: parsed.sellers ?? [],
        handoffs: parsed.handoffs ?? [],
        orders: parsed.orders ?? [],
        sessions: parsed.sessions ?? [],
        events: parsed.events ?? [],
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return emptyDb();
      if (error instanceof SyntaxError) {
        // A corrupt data file is an operator problem, not a client error. Say so
        // explicitly instead of letting a bare SyntaxError surface as bad input.
        throw new Error(
          `Data file is not valid JSON (${this.filePath}). Fix or remove it before retrying.`,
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
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    const tempPath = `${this.filePath}.${process.pid}.tmp`;
    await fs.writeFile(tempPath, JSON.stringify(db, null, 2), "utf8");
    await fs.rename(tempPath, this.filePath);
  }
}
