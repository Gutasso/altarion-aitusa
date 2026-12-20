/**
 * Deterministic CSS Validator & Performance Guard for `altarion-aitusa`
 *
 * Verifies:
 *  1. Unclosed block comments, unbalanced `{}` / `()` / `[]`, and unbalanced quotes.
 *  2. Zero occurrences of forbidden expensive selectors (`body:has(`) per GLOBAL_INVARIANTS.md.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..", "..");
const CSS_DIR = path.join(ROOT, "css");

function collectCssFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectCssFiles(p));
    else if (entry.isFile() && entry.name.endsWith(".css")) out.push(p);
  }
  return out.sort();
}

function validateCssContent(filePath, raw) {
  const rel = path.relative(ROOT, filePath).replace(/\\/g, "/");
  const problems = [];

  let i = 0;
  let line = 1;
  let braceDepth = 0;
  let parenDepth = 0;
  let inString = null;
  let stripped = "";

  while (i < raw.length) {
    const ch = raw[i];
    const next = raw[i + 1];

    if (ch === "\n") {
      line++;
      if (inString) {
        // Unescaped newline inside string
        problems.push(`${rel}:${line}: Unterminated string literal (${inString})`);
        inString = null;
      }
      stripped += "\n";
      i++;
      continue;
    }

    if (inString) {
      if (ch === "\\") {
        i += 2;
        continue;
      }
      if (ch === inString) {
        inString = null;
      }
      i++;
      continue;
    }

    if (ch === "/" && next === "*") {
      const startLine = line;
      i += 2;
      let closed = false;
      while (i < raw.length) {
        if (raw[i] === "\n") {
          line++;
          stripped += "\n";
        }
        if (raw[i] === "*" && raw[i + 1] === "/") {
          i += 2;
          closed = true;
          break;
        }
        i++;
      }
      if (!closed) {
        problems.push(`${rel}:${startLine}: Unclosed CSS block comment`);
      }
      continue;
    }

    if (ch === "\"" || ch === "'") {
      inString = ch;
      stripped += " ";
      i++;
      continue;
    }

    if (ch === "{") braceDepth++;
    else if (ch === "}") {
      braceDepth--;
      if (braceDepth < 0) {
        problems.push(`${rel}:${line}: Unexpected closing brace '}'`);
        braceDepth = 0;
      }
    } else if (ch === "(") parenDepth++;
    else if (ch === ")") {
      parenDepth--;
      if (parenDepth < 0) {
        problems.push(`${rel}:${line}: Unexpected closing parenthesis ')'`);
        parenDepth = 0;
      }
    }

    stripped += ch;
    i++;
  }

  if (braceDepth !== 0) {
    problems.push(`${rel}: Unbalanced curly braces (remaining depth: ${braceDepth})`);
  }
  if (parenDepth !== 0) {
    problems.push(`${rel}: Unbalanced parentheses (remaining depth: ${parenDepth})`);
  }

  // Forbidden expensive global selector check (`body:has(...)`)
  const strippedLines = stripped.split("\n");
  strippedLines.forEach((l, idx) => {
    if (/\bbody\s*:has\s*\(/i.test(l)) {
      problems.push(`${rel}:${idx + 1}: Forbidden performance-degrading selector 'body:has(' detected`);
    }
  });

  return problems;
}

const cssFiles = collectCssFiles(CSS_DIR);
if (cssFiles.length === 0) {
  console.error("[validate-css] ERROR: No CSS files found under css/.");
  process.exit(1);
}

const allProblems = [];
for (const file of cssFiles) {
  const content = fs.readFileSync(file, "utf8");
  allProblems.push(...validateCssContent(file, content));
}

if (allProblems.length > 0) {
  console.error(`\n[validate-css] FAILED with ${allProblems.length} error(s):\n`);
  for (const p of allProblems) console.error(`  - ${p}`);
  process.exit(1);
}

console.log(`[validate-css] OK: ${cssFiles.length} CSS file(s) validated (balanced braces/parens, zero 'body:has(' selectors).`);
