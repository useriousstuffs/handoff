import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { JsonStore, resolveDbPath } from "@/lib/db/store";

async function tempDir(): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), "handoff-store-"));
}

describe("JsonStore", () => {
  it("returns an empty database when the file does not exist", async () => {
    const dir = await tempDir();
    const store = new JsonStore(resolveDbPath(dir));
    const db = await store.read();
    expect(db).toEqual({
      version: 1,
      sellers: [],
      handoffs: [],
      orders: [],
      sessions: [],
      events: [],
    });
    await fs.rm(dir, { recursive: true, force: true });
  });

  it("names a corrupted data file instead of leaking a bare SyntaxError", async () => {
    const dir = await tempDir();
    const file = resolveDbPath(dir);
    await fs.mkdir(path.dirname(file), { recursive: true });
    // A UTF-8 BOM is the realistic way this happens: tools writing JSON with a BOM.
    await fs.writeFile(file, `\uFEFF{"version":1}`, "utf8");

    const store = new JsonStore(file);
    await expect(store.read()).rejects.toThrow(/not valid JSON/);
    await fs.rm(dir, { recursive: true, force: true });
  });
});
