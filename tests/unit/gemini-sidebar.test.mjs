import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { installFoundryStubs } from "../helpers/foundry-stubs.mjs";

const { hookRegistry } = installFoundryStubs();
const { CoriaGeminiSidebar } = await import("../../scripts/coria-gemini-sidebar.js");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..", "..");

test("CoriaGeminiSidebar initializes cleanly and never writes to Foundry ChatMessage LevelDB", () => {
  CoriaGeminiSidebar.init();
  assert.equal(globalThis.CoriaGeminiSidebar, CoriaGeminiSidebar);
  assert.ok((hookRegistry.get("renderSidebar") || []).length >= 1);

  // Static invariant guard: Foundry Gemini tab must NEVER invoke ChatMessage.create or mutate game.messages
  const raw = fs.readFileSync(path.join(ROOT, "scripts", "coria-gemini-sidebar.js"), "utf8");
  const codeOnly = raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  assert.doesNotMatch(codeOnly, /ChatMessage\.create\b/, "Gemini sidebar must NEVER write to Foundry ChatMessage LevelDB");
  assert.doesNotMatch(codeOnly, /game\.messages\b/, "Gemini sidebar must remain 100% isolated from game.messages");
  assert.match(raw, /Pedro Parado/, "Gemini sidebar intro must include Pedro Parado greeting");
  assert.match(raw, /cgs-prefs-panel/, "Gemini sidebar must expose personal preference memory drawer");
  assert.equal(
    CoriaGeminiSidebar._formatModelSubtitle({ powerTier: false, primaryModel: "gemini-4-hydrogen", thinkingLevel: "HIGH" }),
    "Hydrogen High · sincronizado com a Workshop"
  );
  assert.equal(
    CoriaGeminiSidebar._formatModelSubtitle({ powerTier: true, primaryModel: "gemini-4-neon", thinkingLevel: "HIGH" }),
    "Neon High · Alta Diligência"
  );
  assert.equal(
    CoriaGeminiSidebar._formatModelSubtitle({ powerTier: true, primaryModel: "gemini-4-neon", thinkingLevel: "XHIGH" }),
    "Neon Extra High · Alta Diligência"
  );
});
