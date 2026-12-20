/**
 * FlinnManager Domain Slice: FlinnIntuitiveArcanumAndSyncMixin
 */

import { OtherPlayersBase } from "../OtherPlayersBase.js";
import { AltarionAutomationManager } from "../../scripts/automations.js";
import { CoriaRollLedger } from "../../scripts/roll-ledger.js";
import { createV2Dialog } from "../../scripts/dialog-v2.js";
import { isIgnoredBackupActor } from "../../scripts/sync-guard.js";

const MODULE_ID = "altarion-aitusa";

export class FlinnIntuitiveArcanumAndSyncMixin {
  /**
   * Build Flinn's custom feature: "Intuitive Arcanum" (Fortune's Knowledge + Accidental Casting).
   */
  static buildIntuitiveArcanumFeatureData(wizardClassItemId = null) {
    const img = "modules/altarion-aitusa/flinn_icons/intuitive-arcanum.jpg";
    return {
      name: "Intuitive Arcanum",
      type: "feat",
      img,
      system: {
        description: {
          value: `<div class="rd__b  rd__b--2"><p>Your connection to the Weave is governed more by chaotic luck and sudden flashes of insight than by rigid study, granting you the following benefits:</p><p><strong>Fortune's Knowledge:</strong> You gain proficiency in the Arcana skill. If you are already proficient in the skill, you add double your proficiency bonus to checks you make with it.</p><p><strong>Accidental Casting:</strong> You can attempt to cast a wizard spell from your spellbook even if you do not have it prepared, provided you have an unused spell slot of the appropriate level to cast it. To do so, you must use the normal casting time of the spell and make an Intelligence (Arcana) check. The base DC for this check is <strong>10</strong>, and the DC increases by <strong>2</strong> for each successful check you make with this feature.</p><ul><li><strong>On a Success:</strong> You successfully pull the magic together at the last second. You cast the spell as normal, expending the spell slot.</li><li><strong>On a Failure:</strong> The magic slips through your fingers and backfires. You fail to cast the intended spell, the spell slot is expended, and you must immediately roll on the <strong>Wild Magic Surge</strong> table. The magical surge is centered on you, and the DC for this feature resets to 10.</li></ul></div>`
        },
        source: {
          book: "Homebrew",
          page: "1",
          custom: "Flinn — Intuitive Arcanum",
          rules: "2014"
        },
        type: {
          value: "class",
          subtype: ""
        },
        requirements: "Wizard 1 (Flinn)",
        uses: { spent: 0, max: "", recovery: [] },
        activities: {
          intuitiveArcUtil: {
            _id: "intuitiveArcUtil",
            type: "utility",
            name: "Accidental Casting (Roll Arcana Check)",
            activation: {
              type: "special",
              value: null,
              condition: "Normal casting time of the unprepared Wizard spell",
              override: false
            },
            consumption: {
              targets: [],
              scaling: { allowed: false, max: "" },
              spellSlot: false
            },
            description: {
              chatFlavor:
                "Attempt to cast an unprepared Wizard spell from your spellbook by rolling an Intelligence (Arcana) check against your current Intuitive Arcanum DC."
            },
            duration: {
              concentration: false,
              value: "",
              units: "inst",
              special: "",
              override: false
            },
            effects: [],
            range: {
              value: null,
              units: "self",
              special: "",
              override: false
            },
            target: {
              template: { count: "", contiguous: false, type: "", size: "", width: "", height: "", units: "ft" },
              affects: { count: "", type: "self", choice: false, special: "" },
              prompt: false,
              override: false
            },
            uses: { spent: 0, max: "", recovery: [] },
            roll: {
              prompt: false,
              visible: false,
              name: "",
              formula: ""
            },
            sort: 0
          }
        }
      },
      flags: {
        "tidy5e-sheet": {
          section: "Arcanum Features"
        },
        ...(wizardClassItemId
          ? {
              dnd5e: {
                advancementOrigin: wizardClassItemId,
                advancementRoot: wizardClassItemId
              }
            }
          : {}),
        [MODULE_ID]: {
          isPrimaryClassItem: true,
          isIntuitiveArcanumFeature: true,
          originCategory: "class",
          levelRequired: 1,
          featureKey: "flinn:class:intuitive-arcanum:1",
          syncSchemaVersion: 3
        }
      }
    };
  }

  /**
   * Build Flinn's 2nd-level Divination spell: "Paths of Destiny"
   * (1/Long Rest Free Cast without a spell slot + normal Spell Slot casting; Reaction d20 Twist within 60 ft).
   */
  static buildPathsOfDestinySpellData() {
    const img = "modules/altarion-aitusa/flinn_icons/paths-of-destiny.jpg";
    return {
      name: "Paths of Destiny",
      type: "spell",
      img,
      system: {
        description: {
          value: `<div class="rd__b  rd__b--2"><p>You open your mind to the diverging paths of fate, granting you temporary mastery over probability. After you cast this spell, as a <strong>reaction</strong> whenever a creature you can see within <strong>60 feet</strong> of you makes an <strong>attack roll, an ability check, or a saving throw</strong> during the spell's duration, you can twist destiny.</p><p>You force an additional <strong>d20</strong> to be rolled. You can choose to use this reaction after the creature makes its original roll, but before the DM determines whether the attack roll, ability check, or saving throw succeeds or fails. You then choose whether the creature uses its original d20 roll or the additional d20 you just forced to be rolled.</p><hr><p><em><strong>Innate Mastery:</strong> You can cast this spell once without expending a spell slot, regaining the ability to do so when you finish a long rest. You can also cast it normally using spell slots of 2nd level or higher.</em></p></div>`
        },
        source: {
          book: "Homebrew",
          page: "1",
          custom: "Flinn — Divination Mastery",
          rules: "2014"
        },
        level: 2,
        school: "div",
        properties: ["vocal", "somatic", "concentration"],
        materials: {
          value: "",
          consumed: false,
          cost: 0,
          supply: 0
        },
        method: "spell",
        prepared: 1,
        sourceItem: "class:wizard",
        uses: {
          spent: 0,
          max: "1",
          recovery: [{ period: "lr", type: "recoverAll" }]
        },
        activation: {
          type: "bonus",
          value: 1,
          condition: ""
        },
        duration: {
          value: "1",
          units: "minute"
        },
        range: {
          value: null,
          units: "self"
        },
        target: {
          template: {
            count: "",
            contiguous: false,
            type: "radius",
            size: "60",
            width: "",
            height: "",
            units: "ft"
          },
          affects: { count: "", type: "creature", choice: false, special: "Creatures you can see within 60 feet" }
        },
        activities: {
          pathsDestinyFree: {
            _id: "pathsDestinyFree",
            type: "utility",
            name: "Cast (Free 1/Long Rest — No Spell Slot)",
            activation: {
              type: "bonus",
              value: 1,
              condition: "",
              override: false
            },
            consumption: {
              targets: [
                {
                  type: "itemUses",
                  target: "",
                  value: "1",
                  scaling: { mode: "", formula: "" }
                }
              ],
              scaling: { allowed: false, max: "" },
              spellSlot: false
            },
            description: {
              chatFlavor:
                "Cast Paths of Destiny (Concentration, up to 1 minute) without expending a spell slot (1/Long Rest). Use your Reaction in chat whenever a creature within 60 ft makes an attack roll, ability check, or saving throw to roll an extra d20 and choose which result applies!"
            },
            duration: {
              concentration: true,
              value: "1",
              units: "minute",
              special: "",
              override: false
            },
            effects: [],
            range: {
              value: null,
              units: "self",
              special: "",
              override: false
            },
            target: {
              template: { count: "", contiguous: false, type: "radius", size: "60", width: "", height: "", units: "ft" },
              affects: { count: "", type: "creature", choice: false, special: "" },
              prompt: false,
              override: false
            },
            uses: { spent: 0, max: "", recovery: [] },
            roll: {
              prompt: false,
              visible: false,
              name: "",
              formula: ""
            },
            sort: 0
          },
          pathsDestinySlot: {
            _id: "pathsDestinySlot",
            type: "utility",
            name: "Cast with Spell Slot (2nd+ Level)",
            activation: {
              type: "bonus",
              value: 1,
              condition: "",
              override: false
            },
            consumption: {
              targets: [],
              scaling: { allowed: false, max: "" },
              spellSlot: true
            },
            description: {
              chatFlavor:
                "Cast Paths of Destiny using a 2nd+ level spell slot (Concentration, up to 1 minute). Use your Reaction in chat whenever a creature within 60 ft makes an attack roll, ability check, or saving throw to roll an extra d20 and choose which result applies!"
            },
            duration: {
              concentration: true,
              value: "1",
              units: "minute",
              special: "",
              override: false
            },
            effects: [],
            range: {
              value: null,
              units: "self",
              special: "",
              override: false
            },
            target: {
              template: { count: "", contiguous: false, type: "radius", size: "60", width: "", height: "", units: "ft" },
              affects: { count: "", type: "creature", choice: false, special: "" },
              prompt: false,
              override: false
            },
            uses: { spent: 0, max: "", recovery: [] },
            roll: {
              prompt: false,
              visible: false,
              name: "",
              formula: ""
            },
            sort: 100
          }
        }
      },
      flags: {
        plutonium: {
          page: "spells.html",
          source: "PHB",
          hash: "paths_of_destiny_flinn",
          isDirectImport: true,
          isStandardDragDrop: true
        },
        [MODULE_ID]: {
          isPrimaryClassItem: true,
          isPathsOfDestinySpell: true,
          flinnSpellOrigin: "wizard",
          featureKey: "flinn:spell:paths-of-destiny:2",
          syncSchemaVersion: 3
        }
      }
    };
  }

