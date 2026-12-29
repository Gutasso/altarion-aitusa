/**
 * AltarionAutomationManager Domain Slice: StatusAndSocketRelayMixin
 * Attached directly onto AltarionAutomationManager via static mixin descriptors.
 */

import { CoriaAuraEngine } from "../aura-engine.js";
import { isIgnoredBackupActor } from "../sync-guard.js";

export class StatusAndSocketRelayMixin {
  /* -------------------------------------------- */
  /*  Actor & Token Resolution Helpers            */
  /* -------------------------------------------- */

  static getAltarionName() {
    try {
      return (game.settings.get("altarion-aitusa", "altarionName") || "Altarion").trim();
    } catch (_) {
      return "Altarion";
    }
  }

  static getAitusaName() {
    try {
      return (game.settings.get("altarion-aitusa", "aitusaName") || "Aitusa").trim();
    } catch (_) {
      return "Aitusa";
    }
  }

  static isAltarion(actor) {
    if (!actor || isIgnoredBackupActor(actor)) return false;
    const norm = String(actor.name || "").trim().toLowerCase();
    const settingNorm = this.getAltarionName().toLowerCase();
    return norm === settingNorm || norm === "altarion" || norm === "altarion talendris" || norm.startsWith("altarion ");
  }

  static isAitusa(actor) {
    if (!actor || isIgnoredBackupActor(actor)) return false;
    const norm = String(actor.name || "").trim().toLowerCase();
    const settingNorm = this.getAitusaName().toLowerCase();
    return norm === settingNorm || norm === "aitusa" || norm.startsWith("aitusa ");
  }

  static isKyrion(actor) {
    if (!actor || isIgnoredBackupActor(actor)) return false;
    const norm = String(actor.name || "").trim().toLowerCase();
    return norm === "kyrion" || norm.startsWith("kyrion ");
  }

  static isParva(actor) {
    if (!actor || isIgnoredBackupActor(actor)) return false;
    const norm = String(actor.name || "").trim().toLowerCase();
    return norm === "parva" || norm.startsWith("parva ");
  }

  static isFlinn(actor) {
    if (!actor || isIgnoredBackupActor(actor)) return false;
    const norm = String(actor.name || "").trim().toLowerCase();
    return norm === "flinn" || norm === "flinn encantor" || norm.startsWith("flinn ");
  }

  static getAltarionActor() {
    const candidates = (game.actors ? Array.from(game.actors) : []).filter(a => this.isAltarion(a));
    return (
      candidates.find(a => String(a.name || "").trim().toLowerCase() === "altarion talendris") ||
      candidates[0] ||
      null
    );
  }

  static getAitusaActor() {
    return game.actors?.find(a => this.isAitusa(a)) || null;
  }

  static getKyrionActor() {
    return game.actors?.find(a => this.isKyrion(a)) || null;
  }

  static getParvaActor() {
    return game.actors?.find(a => this.isParva(a)) || null;
  }

  static getFlinnActor() {
    const candidates = (game.actors ? Array.from(game.actors) : []).filter(a => this.isFlinn(a));
    return (
      candidates.find(a => String(a.name || "").trim().toLowerCase() === "flinn encantor") ||
      candidates[0] ||
      null
    );
  }

  static getRiderLevel(altarion = null) {
    altarion = altarion || this.getAltarionActor();
    if (!altarion) return 0;
    const drClass = altarion.items.find(
      i => i.type === "class" && (i.system?.identifier === "dragon-rider" || i.name?.toLowerCase() === "dragon rider")
    );
    return Number(drClass?.system?.levels || 0);
  }

  static getWizardLevel(altarion = null) {
    altarion = altarion || this.getAltarionActor();
    if (!altarion) return 0;
    const wizClass = altarion.items.find(
      i => i.type === "class" && (i.system?.identifier === "wizard" || i.name?.trim().toLowerCase() === "wizard")
    );
    return Number(wizClass?.system?.levels || 0);
  }

  static getDragonRiderSpellSaveDC(altarion = null) {
    altarion = altarion || this.getAltarionActor();
    if (!altarion) return 14;
    const directDc = Number(altarion.system?.attributes?.spell?.dc || 0);
    if (Number.isFinite(directDc) && directDc > 0) return directDc;
    const intMod = Number(altarion.system?.abilities?.int?.mod ?? 3);
    const prof = Number(altarion.system?.attributes?.prof ?? 2);
    return 8 + intMod + prof;
  }

  static hasArcaneWardFeature(altarion = null) {
    altarion = altarion || this.getAltarionActor();
    if (!altarion || !this.isAltarion(altarion)) return false;
    const wizLvl = this.getWizardLevel(altarion);
    if (wizLvl < 2) return false;
    const hasAbjuration = altarion.items.some(
      i =>
        i.type === "subclass" &&
        i.system?.classIdentifier === "wizard" &&
        (i.system?.identifier === "abjuration" || i.name?.trim().toLowerCase() === "school of abjuration")
    );
    const hasFeat = altarion.items.some(
      i => i.type === "feat" && i.name?.trim().toLowerCase() === "arcane ward"
    );
    return hasAbjuration || hasFeat;
  }

  static getArcaneWardMaxHp(altarion = null) {
    altarion = altarion || this.getAltarionActor();
    if (!altarion) return 0;
    const wizLvl = this.getWizardLevel(altarion);
    const intMod = Number(altarion.system?.abilities?.int?.mod ?? 0);
    return Math.max(1, 2 * wizLvl + intMod);
  }

  static getArcaneWardState(altarion = null) {
    altarion = altarion || this.getAltarionActor();
    const eligible = this.hasArcaneWardFeature(altarion);
    if (!eligible || !altarion) {
      return { eligible: false, active: false, current: 0, max: 0, wizardLevel: 0, intMod: 0 };
    }
    const wizardLevel = this.getWizardLevel(altarion);
    const intMod = Number(altarion.system?.abilities?.int?.mod ?? 0);
    const max = Math.max(1, 2 * wizardLevel + intMod);
    const tert = altarion.system?.resources?.tertiary || {};
    const rawCur = tert.label === "Arcane Ward" ? Number(tert.value ?? 0) : 0;
    const current = Math.clamp(Number.isFinite(rawCur) ? rawCur : 0, 0, max);
    const active = Boolean(altarion.getFlag("altarion-aitusa", "arcaneWardActive")) || current > 0;
    return { eligible: true, active, current, max, wizardLevel, intMod };
  }

  static isAuthoritativeClientFor(actor) {
    const activeGm = game.users?.activeGM;
    if (activeGm) return game.user?.id === activeGm.id;
    if (!actor || !actor.isOwner) return false;
    const firstActiveOwner = game.users?.find(
      u => u.active && actor.testUserPermission?.(u, CONST.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3)
    );
    return firstActiveOwner ? game.user?.id === firstActiveOwner.id : Boolean(actor.isOwner);
  }

