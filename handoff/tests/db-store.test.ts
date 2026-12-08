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

  it("treats a legacy row without an asset as CKB, not UDT", async () => {
    const dir = await tempDir();
    const file = resolveDbPath(dir);
    await fs.mkdir(path.dirname(file), { recursive: true });
    // Rows written before the token rail have no `asset`; only explicit UDT names
    // (UDT / legacy RUSD) may map to the UDT rail.
    await fs.writeFile(
      file,
      JSON.stringify({
        version: 1,
        sellers: [],
        handoffs: [
          { id: "ho_legacy", title: "Old row", status: "OPEN" },
          { id: "ho_utd", title: "UDT row", status: "OPEN", asset: "UDT" },
          { id: "ho_rusd", title: "Legacy alias", status: "OPEN", asset: "RUSD" },
          { id: "ho_ckb", title: "CKB row", status: "OPEN", asset: "CKB" },
        ],
        orders: [{ id: "ord_legacy", handoffId: "ho_legacy", status: "HELD" }],
        sessions: [],
        events: [],
      }),
      "utf8",
    );

    const store = new JsonStore(file);
    const db = await store.read();
    const assetOf = (id: string) => db.handoffs.find((handoff) => handoff.id === id)?.asset;

    expect(assetOf("ho_legacy")).toBe("CKB");
    expect(assetOf("ho_ckb")).toBe("CKB");
    expect(assetOf("ho_utd")).toBe("UDT");
    expect(assetOf("ho_rusd")).toBe("UDT");
    expect(db.orders[0]?.asset).toBe("CKB");

    await fs.rm(dir, { recursive: true, force: true });
  });
});