  /**
   * Synchronize Flinn's "Paths of Destiny" spell and all PHB Cleric spells up to `maxSlotLevel`,
   * while tagging every spell on Flinn's sheet as either `"cleric"` (Yellow) or `"wizard"` (Blue).
   */
  static async syncFlinnSpellsAndClericList(actor, { wizardLevel = 4, clericLevel = 2 } = {}) {
    if (!actor) return;

    const effectiveCasterLevel = Math.max(1, wizardLevel + Math.floor(clericLevel / 2));
    const maxSlotLevel = Math.min(9, Math.ceil(effectiveCasterLevel / 2));

    // 1. Sync "Paths of Destiny" (Wizard 2nd-level spell)
    const pathsData = this.buildPathsOfDestinySpellData();
    const existingPaths = actor.items.filter(
      i =>
        i.type === "spell" &&
        (i.flags?.[MODULE_ID]?.isPathsOfDestinySpell || i.name?.trim().toLowerCase() === "paths of destiny")
    );
    if (existingPaths.length > 1) {
      await actor.deleteEmbeddedDocuments("Item", existingPaths.slice(1).map(i => i.id));
    }
    const pathsItem = existingPaths[0] || null;
    if (!pathsItem) {
      await actor.createEmbeddedDocuments("Item", [pathsData]);
    } else if (
      Number(pathsItem.flags?.[MODULE_ID]?.syncSchemaVersion || 0) < 3 ||
      pathsItem.img !== pathsData.img ||
      pathsItem.system?.sourceItem !== "class:wizard"
    ) {
      await pathsItem.update({
        name: pathsData.name,
        img: pathsData.img,
        "system.description": pathsData.system.description,
        "system.source": pathsData.system.source,
        "system.level": pathsData.system.level,
        "system.school": pathsData.system.school,
        "system.properties": pathsData.system.properties,
        "system.sourceItem": "class:wizard",
        "system.uses": pathsData.system.uses,
        "system.activation": pathsData.system.activation,
        "system.duration": pathsData.system.duration,
        "system.range": pathsData.system.range,
        "system.target": pathsData.system.target,
        "system.activities": pathsData.system.activities,
        flags: foundry.utils.mergeObject(pathsItem.toObject().flags || {}, pathsData.flags || {})
      });
    }

    // 2. Knowledge Domain Spells (always prepared Cleric spells) — STRICTLY gated by Cleric level (1 / 3 / 5 / 7 / 9),
    //    NOT by combined spell slot level!
    const KNOWLEDGE_DOMAIN_SPELLS = [
      { name: "Command", level: 1, minClericLevel: 1, onBaseClericList: true },
      { name: "Identify", level: 1, minClericLevel: 1, onBaseClericList: false },
      { name: "Augury", level: 2, minClericLevel: 3, onBaseClericList: true },
      { name: "Suggestion", level: 2, minClericLevel: 3, onBaseClericList: false },
      { name: "Nondetection", level: 3, minClericLevel: 5, onBaseClericList: false },
      { name: "Speak with Dead", level: 3, minClericLevel: 5, onBaseClericList: true },
      { name: "Arcane Eye", level: 4, minClericLevel: 7, onBaseClericList: false },
      { name: "Confusion", level: 4, minClericLevel: 7, onBaseClericList: false },
      { name: "Legend Lore", level: 5, minClericLevel: 9, onBaseClericList: true },
      { name: "Scrying", level: 5, minClericLevel: 9, onBaseClericList: true }
    ];

    const domainSpellNames = new Set();
    const nonClericDomainNamesAll = new Set();
    for (const def of KNOWLEDGE_DOMAIN_SPELLS) {
      const lower = def.name.toLowerCase();
      if (!def.onBaseClericList) nonClericDomainNamesAll.add(lower);
      if (clericLevel >= def.minClericLevel) {
        domainSpellNames.add(lower);
      }
    }

    // 3. Collect all desired Cleric spells for levels 1..maxSlotLevel
    const desiredClericSpells = new Map(); // lowerName -> { name, level, isDomain }
    for (let lvl = 1; lvl <= maxSlotLevel; lvl++) {
      const names = this.PHB_CLERIC_SPELLS_BY_LEVEL[lvl] || [];
      for (const name of names) {
        const lower = name.trim().toLowerCase();
        desiredClericSpells.set(lower, {
          name,
          level: lvl,
          isDomain: domainSpellNames.has(lower)
        });
      }
    }
    // Include Knowledge Domain spells that aren't on the base Cleric list ONLY once Flinn reaches their Cleric level (1/3/5/7/9)
    for (const def of KNOWLEDGE_DOMAIN_SPELLS) {
      if (def.onBaseClericList) continue;
      const lower = def.name.toLowerCase();
      if (clericLevel >= def.minClericLevel && !desiredClericSpells.has(lower)) {
        desiredClericSpells.set(lower, { name: def.name, level: def.level, isDomain: true });
      }
    }

    // 4. Prune auto-imported Cleric spells above maxSlotLevel OR out-of-tier non-Cleric Knowledge Domain spells
    //    (e.g. Nondetection if Cleric < 5, Suggestion if Cleric < 3)
    const excessClericSpellIds = actor.items
      .filter(i => {
        if (i.type !== "spell" || !i.flags?.[MODULE_ID]?.isClericSpellListImport) return false;
        const lower = i.name.trim().toLowerCase();
        if (nonClericDomainNamesAll.has(lower) && !domainSpellNames.has(lower)) {
          return true;
        }
        return Number(i.system?.level || 0) > maxSlotLevel && !domainSpellNames.has(lower);
      })
      .map(i => i.id);
    if (excessClericSpellIds.length > 0) {
      await actor.deleteEmbeddedDocuments("Item", excessClericSpellIds);
    }

    // 5. Batch-import any missing Cleric spells for levels 1..maxSlotLevel (and unlocked Domain Spells)
    const existingSpellsByName = new Map();
    for (const sp of actor.items) {
      if (sp.type !== "spell") continue;
      const lower = sp.name.trim().toLowerCase();
      if (!existingSpellsByName.has(lower)) {
        existingSpellsByName.set(lower, sp);
      }
    }

    const spellsToCreate = [];
    for (const [lower, info] of desiredClericSpells.entries()) {
      if (existingSpellsByName.has(lower)) continue;
      const spellDoc = await OtherPlayersBase.pConvertSpell({
        name: info.name,
        source: "PHB",
        actor
      });
      if (spellDoc) {
        spellDoc.system = spellDoc.system || {};
        spellDoc.system.method = "spell";
        spellDoc.system.ability = "int";
        spellDoc.system.prepared = info.isDomain ? 2 : 0;
        spellDoc.system.sourceItem = "class:cleric";
        spellDoc.flags = foundry.utils.mergeObject(spellDoc.flags || {}, {
          [MODULE_ID]: {
            isGrantedSpell: true,
            isClericSpellListImport: true,
            flinnSpellOrigin: "cleric",
            isDomainSpell: info.isDomain,
            featureKey: `flinn:cleric-spell:${lower}:${info.level}`,
            syncSchemaVersion: 4
          }
        });
        spellsToCreate.push(spellDoc);
      }
    }

    if (spellsToCreate.length > 0) {
      await actor.createEmbeddedDocuments("Item", spellsToCreate);
    }

    // 6. Ensure all existing spells on Flinn have an explicit `flinnSpellOrigin` ("cleric" or "wizard"),
    //    matching `system.sourceItem`, Cleric spells use Intelligence (`"int"`), and Domain Spell status
    //    strictly reflects unlocked Cleric level (1 / 3 / 5 / 7 / 9).
    const allClericSpellNamesLower = new Set(
      Object.values(this.PHB_CLERIC_SPELLS_BY_LEVEL)
        .flat()
        .map(n => n.toLowerCase())
    );
    for (const dName of domainSpellNames) allClericSpellNamesLower.add(dName);

    const spellUpdates = [];
    for (const sp of actor.items) {
      if (sp.type !== "spell") continue;
      const lower = sp.name.trim().toLowerCase();
      const curOrigin = sp.flags?.[MODULE_ID]?.flinnSpellOrigin;
      const curSourceItem = sp.system?.sourceItem || "";
      const curAbility = sp.system?.ability || "";
      const wasDomainFlag = Boolean(sp.flags?.[MODULE_ID]?.isDomainSpell);

      // Determine whether this spell belongs to Cleric or Wizard
      let targetOrigin = curOrigin;
      if (!targetOrigin) {
        if (
          sp.flags?.[MODULE_ID]?.isPathsOfDestinySpell ||
          lower === "paths of destiny" ||
          curSourceItem === "class:wizard"
        ) {
          targetOrigin = "wizard";
        } else if (
          sp.flags?.[MODULE_ID]?.isClericSpellListImport ||
          curSourceItem === "class:cleric" ||
          allClericSpellNamesLower.has(lower) ||
          lower === "light"
        ) {
          targetOrigin = "cleric";
        } else {
          targetOrigin = "wizard";
        }
      }

      const targetSourceItem = targetOrigin === "cleric" ? "class:cleric" : "class:wizard";
      const isDom = domainSpellNames.has(lower) && targetOrigin === "cleric";
      const lostDomainStatus = wasDomainFlag && !isDom;
      const needsAbilityFix = targetOrigin === "cleric" && curAbility !== "int";

      if (
        curOrigin !== targetOrigin ||
        curSourceItem !== targetSourceItem ||
        needsAbilityFix ||
        (isDom && (sp.system?.prepared !== 2 || !wasDomainFlag)) ||
        lostDomainStatus
      ) {
        const patch = {
          _id: sp.id,
          "system.sourceItem": targetSourceItem,
          [`flags.${MODULE_ID}.flinnSpellOrigin`]: targetOrigin
        };
        if (needsAbilityFix) {
          patch["system.ability"] = "int";
        }
        if (isDom) {
          patch["system.prepared"] = 2;
          patch[`flags.${MODULE_ID}.isDomainSpell`] = true;
        } else if (lostDomainStatus) {
          patch[`flags.${MODULE_ID}.isDomainSpell`] = false;
          if (Number(sp.system?.prepared) === 2) {
            patch["system.prepared"] = 0;
          }
        }
        spellUpdates.push(patch);
      }
    }

    if (spellUpdates.length > 0) {
      await actor.updateEmbeddedDocuments("Item", spellUpdates);
    }

    await this.ensureSpiritualWeaponConfigured(actor);
    await this.ensureAidSpellConfigured(actor);
    await this.ensureMassHealingWordSpellConfigured(actor);
  }

