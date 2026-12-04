import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["lib/domain/**/*.ts", "lib/fiber/**/*.ts"],
      exclude: ["lib/fiber/types.ts"],
    },
  },
  resolve: {
    alias: {
      "@": root,
    },
  },
});
