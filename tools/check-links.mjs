#!/usr/bin/env node
/**
 * Validate relative links and image references in every Markdown file.
 * Usage: node tools/check-links.mjs
 */
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const skip = new Set(["node_modules", ".git", ".next", ".ux-evidence", "data", "coverage"]);
const files = [];

(function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (skip.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.md$/i.test(entry.name)) files.push(full);
  }
})(root);

let broken = 0;
let checked = 0;

for (const file of files) {
  const text = readFileSync(file, "utf8");
  const rel = relative(root, file).replace(/\\/g, "/");
  const links = new Set();
  for (const match of text.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) links.add(match[1]);
  for (const match of text.matchAll(/<(?:img|source)[^>]+src="([^"]+)"/g)) links.add(match[1]);

  for (const link of links) {
    if (/^(https?:|mailto:|#|<)/i.test(link)) continue;
    const clean = decodeURIComponent(link.split("#")[0].split("?")[0]);
    if (!clean) continue;
    checked += 1;
    if (!existsSync(resolve(dirname(file), clean))) {
      broken += 1;
      console.log(`BROKEN ${rel} -> ${link}`);
    }
  }
}

console.log(`files=${files.length} links_checked=${checked} broken=${broken}`);
process.exit(broken ? 1 : 0);
