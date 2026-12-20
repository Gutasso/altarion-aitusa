import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { installFoundryStubs } from "../helpers/foundry-stubs.mjs";

installFoundryStubs();
const { CoriaRollLedger } = await import("../../scripts/roll-ledger.js");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..", "..");

test("CoriaRollLedger.computeDamageLayersDiff tracks Arcane Ward -> Temp HP -> HP overflow accurately", () => {
  const before = { ward: 6, wardMax: 10, wardActive: true, temp: 5, hp: 30 };
  const after = { ward: 0, wardMax: 10, wardActive: false, temp: 0, hp: 26 };

  const diff = CoriaRollLedger.computeDamageLayersDiff(before, after, 15);
  assert.equal(diff.wardAbsorbed, 6);
  assert.equal(diff.wardReducedToZero, true);
  assert.equal(diff.tempAbsorbed, 5);
  assert.equal(diff.tempReducedToZero, true);
  assert.equal(diff.hpLost, 4);
  assert.equal(diff.totalApplied, 15);
  assert.equal(diff.remainingWardToUndo, 6);
  assert.equal(diff.remainingTempToUndo, 5);
  assert.equal(diff.remainingHpToUndo, 4);
});

test("CoriaRollLedger.formatRestoredLayersSummary produces readable multi-layer breakdown", () => {
  assert.equal(
    CoriaRollLedger.formatRestoredLayersSummary({ wardRestored: 6, tempRestored: 5, hpRestored: 4 }),
    "+6 Arcane Ward, +5 Temp HP, +4 HP"
  );
  assert.equal(
    CoriaRollLedger.formatRestoredLayersSummary({ wardRestored: 0, tempRestored: 0, hpRestored: 0 }),
    "+0 HP"
  );
});

test("CoriaRollLedger._computeDeathSaveDelta handles nat 20, nat 1, success, and failure", () => {
  assert.deepEqual(CoriaRollLedger._computeDeathSaveDelta(20, 20), { successes: 0, failures: 0, heal1Hp: true });
  assert.deepEqual(CoriaRollLedger._computeDeathSaveDelta(1, 1), { successes: 0, failures: 2, heal1Hp: false });
  assert.deepEqual(CoriaRollLedger._computeDeathSaveDelta(12, 12), { successes: 1, failures: 0, heal1Hp: false });
  assert.deepEqual(CoriaRollLedger._computeDeathSaveDelta(7, 7), { successes: 0, failures: 1, heal1Hp: false });
});

test("Attack cards in roll-ledger modules never expose raw enemy AC numbers to players", () => {
  const targets = [
    path.join(ROOT, "scripts", "roll-ledger.js"),
    path.join(ROOT, "scripts", "roll-ledger", "roll-interventions.js"),
    path.join(ROOT, "scripts", "roll-ledger", "damage-reactions.js"),
    path.join(ROOT, "scripts", "roll-ledger", "damage-layers-and-undo.js")
  ];
  for (const f of targets) {
    const src = fs.readFileSync(f, "utf8");
    assert.doesNotMatch(src, /vs\s+(?:CA|AC)\s*\$\{/i, `Attack roll banners in ${path.basename(f)} must never render enemy AC values`);
  }
});
