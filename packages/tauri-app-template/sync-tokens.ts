// Syncs docs/design-tokens.css into template/src/styles/tokens.css so Tauri/Web apps share the
// exact same CSS custom properties as apps/web. With --check it only compares and exits 1 when stale.
//
//   bun packages/tauri-app-template/sync-tokens.ts [--check]

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const root = join(import.meta.dir, "..", "..");
const srcPath = join(root, "docs", "design-tokens.css");
const outPath = join(import.meta.dir, "template", "src", "styles", "tokens.css");

const header =
  "/* Synced from MoonCellar docs/design-tokens.css via\n" +
  "   `bun packages/tauri-app-template/sync-tokens.ts`. Do not edit by hand. */\n";

const next = header + readFileSync(srcPath, "utf8");

if (process.argv.includes("--check")) {
  let current = "";
  try {
    current = readFileSync(outPath, "utf8");
  } catch {
    console.error("tokens.css is missing — run `bun packages/tauri-app-template/sync-tokens.ts`");
    process.exit(1);
  }
  if (current !== next) {
    console.error("tokens.css is out of date — run `bun packages/tauri-app-template/sync-tokens.ts`");
    process.exit(1);
  }
  console.log("tokens.css is up to date");
  process.exit(0);
}

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, next, "utf8");
console.log(`wrote ${outPath}`);
