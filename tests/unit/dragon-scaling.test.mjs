import test from "node:test";
import assert from "node:assert/strict";
import { DragonScalingManager } from "../../scripts/dragon-scaling.js";

test("DragonScalingManager enforces exact Ancestral Ray and size progression across all 5 tiers", () => {
  const expected = [
    { level: 1, sizeCode: "tiny", rayDice: "1d8", hitDie: "d4", flySpeed: 0 },
    { level: 3, sizeCode: "tiny", rayDice: "1d8", hitDie: "d4", flySpeed: 0 },
    { level: 4, sizeCode: "sm", rayDice: "2d8", hitDie: "d6", flySpeed: 15 },
    { level: 7, sizeCode: "sm", rayDice: "2d8", hitDie: "d6", flySpeed: 15 },
    { level: 8, sizeCode: "med", rayDice: "4d8", hitDie: "d8", flySpeed: 30 },
    { level: 12, sizeCode: "med", rayDice: "4d8", hitDie: "d8", flySpeed: 30 },
    { level: 13, sizeCode: "lg", rayDice: "6d8", hitDie: "d10", flySpeed: 70 },
    { level: 17, sizeCode: "lg", rayDice: "6d8", hitDie: "d10", flySpeed: 70 },
    { level: 18, sizeCode: "huge", rayDice: "8d8", hitDie: "d12", flySpeed: 90 },
    { level: 20, sizeCode: "huge", rayDice: "8d8", hitDie: "d12", flySpeed: 90 }
  ];

  for (const row of expected) {
    const data = DragonScalingManager.getSizeData(row.level);
    assert.equal(data.sizeCode, row.sizeCode, `Level ${row.level} sizeCode`);
    assert.equal(data.rayDice, row.rayDice, `Level ${row.level} Ancestral Ray dice`);
    assert.equal(data.hitDie, row.hitDie, `Level ${row.level} hitDie`);
    assert.equal(data.flySpeed, row.flySpeed, `Level ${row.level} flySpeed`);
  }
});
