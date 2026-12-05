// Fails when source or docs contain mojibake (double-encoded UTF-8), e.g. "Ã‚Â·" for "·".
// Run after editing text on Windows, where PowerShell re-encoding can corrupt punctuation.
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const SCAN_ROOTS = ["handoff/design", "handoff/app", "handoff/components", "handoff/lib", "handoff/scripts", "docs"];
const EXTRA_FILES = ["README.md", "handoff/README.md"];

const SUSPECT = /[\u00C2\u00C3\u00E2][\u0080-\u00BF\u2018-\u2122]/;

const files = [];
function walk(dir) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.name === "node_modules" || entry.name === ".next" || entry.name === "data") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(ts|tsx|js|mjs|cjs|md)$/.test(entry.name)) files.push(full);
  }
}

for (const dir of SCAN_ROOTS) walk(path.join(ROOT, dir));
for (const file of EXTRA_FILES) {
  const full = path.join(ROOT, file);
  try {
    if (statSync(full).isFile()) files.push(full);
  } catch {
    // optional file
  }
}

let broken = 0;
for (const file of files) {
  const lines = readFileSync(file, "utf8").split(/\r?\n/);
  lines.forEach((line, index) => {
    if (!SUSPECT.test(line)) return;
    broken += 1;
    const rel = path.relative(ROOT, file);
    console.log(`${rel}:${index + 1}: ${line.trim().slice(0, 120)}`);
  });
}

console.log(`scanned=${files.length} mojibake_lines=${broken}`);
process.exit(broken === 0 ? 0 : 1);