  /**
   * Resolve the owning player caster Actor for a summoned creature or summon token actor
   * (e.g., Kyrion's Shadow Horde tokens, Flinn's Spiritual Weapon, Parva's Tentacle of the Deeps).
   */
  static resolveSummonOwnerActor(actor) {
    if (!actor) return null;
    try {
      const tokFlags = actor.token?.flags?.["altarion-aitusa"] || {};
      const actFlags = actor.flags?.["altarion-aitusa"] || {};
      const casterId =
        tokFlags.shadowHordeToken?.casterActorId ||
        actFlags.shadowHordeToken?.casterActorId ||
        tokFlags.summonData?.casterActorId ||
        actFlags.summonData?.casterActorId ||
        "";
      if (casterId) {
        const owner = game.actors?.get(casterId) || null;
        if (owner && owner.id !== actor.id) return owner;
      }
      const baseActorId = actor.isToken ? actor.token?.actorId || actor.id : actor.id;
      const baseActor = baseActorId ? game.actors?.get(baseActorId) : null;
      const isShadowActor =
        Boolean(tokFlags.shadowHordeToken?.isShadowHordeToken) ||
        Boolean(actFlags.isShadowHordeExclusive) ||
        Boolean(baseActor?.flags?.["altarion-aitusa"]?.isShadowHordeExclusive) ||
        Boolean(actor.token && globalThis.CoriaShadowHorde?.isShadowHordeToken?.(actor.token)) ||
        Boolean(
          globalThis.CoriaShadowHorde?.getRawEntries?.()?.some(
            e => e.actorId === actor.id || e.actorId === baseActorId || e.actorId === actor.parent?.id
          )
        );
      if (isShadowActor) {
        const kyrion = this.getKyrionActor?.() || globalThis.CoriaShadowHorde?.getKyrionActor?.() || null;
        if (kyrion && kyrion.id !== actor.id) return kyrion;
      }
    } catch (_e) {}
    return null;
  }

  /**
   * Collect active damage & critical-threshold bonuses on a caster that should be inherited by
   * their summons (Hex, Hexblade's Curse, Spirit Shroud, The Strength, and generic attack-damage buffs).
   */
  static collectInheritedCasterDamageBonuses({
    caster,
    summonActor = null,
    summonToken = null,
    targetActor = null,
    targetToken = null,
    isMelee = true,
    isSpell = false,
    primaryDamageType = ""
  } = {}) {
    const result = { critThreshold: 20, critReasons: [], bonusParts: [], labels: [] };
    if (!caster) return result;

    const dmgTypes = CONFIG.DND5E?.damageTypes || {};
    const fmtLabel = t => {
      const k = String(t || "").trim().toLowerCase();
      return dmgTypes[k]?.label || (k ? k.charAt(0).toUpperCase() + k.slice(1) : "Force");
    };
    const baseType = String(primaryDamageType || "").trim().toLowerCase() || (isSpell ? "force" : "necrotic");

    // 1. Hex (+1d6 Necrotic against target hexed by caster)
    if (targetActor && this.hasHexOnTarget(targetActor, caster)) {
      result.bonusParts.push({
        formula: "1d6",
        type: "necrotic",
        typeLabel: "Necrotic",
        label: "Hex",
        isInherited: true,
        options: {
          coriaHexDamage: true,
          coriaHexCasterId: caster.id,
          coriaHexTargetNames: targetActor.name
        }
      });
      result.labels.push("Hex (+1d6 Necrotic)");
    }

    // 2. Hexblade's Curse (+PB damage & 19–20 expanded critical threshold against cursed target)
    if (targetActor && this.hasHexbladesCurseOnTarget(targetActor, caster)) {
      const prof = Math.max(2, Number(caster.system?.attributes?.prof ?? 2));
      result.critThreshold = Math.min(result.critThreshold, 19);
      result.critReasons.push(`Hexblade's Curse (19–20 vs ${targetActor.name})`);
      result.bonusParts.push({
        formula: String(prof),
        type: baseType,
        typeLabel: fmtLabel(baseType),
        label: "Hexblade's Curse",
        isFlat: true,
        isInherited: true,
        options: { coriaInheritedHexCurse: true }
      });
      result.labels.push(`Hexblade's Curse (+${prof}, Crít. 19–20)`);
    }

    // 3. Spirit Shroud (+Xd8 Radiant/Necrotic/Cold when target is within 10 ft of caster OR summon)
    const shroudEff = caster.effects?.find(
      e =>
        !e.disabled &&
        (e.flags?.["altarion-aitusa"]?.isSpiritShroudEffect ||
          e.statuses?.has?.("spirit-shroud") ||
          e.flags?.["altarion-aitusa"]?.statusId === "spirit-shroud")
    );
    if (shroudEff) {
      const casterTok = this.getActorCanvasToken(caster);
      const effSummonTok = summonToken || (summonActor ? this.getActorCanvasToken(summonActor) : null);
      const effTargetTok = targetToken || (targetActor ? this.getActorCanvasToken(targetActor) : null);
      let within10 = false;
      if (effTargetTok) {
        const dCaster = casterTok ? this.getTokenDistanceFt(casterTok, effTargetTok) : null;
        const dSummon = effSummonTok ? this.getTokenDistanceFt(effSummonTok, effTargetTok) : null;
        within10 = (dCaster !== null && dCaster <= 10) || (dSummon !== null && dSummon <= 10);
      } else if (!casterTok && !effSummonTok) {
        within10 = true;
      }
      if (within10) {
        const fl = shroudEff.flags?.["altarion-aitusa"] || {};
        const bonusDice = Math.max(1, Number(fl.bonusDice || 1));
        const dType = String(fl.damageType || "radiant").toLowerCase();
        const dLabel = fl.damageTypeLabel || fmtLabel(dType);
        result.bonusParts.push({
          formula: `${bonusDice}d8`,
          type: dType,
          typeLabel: dLabel,
          label: "Spirit Shroud",
          isInherited: true,
          options: { coriaInheritedSpiritShroud: true }
        });
        result.labels.push(`Spirit Shroud (+${bonusDice}d8 ${dLabel})`);
      }
    }

    // 4. The Strength (Resonant Arcana: +1d4 Psychic on melee attacks while caster has Temp HP > 0)
    if (isMelee && this.hasStatus(caster, "resonant-strength") && Number(caster.system?.attributes?.hp?.temp ?? 0) > 0) {
      result.bonusParts.push({
        formula: "1d4",
        type: "psychic",
        typeLabel: "Psychic",
        label: "The Strength",
        isInherited: true,
        options: { coriaInheritedStrength: true }
      });
      result.labels.push("The Strength (+1d4 Psychic)");
    }

    // 5. Generic active-effect attack damage bonuses on caster (e.g. Divine Favor, Crusader's Mantle, custom buffs)
    const bonusKey = `system.bonuses.${isMelee ? (isSpell ? "msak" : "mwak") : isSpell ? "rsak" : "rwak"}.damage`;
    const skipStatusIds = new Set([
      "hex",
      "hexblades-curse",
      "spirit-shroud",
      "resonant-strength",
      "absorb-elements",
      "ancestral-form",
      "arcane-blade-sheathed",
      "dark-blade-sheathed"
    ]);
    const rollData = caster.getRollData?.() || {};
    for (const eff of caster.effects || []) {
      if (eff.disabled || eff.isSuppressed) continue;
      const fl = eff.flags?.["altarion-aitusa"] || {};
      if (skipStatusIds.has(fl.statusId)) continue;
      if (eff.statuses && Array.from(eff.statuses).some(s => skipStatusIds.has(s))) continue;
      if (fl.isHexEffect || fl.isHexbladesCurseEffect || fl.isSpiritShroudEffect || fl.isAbsorbElementsEffect) continue;
      if (eff.origin && typeof fromUuidSync === "function") {
        const srcDoc = fromUuidSync(eff.origin);
        if (srcDoc?.documentName === "Item" && (srcDoc.type === "weapon" || srcDoc.type === "equipment")) continue;
      }
      for (const ch of eff.changes || []) {
        if (ch?.key !== bonusKey) continue;
        const rawVal = String(ch.value || "").trim().replace(/^\+\s*/, "");
        if (!rawVal || rawVal === "0") continue;
        const replaced = Roll.replaceFormulaData(rawVal, rollData, { missing: "0", warn: false }).trim();
        const typeMatch = replaced.match(/\[([a-z]+)\]\s*$/i);
        const parsedType = typeMatch ? typeMatch[1].toLowerCase() : baseType;
        const cleanFormula = typeMatch ? replaced.replace(/\[[a-z]+\]\s*$/i, "").trim() : replaced;
        if (!cleanFormula) continue;
        try {
          if (!Roll.validate(cleanFormula)) continue;
        } catch (_e) {
          continue;
        }
        const effLabel = String(eff.name || "Bônus do Conjurador").trim();
        const dLabel = fmtLabel(parsedType);
        result.bonusParts.push({
          formula: cleanFormula,
          type: parsedType,
          typeLabel: dLabel,
          label: effLabel,
          isInherited: true,
          options: { coriaInheritedEffectId: eff.id, coriaInheritedGeneric: true }
        });
        result.labels.push(`${effLabel} (+${cleanFormula} ${dLabel})`);
      }
    }

    return result;
  }

