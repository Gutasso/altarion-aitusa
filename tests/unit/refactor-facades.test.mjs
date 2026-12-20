import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { installFoundryStubs } from "../helpers/foundry-stubs.mjs";

installFoundryStubs();
const { FlinnManager } = await import("../../other_players/Flinn.js");
const { CoriaRollLedger } = await import("../../scripts/roll-ledger.js");
const { CoriaWorkshopVfx } = await import("../../scripts/workshop-vfx.js");
const vfxGeom = await import("../../scripts/vfx/vfx-shaders-and-geometry.js");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HELPERS_DIR = path.join(__dirname, "..", "helpers");
const CONTRACT_DIR = path.resolve(__dirname, "..", "..", "contracts", "v1");

function loadExpected(file) {
  return JSON.parse(fs.readFileSync(path.join(HELPERS_DIR, file), "utf8"));
}

test("FlinnManager Strangler-Facade preserves 100% of original static members (67 keys)", () => {
  const expected = loadExpected("flinn-expected-keys.json");
  const missing = expected.filter(k => !Object.prototype.hasOwnProperty.call(FlinnManager, k));
  assert.deepEqual(missing, [], `Missing FlinnManager keys: ${missing.join(", ")}`);
  // Also verify computePortentColors pure logic directly
  assert.deepEqual(
    FlinnManager.computePortentColors([{ value: 19 }, { value: 4 }]).map(d => d.color),
    ["green", "red"]
  );
  assert.deepEqual(
    FlinnManager.computePortentColors([{ value: 12 }, { value: 12 }]).map(d => d.color),
    ["yellow", "yellow"]
  );
});

test("CoriaRollLedger Strangler-Facade preserves 100% of original static members (62 keys)", () => {
  const expected = loadExpected("roll-ledger-expected-keys.json");
  const missing = expected.filter(k => !Object.prototype.hasOwnProperty.call(CoriaRollLedger, k));
  assert.deepEqual(missing, [], `Missing CoriaRollLedger keys: ${missing.join(", ")}`);
});

test("CoriaWorkshopVfx Strangler-Facade preserves 100% of original static members (61 keys)", () => {
  const expected = loadExpected("workshop-vfx-expected-keys.json");
  const missing = expected.filter(k => !Object.prototype.hasOwnProperty.call(CoriaWorkshopVfx, k));
  assert.deepEqual(missing, [], `Missing CoriaWorkshopVfx keys: ${missing.join(", ")}`);
});

test("VFX shader blend modes match contracts/v1/animation-preset.schema.json 1:1 (20 modes)", () => {
  const animSchema = JSON.parse(fs.readFileSync(path.join(CONTRACT_DIR, "animation-preset.schema.json"), "utf8"));
  const schemaModes = animSchema.$defs.tintBlendMode.enum;
  for (const mode of schemaModes) {
    assert.equal(vfxGeom.TINT_BLEND_INDEX_MAP.has(mode), true, `Missing blend mode in workshop-vfx: ${mode}`);
  }
  assert.equal(vfxGeom.TINT_BLEND_INDEX_MAP.size, schemaModes.length);
});

test("VFX pickPlayableClipsForVariant supports multi-clip arrays and randomEnabled pools", () => {
  const seqVariant = {
    animations: [
      { id: "c1", animationId: "a1", delay: 0 },
      { id: "c2", animationId: "a2", delay: 250 }
    ],
    randomEnabled: false,
    randomPool: []
  };
  const seq = vfxGeom.pickPlayableClipsForVariant(seqVariant);
  assert.equal(seq.length, 2);
  assert.equal(seq[0].animationId, "a1");
  assert.equal(seq[1].animationId, "a2");

  const randVariant = {
    animations: [],
    randomEnabled: true,
    randomPool: [
      { id: "r1", name: "Slash 1", animations: [{ id: "rc1", animationId: "slash-h" }] },
      { id: "r2", name: "Slash 2", animations: [{ id: "rc2", animationId: "slash-v" }] }
    ]
  };
  const picked = vfxGeom.pickPlayableClipsForVariant(randVariant);
  assert.equal(picked.length, 1);
  assert.ok(["slash-h", "slash-v"].includes(picked[0].animationId));
});
