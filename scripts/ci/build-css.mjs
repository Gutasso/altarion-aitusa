/**
 * Deterministic CSS Bundle Builder & Verifier for `altarion-aitusa`
 *
 * Concatenates `css/partials/*.css` in lexical order into `css/altarion-aitusa.css` so Foundry VTT
 * loads a single optimized stylesheet while agents edit small, isolated domain partials.
 *
 * Usage:
 *   node scripts/ci/build-css.mjs           # Rebuild css/altarion-aitusa.css from css/partials/
 *   node scripts/ci/build-css.mjs --check   # Fail if css/altarion-aitusa.css is out of sync
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..", "..");
const PARTIALS_DIR = path.join(ROOT, "css", "partials");
const BUNDLE_PATH = path.join(ROOT, "css", "altarion-aitusa.css");

export function buildCssBundleFromPartials() {
  if (!fs.existsSync(PARTIALS_DIR)) return null;
  const files = fs.readdirSync(PARTIALS_DIR).filter(f => f.endsWith(".css")).sort();
  if (files.length === 0) return null;
  const chunks = files.map(f => fs.readFileSync(path.join(PARTIALS_DIR, f), "utf8").replace(/\r\n/g, "\n").replace(/\n$/, ""));
  return { files, content: chunks.join("\n") };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const checkOnly = process.argv.includes("--check");
  const built = buildCssBundleFromPartials();
  if (!built) {
    console.error("[build-css] ERROR: No partials found in css/partials/.");
    process.exit(1);
  }
  if (checkOnly) {
    const existing = fs.existsSync(BUNDLE_PATH)
      ? fs.readFileSync(BUNDLE_PATH, "utf8").replace(/\r\n/g, "\n")
      : "";
    if (existing !== built.content) {
      console.error("[build-css] FAILED: css/altarion-aitusa.css is out of sync with css/partials/*.css. Run `npm run build:css`.");
      process.exit(1);
    }
    console.log(`[build-css] OK: css/altarion-aitusa.css matches ${built.files.length} partials identically.`);
  } else {
    fs.writeFileSync(BUNDLE_PATH, built.content, "utf8");
    console.log(`[build-css] Rebuilt css/altarion-aitusa.css from ${built.files.length} partials.`);
  }
}
