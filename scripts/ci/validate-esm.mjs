/**
 * Deterministic V8 SourceTextModule Eager Parse + Link Validator for `altarion-aitusa`
 *
 * Unlike `node --check`, V8 `vm.SourceTextModule` parses AND resolves/links every single
 * ES Module import/export across `scripts/` and `other_players/`, catching broken relative
 * paths, misspelled named imports, and circular-import export errors before Foundry boots.
 *
 * Run with: `node --experimental-vm-modules scripts/ci/validate-esm.mjs`
 */

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..", "..");

if (typeof vm.SourceTextModule !== "function") {
  console.error("[validate-esm] ERROR: Run with --experimental-vm-modules so vm.SourceTextModule is available.");
  process.exit(1);
}

function collectJsFiles(dirRel) {
  const full = path.join(ROOT, dirRel);
  if (!fs.existsSync(full)) return [];
  const results = [];
  for (const entry of fs.readdirSync(full, { withFileTypes: true })) {
    const abs = path.join(full, entry.name);
    const rel = path.relative(ROOT, abs);
    if (entry.isDirectory()) {
      if (entry.name === "ci" || entry.name === "node_modules") continue;
      results.push(...collectJsFiles(rel));
    } else if (entry.isFile() && entry.name.endsWith(".js")) {
      results.push(abs);
    }
  }
  return results.sort();
}

const files = [...collectJsFiles("scripts"), ...collectJsFiles("other_players")];
if (files.length === 0) {
  console.error("[validate-esm] ERROR: No JS files found under scripts/ or other_players/.");
  process.exit(1);
}

const context = vm.createContext({
  console,
  Math,
  Date,
  Map,
  Set,
  WeakMap,
  WeakSet,
  Promise,
  Symbol,
  RegExp,
  JSON,
  URL,
  URLSearchParams,
  setTimeout,
  clearTimeout,
  setInterval,
  clearInterval,
  structuredClone,
  globalThis: {}
});

const moduleCache = new Map();
const errors = [];

function loadSourceModule(absPath) {
  const normalized = path.resolve(absPath);
  if (moduleCache.has(normalized)) return moduleCache.get(normalized);
  const code = fs.readFileSync(normalized, "utf8");
  const mod = new vm.SourceTextModule(code, {
    identifier: normalized,
    context,
    initializeImportMeta(meta) {
      meta.url = `file:///${normalized.replace(/\\/g, "/")}`;
    }
  });
  moduleCache.set(normalized, mod);
  return mod;
}

async function linker(specifier, referencingModule) {
  if (!specifier.startsWith(".") && !specifier.startsWith("/")) {
    throw new Error(`Bare/external ESM specifier "${specifier}" is forbidden in Foundry browser modules (from ${path.relative(ROOT, referencingModule.identifier)})`);
  }
  const baseDir = path.dirname(referencingModule.identifier);
  const resolved = path.resolve(baseDir, specifier);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Missing import target "${specifier}" resolved to "${path.relative(ROOT, resolved)}" (from ${path.relative(ROOT, referencingModule.identifier)})`);
  }
  return loadSourceModule(resolved);
}

let linkedCount = 0;
for (const file of files) {
  const rel = path.relative(ROOT, file).replace(/\\/g, "/");
  try {
    const mod = loadSourceModule(file);
    if (mod.status === "unlinked") {
      await mod.link(linker);
    }
    linkedCount++;
  } catch (err) {
    errors.push({ file: rel, message: err?.stack || err?.message || String(err) });
  }
}

if (errors.length > 0) {
  console.error(`\n[validate-esm] FAILED: ${errors.length} module(s) failed V8 SourceTextModule parse/link:\n`);
  for (const e of errors) {
    console.error(`  - ${e.file}:\n    ${e.message}\n`);
  }
  process.exit(1);
}

console.log(`[validate-esm] OK: ${linkedCount}/${files.length} ES modules parsed and linked cleanly via V8 SourceTextModule.`);
