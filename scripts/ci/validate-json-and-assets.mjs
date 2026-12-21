/**
 * Deterministic JSON, Module Manifest, Local Asset & Cross-Repo Contract Parity Validator
 *
 * Verifies:
 *  1. `module.json` valid JSON, SemVer-compatible `version`, valid `flags.altarion-aitusa.patchId`,
 *     and every declared `esmodules`, `styles`, and `languages` file exists on disk.
 *  2. All JSON files under `lang/`, `data/`, and `contracts/v1/` parse cleanly.
 *  3. `contracts/v1/manifest.json` SHA-256 hashes match every `.schema.json` file byte-for-byte.
 *  4. Every static local asset string `modules/altarion-aitusa/...` referenced in `scripts/` or
 *     `other_players/` exists on disk (CDN-free local asset guarantee).
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..", "..");
const errors = [];

function readJsonChecked(relPath) {
  const full = path.join(ROOT, relPath);
  if (!fs.existsSync(full)) {
    errors.push(`Missing required JSON file: ${relPath}`);
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(full, "utf8"));
  } catch (err) {
    errors.push(`Invalid JSON in ${relPath}: ${err.message}`);
    return null;
  }
}

// 1. Validate module.json
const mod = readJsonChecked("module.json");
if (mod) {
  if (mod.id !== "altarion-aitusa") {
    errors.push(`module.json: expected id "altarion-aitusa", got "${mod.id}"`);
  }
  if (!/^\d+\.\d+\.\d{6}(\.\d+)?$/.test(String(mod.version || ""))) {
    errors.push(`module.json: version "${mod.version}" does not match 1.2.yymmdd(.N) format`);
  }
  const patchId = mod.flags?.["altarion-aitusa"]?.patchId || "";
  if (!/^Altarion-aitusa_Patch_\d{6}(_\d+)?$/.test(patchId)) {
    errors.push(`module.json: flags.altarion-aitusa.patchId "${patchId}" does not match Altarion-aitusa_Patch_yymmdd(_N)`);
  }
  for (const esm of mod.esmodules || []) {
    if (!fs.existsSync(path.join(ROOT, esm))) {
      errors.push(`module.json: declared esmodule not found: ${esm}`);
    }
  }
  for (const style of mod.styles || []) {
    if (!fs.existsSync(path.join(ROOT, style))) {
      errors.push(`module.json: declared stylesheet not found: ${style}`);
    }
  }
  for (const lang of mod.languages || []) {
    if (!lang.path || !fs.existsSync(path.join(ROOT, lang.path))) {
      errors.push(`module.json: declared language file not found: ${lang.path}`);
    }
  }
}

// 2. Validate lang/*.json and data/*.json
for (const dirRel of ["lang", "data"]) {
  const dirAbs = path.join(ROOT, dirRel);
  if (!fs.existsSync(dirAbs)) continue;
  for (const f of fs.readdirSync(dirAbs)) {
    if (f.endsWith(".json")) {
      readJsonChecked(path.join(dirRel, f).replace(/\\/g, "/"));
    }
  }
}

// 3. Validate contracts/v1/manifest.json SHA-256 parity
const contractDir = path.join(ROOT, "contracts", "v1");
const manifest = readJsonChecked("contracts/v1/manifest.json");
if (manifest && fs.existsSync(contractDir)) {
  const diskSchemas = fs.readdirSync(contractDir).filter(f => f.endsWith(".schema.json")).sort();
  const listedSchemas = Object.keys(manifest.files || {}).sort();
  if (JSON.stringify(diskSchemas) !== JSON.stringify(listedSchemas)) {
    errors.push(`contracts/v1/manifest.json file list mismatch: disk=[${diskSchemas}] vs manifest=[${listedSchemas}]`);
  }
  for (const f of diskSchemas) {
    const abs = path.join(contractDir, f);
    const rawText = fs.readFileSync(abs, "utf8").replace(/\r\n/g, "\n");
    try {
      JSON.parse(rawText);
    } catch (err) {
      errors.push(`contracts/v1/${f}: invalid JSON (${err.message})`);
      continue;
    }
    const actualSha = crypto.createHash("sha256").update(rawText, "utf8").digest("hex");
    const expectedSha = manifest.files?.[f]?.sha256;
    if (actualSha !== expectedSha) {
      errors.push(`contracts/v1/${f}: SHA-256 mismatch (disk=${actualSha}, manifest=${expectedSha})`);
    }
  }
}

// 4. Verify all literal local asset paths (`modules/altarion-aitusa/<path>`) exist on disk
function walkJs(dirRel) {
  const abs = path.join(ROOT, dirRel);
  if (!fs.existsSync(abs)) return [];
  const out = [];
  for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
    const p = path.join(abs, e.name);
    if (e.isDirectory()) {
      if (e.name === "ci" || e.name === "node_modules") continue;
      out.push(...walkJs(path.relative(ROOT, p)));
    } else if (e.isFile() && e.name.endsWith(".js")) {
      out.push(p);
    }
  }
  return out;
}

const assetRefRegex = /["']modules\/altarion-aitusa\/([a-zA-Z0-9_./-]+\.(?:png|webp|jpg|jpeg|svg|webm|gif|json))["']/g;
const checkedAssets = new Set();
for (const jsFile of [...walkJs("scripts"), ...walkJs("other_players")]) {
  const content = fs.readFileSync(jsFile, "utf8");
  let m;
  while ((m = assetRefRegex.exec(content)) !== null) {
    const relAsset = m[1];
    if (relAsset.includes("${") || checkedAssets.has(relAsset)) continue;
    checkedAssets.add(relAsset);
    const fullAsset = path.join(ROOT, relAsset);
    if (!fs.existsSync(fullAsset)) {
      errors.push(`Broken local asset reference in ${path.relative(ROOT, jsFile).replace(/\\/g, "/")}: modules/altarion-aitusa/${relAsset}`);
    }
  }
}

if (errors.length > 0) {
  console.error(`\n[validate-json] FAILED with ${errors.length} error(s):\n`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

console.log(
  `[validate-json] OK: module.json (${mod?.version} / ${mod?.flags?.["altarion-aitusa"]?.patchId}), contracts/v1 parity (${Object.keys(manifest?.files || {}).length} schemas), and ${checkedAssets.size} referenced local assets verified.`
);
