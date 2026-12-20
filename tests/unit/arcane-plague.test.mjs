import test from "node:test";
import assert from "node:assert/strict";
import { installFoundryStubs } from "../helpers/foundry-stubs.mjs";

installFoundryStubs();
const { ArcanePlagueManager } = await import("../../scripts/arcane-plague.js");

test("ArcanePlagueManager defines all 7 stages (EC 0..6) and Kyrion rarity reductions", () => {
  for (let ec = 0; ec <= 6; ec++) {
    assert.ok(ArcanePlagueManager.STAGE_DATA[ec], `Missing STAGE_DATA[${ec}]`);
    assert.equal(ArcanePlagueManager.STAGE_DATA[ec].code, `EC ${ec}`);
  }
  assert.equal(ArcanePlagueManager.RARITY_CONFIG.common.valid, false);
  assert.equal(ArcanePlagueManager.RARITY_CONFIG.uncommon.reduction, 1);
  assert.equal(ArcanePlagueManager.RARITY_CONFIG.rare.reduction, 2);
});

test("ArcanePlagueManager computes Altarion effective EC = max(0, storedEC - ceil(prof/2))", () => {
  const altarion = {
    name: "Altarion Talendris",
    type: "character",
    system: { attributes: { prof: 3 } }, // ceil(3/2) = 2 safe limit
    flags: { "altarion-aitusa": { plague: { storedEC: 5 } } }
  };
  const st = ArcanePlagueManager.getPlagueState(altarion);
  assert.equal(st.role, "altarion");
  assert.equal(st.safeLimit, 2);
  assert.equal(st.ec, 3);
  assert.equal(st.effectiveEC, 3);

  // Within safe limit -> EC 0
  altarion.flags["altarion-aitusa"].plague.storedEC = 2;
  const safeSt = ArcanePlagueManager.getPlagueState(altarion);
  assert.equal(safeSt.ec, 0);
  assert.equal(safeSt.effectiveEC, 0);
});

test("ArcanePlagueManager excludes Aitusa and Backup sheets while computing Parva/Flinn/Kyrion states", () => {
  const aitusa = { name: "Aitusa", type: "character", flags: {} };
  const kyrionBackup = { name: "Kyrion_Backup", type: "character", flags: {} };
  const parva = {
    name: "Parva",
    type: "character",
    flags: { "altarion-aitusa": { plague: { ec: 3, dc: 14, parvaBlockedPactSlots: 1 } } }
  };

  assert.equal(ArcanePlagueManager.getPlagueState(aitusa).role, null);
  assert.equal(ArcanePlagueManager.getPlagueState(kyrionBackup).role, null);

  const parvaSt = ArcanePlagueManager.getPlagueState(parva);
  assert.equal(parvaSt.role, "parva");
  assert.equal(parvaSt.ec, 3);
  assert.equal(parvaSt.dc, 14);
  assert.equal(parvaSt.parvaBlockedPactSlots, 1);
});
