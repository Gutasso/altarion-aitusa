import test from "node:test";
import assert from "node:assert/strict";
import { installFoundryStubs } from "../helpers/foundry-stubs.mjs";

installFoundryStubs();
const { isIgnoredBackupActor } = await import("../../scripts/sync-guard.js");

test("isIgnoredBackupActor excludes all _Backup and _Bakcup sheet variants", () => {
  const backupNames = [
    "Altarion_Backup",
    "Aitusa_Bakcup",
    "Aitusa_Backup",
    "Flinn_Backup",
    "Parva_Backup",
    "Kyrion_Backup",
    "Kyrion_Bakcup",
    "Altarion Talendris (Backup)",
    "Flinn-backup",
    "Parva backup"
  ];

  for (const name of backupNames) {
    assert.equal(isIgnoredBackupActor(name), true, `Expected string "${name}" to be ignored`);
    assert.equal(isIgnoredBackupActor({ name }), true, `Expected actor "${name}" to be ignored`);
  }
});

test("isIgnoredBackupActor preserves all live campaign characters and summons", () => {
  const liveNames = [
    "Altarion",
    "Altarion Talendris",
    "Aitusa",
    "Flinn",
    "Flinn Encantor",
    "Parva",
    "Kyrion",
    "Shadow Hound",
    "Tentacle of the Deeps"
  ];

  for (const name of liveNames) {
    assert.equal(isIgnoredBackupActor(name), false, `Live actor "${name}" must NOT be ignored`);
    assert.equal(isIgnoredBackupActor({ name }), false, `Live actor object "${name}" must NOT be ignored`);
  }
});