  static configureSpiritualWeaponDoc(doc) {
    if (!doc) return doc;
    doc.img = "modules/altarion-aitusa/flinn_icons/spiritual-weapon-tophat.jpg";
    doc.system = doc.system || {};
    doc.system.target = {
      template: { count: "", contiguous: false, type: "", size: "", width: "", height: "", units: "ft" },
      affects: { count: "", type: "", choice: false, special: "" }
    };
    doc.system.activities = {
      spiritualWpnCst1: {
        _id: "spiritualWpnCst1",
        type: "utility",
        name: "Summon Spiritual Weapon (60 ft, 1 Minute)",
        activation: {
          type: "bonus",
          value: 1,
          condition: "",
          override: false
        },
        consumption: {
          targets: [],
          scaling: { allowed: false, max: "" },
          spellSlot: true
        },
        description: {
          chatFlavor:
            "You create a floating, spectral weapon (Flinn's Top Hat) within range that lasts for the duration (1 minute, no concentration). Click a space on the map to place the Spiritual Weapon token. Double-click the summoned Spiritual Weapon token on the map to make a melee spell attack (1d8 + spellcasting ability modifier Force damage; +1d8 per two slot levels above 2nd)."
        },
        duration: {
          concentration: false,
          value: "1",
          units: "minute",
          special: "",
          override: false
        },
        effects: [],
        range: {
          value: 60,
          units: "ft",
          special: "",
          override: false
        },
        target: {
          template: { count: "", contiguous: false, type: "", size: "", width: "", height: "", units: "ft" },
          affects: { count: "", type: "", choice: false, special: "" },
          prompt: false,
          override: false
        },
        uses: { spent: 0, max: "", recovery: [] },
        roll: { prompt: false, visible: false, name: "", formula: "" },
        sort: 0
      }
    };
    doc.flags = foundry.utils.mergeObject(doc.flags || {}, {
      [MODULE_ID]: {
        isSpiritualWeaponSpell: true,
        syncSchemaVersion: 4
      }
    });
    return doc;
  }

  static async ensureSpiritualWeaponConfigured(actor) {
    if (!actor || !actor.isOwner) return null;
    const item = actor.items.find(
      i =>
        i.type === "spell" &&
        (i.flags?.[MODULE_ID]?.isSpiritualWeaponSpell ||
          i.name?.trim().toLowerCase() === "spiritual weapon")
    );
    if (!item) return null;
    if (
      Number(item.flags?.[MODULE_ID]?.syncSchemaVersion || 0) >= 4 &&
      item.img === "modules/altarion-aitusa/flinn_icons/spiritual-weapon-tophat.jpg" &&
      !item.system?.target?.template?.type
    ) {
      return item;
    }
    const stub = this.configureSpiritualWeaponDoc(item.toObject());
    const actPatch = foundry.utils.deepClone(stub.system.activities);
    const oldActs = item.toObject().system?.activities || {};
    for (const oldKey of Object.keys(oldActs)) {
      if (!(oldKey in actPatch)) {
        actPatch[`-=${oldKey}`] = null;
      }
    }
    await item.update({
      img: stub.img,
      "system.target": stub.system.target,
      "system.activities": actPatch,
      [`flags.${MODULE_ID}.isSpiritualWeaponSpell`]: true,
      [`flags.${MODULE_ID}.syncSchemaVersion`]: 4
    });
    return item;
  }

  /**
   * Build / normalize our automated `Aid` spell document (2nd-level Abjuration, Cleric / INT on Flinn)
   * with a single clean 16-char `utility` activity (`aidCastUtil00001`) and ZERO healing-roll activities
   * or raw compendium ActiveEffects, so casting Aid ALWAYS triggers our automated 3-target dialog & +Max/Current HP buff.
   */
  static configureAidSpellDoc(doc = null, { preservePrepared = null } = {}) {
    const base = doc ? foundry.utils.deepClone(doc) : { name: "Aid", type: "spell", system: {}, flags: {} };
    base.name = "Aid";
    base.type = "spell";
    base.img =
      base.img && !String(base.img).includes("mystery-man")
        ? base.img
        : "icons/magic/life/heart-cross-strong-flame-blue.webp";
    base.effects = [];
    base.system = base.system || {};
    base.system.level = 2;
    base.system.school = "abj";
    base.system.method = "spell";
    base.system.ability = "int";
    base.system.sourceItem = "class:cleric";
    if (preservePrepared !== null && preservePrepared !== undefined) {
      base.system.prepared = Number(preservePrepared);
    }
    base.system.properties = ["vocal", "somatic", "material"];
    base.system.materials = {
      value: "a tiny strip of white cloth",
      consumed: false,
      cost: 0,
      supply: 0
    };
    base.system.activation = { type: "action", value: 1, condition: "" };
    base.system.duration = { value: "8", units: "hour", concentration: false };
    base.system.range = { value: 30, units: "ft", special: "" };
    base.system.target = {
      template: { count: "", contiguous: false, type: "", size: "", width: "", height: "", units: "ft" },
      affects: { count: "3", type: "creature", choice: false, special: "" }
    };
    if (!String(base.system.description?.value || "").trim()) {
      base.system.description = {
        value:
          "<p>Your spell bolsters your allies with toughness and resolve. Choose up to three creatures within range. Each target's hit point maximum and current hit points increase by 5 for the duration (8 hours).</p><p><strong>At Higher Levels.</strong> When you cast this spell using a spell slot of 3rd level or higher, a target's hit points increase by an additional 5 for each slot level above 2nd.</p>"
      };
    }
    base.system.activities = {
      aidCastUtil00001: {
        _id: "aidCastUtil00001",
        type: "utility",
        name: "Cast Aid (+5 Max & Current HP, 8 Hours)",
        activation: {
          type: "action",
          value: 1,
          condition: "",
          override: false
        },
        consumption: {
          targets: [],
          scaling: { allowed: false, max: "" },
          spellSlot: true
        },
        description: {
          chatFlavor:
            "Choose up to 3 creatures within 30 feet to gain +5 Maximum HP and +5 Current HP (+5 per slot level above 2nd) for 8 hours."
        },
        duration: {
          concentration: false,
          value: "8",
          units: "hour",
          special: "",
          override: false
        },
        effects: [],
        range: {
          value: 30,
          units: "ft",
          special: "",
          override: false
        },
        target: {
          template: { count: "", contiguous: false, type: "", size: "", width: "", height: "", units: "ft" },
          affects: { count: "3", type: "creature", choice: false, special: "" },
          prompt: false,
          override: false
        },
        uses: { spent: 0, max: "", recovery: [] },
        roll: { prompt: false, visible: false, name: "", formula: "" },
        sort: 0
      }
    };
    base.flags = foundry.utils.mergeObject(base.flags || {}, {
      [MODULE_ID]: {
        isAutomatedAidSpell: true,
        aidSchemaVersion: 2,
        flinnSpellOrigin: "cleric",
        isClericSpellListImport: true,
        isSecondaryClassItem: true
      }
    });
    return base;
  }

  /**
   * Inspect Flinn's sheet for any `Aid` (or `Ajuda`) spell. If it differs from our automated version
   * (e.g. still has a legacy `heal` activity, raw compendium ActiveEffects, or older schema),
   * replace its activities/effects/configuration in-place (preserving Prepared state) so Aid automation works cleanly.
   */
  static async ensureAidSpellConfigured(actor) {
    if (!actor || !actor.isOwner || isIgnoredBackupActor(actor)) return null;
    const aidMatches = actor.items.filter(i => {
      if (i.type !== "spell") return false;
      const n = String(i.name || "").trim().toLowerCase();
      return (
        Boolean(i.flags?.[MODULE_ID]?.isAutomatedAidSpell) ||
        n === "aid" ||
        n === "ajuda" ||
        n.startsWith("aid (") ||
        n.startsWith("aid -")
      );
    });
    if (aidMatches.length === 0) return null;

    // If duplicates exist, keep the prepared one (or first) and remove extras
    aidMatches.sort((a, b) => Number(b.system?.prepared || 0) - Number(a.system?.prepared || 0));
    const primaryItem = aidMatches[0];
    if (aidMatches.length > 1) {
      await actor.deleteEmbeddedDocuments(
        "Item",
        aidMatches.slice(1).map(i => i.id)
      );
    }

    const rawObj = primaryItem.toObject();
    const rawActs = rawObj.system?.activities || {};
    const actKeys = Object.keys(rawActs);
    const hasOnlyAutomatedUtility =
      actKeys.length === 1 &&
      actKeys[0] === "aidCastUtil00001" &&
      rawActs.aidCastUtil00001?.type === "utility";
    const hasRawEffects = (primaryItem.effects?.size || 0) > 0;
    const isAlreadyClean =
      primaryItem.name === "Aid" &&
      Boolean(primaryItem.flags?.[MODULE_ID]?.isAutomatedAidSpell) &&
      Number(primaryItem.flags?.[MODULE_ID]?.aidSchemaVersion || 0) >= 2 &&
      hasOnlyAutomatedUtility &&
      !hasRawEffects &&
      primaryItem.system?.ability === "int" &&
      primaryItem.system?.sourceItem === "class:cleric";

    if (isAlreadyClean) return primaryItem;

    // Delete any raw compendium ActiveEffects embedded on the Aid spell item
    if (hasRawEffects) {
      const rawEffIds = Array.from(primaryItem.effects || []).map(e => e.id).filter(Boolean);
      if (rawEffIds.length > 0) {
        await primaryItem.deleteEmbeddedDocuments("ActiveEffect", rawEffIds);
      }
    }

    const preservedPrepared = Number(primaryItem.system?.prepared ?? 0);
    const stub = this.configureAidSpellDoc(rawObj, { preservePrepared: preservedPrepared });
    const actPatch = foundry.utils.deepClone(stub.system.activities);
    for (const oldKey of actKeys) {
      if (!(oldKey in actPatch)) {
        actPatch[`-=${oldKey}`] = null;
      }
    }

    await primaryItem.update({
      name: stub.name,
      img: stub.img,
      "system.level": stub.system.level,
      "system.school": stub.system.school,
      "system.method": stub.system.method,
      "system.ability": stub.system.ability,
      "system.sourceItem": stub.system.sourceItem,
      "system.prepared": preservedPrepared,
      "system.properties": stub.system.properties,
      "system.materials": stub.system.materials,
      "system.activation": stub.system.activation,
      "system.duration": stub.system.duration,
      "system.range": stub.system.range,
      "system.target": stub.system.target,
      "system.description.value": stub.system.description.value,
      "system.activities": actPatch,
      [`flags.${MODULE_ID}.isAutomatedAidSpell`]: true,
      [`flags.${MODULE_ID}.aidSchemaVersion`]: 2,
      [`flags.${MODULE_ID}.flinnSpellOrigin`]: "cleric",
      [`flags.${MODULE_ID}.isClericSpellListImport`]: true,
      [`flags.${MODULE_ID}.isSecondaryClassItem`]: true
    });
    return primaryItem;
  }