  /**
   * Collect active attack-roll bonuses (and one-shot advantage sources) on a caster and summon
   * so Kyrion's Shadows, Spiritual Weapon, and Tentacle of the Deeps inherit effects like
   * Bless (+1d4), Bane (-1d4), Silvery Barbs advantage, Fated Step, and generic attack-bonus buffs
   * without ever double-counting or leaking caster weapon/equipment enchantments onto summons.
   */
  static collectInheritedCasterAttackBonuses({
    caster = null,
    summonActor = null,
    isMelee = true,
    isSpell = false,
    includeSummonOwn = true
  } = {}) {
    const result = {
      exprs: [],
      labels: [],
      casterFlatNumericSum: 0,
      advantageSources: []
    };
    const seenKeys = new Set();
    const atkKey = `system.bonuses.${isMelee ? (isSpell ? "msak" : "mwak") : isSpell ? "rsak" : "rwak"}.attack`;

    const hasBlessOnCaster = Boolean(caster && this.hasStatus(caster, "bless"));
    const hasBlessOnSummon = Boolean(includeSummonOwn && summonActor && this.hasStatus(summonActor, "bless"));
    if (hasBlessOnCaster || hasBlessOnSummon) {
      result.exprs.push("+ 1d4");
      result.labels.push("Bless (+1d4)");
      seenKeys.add("status:bless");
    }

    const hasBaneOnCaster = Boolean(caster && this.hasStatus(caster, "bane"));
    const hasBaneOnSummon = Boolean(includeSummonOwn && summonActor && this.hasStatus(summonActor, "bane"));
    if (hasBaneOnCaster || hasBaneOnSummon) {
      result.exprs.push("- 1d4");
      result.labels.push("Bane (-1d4)");
      seenKeys.add("status:bane");
    }

    if (includeSummonOwn && summonActor && this.hasStatus(summonActor, "silvery-barbs-advantage")) {
      result.advantageSources.push({ actor: summonActor, statusId: "silvery-barbs-advantage", label: "Silvery Barbs" });
    } else if (caster && this.hasStatus(caster, "silvery-barbs-advantage")) {
      result.advantageSources.push({ actor: caster, statusId: "silvery-barbs-advantage", label: "Silvery Barbs" });
    }
    if (caster && this.isAltarion(caster) && this.hasStatus(caster, "fated-step")) {
      result.advantageSources.push({ actor: caster, statusId: "fated-step", label: "Fated Step" });
    }

    const skipStatusIds = new Set(["bless", "bane", "hex", "hexblades-curse", "spirit-shroud", "resonant-strength"]);
    const scanActorEffects = (srcActor, { isCasterSource = true, diceOnly = false } = {}) => {
      if (!srcActor?.effects) return;
      const rollData = srcActor.getRollData?.() || {};
      for (const eff of srcActor.effects) {
        if (!eff || eff.disabled || eff.isSuppressed) continue;
        const fl = eff.flags?.["altarion-aitusa"] || {};
        if (fl.statusId && skipStatusIds.has(fl.statusId)) continue;
        if (fl.isBlessEffect || fl.isBaneEffect) continue;
        if (eff.statuses && Array.from(eff.statuses).some(s => skipStatusIds.has(s))) continue;
        const nameLow = String(eff.name || "").trim().toLowerCase();
        if (nameLow === "bless" || nameLow.startsWith("bless (") || nameLow === "bane" || nameLow.startsWith("bane (")) {
          continue;
        }
        if (isCasterSource && eff.origin && typeof fromUuidSync === "function") {
          try {
            const srcDoc = fromUuidSync(eff.origin);
            if (srcDoc?.documentName === "Item" && (srcDoc.type === "weapon" || srcDoc.type === "equipment")) {
              continue;
            }
          } catch (_e) {}
        }
        for (const ch of eff.changes || []) {
          if (ch?.key !== atkKey) continue;
          const rawVal = String(ch.value || "").trim();
          if (!rawVal || rawVal === "0" || rawVal === "+0" || rawVal === "-0") continue;
          const isNeg = rawVal.startsWith("-");
          const unsigned = rawVal.replace(/^[+-]\s*/, "");
          const replaced = Roll.replaceFormulaData(unsigned, rollData, { missing: "0", warn: false }).trim();
          if (!replaced || replaced === "0") continue;
          if (diceOnly && !/d\d+/i.test(replaced)) continue;
          try {
            if (!Roll.validate(replaced)) continue;
          } catch (_e) {
            continue;
          }
          const signed = isNeg ? `- ${replaced}` : `+ ${replaced}`;
          const dedupeKey = `${fl.statusId || nameLow}:${signed.replace(/\s+/g, "").toLowerCase()}`;
          if (seenKeys.has(dedupeKey)) continue;
          seenKeys.add(dedupeKey);

          result.exprs.push(signed);
          const effLabel = String(eff.name || "Bônus").trim();
          result.labels.push(`${effLabel} (${signed.replace(/\s+/g, "")})`);
          if (isCasterSource && /^\d+(?:\.\d+)?$/.test(replaced)) {
            result.casterFlatNumericSum += isNeg ? -Number(replaced) : Number(replaced);
          }
        }
      }
    };

    scanActorEffects(caster, { isCasterSource: true, diceOnly: false });
    if (includeSummonOwn && summonActor && summonActor.uuid !== caster?.uuid) {
      // Only pull dice-based bonuses from summonActor itself since dnd5e's activity.labels.toHit already bakes in flat bonuses
      scanActorEffects(summonActor, { isCasterSource: false, diceOnly: true });
    }

    return result;
  }

  /**
   * Build and evaluate a summon attack D20Roll while properly passing `advantage` / `disadvantage` /
   * `advantageMode` options so dnd5e 5.x's `D20Die#applyAdvantage()` does NOT reset `2d20kh`/`2d20kl` back to `1d20`.
   */
  static async rollSummonD20Attack({
    effectiveRollMode = "normal",
    critThreshold = 20,
    modSign = "+ 0",
    bonusExprs = [],
    sitExpr = "",
    cleanSit = "",
    rollData = {},
    label = "Ataque"
  } = {}) {
    const D20Cls = CONFIG.Dice?.D20Roll || null;
    const advModeEnum = D20Cls?.ADV_MODE || { ADVANTAGE: 1, NORMAL: 0, DISADVANTAGE: -1 };
    const isAdv = effectiveRollMode === "advantage";
    const isDis = effectiveRollMode === "disadvantage";
    const advantageMode = isAdv ? advModeEnum.ADVANTAGE : isDis ? advModeEnum.DISADVANTAGE : advModeEnum.NORMAL;
    const d20Options = {
      criticalSuccess: critThreshold,
      advantage: isAdv,
      disadvantage: isDis,
      advantageMode
    };
    const plainD20Expr = isAdv ? "2d20kh" : isDis ? "2d20kl" : "1d20";
    const extras = (Array.isArray(bonusExprs) ? bonusExprs : []).filter(Boolean);
    const buildFormula = (useD20Cls, includeSit) =>
      [useD20Cls ? "1d20" : plainD20Expr, modSign, ...extras, includeSit ? sitExpr : ""].filter(Boolean).join(" ");

    const evalWithSit = async (includeSit) => {
      if (D20Cls) {
        try {
          const r = new D20Cls(buildFormula(true, includeSit), rollData, d20Options);
          await r.evaluate();
          return r;
        } catch (_d20Err) {
          // Fall through to standard Roll
        }
      }
      const r = new Roll(buildFormula(false, includeSit), rollData);
      await r.evaluate();
      return r;
    };

    try {
      const roll = await evalWithSit(true);
      return { roll, usedSitExpr: sitExpr };
    } catch (_err) {
      if (cleanSit) {
        ui.notifications?.warn?.(
          `[${label}] Bônus situacional inválido ("${cleanSit}") — rolando sem o bônus situacional.`
        );
      }
      const roll = await evalWithSit(false);
      return { roll, usedSitExpr: "" };
    }
  }

