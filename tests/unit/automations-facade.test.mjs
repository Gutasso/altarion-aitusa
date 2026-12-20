import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { installFoundryStubs } from "../helpers/foundry-stubs.mjs";

installFoundryStubs();
const { AltarionAutomationManager } = await import("../../scripts/automations.js");
const {
  PARTY_JSON_SYNC_VERSION,
  EXTERNAL_IMG_MIGRATION_MAP,
  PARTY_JSON_DATA
} = await import("../../scripts/party-json-data.js");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const expectedKeys = JSON.parse(
  fs.readFileSync(path.join(__dirname, "..", "helpers", "automations-expected-keys.json"), "utf8")
);

test("AltarionAutomationManager Strangler-Facade preserves 100% of original static members (200 keys)", () => {
  const missing = expectedKeys.filter(k => !Object.prototype.hasOwnProperty.call(AltarionAutomationManager, k));
  assert.deepEqual(missing, [], `Missing static members after refactor: ${missing.join(", ")}`);
  assert.equal(typeof AltarionAutomationManager.init, "function");
  assert.equal(typeof AltarionAutomationManager.handleHexSpellCast, "function");
  assert.equal(typeof AltarionAutomationManager.captureConcentrationSnapshot, "function");
  assert.equal(typeof AltarionAutomationManager.collectInheritedCasterDamageBonuses, "function");
  assert.ok(Array.isArray(AltarionAutomationManager.ESSENCE_HARVEST_ECHO_CATALOG));
  assert.ok(AltarionAutomationManager._actorEffectLocks instanceof Map);
});

test("PARTY_JSON_DATA facade preserves all 5 party character shards and migration metadata", () => {
  assert.equal(PARTY_JSON_SYNC_VERSION, 3);
  assert.ok(Object.keys(EXTERNAL_IMG_MIGRATION_MAP).length >= 5);
  assert.deepEqual(Object.keys(PARTY_JSON_DATA).sort(), ["aitusa", "altarion", "flinn", "kyrion", "parva"]);
  for (const key of ["aitusa", "altarion", "flinn", "kyrion", "parva"]) {
    assert.ok(Array.isArray(PARTY_JSON_DATA[key].items), `${key} shard must expose items[]`);
    assert.ok(PARTY_JSON_DATA[key].items.length > 0, `${key} shard items[] must be non-empty`);
  }
});
