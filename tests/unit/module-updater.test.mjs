import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { installFoundryStubs } from "../helpers/foundry-stubs.mjs";

installFoundryStubs();
const { CoriaModuleUpdater } = await import("../../scripts/module-updater.js");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..", "..");

test("CoriaModuleUpdater.compareVersions orders patch versions accurately", () => {
  assert.equal(CoriaModuleUpdater.compareVersions("1.2.261220", "1.2.261219"), 1);
  assert.equal(CoriaModuleUpdater.compareVersions("1.2.261220.2", "1.2.261220"), 1);
  assert.equal(CoriaModuleUpdater.compareVersions("1.2.261219", "1.2.261219"), 0);
  assert.equal(CoriaModuleUpdater.compareVersions("1.2.261218", "1.2.261219"), -1);
});

test("CoriaModuleUpdater.extractPatchDateNum parses standard Patch titles", () => {
  assert.equal(CoriaModuleUpdater.extractPatchDateNum("Altarion-aitusa_Patch_261220"), 261220);
  assert.equal(CoriaModuleUpdater.extractPatchDateNum("Altarion-aitusa_Patch_261220_2"), 261220);
  assert.equal(CoriaModuleUpdater.extractPatchDateNum("unrelated commit"), null);
});

test("module.json version and patchId satisfy patch-notes.schema.json patterns", () => {
  const mod = JSON.parse(fs.readFileSync(path.join(ROOT, "module.json"), "utf8"));
  const patchSchema = JSON.parse(fs.readFileSync(path.join(ROOT, "contracts", "v1", "patch-notes.schema.json"), "utf8"));
  const versionRe = new RegExp(patchSchema.properties.version.pattern);
  const patchIdRe = new RegExp(patchSchema.properties.patchId.pattern);

  assert.match(mod.version, versionRe);
  assert.match(mod.flags["altarion-aitusa"].patchId, patchIdRe);
});