  static getEffectiveSpellSlotLevel(actor, item, usageConfig = null, message = null, activity = null) {
    const baseLevel = Math.max(0, Number(item?.system?.level ?? 0));
    if (activity?.consumption?.spellSlot === false) return baseLevel;

    // 1. Explicit spell slot key in usageConfig (e.g. "spell1", "spell3", "pact")
    const slotKey = usageConfig?.spell?.slot;
    if (typeof slotKey === "string" && slotKey) {
      if (slotKey === "pact") {
        return Math.max(baseLevel, Number(actor?.system?.spells?.pact?.level || baseLevel || 1));
      }
      const m = /^spell(\d+)$/i.exec(slotKey);
      if (m) return Math.max(baseLevel, Number(m[1]));
    }

    // 2. Explicit scaling delta in usageConfig
    if (usageConfig?.scaling !== undefined && usageConfig?.scaling !== null && usageConfig?.scaling !== false) {
      const scaled = baseLevel + Number(usageConfig.scaling || 0);
      if (Number.isFinite(scaled) && scaled >= baseLevel) return scaled;
    }

    // 3. Usage ChatMessage dnd5e flags
    const msgSpellLvl = Number(
      message?.flags?.dnd5e?.use?.spellLevel ??
        message?.flags?.dnd5e?.spellLevel ??
        NaN
    );
    if (Number.isFinite(msgSpellLvl) && msgSpellLvl >= baseLevel) {
      return msgSpellLvl;
    }
    if (message?.flags?.dnd5e?.scaling !== undefined) {
      const msgScaled = baseLevel + Number(message.flags.dnd5e.scaling || 0);
      if (Number.isFinite(msgScaled) && msgScaled >= baseLevel) return msgScaled;
    }

    // 4. Cached _lastSpellCastContext from preActivityConsumption
    if (
      this._lastSpellCastContext &&
      this._lastSpellCastContext.itemId === item?.id &&
      Date.now() - (this._lastSpellCastContext.timestamp || 0) < 30000
    ) {
      return Math.max(baseLevel, Number(this._lastSpellCastContext.slotLevel || baseLevel));
    }

    // 5. Pure Pact Magic caster fallback (e.g. Kyrion casting with Warlock Pact Magic slots)
    if (baseLevel >= 1 && Number(actor?.system?.spells?.pact?.max || 0) > 0) {
      let hasRegularSlots = false;
      for (let lvl = 1; lvl <= 9; lvl++) {
        if (Number(actor?.system?.spells?.[`spell${lvl}`]?.max || 0) > 0) {
          hasRegularSlots = true;
          break;
        }
      }
      if (!hasRegularSlots) {
        return Math.max(baseLevel, Number(actor?.system?.spells?.pact?.level || baseLevel));
      }
    }

    return baseLevel;
  }

  static isMassHealingWordSpell(item) {
    if (!item || item.type !== "spell") return false;
    if (Boolean(item.flags?.["altarion-aitusa"]?.isAutomatedMassHealingWordSpell)) return true;
    const n = String(item.name || "").trim().toLowerCase().replace(/’/g, "'");
    return (
      n === "mass healing word" ||
      n === "palavra curativa em massa" ||
      n.startsWith("mass healing word (") ||
      n.startsWith("mass healing word -")
    );
  }

