import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONTRACT_DIR = path.resolve(__dirname, "..", "..", "contracts", "v1");

test("contracts/v1 manifest SHA-256 checksums match all 5 schema files", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(CONTRACT_DIR, "manifest.json"), "utf8"));
  const expectedFiles = [
    "animation-preset.schema.json",
    "capabilities-manifest.schema.json",
    "patch-notes.schema.json",
    "ticket-spec.schema.json",
    "world-sync.schema.json"
  ];
  assert.deepEqual(Object.keys(manifest.files).sort(), expectedFiles);
  for (const f of expectedFiles) {
    const rawText = fs.readFileSync(path.join(CONTRACT_DIR, f), "utf8").replace(/\r\n/g, "\n");
    const sha = crypto.createHash("sha256").update(rawText, "utf8").digest("hex");
    assert.equal(sha, manifest.files[f].sha256, `Checksum mismatch on ${f}`);
  }
});

test("world-sync.schema.json backup regex compiles cleanly in JS and rejects _Backup/_Bakcup", () => {
  const schema = JSON.parse(fs.readFileSync(path.join(CONTRACT_DIR, "world-sync.schema.json"), "utf8"));
  const pat = schema.properties.actors.items.properties.name.not.pattern;
  const re = new RegExp(pat);

  assert.equal(re.test("Altarion_Backup"), true);
  assert.equal(re.test("Aitusa_Bakcup"), true);
  assert.equal(re.test("Flinn-backup"), true);
  assert.equal(re.test("Parva (Backup)"), true);
  assert.equal(re.test("Altarion Talendris"), false);
  assert.equal(re.test("Kyrion"), false);
});

test("animation-preset.schema.json enumerates all 20 tintBlendMode modes and 6 aura styles", () => {
  const schema = JSON.parse(fs.readFileSync(path.join(CONTRACT_DIR, "animation-preset.schema.json"), "utf8"));
  assert.equal(schema.$defs.tintBlendMode.enum.length, 20);
  assert.deepEqual(schema.$defs.auraConfig.properties.visualStyle.enum, [
    "none",
    "sunburst",
    "necrotic",
    "frost",
    "arcane",
    "emerald"
  ]);
});

test("ticket-spec.schema.json enforces strict 5-account login allowlist and ticketId/specHash patterns", () => {
  const schema = JSON.parse(fs.readFileSync(path.join(CONTRACT_DIR, "ticket-spec.schema.json"), "utf8"));
  assert.deepEqual(schema.properties.requester.properties.login.enum, [
    "Altarion",
    "Flinn",
    "Parva",
    "Kyrion",
    "Albedo"
  ]);
  const ticketRe = new RegExp(schema.properties.ticketId.pattern);
  const hashRe = new RegExp(schema.properties.specHash.pattern);
  assert.match("CR-20261220-001", ticketRe);
  assert.doesNotMatch("TICKET-1", ticketRe);
  assert.match(`sha256:${"a".repeat(64)}`, hashRe);
});
