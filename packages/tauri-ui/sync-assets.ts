// Syncs MoonCellar design tokens (docs/design-tokens.css) and official brand logos
// (apps/web/public/images/logo-*.png) into packages/tauri-ui/src/.
// With --check it only compares and exits 1 when anything is missing or stale.
//
//   bun packages/tauri-ui/sync-assets.ts [--check]

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const root = join(import.meta.dir, "..", "..");
const checkOnly = process.argv.includes("--check");

const tokensSrc = join(root, "docs", "design-tokens.css");
const tokensOut = join(import.meta.dir, "src", "tokens.css");
const tokensHeader =
  "/* Synced from MoonCellar docs/design-tokens.css via\n" +
  "   `bun packages/tauri-ui/sync-assets.ts`. Do not edit by hand. */\n";

const expectedTokens = Buffer.from(tokensHeader + readFileSync(tokensSrc, "utf8"), "utf8");

const brandFiles = [
  "logo-icon.png",
  "logo-icon-black.png",
  "logo-text.png",
  "logo-text-black.png",
  "logo-full.png",
  "logo-full-black.png",
];

let stale = false;

function syncFile(outPath: string, expected: Buffer, label: string) {
  let current: Buffer | null = null;
  try {
    current = readFileSync(outPath);
  } catch {
    current = null;
  }
  if (current && current.equals(expected)) {
    return;
  }
  if (checkOnly) {
    console.error(`stale: ${label}`);
    stale = true;
    return;
  }
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, expected);
  console.log(`synced: ${label}`);
}

syncFile(tokensOut, expectedTokens, "src/tokens.css");

for (const file of brandFiles) {
  const src = join(root, "apps", "web", "public", "images", file);
  const out = join(import.meta.dir, "src", "assets", file);
  syncFile(out, readFileSync(src), `src/assets/${file}`);
}

if (checkOnly) {
  if (stale) {
    console.error("Run `bun packages/tauri-ui/sync-assets.ts` to update.");
    process.exit(1);
  }
  console.log("packages/tauri-ui assets and tokens are up to date");
}