  static detectMassHealingWordBaseDice(item) {
    if (!item) return 1;
    const savedFlag = Number(item.flags?.["altarion-aitusa"]?.massHealingWordBaseDice || 0);
    if (savedFlag === 1 || savedFlag === 2) return savedFlag;
    if (item.id && this._mhwDetectedBaseDice.has(item.id)) {
      return this._mhwDetectedBaseDice.get(item.id);
    }
    const rules = String(item.system?.source?.rules || "").trim();
    if (rules === "2024") return 2;

    const rawActs = item.system?.activities;
    const actList = rawActs
      ? typeof rawActs.values === "function"
        ? Array.from(rawActs.values())
        : Object.values(rawActs)
      : [];
    for (const act of actList) {
      if (!act || act.type !== "heal") continue;
      if (Number(act.healing?.number || 0) === 2) return 2;
      if (/\b2d4\b/i.test(String(act.healing?.custom?.formula || ""))) return 2;
    }

    const desc = String(item.system?.description?.value || "");
    if (
      /regain\s+hit\s+points\s+equal\s+to\s+(?:\[\[\/r\s*)?2d4/i.test(desc) ||
      /\b2d4\s*\+\s*your\s+spellcasting/i.test(desc)
    ) {
      return 2;
    }
    return 1;
  }

  static getArcaneArmorEffect(actor) {
    if (!actor) return null;
    return (
      actor.effects?.find(
        e =>
          !e.disabled &&
          (e.flags?.["altarion-aitusa"]?.isArcaneArmorEffect ||
            e.statuses?.has?.("arcane-armor") ||
            e.flags?.["altarion-aitusa"]?.statusId === "arcane-armor")
      ) || null
    );
  }

  static getShadowArmorEffect(actor) {
    if (!actor) return null;
    return (
      actor.effects?.find(
        e =>
          !e.disabled &&
          (e.flags?.["altarion-aitusa"]?.isShadowArmorEffect ||
            e.statuses?.has?.("shadow-armor") ||
            e.flags?.["altarion-aitusa"]?.statusId === "shadow-armor")
      ) || null
    );
  }

  static getArmorOfAgathysEffect(actor) {
    if (!actor) return null;
    return (
      actor.effects?.find(
        e =>
          !e.disabled &&
          (e.flags?.["altarion-aitusa"]?.isArmorOfAgathysEffect ||
            e.statuses?.has?.("armor-of-agathys") ||
            e.flags?.["altarion-aitusa"]?.statusId === "armor-of-agathys")
      ) || null
    );
  }

  static getRetaliatoryArmorEffect(actor) {
    return (
      this.getArcaneArmorEffect(actor) ||
      this.getShadowArmorEffect(actor) ||
      this.getArmorOfAgathysEffect(actor) ||
      null
    );
  }

  static getActorCanvasToken(actor) {
    if (!actor || !canvas?.ready) return null;
    const placeables = canvas.tokens?.placeables || [];
    const nameLower = actor.name?.trim().toLowerCase();
    return (
      placeables.find(t => t.actor?.id === actor.id) ||
      placeables.find(t => t.name?.trim().toLowerCase() === nameLower) ||
      null
    );
  }

  /**
   * Compute the exact destination center `{ x, y }` in pixels of a Token or TokenDocument,
   * prioritizing `positionOverrides` and `document._source` so it is NEVER 1 movement behind
   * when `Token#animate` temporarily resets `document.x` / `document.y` to the start position.
   */
  static getTokenDestinationCenter(tokenOrDoc, positionOverrides = null) {
    if (!tokenOrDoc || !canvas?.ready || !canvas?.scene) return null;
    if (typeof CoriaAuraEngine?.getTokenDestinationBounds === "function") {
      const b = CoriaAuraEngine.getTokenDestinationBounds(tokenOrDoc, positionOverrides);
      if (b) return { x: b.centerX, y: b.centerY, widthBlocks: b.widthBlocks, heightBlocks: b.heightBlocks };
    }
    const doc = tokenOrDoc.document || tokenOrDoc;
    const tokenId = doc.id || tokenOrDoc.id || null;
    const override =
      positionOverrides instanceof Map
        ? positionOverrides.get(tokenId)
        : positionOverrides && tokenId
          ? positionOverrides[tokenId]
          : null;
    const gridSizePx = Number(canvas.scene.grid?.size || 100);
    const wBlocks = Number(doc._source?.width ?? doc.width ?? 1);
    const hBlocks = Number(doc._source?.height ?? doc.height ?? 1);
    const x = Number(override?.x ?? doc._source?.x ?? doc.x ?? tokenOrDoc.x ?? 0) + (wBlocks * gridSizePx) / 2;
    const y = Number(override?.y ?? doc._source?.y ?? doc.y ?? tokenOrDoc.y ?? 0) + (hBlocks * gridSizePx) / 2;
    return { x, y, widthBlocks: wBlocks, heightBlocks: hBlocks };
  }

  /**
   * Compute minimum edge-to-edge distance in feet between two tokens on the active canvas,
   * using `CoriaAuraEngine.measureTokenDistanceFt` (Foundry V13 grid-diagonal path measurement
   * across occupied grid squares at committed destination coordinates).
   */
  static getTokenDistanceFt(tokenA, tokenB, positionOverrides = null) {
    if (!tokenA || !tokenB || !canvas?.ready || !canvas?.scene) return null;
    if (typeof CoriaAuraEngine?.measureTokenDistanceFt === "function") {
      return CoriaAuraEngine.measureTokenDistanceFt(tokenA, tokenB, positionOverrides);
    }
    const gridDist = Number(canvas.scene.grid?.distance || 5);
    const gridSizePx = Number(canvas.scene.grid?.size || 100);
    const pxPerFoot = gridSizePx / gridDist;

    const centerA = this.getTokenDestinationCenter(tokenA, positionOverrides);
    const centerB = this.getTokenDestinationCenter(tokenB, positionOverrides);
    if (!centerA || !centerB) return null;

    const radAPx = ((centerA.widthBlocks - 1) * gridSizePx) / 2;
    const radBPx = ((centerB.widthBlocks - 1) * gridSizePx) / 2;
    const centerDistPx = Math.hypot(centerA.x - centerB.x, centerA.y - centerB.y);
    const effectiveDistPx = Math.max(0, centerDistPx - radAPx - radBPx);

    return Math.round(effectiveDistPx / pxPerFoot);
  }

  static isActorConscious(actor) {
    if (!actor) return false;
    const hp = Number(actor.system?.attributes?.hp?.value ?? 0);
    if (hp <= 0) return false;
    if (actor.statuses?.has("unconscious") || actor.statuses?.has("dead")) return false;
    return true;
  }

  static clearAllTokenHoverRings() {
    if (!canvas?.ready) return;
    for (const tok of canvas.tokens?.placeables || []) {
      if (tok?._coriaHoverRing) {
        try {
          tok.removeChild(tok._coriaHoverRing);
          tok._coriaHoverRing.destroy?.();
        } catch (_e) {
          // ignore
        }
        tok._coriaHoverRing = null;
      }
    }
  }

  /**
   * Bind hover listeners on dialog list items (`[data-token-id]`) so hovering over a row
   * highlights and outlines the corresponding Token on the active Foundry canvas.
   */
  static bindTokenHoverHighlightListeners(rootEl, rowSelector = ".coria-creature-pick-row") {
    if (!rootEl) return;
    const rows = rootEl.querySelectorAll(rowSelector);
    for (const row of rows) {
      if (row.dataset.hoverBound) continue;
      row.dataset.hoverBound = "true";

      row.addEventListener("mouseenter", (ev) => {
        const tokenId = row.getAttribute("data-token-id");
        const tok = tokenId && canvas?.ready ? canvas.tokens?.get(tokenId) : null;
        if (!tok) return;
        try {
          tok._onHoverIn?.(ev, { hoverOutOthers: true });
          if (window.PIXI?.Graphics && !tok._coriaHoverRing) {
            const g = new PIXI.Graphics();
            const w = Number(tok.w || (tok.document?.width || 1) * (canvas.grid?.size || 100));
            const h = Number(tok.h || (tok.document?.height || 1) * (canvas.grid?.size || 100));
            g.lineStyle(4, 0xfbbf24, 0.95);
            g.beginFill(0xfbbf24, 0.16);
            g.drawRoundedRect(-4, -4, w + 8, h + 8, 10);
            g.endFill();
            tok.addChild(g);
            tok._coriaHoverRing = g;
          }
        } catch (_e) {
          // ignore
        }
      });

      row.addEventListener("mouseleave", (ev) => {
        const tokenId = row.getAttribute("data-token-id");
        const tok = tokenId && canvas?.ready ? canvas.tokens?.get(tokenId) : null;
        if (!tok) return;
        try {
          if (tok._coriaHoverRing) {
            tok.removeChild(tok._coriaHoverRing);
            tok._coriaHoverRing.destroy?.();
            tok._coriaHoverRing = null;
          }
          tok._onHoverOut?.(ev);
        } catch (_e) {
          // ignore
        }
      });
    }
  }

  /* -------------------------------------------- */
  /*  Status Effects Registration & Management    */
  /* -------------------------------------------- */

  static registerStatusEffects() {
    if (!Array.isArray(CONFIG.statusEffects)) return;

    const customStatuses = [
      {
        id: "ancestral-ward",
        name: "Ancestral Ward",
        img: "modules/altarion-aitusa/dr_icons/ancestral-ward.jpg"
      },
      {
        id: "ancestral-ward-marked",
        name: "Ancestral Ward: Disadvantage vs Others",
        img: "modules/altarion-aitusa/dr_icons/ancestral-ward.jpg"
      },
      {
        id: "ancestral-marking",
        name: "Ancestral Marking: Disadvantage vs Others",
        img: "modules/altarion-aitusa/dr_icons/ancestral-marking.jpg"
      },
      {
        id: "ancestral-shielding",
        name: "Ancestral Shielding (+AC)",
        img: "modules/altarion-aitusa/dr_icons/ancestral-shielding.jpg"
      },
      {
        id: "ancestral-tether",
        name: "Ancestral Tether",
        img: "modules/altarion-aitusa/dr_icons/ancestral-tether.jpg"
      },
      {
        id: "draconic-enhancement",
        name: "Draconic Enhancement (+1 AC & Flight)",
        img: "modules/altarion-aitusa/dr_icons/draconic-enhancement.jpg"
      },
      {
        id: "ancestral-form",
        name: "Ancestral Form",
        img: "modules/altarion-aitusa/dr_icons/ancestral-form.jpg"
      },
      {
        id: "weakening-step",
        name: "Weakening Step (Save Disadvantage)",
        img: "modules/altarion-aitusa/dr_icons/ancestral-marking.jpg"
      },
      {
        id: "warping-step",
        name: "Warping Step (+2 AC)",
        img: "modules/altarion-aitusa/dr_icons/ancestral-shielding.jpg"
      },
      {
        id: "fated-step",
        name: "Fated Step (Advantage on Next Roll)",
        img: "modules/altarion-aitusa/dr_icons/ancestral-spellcasting.jpg"
      },
      {
        id: "arcane-armor",
        name: "Arcane Armor",
        img: "modules/altarion-aitusa/dr_icons/arcane-armor.jpg"
      },
      {
        id: "abjuration-bulwark",
        name: "Abjuration Bulwark",
        img: "modules/altarion-aitusa/dr_icons/abjuration-bulwark.jpg"
      },
      {
        id: "paths-of-destiny",
        name: "Paths of Destiny",
        img: "modules/altarion-aitusa/flinn_icons/paths-of-destiny.jpg"
      },
      {
        id: "shadow-armor",
        name: "Shadow Armor",
        img: "modules/altarion-aitusa/kyrion_icons/shadow-armor.jpg"
      },
      {
        id: "armor-of-agathys",
        name: "Armor of Agathys",
        img: "icons/magic/water/barrier-ice-crystal-wall-jagged-blue.webp"
      },
      {
        id: "silvery-barbs-advantage",
        name: "Silvery Barbs (Advantage on Next Roll)",
        img: "icons/magic/air/wind-stream-blue-gray.webp"
      },
      {
        id: "aid-buff",
        name: "Aid (+Max HP)",
        img: "icons/magic/life/heart-cross-strong-flame-blue.webp"
      },
      {
        id: "spirit-shroud",
        name: "Spirit Shroud",
        img: "icons/magic/unholy/silhouette-robe-evil-glow.webp"
      },
      {
        id: "warding-bond",
        name: "Warding Bond",
        img: "icons/magic/defensive/shield-barrier-flaming-diamond-gold.webp"
      },
      {
        id: "warding-bond-caster",
        name: "Warding Bond (Caster)",
        img: "icons/magic/defensive/shield-barrier-flaming-diamond-gold.webp"
      },
      {
        id: "spirit-guardians-caster",
        name: "Spirit Guardians (Aura)",
        img: "icons/magic/light/explosion-star-glow-yellow.webp"
      },
      {
        id: "spirit-guardians-immune",
        name: "Spirit Guardians - Immune",
        img: "icons/magic/defensive/shield-barrier-glowing-blue.webp"
      },
      {
        id: "spirit-guardians-affected",
        name: "Spirit Guardians - Affected",
        img: "icons/magic/light/beam-rays-yellow-blue.webp"
      },
      {
        id: "tentacle-of-the-deeps-slow",
        name: "Tentacle of the Deeps (-10 ft Speed)",
        img: "modules/altarion-aitusa/flinn_icons/tentacle-of-the-deeps-spectral.jpg"
      },
      {
        id: "dark-vitality",
        name: "Dark Vitality",
        img: "modules/altarion-aitusa/kyrion_icons/dark-vitality.jpg"
      },
      {
        id: "blur",
        name: "Blur (Desvantagem em Ataques)",
        img: "icons/magic/air/air-smoke-casting.webp"
      },
      {
        id: "mirror-image",
        name: "Mirror Image (3 Cópias)",
        img: "icons/magic/control/silhouette-hold-change-blue.webp"
      },
      {
        id: "heroism",
        name: "Heroism (PV Temp. p/ Turno)",
        img: "icons/magic/holy/barrier-shield-winged-cross.webp"
      },
      {
        id: "bless",
        name: "Bless (+1d4 Atk & Saves)",
        img: "icons/magic/holy/chalice-glowing-gold-water.webp"
      },
      {
        id: "hexblades-curse",
        name: "Hexblade's Curse",
        img: "icons/magic/unholy/strike-body-life-soul-purple.webp"
      },
      {
        id: "hex",
        name: "Hex (+1d6 Necrotic)",
        img: "icons/magic/control/voodoo-doll-pain-damage-red.webp"
      },
      {
        id: "longstrider",
        name: "Longstrider (+10 ft Speed)",
        img: "icons/equipment/feet/boots-leather-laced-brown.webp"
      }
    ];

    for (const st of customStatuses) {
      if (!CONFIG.statusEffects.some(e => e.id === st.id)) {
        CONFIG.statusEffects.push(st);
      }
    }
  }

  static hasStatus(actor, statusId) {
    if (!actor) return false;
    if (actor.statuses?.has(statusId)) return true;
    return Boolean(
      actor.effects?.some(
        e =>
          !e.disabled &&
          (e.statuses?.has?.(statusId) || e.flags?.["altarion-aitusa"]?.statusId === statusId)
      )
    );
  }

  static _actorEffectLocks = new Map();

  static doesEffectMatchStatusFamily(eff, statusId, targetName = "") {
    if (!eff) return false;
    const flags = eff.flags?.["altarion-aitusa"] || {};
    if (eff.statuses?.has?.(statusId) || flags.statusId === statusId) return true;

    const effNameLower = String(eff.name || "").trim().toLowerCase().replace(/’/g, "'");
    if (!effNameLower) return false;

    // Never match or overwrite Foundry's Concentration marker effect
    if (effNameLower.startsWith("concentrating") || eff.statuses?.has?.("concentrating")) return false;

    const targetNameLower = String(targetName || "").trim().toLowerCase().replace(/’/g, "'");
    if (targetNameLower && effNameLower === targetNameLower) return true;

    switch (statusId) {
      case "aid-buff":
        return (
          Boolean(flags.isAidBuffEffect) ||
          effNameLower === "aid" ||
          effNameLower.startsWith("aid (") ||
          effNameLower.startsWith("aid -") ||
          flags.statusId === "linked-spell-aid"
        );
      case "arcane-armor":
        return (
          Boolean(flags.isArcaneArmorEffect) ||
          effNameLower.startsWith("arcane armor") ||
          effNameLower.startsWith("armor of agathys") ||
          flags.statusId === "linked-spell-arcane-armor" ||
          flags.statusId === "linked-spell-armor-of-agathys"
        );
      case "shadow-armor":
        return Boolean(flags.isShadowArmorEffect) || effNameLower.startsWith("shadow armor");
      case "armor-of-agathys":
        return Boolean(flags.isArmorOfAgathysEffect) || effNameLower.startsWith("armor of agathys");
      case "abjuration-bulwark":
        return (
          Boolean(flags.isAbjurationBulwarkEffect) ||
          effNameLower.startsWith("abjuration bulwark") ||
          flags.statusId === "linked-spell-abjuration-bulwark"
        );
      case "spirit-shroud":
        return (
          Boolean(flags.isSpiritShroudEffect) ||
          effNameLower.startsWith("spirit shroud") ||
          flags.statusId === "linked-spell-spirit-shroud"
        );
      case "spirit-guardians-caster":
        return (
          Boolean(flags.isSpiritGuardiansCaster) ||
          (effNameLower.startsWith("spirit guardians") &&
            !effNameLower.includes("immune") &&
            !effNameLower.includes("affected"))
        );
      case "spirit-guardians-immune":
        return Boolean(flags.isSpiritGuardiansImmune) || effNameLower.includes("spirit guardians - immune");
      case "spirit-guardians-affected":
        return Boolean(flags.isSpiritGuardiansAffected) || effNameLower.includes("spirit guardians - affected");
      case "warding-bond":
        return Boolean(flags.isWardingBondTargetEffect) || effNameLower.startsWith("warding bond (");
      case "warding-bond-caster":
        return Boolean(flags.isWardingBondCasterEffect) || effNameLower.startsWith("warding bond: linked");
      case "tentacle-of-the-deeps-slow":
        return Boolean(flags.isTentacleOfTheDeepsSlow) || effNameLower.includes("tentacle of the deeps");
      case "dark-vitality":
        return Boolean(flags.isDarkVitalityEffect) || effNameLower === "dark vitality";
      case "blur":
        return Boolean(flags.isBlurEffect) || effNameLower === "blur" || effNameLower.startsWith("blur (");
      case "mirror-image":
        return (
          Boolean(flags.isMirrorImageEffect) ||
          effNameLower === "mirror image" ||
          effNameLower.startsWith("mirror image (")
        );
      case "heroism":
        return (
          Boolean(flags.isHeroismEffect) ||
          effNameLower === "heroism" ||
          effNameLower.startsWith("heroism (")
        );
      case "ancestral-ward":
        return (
          (Boolean(flags.isAncestralWardEffect) || effNameLower === "ancestral ward") &&
          !effNameLower.includes("disadvantage") &&
          !eff.statuses?.has?.("ancestral-ward-marked")
        );
      case "bless":
        return Boolean(flags.isBlessEffect) || effNameLower === "bless" || effNameLower.startsWith("bless (");
      case "hexblades-curse":
        return (
          Boolean(flags.isHexbladesCurseEffect) ||
          effNameLower === "hexblade's curse" ||
          effNameLower === "hexblades curse" ||
          effNameLower.startsWith("hexblade's curse (")
        );
      case "hex":
        return (
          Boolean(flags.isHexEffect) ||
          effNameLower === "hex" ||
          effNameLower === "bruxaria" ||
          effNameLower.startsWith("hex (")
        );
      case "longstrider":
        return (
          Boolean(flags.isLongstriderEffect) ||
          effNameLower === "longstrider" ||
          effNameLower.startsWith("longstrider (")
        );
      default:
        return false;
    }
  }

  static _withActorEffectLock(actor, fn) {
    const lockKey = actor?.uuid || actor?.id;
    if (!lockKey) return Promise.resolve(null);
    const prevLock = this._actorEffectLocks.get(lockKey) || Promise.resolve();
    let result = null;
    const nextLock = prevLock
      .catch(() => {})
      .then(async () => {
        result = await fn();
      });
    this._actorEffectLocks.set(lockKey, nextLock);
    return nextLock.then(() => result);
  }

  static canUserUpdateMessage(message) {
    return Boolean(
      message &&
        typeof message.update === "function" &&
        (game.user?.isGM || message.isOwner || message.isAuthor || message.canUserModify?.(game.user, "update"))
    );
  }

  /**
   * Update a ChatMessage safely: directly when the current user has permission, or relayed to the active GM
   * via socket for module-owned `content` / `rolls` / `flags.altarion-aitusa.*` updates (never throwing Permission Denied).
   */
  static async safeUpdateChatMessage(message, updateData, { allowGmRelay = true, _fromSocket = false } = {}) {
    if (!message || !updateData || typeof updateData !== "object") return null;
    if (this.canUserUpdateMessage(message)) {
      try {
        return await message.update(updateData);
      } catch (err) {
        console.warn("[Altarion & Aitusa] safeUpdateChatMessage failed:", err);
        return null;
      }
    }
    if (allowGmRelay && !_fromSocket && !game.user?.isGM && game.users?.activeGM && game.socket && message.id) {
      game.socket.emit("module.altarion-aitusa", {
        type: "coriaRelayUpdateChatMessage",
        params: { messageId: message.id, updateData }
      });
    }
    return null;
  }

  static async relayApplyTempHp(targetActor, amount) {
    const amt = Math.max(0, Math.floor(Number(amount || 0)));
    if (!targetActor || amt <= 0) return false;
    if (targetActor.isOwner) {
      if (typeof targetActor.applyTempHP === "function") {
        await targetActor.applyTempHP(amt);
      } else if (amt > Number(targetActor.system?.attributes?.hp?.temp ?? 0)) {
        await targetActor.update(
          { "system.attributes.hp.temp": amt },
          { altarionBypassWard: true, coriaDamageReactionInternal: true, coriaDarkVitalityBypass: true }
        );
      }
      return true;
    }
    if (!game.user?.isGM && game.users?.activeGM && game.socket) {
      game.socket.emit("module.altarion-aitusa", {
        type: "coriaApplyTempHp",
        params: { targetUuid: targetActor.uuid, targetActorId: targetActor.id, amount: amt }
      });
      return true;
    }
    return false;
  }

  static async relayApplyDamage(targetActor, damages, options = {}) {
    if (!targetActor || !Array.isArray(damages) || damages.length === 0) return false;
    if (targetActor.isOwner) {
      if (typeof targetActor.applyDamage === "function") {
        await targetActor.applyDamage(damages, options);
        return true;
      }
      return false;
    }
    if (!game.user?.isGM && game.users?.activeGM && game.socket) {
      game.socket.emit("module.altarion-aitusa", {
        type: "coriaRelayApplyDamage",
        params: { targetUuid: targetActor.uuid, targetActorId: targetActor.id, damages, options }
      });
      return true;
    }
    return false;
  }

  static async relayRestoreActorVitals(targetActor, updateData, options = {}) {
    if (!targetActor || !updateData || typeof updateData !== "object") return false;
    if (targetActor.isOwner) {
      await targetActor.update(updateData, options);
      return true;
    }
    if (!game.user?.isGM && game.users?.activeGM && game.socket) {
      game.socket.emit("module.altarion-aitusa", {
        type: "coriaRelayRestoreActorVitals",
        params: { targetUuid: targetActor.uuid, targetActorId: targetActor.id, updateData, options }
      });
      return true;
    }
    return false;
  }

  /**
   * Wrap dnd5e's native `<effect-application>` chat-card Apply Effect handler so when a non-GM player
   * clicks "Apply Effect" from their own spell/feature card onto an ally or enemy token they don't own
   * (e.g. Silvery Barbs on Kyrion, Hold Person on a Goblin), the active GM applies it cleanly with full
   * `dependentOn` / `origin` / `spellLevel` tracking instead of showing a Permission Denied error.
   */
  static registerDnd5eEffectApplyRelay() {
    const wrap = () => {
      const Cls =
        (typeof customElements !== "undefined" ? customElements.get("effect-application") : null) ||
        globalThis.dnd5e?.applications?.components?.EffectApplicationElement ||
        null;
      const proto = Cls?.prototype;
      if (!proto || proto._coriaEffectApplyRelayWrapped || typeof proto._applyEffectToActor !== "function") return;
      proto._coriaEffectApplyRelayWrapped = true;

      const origApply = proto._applyEffectToActor;
      proto._applyEffectToActor = async function (effect, actor) {
        if (game.user?.isGM || !actor) {
          return origApply.call(this, effect, actor);
        }
        const msg = this.chatMessage;
        const assocActor = msg?.getAssociatedActor?.() || null;
        const concentration = assocActor?.effects?.get?.(msg?.system?.concentration) || null;
        const needsRelay = !actor.isOwner || Boolean(concentration && !concentration.isOwner);
        if (!needsRelay) {
          return origApply.call(this, effect, actor);
        }
        const ownsSource = Boolean(
          msg?.isAuthor ||
            assocActor?.isOwner ||
            effect?.isOwner ||
            msg?.getAssociatedItem?.()?.isOwner
        );
        if (!ownsSource) {
          return origApply.call(this, effect, actor);
        }
        if (game.users?.activeGM && game.socket) {
          game.socket.emit("module.altarion-aitusa", {
            type: "coriaRelayDnd5eChatEffect",
            params: {
              messageId: msg?.id || "",
              effectId: effect?.id || "",
              effectUuid: effect?.uuid || "",
              targetActorUuid: actor.uuid || "",
              targetActorId: actor.id || "",
              requestedBy: game.user?.name || ""
            }
          });
          ui.notifications?.info?.(`[${effect?.name || "Efeito"}] Aplicado em ${actor.name}!`);
          return null;
        }
        ui.notifications?.warn?.(
          `Não foi possível aplicar "${effect?.name || "Efeito"}" em ${actor.name} porque o Mestre não está conectado.`
        );
        return null;
      };
    };

    wrap();
    Hooks.once("ready", wrap);
  }

  /**
   * Safely delete one or more ActiveEffects from an Actor inside the per-actor lock,
   * re-verifying that every ID still exists on `actor.effects` right before sending the DB request
   * so breaking Concentration or concurrent cleanups never throw `ActiveEffect "<id>" does not exist!`.
   */
  static async safeDeleteActorEffects(actor, ids, options = {}) {
    if (!actor || !Array.isArray(ids) || ids.length === 0) return [];
    const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
    if (uniqueIds.length === 0) return [];
    const { allowGmRelay = false, _fromSocket = false, ...deleteOpts } = options || {};
    if (!actor.isOwner) {
      if (allowGmRelay && !_fromSocket && !game.user?.isGM && game.users?.activeGM && game.socket && actor.uuid) {
        game.socket.emit("module.altarion-aitusa", {
          type: "coriaRelayDeleteActorEffects",
          params: { actorUuid: actor.uuid, actorId: actor.id, ids: uniqueIds, options: deleteOpts }
        });
      }
      return [];
    }
    return this._withActorEffectLock(actor, async () => {
      const stillExistingIds = uniqueIds.filter(id => Boolean(actor.effects?.has?.(id)));
      if (stillExistingIds.length === 0) return [];
      try {
        return await actor.deleteEmbeddedDocuments("ActiveEffect", stillExistingIds, deleteOpts);
      } catch (err) {
        const msg = String(err?.message || err || "");
        if (msg.includes("does not exist")) return [];
        throw err;
      }
    });
  }

  static async applyOrUpdateStatusEffect(actor, config, { allowGmRelay = false, _fromSocket = false } = {}) {
    if (!actor) return null;
    if (!actor.isOwner) {
      if (allowGmRelay && !_fromSocket && !game.user?.isGM && game.users?.activeGM && game.socket && actor.uuid) {
        game.socket.emit("module.altarion-aitusa", {
          type: "coriaRelayApplyStatusEffect",
          params: { actorUuid: actor.uuid, actorId: actor.id, config }
        });
      }
      return null;
    }
    return this._withActorEffectLock(actor, () => this._applyOrUpdateStatusEffectImpl(actor, config));
  }

  static async _applyOrUpdateStatusEffectImpl(
    actor,
    {
      statusId,
      name,
      img,
      description = "",
      changes = [],
      durationSeconds = null,
      durationRounds = null,
      durationTurns = null,
      expiresAtEndOfTurnOf = null,
      expiresAtStartOfTurnOf = null,
      extraStatuses = [],
      extraFlags = {}
    }
  ) {
    if (!actor) return null;

    // Find all existing effects matching this statusId or spell family and remove any accidental/legacy duplicates
    const matchingEffects = actor.effects.filter(e => this.doesEffectMatchStatusFamily(e, statusId, name));
    // Sort so the authoritative effect with the highest potency / exact statusId is kept first
    matchingEffects.sort((a, b) => {
      const aExact = a.flags?.["altarion-aitusa"]?.statusId === statusId ? 1 : 0;
      const bExact = b.flags?.["altarion-aitusa"]?.statusId === statusId ? 1 : 0;
      if (aExact !== bExact) return bExact - aExact;
      const aPot = Number(a.flags?.["altarion-aitusa"]?.potency ?? a.flags?.["altarion-aitusa"]?.slotLevel ?? 0);
      const bPot = Number(b.flags?.["altarion-aitusa"]?.potency ?? b.flags?.["altarion-aitusa"]?.slotLevel ?? 0);
      return bPot - aPot;
    });

    if (matchingEffects.length > 1) {
      try {
        await actor.deleteEmbeddedDocuments(
          "ActiveEffect",
          matchingEffects.slice(1).map(e => e.id)
        );
      } catch (_e) {
        // ignore if already deleted
      }
    }
    const existing = matchingEffects[0] || null;
    const combat = game.combat;

    // Enforce D&D 5e "Combining Magical Effects":
    // "The effects of the same spell cast multiple times do not combine. Instead, only the most potent effect
    //  (or the highest-level version) applies while their durations overlap."
    if (existing && !existing.disabled) {
      const exFlags = existing.flags?.["altarion-aitusa"] || {};
      const existingPotency = Number(
        exFlags.potency ??
          exFlags.aidHpBonus ??
          exFlags.retaliationDamage ??
          exFlags.bonusDice ??
          exFlags.acBonus ??
          exFlags.slotLevel ??
          0
      );
      const newPotency = Number(
        extraFlags.potency ??
          extraFlags.aidHpBonus ??
          extraFlags.retaliationDamage ??
          extraFlags.bonusDice ??
          extraFlags.acBonus ??
          extraFlags.slotLevel ??
          0
      );

      if (existingPotency > 0 && newPotency > 0 && newPotency < existingPotency) {
        // Keep the higher-level / more potent effect's changes, name, description, and flags!
        // Only refresh duration if the new duration is longer.
        const keepSeconds = Math.max(Number(existing.duration?.seconds || 0), Number(durationSeconds || 0)) || null;
        const keepRounds = Math.max(Number(existing.duration?.rounds || 0), Number(durationRounds || 0)) || null;
        await existing.update({
          disabled: false,
          "duration.seconds": keepSeconds,
          "duration.rounds": keepRounds,
          "duration.startRound": combat?.round ?? existing.duration?.startRound ?? null,
          "duration.startTurn": combat?.turn ?? existing.duration?.startTurn ?? null
        });
        ui.notifications?.info?.(
          `[Combining Magical Effects] A more potent version of "${existing.name}" is already active on ${actor.name} — keeping the higher-level effect!`
        );
        return existing;
      }
    }

    const effectData = {
      name,
      img: img || "modules/altarion-aitusa/dr_icons/ancestral-magic.jpg",
      origin: actor.uuid,
      disabled: false,
      statuses: Array.from(new Set([statusId, ...(Array.isArray(extraStatuses) ? extraStatuses : [])].filter(Boolean))),
      changes,
      description,
      duration: {
        seconds: durationSeconds,
        rounds: durationRounds,
        turns: durationTurns,
        startRound: combat?.round ?? null,
        startTurn: combat?.turn ?? null
      },
      flags: {
        "altarion-aitusa": {
          statusId,
          expiresAtEndOfTurnOf,
          expiresAtStartOfTurnOf,
          appliedRound: combat?.round ?? 0,
          appliedTurn: combat?.turn ?? 0,
          ...extraFlags
        }
      }
    };

    if (existing) {
      await existing.update(effectData);
      return existing;
    } else {
      const created = await actor.createEmbeddedDocuments("ActiveEffect", [effectData]);
      return created?.[0] || null;
    }
  }

  static async removeStatusEffect(actor, statusId, options = {}) {
    if (!actor || !statusId) return;
    const { allowGmRelay = false, _fromSocket = false, ...restOpts } = options || {};
    if (!actor.isOwner) {
      if (allowGmRelay && !_fromSocket && !game.user?.isGM && game.users?.activeGM && game.socket && actor.uuid) {
        game.socket.emit("module.altarion-aitusa", {
          type: "coriaRelayRemoveStatusEffect",
          params: { actorUuid: actor.uuid, actorId: actor.id, statusId, options: restOpts }
        });
      }
      return;
    }
    const ids = actor.effects
      .filter(e => this.doesEffectMatchStatusFamily(e, statusId))
      .map(e => e.id);
    if (ids.length > 0) {
      await this.safeDeleteActorEffects(actor, ids, restOpts);
    }
  }

}