  /**
   * Detect whether a `Mass Healing Word` spell document uses 2014 rules (1d4 + mod base)
   * or 2024 rules (2d4 + mod base) before normalizing its activities.
   */
  static detectMassHealingWordBaseDice(doc = null) {
    if (!doc) return 1;
    const saved = Number(doc.flags?.[MODULE_ID]?.massHealingWordBaseDice || 0);
    if (saved === 1 || saved === 2) return saved;

    const rules = String(doc.system?.source?.rules || "").trim();
    if (rules === "2024") return 2;

    const rawActs = doc.system?.activities;
    const actList = rawActs
      ? typeof rawActs.values === "function"
        ? Array.from(rawActs.values())
        : Object.values(rawActs)
      : [];
    for (const act of actList) {
      if (!act || act.type !== "heal") continue;
      const num = Number(act.healing?.number || 0);
      if (num === 2) return 2;
      const customF = String(act.healing?.custom?.formula || "");
      if (/\b2d4\b/i.test(customF)) return 2;
    }

    const desc = String(doc.system?.description?.value || "");
    if (
      /regain\s+hit\s+points\s+equal\s+to\s+(?:\[\[\/r\s*)?2d4/i.test(desc) ||
      /\b2d4\s*\+\s*your\s+spellcasting/i.test(desc)
    ) {
      return 2;
    }
    return 1;
  }

  /**
   * Build / normalize our automated `Mass Healing Word` spell document (3rd-level Evocation, Cleric / INT on Flinn)
   * with a single clean 16-char `utility` activity (`massHealWrd00001`) and `consumption.spellSlot: true`,
   * so casting Mass Healing Word cleanly allows upcasting (3rd–9th level) and opens our interactive 6-target healing picker
   * without triggering a redundant manual Foundry heal-roll dialog.
   */
  static configureMassHealingWordSpellDoc(doc = null, { preservePrepared = null } = {}) {
    const base = doc
      ? foundry.utils.deepClone(doc)
      : { name: "Mass Healing Word", type: "spell", system: {}, flags: {} };
    const baseDice = this.detectMassHealingWordBaseDice(base);

    base.name = "Mass Healing Word";
    base.type = "spell";
    base.img =
      base.img && !String(base.img).includes("mystery-man")
        ? base.img
        : "icons/magic/life/heart-cross-strong-flame-green.webp";
    base.effects = [];
    base.system = base.system || {};
    base.system.level = 3;
    base.system.school = "evo";
    base.system.method = "spell";
    base.system.ability = "int";
    base.system.sourceItem = "class:cleric";
    if (preservePrepared !== null && preservePrepared !== undefined) {
      base.system.prepared = Number(preservePrepared);
    }
    base.system.properties = ["vocal"];
    base.system.materials = {
      value: "",
      consumed: false,
      cost: 0,
      supply: 0
    };
    base.system.activation = { type: "bonus", value: 1, condition: "" };
    base.system.duration = { value: "", units: "inst", concentration: false };
    base.system.range = { value: 60, units: "ft", special: "" };
    base.system.target = {
      template: { count: "", contiguous: false, type: "", size: "", width: "", height: "", units: "ft" },
      affects: { count: "6", type: "creature", choice: false, special: "" }
    };
    if (!String(base.system.description?.value || "").trim()) {
      base.system.description = {
        value: `<p>As you call out words of restoration, up to six creatures of your choice that you can see within range regain hit points equal to <strong>${baseDice}d4 + your spellcasting ability modifier</strong>. This spell has no effect on undead or constructs.</p><p><strong>At Higher Levels.</strong> When you cast this spell using a spell slot of 4th level or higher, the healing increases by <strong>1d4</strong> for each slot level above 3rd.</p>`
      };
    }
    base.system.activities = {
      massHealWrd00001: {
        _id: "massHealWrd00001",
        type: "utility",
        name: `Cast Mass Healing Word (${baseDice}d4 + Mod, Up to 6 Targets, 60 ft)`,
        activation: {
          type: "bonus",
          value: 1,
          condition: "",
          override: false
        },
        consumption: {
          targets: [],
          scaling: { allowed: false, max: "" },
          spellSlot: true
        },
        description: {
          chatFlavor: `Choose up to 6 creatures within 60 feet to automatically roll and restore ${baseDice}d4 + spellcasting modifier HP (+1d4 per slot level above 3rd).`
        },
        duration: {
          concentration: false,
          value: "",
          units: "inst",
          special: "",
          override: false
        },
        effects: [],
        range: {
          value: 60,
          units: "ft",
          special: "",
          override: false
        },
        target: {
          template: { count: "", contiguous: false, type: "", size: "", width: "", height: "", units: "ft" },
          affects: { count: "6", type: "creature", choice: false, special: "" },
          prompt: false,
          override: false
        },
        uses: { spent: 0, max: "", recovery: [] },
        roll: { prompt: false, visible: false, name: "", formula: "" },
        sort: 0
      }
    };
    base.flags = foundry.utils.mergeObject(base.flags || {}, {
      [MODULE_ID]: {
        isAutomatedMassHealingWordSpell: true,
        massHealingWordSchemaVersion: 1,
        massHealingWordBaseDice: baseDice,
        flinnSpellOrigin: "cleric",
        isClericSpellListImport: true,
        isSecondaryClassItem: true
      }
    });
    return base;
  }

  /**
   * Inspect Flinn's sheet for any `Mass Healing Word` (or `Palavra Curativa em Massa`) spell.
   * Normalizes it in-place (preserving Prepared state, icon & 2014/2024 base dice) so casting it
   * always supports upcasting and opens our automated 6-target healing picker cleanly.
   */
  static async ensureMassHealingWordSpellConfigured(actor) {
    if (!actor || !actor.isOwner || isIgnoredBackupActor(actor)) return null;
    const matches = actor.items.filter(i => {
      if (i.type !== "spell") return false;
      const n = String(i.name || "").trim().toLowerCase();
      return (
        Boolean(i.flags?.[MODULE_ID]?.isAutomatedMassHealingWordSpell) ||
        n === "mass healing word" ||
        n === "palavra curativa em massa" ||
        n.startsWith("mass healing word (") ||
        n.startsWith("mass healing word -")
      );
    });
    if (matches.length === 0) return null;

    matches.sort((a, b) => Number(b.system?.prepared || 0) - Number(a.system?.prepared || 0));
    const primaryItem = matches[0];
    if (matches.length > 1) {
      await actor.deleteEmbeddedDocuments(
        "Item",
        matches.slice(1).map(i => i.id)
      );
    }

    const rawObj = primaryItem.toObject();
    const rawActs = rawObj.system?.activities || {};
    const actKeys = Object.keys(rawActs);
    const hasOnlyAutomatedUtility =
      actKeys.length === 1 &&
      actKeys[0] === "massHealWrd00001" &&
      rawActs.massHealWrd00001?.type === "utility";
    const hasRawEffects = (primaryItem.effects?.size || 0) > 0;
    const isAlreadyClean =
      primaryItem.name === "Mass Healing Word" &&
      Boolean(primaryItem.flags?.[MODULE_ID]?.isAutomatedMassHealingWordSpell) &&
      Number(primaryItem.flags?.[MODULE_ID]?.massHealingWordSchemaVersion || 0) >= 1 &&
      hasOnlyAutomatedUtility &&
      !hasRawEffects &&
      primaryItem.system?.ability === "int" &&
      primaryItem.system?.sourceItem === "class:cleric";

    if (isAlreadyClean) return primaryItem;

    if (hasRawEffects) {
      const rawEffIds = Array.from(primaryItem.effects || []).map(e => e.id).filter(Boolean);
      if (rawEffIds.length > 0) {
        await primaryItem.deleteEmbeddedDocuments("ActiveEffect", rawEffIds);
      }
    }

    const preservedPrepared = Number(primaryItem.system?.prepared ?? 0);
    const stub = this.configureMassHealingWordSpellDoc(rawObj, { preservePrepared: preservedPrepared });
    const actPatch = foundry.utils.deepClone(stub.system.activities);
    for (const oldKey of actKeys) {
      if (!(oldKey in actPatch)) {
        actPatch[`-=${oldKey}`] = null;
      }
    }

    await primaryItem.update({
      name: stub.name,
      img: stub.img,
      "system.level": stub.system.level,
      "system.school": stub.system.school,
      "system.method": stub.system.method,
      "system.ability": stub.system.ability,
      "system.sourceItem": stub.system.sourceItem,
      "system.prepared": preservedPrepared,
      "system.properties": stub.system.properties,
      "system.materials": stub.system.materials,
      "system.activation": stub.system.activation,
      "system.duration": stub.system.duration,
      "system.range": stub.system.range,
      "system.target": stub.system.target,
      "system.description.value": stub.system.description.value,
      "system.activities": actPatch,
      [`flags.${MODULE_ID}.isAutomatedMassHealingWordSpell`]: true,
      [`flags.${MODULE_ID}.massHealingWordSchemaVersion`]: 1,
      [`flags.${MODULE_ID}.massHealingWordBaseDice`]: stub.flags[MODULE_ID].massHealingWordBaseDice,
      [`flags.${MODULE_ID}.flinnSpellOrigin`]: "cleric",
      [`flags.${MODULE_ID}.isClericSpellListImport`]: true,
      [`flags.${MODULE_ID}.isSecondaryClassItem`]: true
    });
    return primaryItem;
  }

  /**
   * Configure "Channel Divinity: Harness Divine Power" (Tasha's Cauldron of Everything, Cleric Level 2)
   * with clean uses (1 at Cleric 2, 2 at Cleric 6, 3 at Cleric 18; Long Rest recovery) and a 16-char utility activity.
   */
  static configureHarnessDivinePowerDoc(doc = null, existingItem = null) {
    const existingSpent = Number(existingItem?.system?.uses?.spent ?? doc?.system?.uses?.spent ?? 0);
    const out = doc
      ? foundry.utils.deepClone(doc)
      : {
          name: "Channel Divinity: Harness Divine Power",
          type: "feat",
          img: "icons/magic/holy/barrier-shield-winged-blue.webp",
          system: {
            description: {
              value: `<div class="rd__b rd__b--2"><p><em>2nd-level cleric optional class feature (Tasha's Cauldron of Everything)</em></p><p>You can expend a use of your Channel Divinity to fuel your spells. As a bonus action, you touch your holy symbol, utter a prayer, and regain one expended spell slot, the level of which can be no higher than half your proficiency bonus (rounded up). The number of times you can use this feature is based on the level you've reached in this class: 2nd level, once; 6th level, twice; and 18th level, thrice. You regain all expended uses when you finish a long rest.</p></div>`,
              chat: ""
            },
            source: { book: "TCE", page: "30", custom: "", rules: "2014" },
            requirements: "Cleric 2",
            type: { value: "class", subtype: "channelDivinity" }
          },
          flags: {}
        };

    out.name = "Channel Divinity: Harness Divine Power";
    out.img = out.img || "icons/magic/holy/barrier-shield-winged-blue.webp";
    out.system = out.system || {};
    out.system.requirements = "Cleric 2";
    out.system.type = { value: "class", subtype: "channelDivinity" };
    out.system.uses = {
      spent: existingSpent,
      max: "1 + min(floor(@classes.cleric.levels / 6), 1) + min(floor(@classes.cleric.levels / 18), 1)",
      recovery: [{ period: "lr", type: "recoverAll" }]
    };
    out.system.activities = {
      harnDivPwrAct001: {
        _id: "harnDivPwrAct001",
        type: "utility",
        name: "Harness Divine Power (Recover Spell Slot)",
        activation: {
          type: "bonus",
          value: 1,
          condition: "",
          override: false
        },
        consumption: {
          targets: [
            {
              type: "itemUses",
              value: "1",
              target: "",
              scaling: {}
            }
          ],
          scaling: { allowed: false, max: "" },
          spellSlot: false
        },
        description: {
          chatFlavor:
            "As a bonus action, expend a use of Channel Divinity to regain one expended spell slot of a level no higher than half your Proficiency Bonus (rounded up)."
        },
        duration: { concentration: false, value: "", units: "inst", special: "", override: false },
        effects: [],
        range: { value: null, units: "self", special: "", override: false },
        target: {
          template: { count: "", contiguous: false, type: "", size: "", width: "", height: "", units: "ft" },
          affects: { count: "", type: "self", choice: false, special: "" },
          prompt: false,
          override: false
        },
        uses: { spent: 0, max: "", recovery: [] },
        roll: { prompt: false, visible: false, name: "", formula: "" },
        sort: 0
      }
    };
    out.flags = foundry.utils.mergeObject(out.flags || {}, {
      [MODULE_ID]: {
        isSecondaryClassItem: true,
        originCategory: "class",
        levelRequired: 2,
        featureKey: "cleric:class:channel divinity: harness divine power:2",
        isHarnessDivinePowerFeat: true,
        syncSchemaVersion: 2
      }
    });
    return out;
  }

  static async ensureHarnessDivinePowerConfigured(actor) {
    if (!actor || !actor.isOwner) return null;
    const item = actor.items.find(
      i =>
        i.type === "feat" &&
        (i.flags?.[MODULE_ID]?.isHarnessDivinePowerFeat ||
          i.name?.trim().toLowerCase().includes("harness divine power"))
    );
    if (!item) return null;
    if (
      Number(item.flags?.[MODULE_ID]?.syncSchemaVersion || 0) >= 2 &&
      item.flags?.[MODULE_ID]?.isHarnessDivinePowerFeat &&
      item.system?.activities?.harnDivPwrAct001
    ) {
      return item;
    }
    const stub = this.configureHarnessDivinePowerDoc(item.toObject(), item);
    const actPatch = foundry.utils.deepClone(stub.system.activities);
    const oldActs = item.toObject().system?.activities || {};
    for (const oldKey of Object.keys(oldActs)) {
      if (!(oldKey in actPatch)) {
        actPatch[`-=${oldKey}`] = null;
      }
    }
    await item.update({
      img: stub.img,
      "system.type": stub.system.type,
      "system.requirements": stub.system.requirements,
      "system.uses": stub.system.uses,
      "system.activities": actPatch,
      [`flags.${MODULE_ID}.isSecondaryClassItem`]: true,
      [`flags.${MODULE_ID}.originCategory`]: "class",
      [`flags.${MODULE_ID}.isHarnessDivinePowerFeat`]: true,
      [`flags.${MODULE_ID}.syncSchemaVersion`]: 2
    });
    return item;
  }

  static _hdpLastOpenAt = 0;

  /**
   * Interactive Dialog for Flinn's "Channel Divinity: Harness Divine Power":
   * Lets Flinn choose which expended Spell Slot to recover, capped at `Math.ceil(proficiencyBonus / 2)`.
   */
  static async openHarnessDivinePowerDialog(actor, _item = null) {
    if (!actor || !actor.isOwner) return;
    const now = Date.now();
    if (now - this._hdpLastOpenAt < 1200) return;
    this._hdpLastOpenAt = now;

    const profBonus = Math.max(2, Number(actor.system?.attributes?.prof ?? 2));
    const maxSlotLevel = Math.ceil(profBonus / 2);

    // Find Channel Divinity feature to show & consume 1 use if available
    const cdItem = actor.items.find(
      i =>
        i.type === "feat" &&
        i.name?.trim().toLowerCase() === "channel divinity"
    );
    const cdMax = Number(cdItem?.system?.uses?.max ?? 0);
    const cdSpent = Number(cdItem?.system?.uses?.spent ?? 0);
    const cdRemaining = Math.max(0, cdMax - cdSpent);

    const eligibleSlots = [];
    for (let lvl = 1; lvl <= maxSlotLevel; lvl++) {
      const slotObj = actor.system?.spells?.[`spell${lvl}`];
      const maxVal = Number(slotObj?.max || 0);
      const curVal = Number(slotObj?.value || 0);
      if (maxVal > 0) {
        eligibleSlots.push({
          lvl,
          curVal,
          maxVal,
          canRecover: curVal < maxVal
        });
      }
    }

    const recoverableSlots = eligibleSlots.filter(s => s.canRecover);
    const defaultLvl =
      recoverableSlots.length > 0
        ? recoverableSlots[recoverableSlots.length - 1].lvl
        : null;

    const cdBannerHtml = cdItem && cdMax > 0
      ? `<div style="margin-bottom: 10px; padding: 6px 10px; border-radius: 6px; background: rgba(250, 204, 21, 0.12); border: 1px solid rgba(250, 204, 21, 0.42); font-size: 12px; color: #fef08a;">
           <i class="fas fa-sun"></i> <strong>Channel Divinity:</strong> ${cdRemaining} / ${cdMax} uso(s) disponível(is)${
             cdRemaining > 0
               ? " <em>(1 uso será consumido ao confirmar)</em>"
               : " <em>(0 usos restantes — já gasto ou recarregue manualmente se necessário)</em>"
           }
         </div>`
      : "";

    let bodyListHtml = "";
    if (eligibleSlots.length === 0) {
      bodyListHtml = `<p style="color: #fca5a5; text-align: center; padding: 12px 0;">Nenhum espaço de magia elegível encontrado até o Nível ${maxSlotLevel}.</p>`;
    } else if (recoverableSlots.length === 0) {
      bodyListHtml = `
        <div style="padding: 12px; border-radius: 8px; background: rgba(16, 185, 129, 0.12); border: 1px solid rgba(16, 185, 129, 0.4); color: #a7f3d0; text-align: center;">
          <i class="fas fa-check-circle"></i> Todos os espaços de magia até o <strong>Nível ${maxSlotLevel}</strong> já estão cheios!
        </div>
      `;
    } else {
      bodyListHtml = eligibleSlots
        .map(s => {
          const isChecked = s.lvl === defaultLvl ? "checked" : "";
          const disabledAttr = s.canRecover ? "" : "disabled";
          const opacityStyle = s.canRecover ? "" : "opacity: 0.5; cursor: not-allowed;";
          const statusBadge = s.canRecover
            ? `<span style="color: #86efac; font-weight: 700;">${s.curVal} / ${s.maxVal} &rarr; ${s.curVal + 1} / ${s.maxVal}</span>`
            : `<span style="color: #94a3b8; font-weight: 600;">${s.curVal} / ${s.maxVal} (Completo)</span>`;
          return `
            <label style="display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 12px; margin-bottom: 6px; border-radius: 7px; background: rgba(30, 22, 52, 0.72); border: 1px solid ${
              s.canRecover ? "rgba(250, 204, 21, 0.45)" : "rgba(148, 163, 184, 0.25)"
            }; cursor: pointer; ${opacityStyle}">
              <span style="display: flex; align-items: center; gap: 8px; font-weight: 700; color: #f8fafc;">
                <input type="radio" name="hdp-slot-level" value="${s.lvl}" ${isChecked} ${disabledAttr} />
                <i class="fas fa-sparkles" style="color: #facc15;"></i>
                Espaço de Magia — Nível ${s.lvl}
              </span>
              <span style="font-size: 12px;">${statusBadge}</span>
            </label>
          `;
        })
        .join("");
    }

    const content = `
      <div style="padding: 6px 2px;">
        <p style="margin-bottom: 8px; font-size: 13px;">
          <strong>${foundry.utils.escapeHTML(actor.name)}</strong> canalizou energia divina para recuperar <strong>1 espaço de magia gasto</strong>.<br>
          <span style="color: #cbd5e1; font-size: 12px;">
            Bônus de Proficiência: <strong>+${profBonus}</strong> &rarr; Nível máximo recuperável: <strong>Nível ${maxSlotLevel}</strong> <em>(metade do BP arredondado para cima)</em>.
          </span>
        </p>
        ${cdBannerHtml}
        <div style="margin-top: 8px;">${bodyListHtml}</div>
      </div>
    `;

    const buttons =
      recoverableSlots.length > 0
        ? {
            recover: {
              icon: '<i class="fas fa-sparkles"></i>',
              label: "Recuperar Espaço de Magia",
              callback: async (html) => {
                const root = html instanceof HTMLElement ? html : html?.[0];
                const chosenInput = root?.querySelector('input[name="hdp-slot-level"]:checked');
                const chosenLvl = Number(chosenInput?.value || defaultLvl || 0);
                if (!chosenLvl || chosenLvl < 1 || chosenLvl > maxSlotLevel) return;

                const slotKey = `spell${chosenLvl}`;
                const liveSlot = actor.system?.spells?.[slotKey];
                const curVal = Number(liveSlot?.value || 0);
                const maxVal = Number(liveSlot?.max || 0);
                if (curVal >= maxVal) {
                  ui.notifications?.warn?.(`Espaços de Nível ${chosenLvl} já estão completos!`);
                  return;
                }

                const newVal = Math.min(maxVal, curVal + 1);
                await actor.update(
                  { [`system.spells.${slotKey}.value`]: newVal },
                  { altarionBypassWard: true, coriaDamageReactionInternal: true }
                );

                // Consume 1 use of Channel Divinity if available
                let cdConsumedNote = "";
                if (cdItem && cdMax > 0 && cdRemaining > 0) {
                  const liveCdSpent = Number(cdItem.system?.uses?.spent ?? 0);
                  if (liveCdSpent < cdMax) {
                    await cdItem.update({ "system.uses.spent": Math.min(cdMax, liveCdSpent + 1) });
                    cdConsumedNote = `<br>&bull; <strong>Channel Divinity:</strong> ${Math.max(0, cdMax - (liveCdSpent + 1))} / ${cdMax} uso(s) restante(s).`;
                  }
                }

                if (actor.sheet?.rendered) actor.sheet.render(false);

                await AltarionAutomationManager.sendMinimalistFeatureCard(actor, {
                  icon: "fa-sun",
                  title: `Harness Divine Power — +1 Spell Slot (Level ${chosenLvl})!`,
                  bodyHtml: `
                    <strong>${foundry.utils.escapeHTML(actor.name)}</strong> used <strong>Channel Divinity: Harness Divine Power</strong> (Proficiency Bonus <strong>+${profBonus}</strong> &rarr; Max Slot Level <strong>${maxSlotLevel}</strong>)!<br>
                    &bull; <strong>Spell Slot Recovered:</strong> Level <strong>${chosenLvl}</strong> Spell Slots: <strong>${curVal} &rarr; ${newVal} / ${maxVal}</strong>!${cdConsumedNote}
                  `,
                  flags: {
                    isHarnessDivinePowerCard: true,
                    chatChannel: "combat"
                  }
                });
              }
            },
            cancel: {
              icon: '<i class="fas fa-times"></i>',
              label: "Cancelar"
            }
          }
        : {
            ok: {
              icon: '<i class="fas fa-check"></i>',
              label: "Fechar"
            }
          };

    createV2Dialog(
      {
        title: `${actor.name} — Harness Divine Power`,
        content,
        buttons,
        default: recoverableSlots.length > 0 ? "recover" : "ok"
      },
      { width: 460 }
    ).render(true);
  }

  /**
   * Open the "Intuitive Arcanum — Accidental Casting" dialog for Flinn.
   */
  static async openIntuitiveArcanumDialog(
    actor,
    { spellItem = null, activity = null, reactionContext = null } = {}
  ) {
    if (!actor) return { completed: false, slotLevel: 1, viaIntuitiveArcanum: true };
    const currentDC = this.getIntuitiveArcanumDC(actor);
    const minSlotLvl = Math.max(1, Number(spellItem?.system?.level || 1));

    // Collect unprepared Wizard spells in Flinn's spellbook if opened without a specific spellItem
    const unpreparedWizardSpells = actor.items.filter(i => {
      if (i.type !== "spell" || Number(i.system?.level || 0) < 1) return false;
      const isPrep = Number(i.system?.prepared || 0) >= 1;
      const origin =
        i.flags?.[MODULE_ID]?.flinnSpellOrigin ||
        (i.system?.sourceItem === "class:cleric" ? "cleric" : "wizard");
      return !isPrep && origin === "wizard";
    });

    // Build available spell slot options
    const buildSlotOptionsHtml = (minLevel = 1) => {
      let html = "";
      for (let i = minLevel; i <= 9; i++) {
        const slotData = actor.system?.spells?.[`spell${i}`];
        const val = Number(slotData?.value || 0);
        const max = Number(slotData?.max || 0);
        if (val > 0) {
          html += `<option value="${i}">${i}º Círculo (${val}/${max} restantes)</option>`;
        }
      }
      return html;
    };

    const initialSlotOptions = buildSlotOptionsHtml(minSlotLvl);
    if (!initialSlotOptions) {
      ui.notifications.warn(
        `${actor.name} não possui espaços de magia disponíveis de ${minSlotLvl}º círculo ou superior para conjurar via Intuitive Arcanum!`
      );
      return { completed: false, slotLevel: minSlotLvl, viaIntuitiveArcanum: true };
    }

    const spellSelectHtml = spellItem
      ? `
        <div style="text-align: left; margin-bottom: 10px; padding: 8px; background: rgba(15, 23, 42, 0.75); border: 1px solid rgba(56, 189, 248, 0.45); border-radius: 6px; display: flex; align-items: center; gap: 10px;">
          <img src="${spellItem.img}" style="width: 34px; height: 34px; border-radius: 4px; border: 1px solid #38bdf8;" />
          <div>
            <strong style="color: #bae6fd;">${spellItem.name}</strong><br>
            <span style="font-size: 0.78rem; color: #94a3b8;">Magia de Wizard Não Preparada (${spellItem.system.level}º Círculo)</span>
          </div>
        </div>
      `
      : unpreparedWizardSpells.length > 0
        ? `
          <div style="text-align: left; margin-bottom: 10px;">
            <label style="color: #88c0d0; font-size: 0.85em; font-weight: bold; display: block; margin-bottom: 4px;">Magia de Wizard Não Preparada:</label>
            <select id="flinn-intuitive-spell-select" style="width: 100%; background: #0a0f18; color: #fff; border: 1px solid #336699; padding: 6px; border-radius: 4px;">
              <option value="">-- Apenas Consumir Espaço de Magia --</option>
              ${unpreparedWizardSpells
                .map(s => `<option value="${s.id}" data-level="${s.system.level}">${s.name} (${s.system.level}º Círculo)</option>`)
                .join("")}
            </select>
          </div>
        `
        : "";

    return new Promise((resolve) => {
      let settled = false;
      let castClicked = false;
      const finish = (val) => {
        if (settled) return;
        settled = true;
        resolve(val);
      };

      const d = createV2Dialog(
        {
          title: `Intuitive Arcanum: ${actor.name}`,
          content: `
            <div class="coria-arcane-box">
              <h3>Accidental Casting</h3>
              <p style="color:#aaa; margin-bottom: 8px; font-size: 0.9em;">
                Forçar a Trama para conjurar uma magia de Wizard não preparada exige um teste de <strong>Inteligência (Arcanismo)</strong>.
              </p>
              <div class="coria-plague-stats-row" style="margin: 10px 0;">
                <div class="coria-plague-val">
                  <span>Dificuldade Atual</span>CD ${currentDC}
                </div>
              </div>
              ${spellSelectHtml}
              <div style="text-align: left; margin-top: 8px;">
                <label style="color: #88c0d0; font-size: 0.85em; font-weight: bold; display: block; margin-bottom: 4px;">Espaço de Magia a Utilizar:</label>
                <select id="flinn-intuitive-slot-select" style="width: 100%; background: #0a0f18; color: #fff; border: 1px solid #336699; padding: 6px; border-radius: 4px;">
                  ${initialSlotOptions}
                </select>
              </div>
            </div>
          `,
          buttons: {
            cast: {
              icon: '<i class="fas fa-sparkles"></i>',
              label: "Tentar Conjurar (Rolar Arcanismo)",
              callback: async (html) => {
                castClicked = true;
                const root = html instanceof HTMLElement ? html : html?.[0];
                const slotLvl = Number(root?.querySelector("#flinn-intuitive-slot-select")?.value || minSlotLvl);
                const selectedSpellId = root?.querySelector("#flinn-intuitive-spell-select")?.value || "";
                const targetSpell = spellItem || (selectedSpellId ? actor.items.get(selectedSpellId) : null);
                const targetActivity =
                  activity ||
                  (targetSpell?.system?.activities ? Array.from(targetSpell.system.activities.values())[0] : null);

                const slotKey = `spell${slotLvl}`;
                const currentSlots = Number(actor.system?.spells?.[slotKey]?.value || 0);

                const { roll, rollMessage } = await CoriaRollLedger.runAndCaptureRollMessage(actor, async () => {
                  if (typeof actor.rollSkill === "function") {
                    return actor.rollSkill({ skill: "arc", target: currentDC });
                  } else if (typeof actor.rollSkillTest === "function") {
                    return actor.rollSkillTest("arc");
                  }
                  return null;
                });

                if (!roll) {
                  finish({ completed: false, slotLevel: slotLvl, viaIntuitiveArcanum: true });
                  return;
                }

                const succeeded = await CoriaRollLedger.registerAndEvaluateIntuitiveArcanum({
                  rollMessage,
                  roll,
                  actor,
                  currentDC,
                  slotLvl,
                  slotKey,
                  prevSlotVal: currentSlots,
                  targetSpell,
                  targetActivity,
                  reactionContext
                });
                finish({ completed: Boolean(succeeded), slotLevel: slotLvl, viaIntuitiveArcanum: true });
              }
            }
          },
          default: "cast",
          render: (html) => {
            const root = html instanceof HTMLElement ? html : html?.[0];
            root?.querySelector('button[data-button="cast"]')?.classList.add("btn-arcane");
            const spellSel = root?.querySelector("#flinn-intuitive-spell-select");
            const slotSel = root?.querySelector("#flinn-intuitive-slot-select");
            if (spellSel && slotSel) {
              spellSel.addEventListener("change", () => {
                const opt = spellSel.selectedOptions?.[0];
                const minLvl = Math.max(1, Number(opt?.getAttribute("data-level") || 1));
                slotSel.innerHTML = buildSlotOptionsHtml(minLvl);
              });
            }
          },
          close: () => {
            if (!castClicked) {
              finish({ completed: false, slotLevel: minSlotLvl, viaIntuitiveArcanum: true });
            }
          }
        },
        { classes: ["coria-dialog"], width: 440 }
      );
      d.render(true);
    });
  }

  /**
   * Roll on a world RollTable named "Wild Magic Surge" / "Surto de Magia Selvagem" if present,
   * and resolve the 1d100 Wild Magic Surge effect text.
   */
  static async rollWildMagicSurge() {
    const worldTable = game.tables?.find(t => {
      const n = String(t.name || "").trim().toLowerCase();
      return n.includes("wild magic") || n.includes("magia selvagem");
    });

    if (worldTable) {
      try {
        const draw = await worldTable.draw({ displayChat: false });
        const total = Number(draw?.roll?.total || 1);
        const text =
          draw?.results?.map(r => r.text || r.description || r.name).filter(Boolean).join(" ") ||
          this.lookupWildMagicSurgeText(total);
        return { rollTotal: total, text };
      } catch (_) {
        // fallback below
      }
    }

    const d100Roll = await new Roll("1d100").evaluate();
    if (game.dice3d) {
      try {
        await game.dice3d.showForRoll(d100Roll, game.user, true);
      } catch (_) {
        // ignore
      }
    }
    const total = Number(d100Roll.total || 1);
    return {
      rollTotal: total,
      text: this.lookupWildMagicSurgeText(total)
    };
  }

  static lookupWildMagicSurgeText(d100) {
    for (const [min, max, text] of this.WILD_MAGIC_SURGE_TABLE) {
      if (d100 >= min && d100 <= max) return text;
    }
    return this.WILD_MAGIC_SURGE_TABLE[0][2];
  }

  static async sync(actor, options = {}) {
    return OtherPlayersBase.runExclusiveSync(
      actor,
      this,
      async () => {
        const existingWizard = actor.items.find(
          i => i.type === "class" && (i.system?.identifier === "wizard" || i.name.toLowerCase() === "wizard")
        );
        const wizardLevel = Number(existingWizard?.system?.levels || this.PRIMARY_CLASS.defaultLevel);

        const existingCleric = actor.items.find(
          i => i.type === "class" && (i.system?.identifier === "cleric" || i.name.toLowerCase() === "cleric")
        );
        const clericLevel = Number(existingCleric?.system?.levels || this.SECONDARY_CLASS.defaultLevel);
        const effectiveCasterLevel = wizardLevel + Math.floor(clericLevel / 2);

        // 1. Dual Races: Halfling (Mark of Healing) (ERLW) + Aasimar (Protector) (VGM) via Plutonium
        const markOfHealingBundle = await OtherPlayersBase.pConvertRaceAndTraits(
          {
            name: "Halfling (Mark of Healing)",
            source: "ERLW",
            alternateNames: ["Mark of Healing Halfling", "Halfling"]
          },
          { actor }
        );
        const protectorAasimarBundle = await OtherPlayersBase.pConvertRaceAndTraits(
          {
            name: "Aasimar (Protector)",
            source: "VGM",
            alternateNames: ["Protector Aasimar"]
          },
          { actor }
        );
        await OtherPlayersBase.syncDualRaces(
          actor,
          [markOfHealingBundle, protectorAasimarBundle].filter(Boolean)
        );

        // Sync Racial cantrip Light
        await OtherPlayersBase.syncSpells(actor, [{ name: "Light", source: "PHB" }]);

        // 2. Primary Class: Wizard + Subclass: School of Divination (PHB)
        const wizardConv = await OtherPlayersBase.pConvertClass({
          name: "Wizard",
          source: "PHB",
          level: wizardLevel,
          actor,
          isSecondary: false
        });
        let wizardClassItem = existingWizard;
        let divinationSubclassItem = null;

        if (wizardConv) {
          wizardConv.clsData.system.spellcasting = foundry.utils.mergeObject(
            wizardConv.clsData.system.spellcasting || {},
            {
              progression: "full",
              ability: "int",
              preparation: {
                formula: "max(1, @classes.wizard.levels + @abilities.int.mod)"
              }
            }
          );

          const scConv = await OtherPlayersBase.pConvertSubclass({
            clsRaw: wizardConv.clsRaw,
            name: "School of Divination",
            shortName: "Divination",
            source: "PHB",
            className: "Wizard",
            classSource: "PHB",
            actor,
            isSecondary: false
          });
          const syncedPrimary = await OtherPlayersBase.syncClassAndSubclass(actor, {
            clsData: wizardConv.clsData,
            scData: scConv?.scData,
            subclassUnlockLevel: 2,
            isSecondary: false,
            classFeatureDefs: this.WIZARD_CLASS_FEATURES,
            subclassFeatureDefs: this.DIVINATION_SUBCLASS_FEATURES,
            clsRaw: wizardConv.clsRaw,
            scRaw: scConv?.scRaw,
            className: "Wizard",
            classSource: "PHB",
            subclassShortName: "Divination",
            subclassSource: "PHB"
          });
          wizardClassItem = syncedPrimary.classItem;
          divinationSubclassItem = syncedPrimary.subclassItem;

          const wizardFeats = [];
          for (const def of this.WIZARD_CLASS_FEATURES) {
            if (def.level > wizardLevel) continue;
            const doc = await OtherPlayersBase.pConvertFeatureStub(
              {
                name: def.name,
                source: def.source,
                className: "Wizard",
                classSource: "PHB",
                level: def.level,
                __prop: "classFeature"
              },
              { actor, isSecondary: false, originCategory: "class", clsRaw: wizardConv.clsRaw }
            );
            if (doc) wizardFeats.push(doc);
          }

          // Include Flinn's custom feature: "Intuitive Arcanum"
          wizardFeats.push(this.buildIntuitiveArcanumFeatureData(wizardClassItem?.id || null));

          if (wizardLevel >= 2) {
            for (const def of this.DIVINATION_SUBCLASS_FEATURES) {
              if (def.level > wizardLevel) continue;
              const doc = await OtherPlayersBase.pConvertFeatureStub(
                {
                  name: def.name,
                  source: def.source,
                  className: "Wizard",
                  classSource: "PHB",
                  subclassShortName: "Divination",
                  subclassSource: "PHB",
                  level: def.level,
                  __prop: "subclassFeature"
                },
                { actor, isSecondary: false, originCategory: "subclass", scRaw: scConv?.scRaw }
              );
              if (doc) {
                if (def.name.toLowerCase() === "portent") {
                  doc.system = doc.system || {};
                  doc.system.uses = {
                    spent: Number(doc.system?.uses?.spent || 0),
                    max: wizardLevel >= 14 ? "3" : "2",
                    recovery: [{ period: "lr", type: "recoverAll" }]
                  };
                  doc.flags = foundry.utils.mergeObject(doc.flags || {}, {
                    "altarion-aitusa": { syncSchemaVersion: 2 }
                  });
                }
                wizardFeats.push(doc);
              }
            }
          }

          await OtherPlayersBase.syncFeatureItems(actor, wizardFeats, {
            maxLevel: wizardLevel,
            classItemId: wizardClassItem?.id || null,
            subclassItemId: divinationSubclassItem?.id || null
          });
        }

        // 3. Secondary Class: Cleric (Half-Caster progression contributing floor(clericLevel / 2) to spell slots!)
        //    + Subclass: Knowledge Domain (PHB)
        const clericConv = await OtherPlayersBase.pConvertClass({
          name: "Cleric",
          source: "PHB",
          level: clericLevel,
          actor,
          isSecondary: true
        });
        let clericClassItem = existingCleric;
        let knowledgeSubclassItem = null;

        if (clericConv) {
          // Cleric acts as a Half-Caster on Flinn (Wizard + 1/2 Cleric spell slot progression)
          // using Intelligence as its Spellcasting Ability (ClericLevel + INTMod prepared spells, min 1)
          clericConv.clsData.system.spellcasting = foundry.utils.mergeObject(
            clericConv.clsData.system.spellcasting || {},
            {
              progression: "half",
              ability: "int",
              preparation: {
                formula: "max(1, @classes.cleric.levels + @abilities.int.mod)"
              }
            }
          );

          const scConv = await OtherPlayersBase.pConvertSubclass({
            clsRaw: clericConv.clsRaw,
            name: "Knowledge Domain",
            shortName: "Knowledge",
            source: "PHB",
            className: "Cleric",
            classSource: "PHB",
            actor,
            isSecondary: true
          });
          const syncedSec = await OtherPlayersBase.syncClassAndSubclass(actor, {
            clsData: clericConv.clsData,
            scData: scConv?.scData,
            subclassUnlockLevel: 1,
            isSecondary: true,
            classFeatureDefs: this.CLERIC_CLASS_FEATURES,
            subclassFeatureDefs: this.KNOWLEDGE_SUBCLASS_FEATURES,
            clsRaw: clericConv.clsRaw,
            scRaw: scConv?.scRaw,
            className: "Cleric",
            classSource: "PHB",
            subclassShortName: "Knowledge",
            subclassSource: "PHB"
          });
          clericClassItem = syncedSec.classItem;
          knowledgeSubclassItem = syncedSec.subclassItem;

          const clericFeats = [];
          for (const def of this.CLERIC_CLASS_FEATURES) {
            if (def.level > clericLevel) continue;
            let doc = await OtherPlayersBase.pConvertFeatureStub(
              {
                name: def.name,
                source: def.source,
                className: "Cleric",
                classSource: "PHB",
                level: def.level,
                __prop: "classFeature"
              },
              { actor, isSecondary: true, originCategory: "class", clsRaw: clericConv.clsRaw }
            );
            if (def.name.toLowerCase().includes("harness divine power")) {
              const existingHdp = actor.items.find(
                i =>
                  i.type === "feat" &&
                  (i.flags?.[MODULE_ID]?.isHarnessDivinePowerFeat ||
                    i.name?.trim().toLowerCase().includes("harness divine power"))
              );
              doc = this.configureHarnessDivinePowerDoc(doc, existingHdp);
            }
            if (doc) clericFeats.push(doc);
          }

          for (const def of this.KNOWLEDGE_SUBCLASS_FEATURES) {
            if (def.level > clericLevel) continue;
            const doc = await OtherPlayersBase.pConvertFeatureStub(
              {
                name: def.name,
                source: def.source,
                className: "Cleric",
                classSource: "PHB",
                subclassShortName: "Knowledge",
                subclassSource: "PHB",
                level: def.level,
                __prop: "subclassFeature"
              },
              { actor, isSecondary: true, originCategory: "subclass", scRaw: scConv?.scRaw }
            );
            if (doc) clericFeats.push(doc);
          }

          await OtherPlayersBase.syncFeatureItems(actor, clericFeats, {
            maxLevel: clericLevel,
            classItemId: clericClassItem?.id || null,
            subclassItemId: knowledgeSubclassItem?.id || null
          });
        }

        // 3b. Sync Feat: Lucky (PHB) via Plutonium (3 Luck Points / Long Rest; distinct from Halfling Lucky)
        const luckyFeatDoc = await OtherPlayersBase.pConvertFeat({
          name: "Lucky",
          source: "PHB",
          actor
        });
        if (luckyFeatDoc) {
          const existingLuckyFeat = this.getFlinnLuckyFeatItem(actor);
          luckyFeatDoc.system = luckyFeatDoc.system || {};
          luckyFeatDoc.system.type = { value: "feat", subtype: "" };
          luckyFeatDoc.system.uses = {
            spent: Number(existingLuckyFeat?.system?.uses?.spent || 0),
            max: "3",
            recovery: [{ period: "lr", type: "recoverAll" }]
          };
          luckyFeatDoc.flags = foundry.utils.mergeObject(luckyFeatDoc.flags || {}, {
            [MODULE_ID]: {
              isOtherPlayerFeat: true,
              isFlinnLuckyFeat: true,
              originCategory: "feat",
              featureKey: "feat:lucky:phb",
              syncSchemaVersion: 2
            }
          });
          await OtherPlayersBase.syncFeatureItems(actor, [luckyFeatDoc], {
            maxLevel: wizardLevel + clericLevel
          });
        }

        // 3c. Sync "Paths of Destiny" + all PHB Cleric spells up to Flinn's max spell slot level
        await this.syncFlinnSpellsAndClericList(actor, { wizardLevel, clericLevel });

        // 3d. Initialize Portent Dice if Flinn is Wizard Lvl >= 2 and has never rolled Portents yet
        if (wizardLevel >= 2 && !Array.isArray(actor.flags?.[MODULE_ID]?.portentDice)) {
          await this.rollFlinnPortentsBlind(actor);
        }
        this.refreshPortentFloatingButton();

        // 4. Actor Traits:
        //    - Saving Throws (INT & WIS from Wizard)
        //    - Fortune's Knowledge (Intuitive Arcanum): Proficiency in Arcana, or Expertise (2) if already proficient
        //    - Darkvision 60 ft, Necrotic/Radiant Resistance (Aasimar)
        const actorUpdates = {};
        if (wizardClassItem && actor.system.details?.originalClass !== wizardClassItem.id) {
          actorUpdates["system.details.originalClass"] = wizardClassItem.id;
        }
        for (const saveKey of this.PRIMARY_CLASS.saves) {
          if (actor.system.abilities?.[saveKey] && Number(actor.system.abilities[saveKey].proficient || 0) < 1) {
            actorUpdates[`system.abilities.${saveKey}.proficient`] = 1;
          }
        }

        // Fortune's Knowledge: Arcana proficiency (1) or Expertise (2) if proficient
        const curArcVal = Number(actor.system?.skills?.arc?.value || 0);
        const fortuneApplied = Boolean(actor.getFlag(MODULE_ID, "fortuneKnowledgeApplied"));
        if (!fortuneApplied) {
          actorUpdates["system.skills.arc.value"] = curArcVal >= 1 ? 2 : 1;
          actorUpdates[`flags.${MODULE_ID}.fortuneKnowledgeApplied`] = true;
        } else if (curArcVal < 1) {
          actorUpdates["system.skills.arc.value"] = 1;
        }

        if (actor.getFlag(MODULE_ID, "intuitiveArcanumDC") === undefined) {
          actorUpdates[`flags.${MODULE_ID}.intuitiveArcanumDC`] = 10;
        }

        const sensesObj = actor.system.attributes?.senses;
        const curDarkvision =
          Number(sensesObj?.ranges ? sensesObj.ranges.darkvision : sensesObj?.darkvision) || 0;
        if (curDarkvision < 60) {
          actorUpdates["system.attributes.senses.ranges.darkvision"] = 60;
        }
        if (Number(actor.system.attributes?.movement?.walk || 0) < 30) {
          actorUpdates["system.attributes.movement.walk"] = 30;
        }
        if (actor.system.traits?.dr) {
          const drSet = new Set(Array.from(actor._source?.system?.traits?.dr?.value || []));
          let drChanged = false;
          for (const d of ["necrotic", "radiant"]) {
            if (!drSet.has(d)) {
              drSet.add(d);
              drChanged = true;
            }
          }
          if (drChanged) {
            actorUpdates["system.traits.dr.value"] = Array.from(drSet);
          }
        }
        if (!foundry.utils.isEmpty(actorUpdates)) {
          await actor.update(actorUpdates);
        }

        OtherPlayersBase.refreshActor(actor);

        // Initialize current HP to Max HP if this is a freshly created sheet with 0 HP
        const maxHp = Number(actor.system?.attributes?.hp?.max || 0);
        const curHp = Number(actor.system?.attributes?.hp?.value || 0);
        if (maxHp > 0 && curHp === 0 && !actor.getFlag("altarion-aitusa", "hpInitialized")) {
          await actor.update({
            "system.attributes.hp.value": maxHp,
            "flags.altarion-aitusa.hpInitialized": true
          });
        }

        // Initialize any newly unlocked Leveled Spell Slots (1..9) on Flinn to full value, and zero out Pact slots
        const slotUpdates = {};
        const prevMaxByLvl = actor.flags?.[MODULE_ID]?.flinnSyncedSpellMax || {};
        const newMaxByLvl = {};
        for (let lvl = 1; lvl <= 9; lvl++) {
          const key = `spell${lvl}`;
          const slotObj = actor.system?.spells?.[key];
          const maxSlots = Number(slotObj?.max || 0);
          newMaxByLvl[lvl] = maxSlots;
          const oldMax = Number(prevMaxByLvl[lvl] || 0);
          if (maxSlots > oldMax) {
            const curVal = Number(slotObj?.value || 0);
            slotUpdates[`system.spells.${key}.value`] = Math.min(maxSlots, curVal + (maxSlots - oldMax));
          }
        }
        if (Number(actor.system?.spells?.pact?.value || 0) !== 0) {
          slotUpdates["system.spells.pact.value"] = 0;
        }
        if (!foundry.utils.isEmpty(slotUpdates)) {
          slotUpdates[`flags.${MODULE_ID}.flinnSyncedSpellMax`] = newMaxByLvl;
          await actor.update(slotUpdates);
          OtherPlayersBase.refreshActor(actor);
        }

        if (actor.sheet?.rendered) actor.sheet.render(false);

        // 5. Pre-seed Knowledge Domain Blessings of Knowledge from GM JSON (History & Religion)
        //    so initial sync does not open a choice popup (Arcana Expertise comes from Fortune's Knowledge).
        const existingBok = actor.getFlag(MODULE_ID, "blessingsOfKnowledgeChosen");
        if (!Array.isArray(existingBok) || existingBok.length === 0) {
          const inferredBok = ["his", "rel"];
          const bokPatch = { [`flags.${MODULE_ID}.blessingsOfKnowledgeChosen`]: inferredBok };
          for (const sk of inferredBok) {
            if (Number(actor.system?.skills?.[sk]?.value || 0) < 2) {
              bokPatch[`system.skills.${sk}.value`] = 2;
            }
          }
          await actor.update(bokPatch);
        }

        // Interactive Choice Dialog: Blessings of Knowledge (only opens if choices remain unpicked)
        await OtherPlayersBase.promptSkillExpertiseChoiceIfNeeded(actor, {
          flagKey: "blessingsOfKnowledgeChosen",
          title: "Blessings of Knowledge (Knowledge Domain)",
          description:
            "Choose 2 skills from Arcana, History, Nature, or Religion to become proficient and gain Expertise (double proficiency bonus):",
          allowedSkills: ["arc", "his", "nat", "rel"],
          count: 2,
          requireProficiency: false
        });

        ui.notifications.info(
          `[Other Players] Synchronized ${actor.name}: Wizard (Lvl ${wizardLevel}) & Cleric (Lvl ${clericLevel} Half-Caster -> Effective Caster Lvl ${effectiveCasterLevel}).`
        );
      },
      options
    );
  }
}
