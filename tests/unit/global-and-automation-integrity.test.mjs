import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { installFoundryStubs } from "../helpers/foundry-stubs.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..", "..");

function collectJsFiles(dirRel) {
  const full = path.join(ROOT, dirRel);
  if (!fs.existsSync(full)) return [];
  const results = [];
  for (const entry of fs.readdirSync(full, { withFileTypes: true })) {
    const abs = path.join(full, entry.name);
    const rel = path.relative(ROOT, abs);
    if (entry.isDirectory()) {
      if (entry.name === "ci" || entry.name === "node_modules") continue;
      results.push(...collectJsFiles(rel));
    } else if (entry.isFile() && entry.name.endsWith(".js")) {
      results.push(abs);
    }
  }
  return results.sort();
}

function stripCommentsAndStrings(src) {
  let out = "";
  let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i];
    const next = src[i + 1];
    if (c === "/" && next === "/") {
      while (i < n && src[i] !== "\n") i++;
      continue;
    }
    if (c === "/" && next === "*") {
      i += 2;
      while (i < n && !(src[i] === "*" && src[i + 1] === "/")) {
        if (src[i] === "\n") out += "\n";
        i++;
      }
      i += 2;
      continue;
    }
    if (c === '"' || c === "'") {
      const q = c;
      i++;
      while (i < n && src[i] !== q) {
        if (src[i] === "\\") i += 2;
        else {
          if (src[i] === "\n") out += "\n";
          i++;
        }
      }
      i++;
      out += " ";
      continue;
    }
    if (c === "`") {
      i++;
      while (i < n && src[i] !== "`") {
        if (src[i] === "\\") {
          i += 2;
          continue;
        }
        if (src[i] === "$" && src[i + 1] === "{") {
          out += " ";
          i += 2;
          let depth = 1;
          while (i < n && depth > 0) {
            if (src[i] === "{") depth++;
            else if (src[i] === "}") {
              depth--;
              if (depth === 0) {
                i++;
                break;
              }
            }
            out += src[i++];
          }
          out += " ";
          continue;
        }
        if (src[i] === "\n") out += "\n";
        i++;
      }
      i++;
      out += " ";
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

function collectDeclaredTopLevelSymbols(cleanSrc) {
  const bindings = new Set();
  for (const m of cleanSrc.matchAll(/\bimport\s*\{([\s\S]*?)\}\s*from\b/g)) {
    for (const part of m[1].split(",")) {
      const name = part.trim().split(/\s+as\s+/).pop().trim();
      if (name) bindings.add(name);
    }
  }
  for (const m of cleanSrc.matchAll(/\bimport\s+([A-Za-z_$][\w$]*)\s+from\b/g)) {
    bindings.add(m[1]);
  }
  for (const m of cleanSrc.matchAll(/\bimport\s*\*\s*as\s+([A-Za-z_$][\w$]*)\s+from\b/g)) {
    bindings.add(m[1]);
  }
  for (const m of cleanSrc.matchAll(/^(?:export\s+)?(?:const|let|var|function|async\s+function|class)\s+([A-Za-z_$][\w$]*)/gm)) {
    bindings.add(m[1]);
  }
  return bindings;
}

installFoundryStubs();
globalThis.game.actors.get = id => globalThis.game.actors.find(a => a?.id === id) || null;
globalThis.fromUuid = async () => null;
globalThis.foundry.utils.escapeHTML = s => String(s ?? "");
globalThis.ui = { notifications: { info() {}, warn() {}, error() {} } };
globalThis.ChatMessage = {
  getSpeaker: ({ actor } = {}) => ({ actor: actor?.id || "" }),
  create: async data => ({ id: "msg-stub", ...data })
};
globalThis.Roll = class StubRoll {
  constructor(formula) {
    this.formula = formula;
    this.total = 9;
    this.terms = [{ faces: 8, results: [{ active: true, result: 9 }] }];
    this.dice = this.terms;
  }
  async evaluate() {
    return this;
  }
  async toMessage(data = {}) {
    return { id: "msg-roll", ...data };
  }
};

const { AltarionAutomationManager } = await import("../../scripts/automations.js");
const { FlinnManager } = await import("../../other_players/Flinn.js");
const { CoriaRollLedger } = await import("../../scripts/roll-ledger.js");
const { CoriaWorkshopVfx } = await import("../../scripts/workshop-vfx.js");
const { ArcanePlagueManager } = await import("../../scripts/arcane-plague.js");
const { CoriaShadowHorde } = await import("../../scripts/shadow-horde.js");

test("AltarionAutomationManager is exported on globalThis at module load and after init()", () => {
  assert.equal(globalThis.AltarionAutomationManager, AltarionAutomationManager);
  AltarionAutomationManager.init();
  assert.equal(globalThis.AltarionAutomationManager, AltarionAutomationManager);
  assert.equal(typeof AltarionAutomationManager.getDragonRiderSpellSaveDC, "function");
  assert.equal(typeof AltarionAutomationManager.handleArcaneWardAbjurationCast, "function");
  assert.equal(
    AltarionAutomationManager.getDragonRiderSpellSaveDC({
      system: { attributes: { spell: { dc: 16 }, prof: 3 }, abilities: { int: { mod: 4 } } }
    }),
    16
  );
  assert.equal(
    AltarionAutomationManager.getDragonRiderSpellSaveDC({
      system: { attributes: { prof: 3 }, abilities: { int: { mod: 4 } } }
    }),
    15
  );
});

test("FlinnManager exposes onRenderChatMsg for CoriaRollLedger reaction bar refreshes", () => {
  assert.equal(globalThis.FlinnManager, FlinnManager);
  assert.equal(typeof FlinnManager.onRenderChatMsg, "function");
});

test("Static integrity: zero bare undeclared manager references and every internal globalThis manager read has a writer", () => {
  const allFiles = [...collectJsFiles("scripts"), ...collectJsFiles("other_players")];
  const coreManagers = [
    "AltarionAutomationManager",
    "FlinnManager",
    "CoriaRollLedger",
    "CoriaWorkshopVfx",
    "ArcanePlagueManager",
    "CoriaAuraEngine",
    "CoriaShadowHorde",
    "CoriaSmartDamageDialog",
    "CoriaResonantArcana",
    "CoriaWorkshopBridge",
    "CoriaSheetEnhancer",
    "OtherPlayersBase",
    "ParvaManager",
    "KyrionManager"
  ];

  const bareViolations = [];
  const gtWriters = new Set();
  const gtReaders = new Map();

  for (const absPath of allFiles) {
    const rel = path.relative(ROOT, absPath).replace(/\\/g, "/");
    const src = fs.readFileSync(absPath, "utf8");
    const clean = stripCommentsAndStrings(src);
    const declared = collectDeclaredTopLevelSymbols(src);
    const origLines = src.split("\n");
    const cleanLines = clean.split("\n");

    for (const m of clean.matchAll(/globalThis\.([A-Za-z_$][\w$]*)\s*(?:=(?!=)|\?\?=)/g)) {
      gtWriters.add(m[1]);
    }
    for (const m of clean.matchAll(/globalThis\.([A-Za-z_$][\w$]*)/g)) {
      if (!gtReaders.has(m[1])) gtReaders.set(m[1], []);
      gtReaders.get(m[1]).push(rel);
    }

    for (const sym of coreManagers) {
      if (declared.has(sym)) continue;
      const re = new RegExp(`(?<![.\\w$])${sym}(?![\\w$])`, "g");
      cleanLines.forEach((ln, idx) => {
        for (const m of ln.matchAll(re)) {
          const after = ln.slice(m.index + sym.length).trimStart();
          if (after.startsWith(":") && !ln.slice(0, m.index).includes("?")) continue;
          bareViolations.push(`${rel}:${idx + 1} (${sym}) -> ${origLines[idx].trim()}`);
        }
      });
    }
  }

  assert.deepEqual(
    bareViolations,
    [],
    `Found bare undeclared manager references:\n${bareViolations.join("\n")}`
  );

  for (const sym of coreManagers) {
    if (gtReaders.has(sym)) {
      assert.equal(
        gtWriters.has(sym),
        true,
        `globalThis.${sym} is read by [${gtReaders.get(sym).join(", ")}] but never assigned anywhere!`
      );
    }
  }

  // Ensure arcane-plague.js & portent-and-browser.js no longer contain broken method names
  const portentSrc = fs.readFileSync(path.join(ROOT, "other_players/flinn/portent-and-browser.js"), "utf8");
  assert.equal(portentSrc.includes("rechargeArcaneWard"), false, "Stale rechargeArcaneWard call must not exist");
  assert.ok(ArcanePlagueManager && CoriaRollLedger && CoriaWorkshopVfx);
});

test("Concentration popup wrapper calls manager without ReferenceError or fallback", async () => {
  let origCalled = false;
  let promptPayload = null;

  class StubActor {
    constructor() {
      this.id = "actor-alt";
      this.uuid = "Actor.actor-alt";
      this.name = "Altarion";
      this.img = "alt.png";
      this.system = { attributes: { concentration: { ability: "con" } } };
      this.concentration = { effects: new Set([{ name: "Concentrating: Spirit Guardians" }]) };
    }
    async challengeConcentration() {
      origCalled = true;
      return "fallback";
    }
  }

  const prevActorClass = globalThis.CONFIG.Actor.documentClass;
  const origHandle = AltarionAutomationManager.handleConcentrationPromptPayload;
  try {
    globalThis.CONFIG.Actor.documentClass = StubActor;
    AltarionAutomationManager.handleConcentrationPromptPayload = async payload => {
      promptPayload = payload;
    };
    AltarionAutomationManager.registerConcentrationPopupWrapper();

    const actor = new StubActor();
    await actor.challengeConcentration({ dc: 15 });

    assert.equal(origCalled, false, "challengeConcentration must NOT fall back to vanilla chat card");
    assert.ok(promptPayload, "Concentration popup handler must be invoked");
    assert.equal(promptPayload.dc, 15);
    assert.deepEqual(promptPayload.spellNames, ["Spirit Guardians"]);
  } finally {
    globalThis.CONFIG.Actor.documentClass = prevActorClass;
    AltarionAutomationManager.handleConcentrationPromptPayload = origHandle;
  }
});

test("Tentacle of the Deeps double-click wrapper invokes openSummonTokenAttackDialog cleanly", () => {
  let openedArgs = null;
  let origClickCalled = false;

  class StubToken {
    constructor(summonData) {
      this.document = { flags: { "altarion-aitusa": { summonData } } };
      this.actor = { isOwner: true, flags: {} };
    }
    _onClickLeft2() {
      origClickCalled = true;
    }
  }

  const prevTokenCfg = globalThis.CONFIG.Token;
  const origOpen = AltarionAutomationManager.openSummonTokenAttackDialog;
  try {
    globalThis.CONFIG.Token = { objectClass: StubToken };
    AltarionAutomationManager.openSummonTokenAttackDialog = (tok, data) => {
      openedArgs = { tok, data };
    };
    AltarionAutomationManager.registerSummonTokenHooks();

    const summonData = { isCoriaSummonToken: true, summonType: "tentacle-of-the-deeps" };
    const tok = new StubToken(summonData);
    tok._onClickLeft2({ preventDefault() {}, stopPropagation() {} });

    assert.equal(origClickCalled, false, "Summon token double-click must intercept before vanilla sheet open");
    assert.ok(openedArgs, "openSummonTokenAttackDialog must be called");
    assert.equal(openedArgs.tok, tok);
    assert.equal(openedArgs.data.summonType, "tentacle-of-the-deeps");
  } finally {
    globalThis.CONFIG.Token = prevTokenCfg;
    AltarionAutomationManager.openSummonTokenAttackDialog = origOpen;
  }
});

test("Arcane Blade hit trigger applies status, passes target token to Workshop VFX, and detonates on movement", async () => {
  const prevCanvas = globalThis.canvas;
  const prevHitVfx = CoriaWorkshopVfx.broadcastAndPlayArcaneBladeHit;
  const prevMoveVfx = CoriaWorkshopVfx.broadcastAndPlayArcaneBladeMovement;
  const origApplyStatus = AltarionAutomationManager.applyOrUpdateStatusEffect;
  const origSafeDelete = AltarionAutomationManager.safeDeleteActorEffects;
  const origRetaliation = AltarionAutomationManager.applyRetaliationDamageToTarget;
  const origCard = AltarionAutomationManager.sendMinimalistFeatureCard;

  let hitVfxCall = null;
  let moveVfxCall = null;
  let appliedEffect = null;
  let deletedIds = null;
  let dmgApplied = null;

  try {
    globalThis.canvas = {
      ready: true,
      scene: { id: "scene-1", grid: { size: 100 } },
      tokens: { placeables: [] }
    };
    CoriaWorkshopVfx.broadcastAndPlayArcaneBladeHit = (caster, item, opts) => {
      hitVfxCall = { caster, item, opts };
    };
    CoriaWorkshopVfx.broadcastAndPlayArcaneBladeMovement = (caster, dest, opts) => {
      moveVfxCall = { caster, dest, opts };
    };

    const enemyActor = {
      id: "enemy-1",
      uuid: "Actor.enemy-1",
      name: "Goblin",
      isOwner: true,
      effects: []
    };
    const enemyTok = {
      id: "tok-enemy-1",
      name: "Goblin",
      actor: enemyActor,
      center: { x: 250, y: 350 }
    };
    const altarion = {
      id: "actor-altarion",
      uuid: "Actor.actor-altarion",
      name: "Altarion",
      system: { details: { level: 5 } },
      items: [{ id: "item-ab", name: "Arcane Blade" }]
    };

    AltarionAutomationManager.applyOrUpdateStatusEffect = async (targetActor, spec) => {
      appliedEffect = {
        id: "eff-ab-1",
        disabled: false,
        flags: { "altarion-aitusa": { statusId: spec.statusId, ...spec.extraFlags } }
      };
      targetActor.effects.push(appliedEffect);
      return appliedEffect;
    };
    AltarionAutomationManager.safeDeleteActorEffects = async (_actor, ids) => {
      deletedIds = ids;
    };
    AltarionAutomationManager.applyRetaliationDamageToTarget = async payload => {
      dmgApplied = payload;
      return { applied: true, damageLayers: null };
    };
    AltarionAutomationManager.sendMinimalistFeatureCard = async () => {};

    AltarionAutomationManager._arcaneBladeHitDebounce.clear();
    await AltarionAutomationManager.handleArcaneBladeHitTrigger(altarion, {
      targetTokens: [enemyTok],
      bladeName: "Arcane Blade",
      damageType: "force"
    });

    assert.ok(appliedEffect, "Arcane Blade must apply arcane-blade-sheathed status to target");
    assert.ok(hitVfxCall, "Arcane Blade must trigger Workshop hit VFX");
    assert.equal(hitVfxCall.opts.targetPoints[0].token, enemyTok, "Hit VFX must include target token reference");

    // Simulate enemy moving 100px (5 ft)
    await AltarionAutomationManager.handleArcaneBladeTokenMove(
      { id: "tok-enemy-1", name: "Goblin", actor: enemyActor, width: 1, height: 1, x: 350, y: 350 },
      { prevX: 250, prevY: 350, destX: 350, destY: 350 }
    );

    assert.deepEqual(deletedIds, ["eff-ab-1"], "Movement detonation must remove arcane-blade-sheathed status");
    assert.ok(moveVfxCall, "Movement detonation must trigger movement explosion VFX");
    assert.ok(dmgApplied && dmgApplied.damage > 0 && dmgApplied.damageType === "force", "Movement damage must apply");
  } finally {
    globalThis.canvas = prevCanvas;
    CoriaWorkshopVfx.broadcastAndPlayArcaneBladeHit = prevHitVfx;
    CoriaWorkshopVfx.broadcastAndPlayArcaneBladeMovement = prevMoveVfx;
    AltarionAutomationManager.applyOrUpdateStatusEffect = origApplyStatus;
    AltarionAutomationManager.safeDeleteActorEffects = origSafeDelete;
    AltarionAutomationManager.applyRetaliationDamageToTarget = origRetaliation;
    AltarionAutomationManager.sendMinimalistFeatureCard = origCard;
  }
});

test("Shadow Horde executeShadowTokenAttack resolves globalThis.AltarionAutomationManager and rolls + triggers VFX", async () => {
  const origRollAtk = AltarionAutomationManager.rollSummonD20Attack;
  const origEval = AltarionAutomationManager.evaluateSummonAttackOutcome;
  const origInhAtk = AltarionAutomationManager.collectInheritedCasterAttackBonuses;
  const origInhDmg = AltarionAutomationManager.collectInheritedCasterDamageBonuses;
  const origPlayForItem = CoriaWorkshopVfx.playForItem;

  let rolled = false;
  let evaluated = false;
  let vfxPlayed = false;

  try {
    AltarionAutomationManager.collectInheritedCasterAttackBonuses = () => ({
      exprs: [],
      labels: [],
      advantageSources: []
    });
    AltarionAutomationManager.collectInheritedCasterDamageBonuses = () => ({
      critThreshold: 20,
      critReasons: [],
      bonusParts: [],
      labels: []
    });
    AltarionAutomationManager.rollSummonD20Attack = async () => {
      rolled = true;
      return {
        roll: {
          total: 19,
          terms: [{ faces: 20, results: [{ active: true, result: 14 }] }],
          dice: [{ faces: 20, results: [{ active: true, result: 14 }] }],
          toMessage: async data => ({ id: "sh-atk-msg", ...data })
        },
        usedSitExpr: ""
      };
    };
    AltarionAutomationManager.evaluateSummonAttackOutcome = async () => {
      evaluated = true;
    };
    CoriaWorkshopVfx.playForItem = () => {
      vfxPlayed = true;
      return true;
    };

    const shadowActor = {
      id: "osiris-actor",
      name: "Osiris",
      img: "osiris.png",
      getRollData: () => ({})
    };
    const shadowToken = { id: "tok-osiris", name: "Osiris", document: { texture: { src: "osiris.png" } } };
    const targetActor = {
      id: "enemy-2",
      name: "Bandit",
      effects: [],
      statuses: new Set(),
      system: { attributes: { ac: { value: 13 } } }
    };

    await CoriaShadowHorde.executeShadowTokenAttack({
      kyrion: { id: "kyrion-1", name: "Kyrion" },
      shadowToken,
      shadowActor,
      option: {
        name: "Shadow Strike",
        attackBonus: 5,
        attackTypeLabel: "Ataque Corpo a Corpo",
        isRanged: false,
        isSpell: false,
        damageParts: [{ formula: "1d8 + 3", type: "necrotic", typeLabel: "Necrotic" }],
        item: { id: "item-ss", name: "Shadow Strike" }
      },
      targetCand: {
        actor: targetActor,
        uuid: "Actor.enemy-2",
        tokenId: "tok-enemy-2",
        name: "Bandit",
        ac: 13,
        img: "bandit.png",
        token: { center: { x: 400, y: 400 } }
      }
    });

    assert.equal(rolled, true, "Shadow Horde attack button must roll the attack");
    assert.equal(vfxPlayed, true, "Shadow Horde attack must trigger Workshop/Osiris VFX");
    assert.equal(evaluated, true, "Shadow Horde attack must evaluate hit/miss outcome");
  } finally {
    AltarionAutomationManager.rollSummonD20Attack = origRollAtk;
    AltarionAutomationManager.evaluateSummonAttackOutcome = origEval;
    AltarionAutomationManager.collectInheritedCasterAttackBonuses = origInhAtk;
    AltarionAutomationManager.collectInheritedCasterDamageBonuses = origInhDmg;
    CoriaWorkshopVfx.playForItem = origPlayForItem;
  }
});
