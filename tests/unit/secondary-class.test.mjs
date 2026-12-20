import test from "node:test";
import assert from "node:assert/strict";
import { installFoundryStubs } from "../helpers/foundry-stubs.mjs";

installFoundryStubs();
const { SecondaryClassManager } = await import("../../scripts/secondary-class.js");

function makeAltarion(riderLvl = 4, wizardLvl = 1) {
  const dragonRider = {
    id: "cls-dr",
    name: "Dragon Rider",
    type: "class",
    system: { identifier: "dragon-rider", levels: riderLvl },
    flags: { "altarion-aitusa": { isPrimaryClass: true } }
  };
  const wizard = {
    id: "cls-wiz",
    name: "Wizard",
    type: "class",
    system: { identifier: "wizard", levels: wizardLvl },
    flags: { "altarion-aitusa": { isSecondaryClass: true } }
  };
  return {
    id: "actor-altarion",
    name: "Altarion Talendris",
    type: "character",
    system: { details: { originalClass: "cls-dr" } },
    items: [dragonRider, wizard],
    getLevelExp: (lvl) => [0, 300, 900, 2700, 6500, 14000][lvl] ?? lvl * 10000
  };
}

test("SecondaryClassManager isolates Secondary Class from Character Level, PB, XP, and Hit Dice", () => {
  const altarion = makeAltarion(4, 1);
  const [dragonRider, wizard] = altarion.items;

  assert.equal(SecondaryClassManager.isAltarion(altarion), true);
  assert.equal(SecondaryClassManager.isSecondaryClass(dragonRider, altarion), false);
  assert.equal(SecondaryClassManager.isSecondaryClass(wizard, altarion), true);

  // Simulate dnd5e base data summing both classes (4 + 1 = 5, PB +3)
  const charData = {
    parent: altarion,
    details: { level: 5, xp: { value: 3000, min: 0, max: 14000, pct: 0 } },
    attributes: {
      prof: 3,
      hd: { classes: new Set([dragonRider, wizard]) }
    }
  };

  SecondaryClassManager.onPrepareCharacterBaseData(charData);

  assert.equal(charData.details.level, 4, "Total Character Level must match Primary Class (4), not 5");
  assert.equal(charData.attributes.prof, 2, "Proficiency Bonus must remain +2 for Level 4");
  assert.equal(charData.details.xp.max, 6500, "XP threshold must match Level 4 (6,500 XP)");
  assert.equal(charData.attributes.hd.classes.has(dragonRider), true);
  assert.equal(charData.attributes.hd.classes.has(wizard), false, "Wizard secondary class must be excluded from Hit Dice pool");
});

test("SecondaryClassManager computes Altarion combined caster level for Aitusa slot mirroring and excludes Backup sheets", () => {
  const altarion4_1 = makeAltarion(4, 1);
  const aitusa = { id: "actor-aitusa", name: "Aitusa", type: "character", items: [] };
  const aitusaBackup = { id: "actor-aitusa-bk", name: "Aitusa_Bakcup", type: "character", items: [] };
  const altarionBackup = { ...makeAltarion(10, 5), id: "actor-alt-bk", name: "Altarion_Backup" };

  globalThis.game.actors = [altarionBackup, altarion4_1, aitusa, aitusaBackup];

  assert.equal(SecondaryClassManager.isAltarion(altarionBackup), false, "Altarion_Backup must be ignored");
  assert.equal(SecondaryClassManager.isAitusa(aitusa), true);
  assert.equal(SecondaryClassManager.isAitusa(aitusaBackup), false, "Aitusa_Bakcup must be ignored");
  // Dragon Rider 4 (1/3 caster = floor(4/3)=1) + Wizard 1 = 2
  assert.equal(SecondaryClassManager.getAltarionCasterLevel(), 2);

  // Dragon Rider 6 (floor(6/3)=2) + Wizard 2 = 4
  globalThis.game.actors = [makeAltarion(6, 2), aitusa];
  assert.equal(SecondaryClassManager.getAltarionCasterLevel(), 4);
});
