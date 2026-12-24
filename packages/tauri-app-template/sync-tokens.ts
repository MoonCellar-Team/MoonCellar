// Syncs packages/tauri-ui/src/ (tokens, brand logos, components) into
// packages/tauri-app-template/template/src/mooncellar-ui/.
// With --check it only compares and exits 1 when anything is missing or stale.
//
//   bun packages/tauri-app-template/sync-tokens.ts [--check]

import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";

const checkOnly = process.argv.includes("--check");
const uiSrcDir = join(import.meta.dir, "..", "tauri-ui", "src");
const templateUiDir = join(import.meta.dir, "template", "src", "mooncellar-ui");

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      out.push(...walk(full));
    } else {
      out.push(full);
    }
  }
  return out;
}

let stale = false;
for (const srcFile of walk(uiSrcDir)) {
  const rel = relative(uiSrcDir, srcFile);
  const dstFile = join(templateUiDir, rel);
  const expected = readFileSync(srcFile);
  let current: Buffer | null = null;
  try {
    current = readFileSync(dstFile);
  } catch {
    current = null;
  }
  if (current && current.equals(expected)) continue;
  if (checkOnly) {
    console.error(`stale: template/src/mooncellar-ui/${rel}`);
    stale = true;
    continue;
  }
  mkdirSync(dirname(dstFile), { recursive: true });
  writeFileSync(dstFile, expected);
  console.log(`synced: template/src/mooncellar-ui/${rel}`);
}

if (checkOnly) {
  if (stale) {
    console.error("Run `bun packages/tauri-app-template/sync-tokens.ts` to update.");
    process.exit(1);
  }
  console.log("template/src/mooncellar-ui is up to date");
}
