/**
 * AltarionAutomationManager Domain Slice: RollAndCombatHooksMixin
 * Attached directly onto AltarionAutomationManager via static mixin descriptors.
 */

import { CoriaRollLedger } from "../roll-ledger.js";
import { isIgnoredBackupActor } from "../sync-guard.js";

export class RollAndCombatHooksMixin {
  /* -------------------------------------------- */
  /*  Roll Hooks (Damage, Attack, Saves, Checks)  */
  /* -------------------------------------------- */

  static registerRollHooks() {
    // 1. Pre-Roll Attack: Fated Step / Silvery Barbs advantage & Veiled Step invisibility removal
    Hooks.on("dnd5e.preRollAttackV2", (config, dialog, message) => {
      const activity = config?.subject;
      const actor = activity?.actor || activity?.item?.actor;
      if (!actor) return;

      if (this.hasStatus(actor, "silvery-barbs-advantage")) {
        if (config.rolls?.[0]) {
          config.rolls[0].options ??= {};
          config.rolls[0].options.advantage = true;
        }
        this.removeStatusEffect(actor, "silvery-barbs-advantage", { allowGmRelay: true });
        ui.notifications.info(`[Silvery Barbs] Advantage applied to ${actor.name}'s attack roll!`);
      }

      if (this.isAltarion(actor) && this.hasStatus(actor, "fated-step")) {
        if (config.rolls?.[0]) {
          config.rolls[0].options ??= {};
          config.rolls[0].options.advantage = true;
        }
        this.removeStatusEffect(actor, "fated-step", { allowGmRelay: true });
        ui.notifications.info(`[Fated Step] Advantage applied to ${actor.name}'s attack roll!`);
      }

      // Inherit active attack-roll bonuses from owning caster when rolling a summon attack directly from its sheet
      const atkSummonOwner = this.resolveSummonOwnerActor(actor);
      if (atkSummonOwner && config.rolls?.[0]) {
        const rawAtkType = String(
          activity?.getActionType?.() || activity?.item?.system?.actionType || "mwak"
        ).toLowerCase();
        const isRangedSheet = rawAtkType === "rwak" || rawAtkType === "rsak" || activity?.attack?.type?.value === "ranged";
        const isSpellSheet = rawAtkType === "msak" || rawAtkType === "rsak" || activity?.attack?.type?.classification === "spell";
        const inhAtk = this.collectInheritedCasterAttackBonuses({
          caster: atkSummonOwner,
          summonActor: actor,
          isMelee: !isRangedSheet,
          isSpell: isSpellSheet,
          includeSummonOwn: false
        });
        if (inhAtk.exprs.length > 0) {
          config.rolls[0].parts ??= [];
          for (const expr of inhAtk.exprs) {
            if (expr === "+ 1d4" && this.hasStatus(actor, "bless")) continue;
            if (expr === "- 1d4" && this.hasStatus(actor, "bane")) continue;
            config.rolls[0].parts.push(expr.replace(/^\+\s*/, ""));
          }
        }
      }

      if (this.isAltarion(actor) && this.hasStatus(actor, "invisible")) {
        const eff = actor.effects.find(e => e.flags?.["altarion-aitusa"]?.isVeiledStepInvisibility);
        if (eff && actor.isOwner) setTimeout(() => { if (actor.effects?.has?.(eff.id)) eff.delete(); }, 250);
      }

      // Blur: Force Disadvantage on attack rolls targeting a creature with active Blur status
      // (unless attacker relies on Blindsight or can see through illusions with Truesight)
      const blurTargets = Array.from(game.user?.targets || [])
        .map(t => t?.actor)
        .filter(tActor => tActor && tActor.uuid !== actor.uuid && this.hasStatus(tActor, "blur"));
      if (blurTargets.length > 0) {
        const blurImmuneReason = this.getActorBlurImmunityReason(actor);
        if (blurImmuneReason) {
          ui.notifications?.info?.(
            `[Blur] ${actor.name} ignora o efeito de Blur em ${blurTargets.map(t => t.name).join(", ")} (${blurImmuneReason}).`
          );
        } else {
          config.disadvantage = true;
          const advModeEnum = CONFIG.Dice?.D20Roll?.ADV_MODE || { ADVANTAGE: 1, NORMAL: 0, DISADVANTAGE: -1 };
          if (Array.isArray(config.rolls)) {
            for (const r of config.rolls) {
              if (r && typeof r === "object") {
                r.options ??= {};
                r.options.disadvantage = true;
                if (r.options.advantageMode === advModeEnum.ADVANTAGE || r.options.advantage) {
                  r.options.advantageMode = advModeEnum.NORMAL;
                } else {
                  r.options.advantageMode = advModeEnum.DISADVANTAGE;
                }
              }
            }
          }
          ui.notifications?.info?.(
            `[Blur] ${blurTargets.map(t => t.name).join(", ")} está borrado (Blur) — Desvantagem aplicada ao ataque de ${actor.name}!`
          );
        }
      }

      // Hexblade's Curse: Expand Critical Hit threshold to 19-20 when attacking (or summoning an attack against) a cursed target!
      // (Reuses `atkSummonOwner` resolved above in this same hook scope.)
      const hexCursedTargets = Array.from(game.user?.targets || [])
        .map(t => t?.actor)
        .filter(
          tActor =>
            tActor &&
            (this.hasHexbladesCurseOnTarget(tActor, actor) ||
              (atkSummonOwner && this.hasHexbladesCurseOnTarget(tActor, atkSummonOwner)))
        );
      if (hexCursedTargets.length > 0) {
        config.criticalSuccess = Math.min(Number(config.criticalSuccess || 20), 19);
        if (Array.isArray(config.rolls)) {
          for (const r of config.rolls) {
            if (r && typeof r === "object") {
              r.options ??= {};
              r.options.criticalSuccess = Math.min(Number(r.options.criticalSuccess || 20), 19);
            }
          }
        }
        ui.notifications?.info?.(
          `[Hexblade's Curse] Crítico expandido para 19–20 contra ${hexCursedTargets.map(t => t.name).join(", ")}!`
        );
      }

      // Shadow Blast (Kyrion): Surface active Eldritch Invocation riders (Repelling Blast, Grasp of Hadar, Lance of Lethargy)
      const atkItem = activity?.item;
      if (
        atkItem &&
        (atkItem.flags?.["altarion-aitusa"]?.isShadowBlastSpell ||
          atkItem.name?.trim().toLowerCase() === "shadow blast")
      ) {
        const activeRiders = [];
        for (const feat of actor.items || []) {
          if (feat.type !== "feat") continue;
          const fn = feat.name?.trim().toLowerCase() || "";
          if (fn.includes("repelling blast")) {
            activeRiders.push("<strong>Repelling Blast:</strong> Push target up to 10 ft straight away on a hit.");
          } else if (fn.includes("grasp of hadar")) {
            activeRiders.push("<strong>Grasp of Hadar (1/turn):</strong> Move target 10 ft closer to you on a hit.");
          } else if (fn.includes("lance of lethargy")) {
            activeRiders.push("<strong>Lance of Lethargy (1/turn):</strong> Reduce target's speed by 10 ft until end of your next turn.");
          }
        }
        if (activeRiders.length > 0 && message?.data) {
          foundry.utils.setProperty(message.data, "flags.altarion-aitusa.shadowBlastInvocations", activeRiders);
        }
      }
    });

    // 2. Pre-Roll Ability Check: Fated Step / Silvery Barbs advantage
    Hooks.on("dnd5e.preRollAbilityCheckV2", (config, dialog, message) => {
      const actor = config?.subject;
      if (!actor) return;

      if (this.hasStatus(actor, "silvery-barbs-advantage")) {
        if (config.rolls?.[0]) {
          config.rolls[0].options ??= {};
          config.rolls[0].options.advantage = true;
        }
        this.removeStatusEffect(actor, "silvery-barbs-advantage", { allowGmRelay: true });
        ui.notifications.info(`[Silvery Barbs] Advantage applied to ${actor.name}'s ability check!`);
      }

      if (this.isAltarion(actor) && this.hasStatus(actor, "fated-step")) {
        if (config.rolls?.[0]) {
          config.rolls[0].options ??= {};
          config.rolls[0].options.advantage = true;
        }
        this.removeStatusEffect(actor, "fated-step", { allowGmRelay: true });
        ui.notifications.info(`[Fated Step] Advantage applied to ${actor.name}'s ability check!`);
      }
    });

    // 3. Pre-Roll Saving Throw:
    //    - Ancient Connection (+ceil(partner CON / 2), min +1 when within 30 ft & conscious)
    //    - Fated Step / Silvery Barbs (Advantage on next save)
    //    - Weakening Step (Disadvantage on target's next save against Altarion)
    Hooks.on("dnd5e.preRollSavingThrowV2", (config, dialog, message) => {
      const actor = config?.subject;
      if (!actor) return;

      // A0. Silvery Barbs: Advantage on next saving throw
      if (this.hasStatus(actor, "silvery-barbs-advantage")) {
        if (config.rolls?.[0]) {
          config.rolls[0].options ??= {};
          config.rolls[0].options.advantage = true;
        }
        this.removeStatusEffect(actor, "silvery-barbs-advantage", { allowGmRelay: true });
        ui.notifications.info(`[Silvery Barbs] Advantage applied to ${actor.name}'s saving throw!`);
      }

      // A. Weakening Step (Necromancer's Echo): Disadvantage on next saving throw
      if (this.hasStatus(actor, "weakening-step")) {
        if (config.rolls?.[0]) {
          config.rolls[0].options ??= {};
          config.rolls[0].options.disadvantage = true;
        }
        this.removeStatusEffect(actor, "weakening-step", { allowGmRelay: true });
        ui.notifications.info(`[Weakening Step] Disadvantage applied to ${actor.name}'s saving throw!`);
      }

      // B. Fated Step (Diviner's Echo): Advantage on Altarion's next saving throw
      if (this.isAltarion(actor) && this.hasStatus(actor, "fated-step")) {
        if (config.rolls?.[0]) {
          config.rolls[0].options ??= {};
          config.rolls[0].options.advantage = true;
        }
        this.removeStatusEffect(actor, "fated-step", { allowGmRelay: true });
        ui.notifications.info(`[Fated Step] Advantage applied to ${actor.name}'s saving throw!`);
      }

      // C. Ancient Connection (Level 17+): Automatic bonus when Altarion and Aitusa are within 30 ft and conscious
      if (this.isAltarion(actor) || this.isAitusa(actor)) {
        const altarion = this.getAltarionActor();
        const aitusa = this.getAitusaActor();
        const riderLvl = this.getRiderLevel(altarion);
        const hasAncientConnection =
          riderLvl >= 17 ||
          actor.items?.some(i => i.name?.toLowerCase() === "ancient connection") ||
          altarion?.items?.some(i => i.name?.toLowerCase() === "ancient connection");

        if (hasAncientConnection && altarion && aitusa) {
          const partner = this.isAltarion(actor) ? aitusa : altarion;
          if (this.isActorConscious(partner) && this.isActorConscious(actor)) {
            const tokA = this.getActorCanvasToken(actor);
            const tokB = this.getActorCanvasToken(partner);
            const distFt = this.getTokenDistanceFt(tokA, tokB);

            // Apply if tokens are within 30 ft (or if no canvas tokens are placed, apply by default)
            if (distFt === null || distFt <= 30) {
              const partnerConMod = Number(partner.system?.abilities?.con?.mod ?? 0);
              const saveBonus = Math.max(1, Math.ceil(partnerConMod / 2));
              if (config.rolls?.[0]) {
                config.rolls[0].parts = config.rolls[0].parts || [];
                config.rolls[0].data = config.rolls[0].data || {};
                if (!config.rolls[0].parts.includes("@ancientConnection")) {
                  config.rolls[0].parts.push("@ancientConnection");
                  config.rolls[0].data.ancientConnection = saveBonus;
                }
              }
              if (message?.data) {
                message.data.flavor = `${message.data.flavor || "Saving Throw"} [Ancient Connection +${saveBonus}]`;
                foundry.utils.setProperty(message.data, "flags.altarion-aitusa.ancientConnectionBonus", {
                  bonus: saveBonus,
                  partnerName: partner.name,
                  distanceFt: distFt
                });
              }
            }
          }
        }
      }
    });

    // 4. Post-Roll Saving Throw: Handled transactionally per ChatMessage via `CoriaRollLedger` inside `createChatMessage`
    //    so that every Saving Throw roll message carries its own isolated `rollLedger` (allowing 3+ consecutive
    //    saving throws to be rolled and any individual one to be modified later via Portent/Silvery Barbs/Lucky/Paths of Destiny).

    // 5. Pre-Roll Damage:
    //    - Cancel automatic roll dialog for fixed-value / aura spells (Aid, Arcane Armor, Shadow Armor, Armor of Agathys, Abjuration Bulwark, Spirit Shroud, Spirit Guardians)
    //    - Aitusa Cantrip damage bonus (+Altarion's INT modifier via Draconic Focus at level 7+)
    //    - Altarion Ancestral Form damage bonus (+Altarion's INT modifier on Ancestral Weapon when >50% HP)
    //    - Veiled Step invisibility removal on damage roll
    Hooks.on("dnd5e.preRollDamageV2", (config, dialog, message) => {
      const activity = config?.subject;
      const item = activity?.item;
      const actor = activity?.actor || item?.actor;
      if (!item || !actor) return;

      const spellNameLower = item.name?.trim().toLowerCase().replace(/’/g, "'") || "";
      if (
        item.type === "spell" &&
        (spellNameLower === "aid" ||
          spellNameLower === "arcane armor" ||
          spellNameLower === "shadow armor" ||
          spellNameLower === "armor of agathys" ||
          spellNameLower === "abjuration bulwark" ||
          spellNameLower === "spirit shroud" ||
          spellNameLower === "spirit guardians" ||
          spellNameLower === "altarion's echoing ward" ||
          spellNameLower === "shadow rebuke" ||
          this.isHexSpell(item) ||
          Boolean(item.flags?.["altarion-aitusa"]?.isArcaneArmorSpell) ||
          Boolean(item.flags?.["altarion-aitusa"]?.isShadowArmorSpell) ||
          Boolean(item.flags?.["altarion-aitusa"]?.isArmorOfAgathysSpell) ||
          Boolean(item.flags?.["altarion-aitusa"]?.isAbjurationBulwarkSpell))
      ) {
        return false;
      }

      // A. Aitusa Cantrip Bonus from Draconic Focus (Level 7+)
      if (this.isAitusa(actor) && item.type === "spell" && Number(item.system?.level ?? -1) === 0) {
        const altarion = this.getAltarionActor();
        const riderLvl = this.getRiderLevel(altarion);
        const hasDraconicFocus =
          riderLvl >= 7 || altarion?.items?.some(i => i.name?.toLowerCase() === "draconic focus");

        if (hasDraconicFocus && altarion) {
          const altarionIntMod = Math.max(0, Number(altarion.system?.abilities?.int?.mod ?? 0));
          if (altarionIntMod > 0 && config.rolls?.[0]) {
            config.rolls[0].parts = config.rolls[0].parts || [];
            config.rolls[0].data = config.rolls[0].data || {};
            if (!config.rolls[0].parts.includes("@draconicFocus")) {
              config.rolls[0].parts.push("@draconicFocus");
              config.rolls[0].data.draconicFocus = altarionIntMod;
            }
            if (message?.data) {
              message.data.flavor = `${message.data.flavor || item.name} [Draconic Focus +${altarionIntMod}]`;
            }
          }
        }
      }

      // B. Altarion Ancestral Form Bonus (+INT mod on Ancestral Weapon attacks while >50% HP)
      const isAncestralWeapon =
        item.flags?.["altarion-aitusa"]?.isAncestralWeapon || item.name?.toLowerCase() === "ancestral weapon";
      if (this.isAltarion(actor) && isAncestralWeapon && this.hasStatus(actor, "ancestral-form")) {
        const curHp = Number(actor.system?.attributes?.hp?.value ?? 0);
        const maxHp = Number(
          actor.system?.attributes?.hp?.effectiveMax || actor.system?.attributes?.hp?.max || 1
        );
        if (curHp > maxHp / 2) {
          const intMod = Math.max(1, Number(actor.system?.abilities?.int?.mod ?? 3));
          if (config.rolls?.[0]) {
            config.rolls[0].parts = config.rolls[0].parts || [];
            config.rolls[0].data = config.rolls[0].data || {};
            if (!config.rolls[0].parts.includes("@ancestralForm")) {
              config.rolls[0].parts.push("@ancestralForm");
              config.rolls[0].data.ancestralForm = intMod;
            }
            if (message?.data) {
              message.data.flavor = `${message.data.flavor || item.name} [Ancestral Form +${intMod}]`;
              foundry.utils.setProperty(message.data, "flags.altarion-aitusa.ancestralFormBonus", intMod);
            }
          }
        }
      }

      // C. Shadow Blast (Kyrion): Apply Agonizing Blast (+CHA Modifier to necrotic beam damage)
      const isShadowBlast =
        Boolean(item.flags?.["altarion-aitusa"]?.isShadowBlastSpell) ||
        item.name?.trim().toLowerCase() === "shadow blast";
      if (isShadowBlast && config.rolls?.[0]) {
        const hasAgonizingBlast = Boolean(
          actor.items?.some(i => i.type === "feat" && i.name?.trim().toLowerCase().includes("agonizing blast"))
        );
        if (hasAgonizingBlast) {
          const chaMod = Number(actor.system?.abilities?.cha?.mod ?? 0);
          if (chaMod !== 0) {
            config.rolls[0].parts = config.rolls[0].parts || [];
            config.rolls[0].data = config.rolls[0].data || {};
            const alreadyAdded = config.rolls[0].parts.some(p =>
              ["@agonizingBlast", "@abilities.cha.mod", "@mod"].includes(String(p).trim())
            );
            if (!alreadyAdded) {
              config.rolls[0].parts.push("@agonizingBlast");
              config.rolls[0].data.agonizingBlast = chaMod;
              if (message?.data) {
                message.data.flavor = `${message.data.flavor || item.name} [Agonizing Blast ${chaMod >= 0 ? `+${chaMod}` : chaMod}]`;
              }
            }
          }
        }
      }

      // D. Arcane Armor, Shadow Armor & Armor of Agathys exact upcast Temporary HP formula (5 * Spell Slot Level)
      const isArcaneArmor =
        Boolean(item.flags?.["altarion-aitusa"]?.isArcaneArmorSpell) ||
        item.name?.trim().toLowerCase() === "arcane armor";
      const isShadowArmor =
        Boolean(item.flags?.["altarion-aitusa"]?.isShadowArmorSpell) ||
        item.name?.trim().toLowerCase() === "shadow armor";
      const isArmorOfAgathys =
        Boolean(item.flags?.["altarion-aitusa"]?.isArmorOfAgathysSpell) ||
        item.name?.trim().toLowerCase() === "armor of agathys";
      if ((isArcaneArmor || isShadowArmor || isArmorOfAgathys) && config.rolls?.[0]) {
        let slotLevel = null;
        if (config.scaling !== undefined && config.scaling !== null && config.scaling !== false) {
          slotLevel = 1 + Number(config.scaling || 0);
        } else if (
          this._lastSpellCastContext &&
          this._lastSpellCastContext.itemId === item.id &&
          Date.now() - (this._lastSpellCastContext.timestamp || 0) < 120000
        ) {
          slotLevel = Number(this._lastSpellCastContext.slotLevel || 1);
        } else {
          const activeEff = this.getRetaliatoryArmorEffect(actor);
          slotLevel = Number(
            activeEff?.flags?.["altarion-aitusa"]?.slotLevel ||
              this.getEffectiveSpellSlotLevel(actor, item, null, null, activity) ||
              1
          );
        }
        const exactAmount = 5 * Math.max(1, Number(slotLevel || 1));
        config.rolls[0].parts = [String(exactAmount)];
        config.rolls[0].options ??= {};
        config.rolls[0].options.type = "temphp";
      }

      // E. Remove Veiled Step invisibility if Altarion makes a damage roll
      if (this.isAltarion(actor) && this.hasStatus(actor, "invisible")) {
        const eff = actor.effects.find(e => e.flags?.["altarion-aitusa"]?.isVeiledStepInvisibility);
        if (eff && actor.isOwner) setTimeout(() => { if (actor.effects?.has?.(eff.id)) eff.delete(); }, 250);
      }

      // E2. Kyrion Hexblade's Curse: Auto-enable +PB bonus damage on fast-forward & dialog damage rolls (including Kyrion's summoned shadows)
      const dmgSummonOwner = this.resolveSummonOwnerActor(actor);
      const curseCaster = this.isKyrion(actor)
        ? actor
        : dmgSummonOwner && this.isKyrion(dmgSummonOwner)
          ? dmgSummonOwner
          : null;
      if (curseCaster && config.rolls?.[0]) {
        const primaryRoll = config.rolls[0];
        const hasCursedTarget = Array.from(game.user?.targets || []).some(
          t => t?.actor && this.hasHexbladesCurseOnTarget(t.actor, curseCaster)
        );
        const alreadyHasInheritedCurse = config.rolls.some(r => r?.options?.coriaInheritedHexCurse);
        if (
          hasCursedTarget &&
          !alreadyHasInheritedCurse &&
          !primaryRoll.options?.kyrionHexbladesCurse &&
          !primaryRoll.options?.kyrionHexbladesCurseManuallyUnchecked
        ) {
          const prof = Math.max(2, Number(curseCaster.system?.attributes?.prof ?? 2));
          primaryRoll.parts = Array.isArray(primaryRoll.parts)
            ? primaryRoll.parts.filter(p => p !== "@kyrionHexCurse")
            : [];
          primaryRoll.parts.push("@kyrionHexCurse");
          primaryRoll.data = primaryRoll.data || {};
          primaryRoll.data.kyrionHexCurse = prof;
          primaryRoll.options = primaryRoll.options || {};
          primaryRoll.options.kyrionHexbladesCurse = true;
        }
      }

      // E3. Warlock Spell Hex: Automatically append +1d6 Necrotic whenever caster (or their summon) deals damage to a Hexed target
      if (Array.isArray(config.rolls) && config.rolls.length > 0 && !this.isHexSpell(item)) {
        const healingTypes = new Set(Object.keys(CONFIG.DND5E?.healingTypes || { healing: true, temphp: true }));
        const isPureHealing = config.rolls.every(r => {
          const t = r?.options?.type || r?.options?.types?.[0];
          return t && healingTypes.has(t);
        });
        if (!isPureHealing && !config._coriaHexManuallyUnchecked) {
          const ownHex = this.getTargetedHexActorsForCaster(actor);
          const ownerHex = ownHex.length === 0 && dmgSummonOwner ? this.getTargetedHexActorsForCaster(dmgSummonOwner) : [];
          const hexCaster = ownHex.length > 0 ? actor : ownerHex.length > 0 ? dmgSummonOwner : actor;
          const hexTargets = ownHex.length > 0 ? ownHex : ownerHex;
          const alreadyHasHex = config.rolls.some(r => r?.options?.coriaHexDamage);
          if (hexTargets.length > 0 && !alreadyHasHex) {
            config.rolls.push({
              parts: ["1d6"],
              data: {},
              situational: false,
              options: {
                type: "necrotic",
                types: ["necrotic"],
                coriaHexDamage: true,
                coriaHexCasterId: hexCaster.id,
                coriaHexTargetNames: hexTargets.map(t => t.name).join(", ")
              }
            });
          }
        }
      }

      // F. Spirit Shroud: +Xd8 (Radiant / Necrotic / Cold) on any attack damage roll against a creature within 10 ft (including summons!)
      const findSpiritShroud = a =>
        a?.effects?.find(
          e =>
            !e.disabled &&
            (e.flags?.["altarion-aitusa"]?.isSpiritShroudEffect ||
              e.statuses?.has?.("spirit-shroud") ||
              e.flags?.["altarion-aitusa"]?.statusId === "spirit-shroud")
        );
      const spiritShroudEff = findSpiritShroud(actor) || (dmgSummonOwner ? findSpiritShroud(dmgSummonOwner) : null);
      if (spiritShroudEff && config.rolls?.[0]) {
        const isAttackActivity =
          activity?.type === "attack" ||
          Boolean(activity?.attack) ||
          ["mwak", "rwak", "msak", "rsak"].includes(String(item.system?.actionType || "").toLowerCase());
        const itemNameNow = item.name?.trim().toLowerCase() || "";
        if (isAttackActivity && itemNameNow !== "spirit shroud") {
          const attackerTok = this.getActorCanvasToken(actor);
          const ownerTok = dmgSummonOwner ? this.getActorCanvasToken(dmgSummonOwner) : null;
          const originTokens = [attackerTok, ownerTok].filter(Boolean);
          const targetTokens = Array.from(game.user?.targets || []);
          let within10Ft = false;
          if (originTokens.length > 0 && targetTokens.length > 0) {
            within10Ft = targetTokens.some(t =>
              originTokens.some(ot => {
                const d = this.getTokenDistanceFt(ot, t);
                return d !== null && d <= 10;
              })
            );
          } else if (originTokens.length > 0 && canvas?.tokens?.placeables) {
            within10Ft = canvas.tokens.placeables.some(t => {
              if (originTokens.some(ot => ot.id === t.id)) return false;
              return originTokens.some(ot => {
                const d = this.getTokenDistanceFt(ot, t);
                return d !== null && d <= 10;
              });
            });
          }

          if (within10Ft) {
            const shroudFlags = spiritShroudEff.flags?.["altarion-aitusa"] || {};
            const bonusDice = Math.max(1, Number(shroudFlags.bonusDice || 1));
            const dmgType = String(shroudFlags.damageType || "radiant").toLowerCase();
            const dmgTypeLabel = shroudFlags.damageTypeLabel || "Radiant";
            const shroudPart = `${bonusDice}d8[${dmgType}]`;
            config.rolls[0].parts = config.rolls[0].parts || [];
            if (!config.rolls[0].parts.includes(shroudPart)) {
              config.rolls[0].parts.push(shroudPart);
              if (message?.data) {
                message.data.flavor = `${message.data.flavor || item.name} [Spirit Shroud +${bonusDice}d8 ${dmgTypeLabel}]`;
              }
            }
          }
        }
      }

      // F2. Generic caster attack-damage bonuses inherited by summoned creatures rolling natively from their sheet
      if (dmgSummonOwner && config.rolls?.[0]) {
        const actType = String(activity?.actionType || item.system?.actionType || "").toLowerCase();
        const isAttackActivity =
          activity?.type === "attack" ||
          Boolean(activity?.attack) ||
          ["mwak", "rwak", "msak", "rsak"].includes(actType);
        if (isAttackActivity) {
          const isRanged = actType === "rwak" || actType === "rsak" || activity?.attack?.type?.value === "ranged";
          const isSpell = actType === "msak" || actType === "rsak" || activity?.attack?.type?.classification === "spell";
          const primaryType = config.rolls[0]?.options?.type || config.rolls[0]?.options?.types?.[0] || "";
          const inherited = this.collectInheritedCasterDamageBonuses({
            caster: dmgSummonOwner,
            summonActor: actor,
            isMelee: !isRanged,
            isSpell,
            primaryDamageType: primaryType
          });
          for (const bp of inherited.bonusParts) {
            if (!bp.options?.coriaInheritedGeneric) continue;
            const effId = bp.options.coriaInheritedEffectId;
            if (config.rolls.some(r => r?.options?.coriaInheritedEffectId === effId)) continue;
            config.rolls.push({
              parts: [bp.formula],
              data: {},
              situational: false,
              options: {
                type: bp.type,
                types: [bp.type],
                ...bp.options
              }
            });
          }
        }
      }

      // G. Absorb Elements: +Xd6 (Acid / Cold / Fire / Lightning / Thunder) on the next attack damage roll, then end status effect
      const absorbEff = actor.effects?.find(
        e =>
          !e.disabled &&
          (e.flags?.["altarion-aitusa"]?.isAbsorbElementsEffect ||
            e.statuses?.has?.("absorb-elements") ||
            e.flags?.["altarion-aitusa"]?.statusId === "absorb-elements")
      );
      if (absorbEff && config.rolls?.[0]) {
        const isAttackActivity =
          activity?.type === "attack" ||
          Boolean(activity?.attack) ||
          ["mwak", "rwak", "msak", "rsak"].includes(String(item.system?.actionType || "").toLowerCase());
        const itemNameNow = item.name?.trim().toLowerCase() || "";
        if (isAttackActivity && itemNameNow !== "absorb elements") {
          const absFlags = absorbEff.flags?.["altarion-aitusa"] || {};
          const slotLevel = Math.max(1, Number(absFlags.slotLevel || 1));
          const elemType = String(absFlags.elementType || "fire").toLowerCase();
          const elemLabel = absFlags.elementLabel || "Fire";
          const absPart = `${slotLevel}d6[${elemType}]`;
          config.rolls[0].parts = config.rolls[0].parts || [];
          if (!config.rolls[0].parts.includes(absPart)) {
            config.rolls[0].parts.push(absPart);
            config.rolls[0].options ??= {};
            config.rolls[0].options.coriaConsumeAbsorbElements = true;
            config.rolls[0].options.coriaAbsorbElementsActorId = actor.id;
            config.rolls[0].options.coriaAbsorbElementsLabel = `+${slotLevel}d6 ${elemLabel}`;
            if (message?.data) {
              message.data.flavor = `${message.data.flavor || item.name} [Absorb Elements +${slotLevel}d6 ${elemLabel}]`;
            }
          }
        }
      }
    });

    // 6. Post-Roll Damage / Healing: Automatically apply Temporary HP (or Linked Casting Healing) & end Absorb Elements
    //    Note: Ancestral Shielding does NOT auto-apply Temp HP here (since Temp HP is only gained if hit before end of next turn).
    const consumeAbsorbElementsOnDamageRoll = async (rolls, subject) => {
      try {
        if (!Array.isArray(rolls) || !rolls.length) return;
        const absRoll = rolls.find(r => r?.options?.coriaConsumeAbsorbElements);
        const actor =
          (absRoll?.options?.coriaAbsorbElementsActorId &&
            game.actors?.get(absRoll.options.coriaAbsorbElementsActorId)) ||
          subject?.actor ||
          subject?.item?.actor ||
          null;
        if (!actor || !actor.isOwner) return;
        const hasAbsorb = this.hasStatus(actor, "absorb-elements");
        if (absRoll && hasAbsorb) {
          await this.removeStatusEffect(actor, "absorb-elements");
          ui.notifications.info(
            `[Absorb Elements] Unleashed ${absRoll.options?.coriaAbsorbElementsLabel || "elemental bonus damage"} on ${actor.name}'s attack — Absorb Elements has ended!`
          );
        }
      } catch (_e) {
        // ignore
      }
    };

    Hooks.on("dnd5e.rollDamageV2", async (rolls, data) => {
      await consumeAbsorbElementsOnDamageRoll(rolls, data?.subject);
    });

    Hooks.on("dnd5e.rollDamage", async (rolls, { subject } = {}) => {
      try {
        await consumeAbsorbElementsOnDamageRoll(rolls, subject);
        const activity = subject;
        const item = activity?.item;
        const actor = activity?.actor || item?.actor;
        if (!item || !actor || !actor.isOwner || !rolls?.length) return;

        const itemNameLower = item.name?.trim().toLowerCase().replace(/’/g, "'");
        const total = rolls.reduce((sum, r) => sum + Number(r.total || 0), 0);
        if (total <= 0) return;

        const isLinkedCast = this.isRollFromLinkedCasting(item);
        const healingTypes = activity?.healing?.types;
        const isTempHpActivity =
          Boolean(healingTypes?.has?.("temphp")) ||
          (Array.isArray(healingTypes) && healingTypes.includes("temphp")) ||
          rolls.some(r => r.options?.type === "temphp");
        const isRegularHealActivity = activity?.type === "heal" && !isTempHpActivity;

        const shouldAutoApplyTempHp =
          itemNameLower === "altarion's echoing ward" ||
          itemNameLower === "arcane armor" ||
          itemNameLower === "shadow armor" ||
          itemNameLower === "armor of agathys" ||
          Boolean(item.flags?.["altarion-aitusa"]?.isArcaneArmorSpell) ||
          Boolean(item.flags?.["altarion-aitusa"]?.isShadowArmorSpell) ||
          Boolean(item.flags?.["altarion-aitusa"]?.isArmorOfAgathysSpell) ||
          itemNameLower === "ancestral ward" ||
          itemNameLower.includes("abjurer's echo") ||
          (isLinkedCast && (isTempHpActivity || itemNameLower === "false life" || itemNameLower === "armor of agathys"));

        if (shouldAutoApplyTempHp) {
          const activeArmorEff = this.getRetaliatoryArmorEffect(actor);
          const armorLinked = Boolean(activeArmorEff?.flags?.["altarion-aitusa"]?.isLinkedCast);
          let recipients = [];
          if (itemNameLower === "ancestral ward" || itemNameLower.includes("abjurer's echo")) {
            recipients = [actor];
          } else if (isLinkedCast || armorLinked) {
            const altarion = this.getAltarionActor() || actor;
            const aitusa = this.getAitusaActor();
            const { recipientActors } = this.selectAltarionAndAitusaTargets(altarion, aitusa);
            recipients = recipientActors;
          } else if (
            itemNameLower === "arcane armor" ||
            itemNameLower === "shadow armor" ||
            itemNameLower === "armor of agathys" ||
            item.flags?.["altarion-aitusa"]?.isArcaneArmorSpell ||
            item.flags?.["altarion-aitusa"]?.isShadowArmorSpell ||
            item.flags?.["altarion-aitusa"]?.isArmorOfAgathysSpell
          ) {
            recipients = [actor];
          } else {
            const targets = Array.from(game.user?.targets || [])
              .map(t => t.actor)
              .filter(Boolean);
            recipients = targets.length > 0 ? targets : [actor];
          }

          for (const targetActor of recipients) {
            const armEff = this.getRetaliatoryArmorEffect(targetActor);
            if (armEff?.flags?.["altarion-aitusa"]?.awaitingInitialTempHpRoll && targetActor.isOwner) {
              try {
                await armEff.update({ "flags.altarion-aitusa.awaitingInitialTempHpRoll": false });
              } catch (_e) {
                // ignore
              }
            }
            await this.relayApplyTempHp(targetActor, total);
          }
          ui.notifications.info(
            `[${item.name}] Automatically applied ${total} Temporary Hit Points to ${recipients.map(r => r.name).join(", ")}!`
          );
        } else if (isLinkedCast && isRegularHealActivity) {
          const altarion = this.getAltarionActor() || actor;
          const aitusa = this.getAitusaActor();
          const { recipientActors } = this.selectAltarionAndAitusaTargets(altarion, aitusa);
          for (const targetActor of recipientActors) {
            const curHp = Number(targetActor.system?.attributes?.hp?.value ?? 0);
            const maxHp = Number(
              targetActor.system?.attributes?.hp?.effectiveMax || targetActor.system?.attributes?.hp?.max || 1
            );
            await this.relayRestoreActorVitals(targetActor, {
              "system.attributes.hp.value": Math.min(maxHp, curHp + total)
            });
          }
          ui.notifications.info(
            `[${item.name} — Linked Casting] Restored ${total} Hit Points to ${recipientActors.map(r => r.name).join(" and ")}!`
          );
        }
      } catch (err) {
        console.warn("[Altarion & Aitusa] Error auto-applying Temporary HP / Linked Healing:", err);
      }
    });
  }

  /* -------------------------------------------- */
  /*  Ancestral Tether & Turn Expiration Hooks    */
  /* -------------------------------------------- */

  static registerActorAndCombatHooks() {
    // Automatically tag any newly created/imported "Longstrider" spell on any non-backup sheet as a Ritual
    Hooks.on("createItem", async (item, _options, userId) => {
      try {
        if (game.user?.id !== userId) return;
        if (!item || item.type !== "spell") return;
        const parentActor = item.parent;
        if (parentActor?.documentName === "Actor" && isIgnoredBackupActor(parentActor)) return;
        if (item.name?.trim().toLowerCase() === "longstrider") {
          await this.ensureLongstriderSpellIsRitual(item);
        }
      } catch (_e) {
        // ignore
      }
    });

    // Mirror any ActiveEffect applied from a Linked Casting spell onto both Altarion and Aitusa
    Hooks.on("createActiveEffect", async (effect, options, userId) => {
      try {
        if (options?.altarionLinkedMirror) return;
        if (game.user?.id !== userId) return;
        const parentActor = effect?.parent;
        if (!parentActor || parentActor.documentName !== "Actor") return;
        if (!this.isAltarion(parentActor) && !this.isAitusa(parentActor)) return;

        // Never mirror effects already managed by AltarionAutomationManager or Concentration markers
        if (effect.flags?.["altarion-aitusa"]?.statusId) return;
        const effNameLower = effect.name?.trim().toLowerCase().replace(/’/g, "'") || "";
        if (effNameLower.startsWith("concentrating") || effect.statuses?.has?.("concentrating")) return;

        const linked = this._activeLinkedCast;
        if (!linked || Date.now() - (linked.timestamp || 0) > 120000) return;

        if (
          [
            "arcane armor",
            "shadow armor",
            "armor of agathys",
            "abjuration bulwark",
            "aid",
            "spirit shroud",
            "spirit guardians",
            "warding bond",
            "altarion's echoing ward",
            "false life",
            "shield",
            "silvery barbs"
          ].includes(linked.itemNameLower)
        ) {
          return;
        }

        const originMatches = Boolean(linked.itemId && effect.origin?.includes(linked.itemId));
        const nameMatches = Boolean(linked.itemNameLower && effNameLower.includes(linked.itemNameLower));
        if (!originMatches && !nameMatches) return;

        const partner = this.isAltarion(parentActor) ? this.getAitusaActor() : this.getAltarionActor();
        if (!partner || !partner.isOwner) return;

        const alreadyOnPartner = partner.effects.some(
          e => !e.disabled && (e.name === effect.name || (effect.origin && e.origin === effect.origin))
        );
        if (!alreadyOnPartner) {
          const effData = effect.toObject();
          delete effData._id;
          await partner.createEmbeddedDocuments("ActiveEffect", [effData], {
            altarionLinkedMirror: true
          });
        }
      } catch (err) {
        console.warn("[Altarion & Aitusa] Could not mirror Linked Casting ActiveEffect:", err);
      }
    });

    // Intercept incoming damage via `actor.applyDamage(...)` for Altarion's Arcane Ward BEFORE clamping to 0 HP
    Hooks.on("dnd5e.preApplyDamage", (actor, amount, updates, options) => {
      try {
        if (!actor || !this.isAltarion(actor)) return;
        if (options?.altarionBypassWard || options?.altarionTetherTransfer) return;

        const totalDamage = Number(amount ?? 0);
        if (!Number.isFinite(totalDamage) || totalDamage <= 0) return;

        const wardState = this.getArcaneWardState(actor);
        if (!wardState.eligible || !wardState.active || wardState.current <= 0) return;

        const absorbed = Math.min(wardState.current, totalDamage);
        const newWardHp = Math.max(0, wardState.current - absorbed);
        const remainingDamage = Math.max(0, totalDamage - absorbed);

        const curTemp = Number(actor.system?.attributes?.hp?.temp ?? 0);
        const curHp = Number(actor.system?.attributes?.hp?.value ?? 0);
        const maxHp = Number(
          actor.system?.attributes?.hp?.effectiveMax || actor.system?.attributes?.hp?.max || Math.max(1, curHp)
        );

        const tempLost = Math.min(curTemp, remainingDamage);
        const newTemp = Math.max(0, curTemp - tempLost);
        const hpLost = Math.max(0, remainingDamage - tempLost);
        const newHp = Math.clamp(curHp - hpLost, 0, maxHp);

        updates["system.resources.tertiary.value"] = newWardHp;
        updates["system.attributes.hp.temp"] = newTemp;
        updates["system.attributes.hp.value"] = newHp;

        this._pendingWardAbsorption.set(actor.id, {
          absorbed,
          prevWardHp: wardState.current,
          newWardHp,
          maxWardHp: wardState.max,
          remainingDamage,
          totalIncoming: totalDamage,
          tempLost,
          hpLost: curHp - newHp,
          timestamp: Date.now()
        });
      } catch (err) {
        console.warn("[Altarion & Aitusa] Error intercepting Arcane Ward damage in preApplyDamage:", err);
      }
    });

    // Record pre-update HP & intercept manual Sheet/Token HP damage edits for Altarion's Arcane Ward
    Hooks.on("preUpdateActor", (actor, changed, options) => {
      if (!actor) return;

      // 1. If user manually edited Altarion's `resources.tertiary.value` on Token Bar 2 or Sheet, clamp & awaken Arcane Ward
      if (
        this.isAltarion(actor) &&
        !options?.altarionBypassWard &&
        foundry.utils.hasProperty(changed, "system.resources.tertiary.value") &&
        !this._pendingWardAbsorption.has(actor.id) &&
        this.hasArcaneWardFeature(actor)
      ) {
        const maxWardHp = this.getArcaneWardMaxHp(actor);
        const rawVal = Number(foundry.utils.getProperty(changed, "system.resources.tertiary.value") ?? 0);
        const clampedVal = Math.clamp(Number.isFinite(rawVal) ? rawVal : 0, 0, maxWardHp);
        foundry.utils.setProperty(changed, "system.resources.tertiary.value", clampedVal);
        if (clampedVal > 0 && !actor.getFlag("altarion-aitusa", "arcaneWardActive")) {
          foundry.utils.setProperty(changed, "flags.altarion-aitusa.arcaneWardActive", true);
        }
      }

      // 3. Arcane Ward Damage Interception (consume pending `preApplyDamage` result OR intercept manual HP/TempHP edits)
      if (this.isAltarion(actor) && changed?.system?.attributes?.hp) {
        const pending = this._pendingWardAbsorption.get(actor.id);
        if (pending && Date.now() - (pending.timestamp || 0) < 3000) {
          options.altarionWardAbsorbed = pending;
          this._pendingWardAbsorption.delete(actor.id);
        } else {
          if (pending) this._pendingWardAbsorption.delete(actor.id);

          const shouldInterceptManual =
            !options?.altarionBypassWard &&
            !options?.altarionTetherTransfer &&
            !options?.isRest &&
            !options?.isAdvancement &&
            !foundry.utils.hasProperty(changed, "system.resources.tertiary.value");

          if (shouldInterceptManual) {
            const wardState = this.getArcaneWardState(actor);
            if (wardState.eligible && wardState.active && wardState.current > 0) {
              const curTemp = Number(actor.system?.attributes?.hp?.temp ?? 0);
              const curHp = Number(actor.system?.attributes?.hp?.value ?? 0);
              const hasNewTemp = "temp" in changed.system.attributes.hp;
              const hasNewHp = "value" in changed.system.attributes.hp;
              const newTemp = hasNewTemp ? Number(changed.system.attributes.hp.temp ?? 0) : curTemp;
              const newHp = hasNewHp ? Number(changed.system.attributes.hp.value ?? curHp) : curHp;

              // Only intercept damage (never healing or temp HP increases)
              if (newHp <= curHp && newTemp <= curTemp) {
                const tempLost = Math.max(0, curTemp - newTemp);
                const hpLost = Math.max(0, curHp - newHp);
                const totalLost = tempLost + hpLost;

                if (totalLost > 0) {
                  const absorbed = Math.min(wardState.current, totalLost);
                  const newWardHp = Math.max(0, wardState.current - absorbed);
                  const remainingDamage = Math.max(0, totalLost - absorbed);

                  const afterTemp = Math.max(0, curTemp - remainingDamage);
                  const afterHpOverflow = Math.max(0, remainingDamage - curTemp);
                  const afterHp = Math.max(0, curHp - afterHpOverflow);

                  foundry.utils.setProperty(changed, "system.resources.tertiary.value", newWardHp);
                  foundry.utils.setProperty(changed, "system.attributes.hp.temp", afterTemp);
                  foundry.utils.setProperty(changed, "system.attributes.hp.value", afterHp);

                  options.altarionWardAbsorbed = {
                    absorbed,
                    prevWardHp: wardState.current,
                    newWardHp,
                    maxWardHp: wardState.max,
                    remainingDamage,
                    totalIncoming: totalLost,
                    tempLost: curTemp - afterTemp,
                    hpLost: curHp - afterHp
                  };
                }
              }
            }
          }
        }
      }

      // 4. Snapshot pre-update HP, Temp HP & Arcane Ward HP so `updateActor` knows exact layered damage taken
      if (changed?.system?.attributes?.hp || foundry.utils.hasProperty(changed, "system.resources.tertiary.value")) {
        this._preUpdateHp.set(actor.id, Number(actor.system?.attributes?.hp?.value ?? 0));
        this._preUpdateTempHp ??= new Map();
        this._preUpdateTempHp.set(actor.id, Number(actor.system?.attributes?.hp?.temp ?? 0));
        if (this.isAltarion(actor)) {
          this._preUpdateWardHp ??= new Map();
          this._preUpdateWardHp.set(actor.id, Number(actor.system?.resources?.tertiary?.value ?? 0));
        }
      }
    });

    Hooks.on("updateActor", async (actor, changed, options, userId) => {
      if (!actor || !actor.isOwner) return;
      if (game.user?.id !== userId) return;

      // Bidirectional Spell Slot Synchronization between Altarion and Aitusa
      // (Every slot spent or recovered on Altarion immediately mirrors to Aitusa, and vice-versa!)
      if (changed?.system?.spells && !options?.altarionSlotSync) {
        if (this.isAltarion(actor)) {
          const aitusa = this.getAitusaActor();
          if (aitusa) await this.syncAltarionAitusaSpellSlots(actor, aitusa);
        } else if (this.isAitusa(actor)) {
          const altarion = this.getAltarionActor();
          if (altarion) await this.syncAltarionAitusaSpellSlots(actor, altarion);
        }
      }

      // Sync Aitusa's "Dragon Attacks" max if her STR changed
      if (this.isAitusa(actor) && changed?.system?.abilities?.str) {
        const strMod = Math.max(1, Number(actor.system?.abilities?.str?.mod ?? 2));
        if (actor.system?.resources?.primary?.max !== strMod) {
          await actor.update({ "system.resources.primary.max": strMod });
        }
      }

      // Sync Altarion's "Linked Casting" max if Aitusa's INT changed
      if (this.isAitusa(actor) && changed?.system?.abilities?.int) {
        const altarion = this.getAltarionActor();
        const intMod = Math.max(1, Number(actor.system?.abilities?.int?.mod ?? 3));
        if (altarion?.isOwner && altarion.system?.resources?.secondary?.max !== intMod) {
          await altarion.update({ "system.resources.secondary.max": intMod });
        }
      }

      // Sync Altarion's "Arcane Ward" max if Altarion's INT changed
      if (this.isAltarion(actor) && changed?.system?.abilities?.int && this.hasArcaneWardFeature(actor)) {
        const maxWardHp = this.getArcaneWardMaxHp(actor);
        const curWardHp = Math.clamp(Number(actor.system?.resources?.tertiary?.value ?? 0), 0, maxWardHp);
        if (
          actor.system?.resources?.tertiary?.max !== maxWardHp ||
          actor.system?.resources?.tertiary?.value !== curWardHp
        ) {
          await actor.update(
            {
              "system.resources.tertiary.label": "Arcane Ward",
              "system.resources.tertiary.max": maxWardHp,
              "system.resources.tertiary.value": curWardHp
            },
            { altarionBypassWard: true }
          );
        }
      }

      // 1. Post Arcane Ward Damage Absorption card if Arcane Ward absorbed incoming damage
      if (this.isAltarion(actor) && options?.altarionWardAbsorbed) {
        await this.postArcaneWardAbsorptionChatCard(actor, options.altarionWardAbsorbed);
      }

      // 1b. Record exact damage layer breakdown (Arcane Ward / Temp HP / HP) in CoriaRollLedger
      //     for every non-internal damage event so Roll Ledger & Undo buttons always know whether
      //     Arcane Ward or Temporary HP absorbed (or got reduced to 0 by) this specific hit!
      if (
        !options?.coriaDamageReactionInternal &&
        !options?.coriaLayeredUndo &&
        !options?.isRest &&
        !options?.isAdvancement &&
        (options?.altarionWardAbsorbed ||
          changed?.system?.attributes?.hp ||
          foundry.utils.hasProperty(changed, "system.resources.tertiary.value"))
      ) {
        try {
          const RL = globalThis.CoriaRollLedger;
          if (RL?.recordActorDamageTakenFromRecentRoll) {
            const wardAbsInfo = options?.altarionWardAbsorbed || null;
            const postHp = Number(actor.system?.attributes?.hp?.value ?? 0);
            const postTemp = Number(actor.system?.attributes?.hp?.temp ?? 0);
            const isAlt = this.isAltarion(actor);
            const wardStateNow = isAlt ? this.getArcaneWardState(actor) : null;
            const postWard = wardStateNow?.eligible ? Number(wardStateNow.current ?? 0) : 0;

            const preHp = Number(this._preUpdateHp.get(actor.id) ?? postHp);
            const preTemp = Number(this._preUpdateTempHp?.get(actor.id) ?? postTemp);
            const preWard = wardAbsInfo
              ? Number(wardAbsInfo.prevWardHp ?? postWard)
              : isAlt
                ? Number(this._preUpdateWardHp?.get(actor.id) ?? postWard)
                : 0;

            const wardLost = Math.max(0, preWard - postWard);
            const tempLost = Math.max(0, preTemp - postTemp);
            const hpLost = Math.max(0, preHp - postHp);
            const totalLost = wardLost + tempLost + hpLost;

            if (totalLost > 0) {
              RL.recordActorDamageTakenFromRecentRoll(actor, {
                preHp,
                preTemp,
                preWard,
                postHp,
                postTemp,
                postWard,
                wardMax: wardAbsInfo?.maxWardHp ?? wardStateNow?.max ?? 0,
                wardActive: Boolean(wardAbsInfo || wardStateNow?.active || preWard > 0),
                totalLost
              });
            }
          }
        } catch (_layerErr) {}
      }

      // 2. Remove Arcane Armor / Shadow Armor / Armor of Agathys status effect automatically if Temporary Hit Points reach 0
      //    (Ignore while `awaitingInitialTempHpRoll` is true before the user clicks "Roll" in chat)
      if (changed?.system?.attributes?.hp && "temp" in changed.system.attributes.hp) {
        const newTemp = Number(actor.system?.attributes?.hp?.temp ?? 0);
        if (newTemp <= 0) {
          const arcEff = this.getArcaneArmorEffect(actor);
          if (arcEff && !arcEff.flags?.["altarion-aitusa"]?.awaitingInitialTempHpRoll) {
            await this.removeStatusEffect(actor, "arcane-armor");
            ui.notifications.info(`[Arcane Armor] Ended on ${actor.name} (0 Temporary Hit Points).`);
          }
          const shdEff = this.getShadowArmorEffect(actor);
          if (shdEff && !shdEff.flags?.["altarion-aitusa"]?.awaitingInitialTempHpRoll) {
            await this.removeStatusEffect(actor, "shadow-armor");
            ui.notifications.info(`[Shadow Armor] Ended on ${actor.name} (0 Temporary Hit Points).`);
          }
          const agaEff = this.getArmorOfAgathysEffect(actor);
          if (agaEff && !agaEff.flags?.["altarion-aitusa"]?.awaitingInitialTempHpRoll) {
            await this.removeStatusEffect(actor, "armor-of-agathys");
            ui.notifications.info(`[Armor of Agathys] Ended on ${actor.name} (0 Temporary Hit Points).`);
          }
        }
      }

      // 3. Check HP / Temp HP reduction for Ancestral Tether & Warding Bond (with strict anti-recursion guards!)
      if (
        changed?.system?.attributes?.hp &&
        ("value" in changed.system.attributes.hp || "temp" in changed.system.attributes.hp) &&
        !options?.altarionTetherTransfer &&
        !options?.wardingBondTransfer &&
        !options?.isRest &&
        !options?.isAdvancement
      ) {
        const hasValChange = "value" in changed.system.attributes.hp;
        const hasTempChange = "temp" in changed.system.attributes.hp;

        const oldHp = hasValChange
          ? (this._preUpdateHp.get(actor.id) ?? Number(actor.system?.attributes?.hp?.value ?? 0))
          : Number(actor.system?.attributes?.hp?.value ?? 0);
        const newHp = hasValChange ? Number(changed.system.attributes.hp.value ?? oldHp) : oldHp;
        const hpDamageTaken = Math.max(0, oldHp - newHp);

        const oldTemp = hasTempChange
          ? (this._preUpdateTempHp?.get(actor.id) ?? Number(actor.system?.attributes?.hp?.temp ?? 0))
          : Number(actor.system?.attributes?.hp?.temp ?? 0);
        const newTemp = hasTempChange ? Number(changed.system.attributes.hp.temp ?? oldTemp) : oldTemp;
        const tempDamageTaken = Math.max(0, oldTemp - newTemp);

        const totalDamageTaken = hpDamageTaken + tempDamageTaken;

        // 3a. Ancestral Tether (Altarion <-> Aitusa)
        if (hpDamageTaken > 0) {
          // Case 1: Aitusa took damage while Ancestral Tether is active -> Reduce Altarion's HP by the same amount!
          if (this.isAitusa(actor) && this.hasStatus(actor, "ancestral-tether")) {
            const altarion = this.getAltarionActor();
            if (altarion?.isOwner && this.hasStatus(altarion, "ancestral-tether")) {
              const altOldHp = Number(altarion.system?.attributes?.hp?.value ?? 0);
              const altNewHp = Math.max(0, altOldHp - hpDamageTaken);
              await altarion.update(
                { "system.attributes.hp.value": altNewHp },
                { altarionTetherTransfer: true, wardingBondTransfer: true }
              );
              await this.postAncestralTetherDamageChatCard({
                altarion,
                aitusa: actor,
                damageTaken: hpDamageTaken,
                fromAitusaTransfer: true
              });
            }
          }
          // Case 2: Altarion took damage directly while Ancestral Tether is active -> Post reaction heal prompt!
          else if (this.isAltarion(actor) && this.hasStatus(actor, "ancestral-tether")) {
            const aitusa = this.getAitusaActor();
            if (aitusa) {
              await this.postAncestralTetherDamageChatCard({
                altarion: actor,
                aitusa,
                damageTaken: hpDamageTaken,
                fromAitusaTransfer: false
              });
            }
          }
        }

        // 3b. Warding Bond: When the warded target takes damage, the caster takes the same amount of damage!
        //     Strict anti-recursion: passes `{ wardingBondTransfer: true, altarionTetherTransfer: true }`
        //     so neither Warding Bond nor Ancestral Tether can ever bounce this damage back!
        if (totalDamageTaken > 0) {
          const wbEff = actor.effects?.find(
            e =>
              !e.disabled &&
              (e.flags?.["altarion-aitusa"]?.isWardingBondTargetEffect ||
                e.statuses?.has?.("warding-bond") ||
                e.flags?.["altarion-aitusa"]?.statusId === "warding-bond")
          );
          if (wbEff) {
            const casterId = wbEff.flags?.["altarion-aitusa"]?.casterActorId;
            const casterActor = casterId ? game.actors?.get(casterId) : null;
            if (casterActor && casterActor.id !== actor.id) {
              if (casterActor.isOwner) {
                const cTemp = Number(casterActor.system?.attributes?.hp?.temp ?? 0);
                const cHp = Number(casterActor.system?.attributes?.hp?.value ?? 0);
                const cTempLost = Math.min(cTemp, totalDamageTaken);
                const cHpLost = Math.max(0, totalDamageTaken - cTempLost);
                await casterActor.update(
                  {
                    "system.attributes.hp.temp": Math.max(0, cTemp - cTempLost),
                    "system.attributes.hp.value": Math.max(0, cHp - cHpLost)
                  },
                  { wardingBondTransfer: true, altarionTetherTransfer: true }
                );
                await this.postWardingBondDamageChatCard({
                  caster: casterActor,
                  target: actor,
                  damageTaken: totalDamageTaken
                });
              } else if (!game.user?.isGM && game.socket && game.users?.activeGM) {
                game.socket.emit("module.altarion-aitusa", {
                  type: "coriaRelayWardingBondTransfer",
                  params: {
                    casterUuid: casterActor.uuid,
                    casterActorId: casterActor.id,
                    targetUuid: actor.uuid,
                    targetActorId: actor.id,
                    damageTaken: totalDamageTaken
                  }
                });
              }
            }
          }
        }
      }
    });

    // Clean up Aid Max HP clamping, Warding Bond partner effects, and Spirit Guardians templates when an ActiveEffect is deleted
    Hooks.on("deleteActiveEffect", async (effect, options, userId) => {
      try {
        if (game.user?.id !== userId) return;
        const parentActor = effect?.parent;
        if (!parentActor || parentActor.documentName !== "Actor") return;

        const flags = effect.flags?.["altarion-aitusa"] || {};
        const statuses = effect.statuses || new Set();

        // 1. Aid Buff removed: Clamp current HP to restored effectiveMax if needed
        if (flags.isAidBuffEffect || statuses.has?.("aid-buff") || flags.statusId === "aid-buff") {
          setTimeout(async () => {
            try {
              if (!parentActor.isOwner) return;
              const curHp = Number(parentActor.system?.attributes?.hp?.value ?? 0);
              const maxHp = Number(
                parentActor.system?.attributes?.hp?.effectiveMax ||
                  parentActor.system?.attributes?.hp?.max ||
                  curHp
              );
              if (curHp > maxHp) {
                await parentActor.update(
                  { "system.attributes.hp.value": maxHp },
                  { altarionBypassWard: true, wardingBondTransfer: true, altarionTetherTransfer: true }
                );
              }
            } catch (_e) {
              // ignore
            }
          }, 100);
        }

        // 2. Warding Bond removed on either partner: Clean up the linked partner's effect
        if (!options?.wardingBondCleanup) {
          if (flags.isWardingBondTargetEffect || statuses.has?.("warding-bond") || flags.statusId === "warding-bond") {
            const casterActor = flags.casterActorId ? game.actors?.get(flags.casterActorId) : null;
            if (casterActor) {
              await this.removeStatusEffect(casterActor, "warding-bond-caster", {
                wardingBondCleanup: true,
                allowGmRelay: true
              });
            }
          } else if (
            flags.isWardingBondCasterEffect ||
            statuses.has?.("warding-bond-caster") ||
            flags.statusId === "warding-bond-caster"
          ) {
            const targetActor = flags.targetActorId ? game.actors?.get(flags.targetActorId) : null;
            if (targetActor) {
              await this.removeStatusEffect(targetActor, "warding-bond", {
                wardingBondCleanup: true,
                allowGmRelay: true
              });
            }
          }
        }

        const delNameLower = String(effect.name || "").trim().toLowerCase().replace(/’/g, "'");
        const isConcSpiritGuardians =
          delNameLower.startsWith("concentrating") && delNameLower.includes("spirit guardians");
        const isConcSpiritShroud =
          delNameLower.startsWith("concentrating") && delNameLower.includes("spirit shroud");
        const isSgCasterEffect =
          Boolean(flags.isSpiritGuardiansCaster) ||
          Boolean(statuses.has?.("spirit-guardians-caster")) ||
          flags.statusId === "spirit-guardians-caster";

        // 3. Spirit Guardians Caster (or Concentration on Spirit Guardians) removed:
        //    Clean up aura and Affected/Immune statuses EXACTLY ONCE (never racing across nested hooks!)
        if (!options?.skipSpiritGuardiansCleanup && (isSgCasterEffect || isConcSpiritGuardians)) {
          if (isConcSpiritGuardians && parentActor.isOwner) {
            await this.removeStatusEffect(parentActor, "spirit-guardians-caster", {
              skipSpiritGuardiansCleanup: true
            });
          }
          await this.cleanupSpiritGuardiansForCaster(parentActor.id, flags.templateId);
        }

        // 4. Concentration on Spirit Shroud removed: Clean up Spirit Shroud aura status safely
        if (isConcSpiritShroud && parentActor.isOwner) {
          await this.removeStatusEffect(parentActor, "spirit-shroud");
        }

        // 4a. Concentration on Paths of Destiny removed: Clean up Paths of Destiny status safely
        const isConcPathsOfDestiny =
          delNameLower.startsWith("concentrating") && delNameLower.includes("paths of destiny");
        if (isConcPathsOfDestiny && parentActor.isOwner) {
          await this.removeStatusEffect(parentActor, "paths-of-destiny");
        }

        // 4b. Concentration on Blur removed: Clean up Blur status effects cast by this caster
        const isConcBlur = delNameLower.startsWith("concentrating") && /\bblur\b/.test(delNameLower);
        if (isConcBlur) {
          await this.cleanupSpellStatusByCaster("blur", parentActor.id);
        }

        // 4c. Concentration on Heroism removed: Clean up Heroism status effects cast by this caster
        const isConcHeroism = delNameLower.startsWith("concentrating") && /\bheroism\b/.test(delNameLower);
        if (isConcHeroism) {
          await this.cleanupSpellStatusByCaster("heroism", parentActor.id);
        }

        // 4d. Concentration on Bless removed: Clean up Bless status effects cast by this caster
        const isConcBless = delNameLower.startsWith("concentrating") && /\bbless\b/.test(delNameLower);
        if (isConcBless) {
          await this.cleanupSpellStatusByCaster("bless", parentActor.id);
        }

        // 4e. Concentration on Hex removed: Clean up Hex status effects cast by this caster
        const isConcHex = delNameLower.startsWith("concentrating") && /\b(?:hex|bruxaria)\b/.test(delNameLower);
        if (isConcHex) {
          await this.cleanupSpellStatusByCaster("hex", parentActor.id);
        }

        // 5. Absorb Elements removed: Guarantee temporary elemental resistance is completely removed
        //    (clean any leaked element in `_source.system.traits.dr.value` if the actor didn't permanently have it before,
        //    and remove any duplicate Absorb Elements effects on the actor!)
        const isAbsorbElementsDel =
          Boolean(flags.isAbsorbElementsEffect) ||
          Boolean(statuses.has?.("absorb-elements")) ||
          flags.statusId === "absorb-elements" ||
          delNameLower.startsWith("absorb elements");
        if (isAbsorbElementsDel && parentActor.isOwner) {
          const elemKey = String(
            flags.elementType ||
              (effect.changes || []).find(c => c?.key === "system.traits.dr.value")?.value ||
              ""
          )
            .trim()
            .toLowerCase();
          const hadPermanentBefore = Boolean(flags.hadPermanentDrBefore);

          // Remove any duplicate residual Absorb Elements effects on the same actor
          const dupAbsorbIds = parentActor.effects
            .filter(
              e =>
                e.id !== effect.id &&
                (e.flags?.["altarion-aitusa"]?.isAbsorbElementsEffect ||
                  e.statuses?.has?.("absorb-elements") ||
                  e.flags?.["altarion-aitusa"]?.statusId === "absorb-elements" ||
                  String(e.name || "").trim().toLowerCase().startsWith("absorb elements"))
            )
            .map(e => e.id);
          if (dupAbsorbIds.length > 0) {
            await this.safeDeleteActorEffects(parentActor, dupAbsorbIds);
          }

          // Check whether `elemKey` leaked into `_source.system.traits.dr.value` and remove it unless innate/permanent
          if (elemKey && !hadPermanentBefore) {
            const innatePermanentDr = new Set();
            if (this.isAltarion(parentActor) || this.isAitusa(parentActor)) innatePermanentDr.add("force");
            if (this.isKyrion(parentActor)) {
              innatePermanentDr.add("fire");
              innatePermanentDr.add("poison");
            }
            if (this.isFlinn(parentActor)) {
              innatePermanentDr.add("necrotic");
              innatePermanentDr.add("radiant");
            }
            if (this.isParva(parentActor)) {
              innatePermanentDr.add("necrotic");
              innatePermanentDr.add("radiant");
              const wLvl =
                Number(
                  parentActor.items.find(i => i.type === "class" && i.name?.toLowerCase().includes("warlock"))?.system
                    ?.levels || 0
                );
              if (wLvl >= 6) innatePermanentDr.add("cold");
            }

            const srcDr = Array.from(parentActor._source?.system?.traits?.dr?.value || []);
            if (srcDr.includes(elemKey) && !innatePermanentDr.has(elemKey)) {
              const cleanedDr = srcDr.filter(v => v !== elemKey);
              await parentActor.update(
                { "system.traits.dr.value": cleanedDr },
                { altarionBypassWard: true, coriaDamageReactionInternal: true }
              );
            }
          }

          // Re-render open sheet so the removed resistance disappears visually right away
          try {
            parentActor.prepareData?.();
            if (parentActor.sheet?.rendered) parentActor.sheet.render(false);
          } catch (_e) {}
        }
      } catch (err) {
        console.warn("[Altarion & Aitusa] Error in deleteActiveEffect hook:", err);
      }
    });

    // Track Token movement on Canvas for Warding Bond (60 ft limit) & Spirit Guardians (moving 15 ft aura + entry/exit).
    // Listens to BOTH `updateToken` (with explicit `changed.x` / `changed.y` destination overrides) and Foundry V13's
    // `moveToken` hook so detection ALWAYS uses committed destination coordinates with ZERO movement lag!
    const handleMovedTokenDoc = async (tokenDoc, destX, destY, { prevX = null, prevY = null, options = null } = {}) => {
      if (!tokenDoc || !canvas?.ready || !canvas?.scene) return;
      const resolvedX = destX ?? tokenDoc._source?.x ?? tokenDoc.x ?? 0;
      const resolvedY = destY ?? tokenDoc._source?.y ?? tokenDoc.y ?? 0;
      const moveSig = `${tokenDoc.id}:${resolvedX}:${resolvedY}`;
      const now = Date.now();
      this._recentTokenMoveSig ??= new Map();
      const prevTs = this._recentTokenMoveSig.get(moveSig) || 0;
      if (now - prevTs < 120) return;
      this._recentTokenMoveSig.set(moveSig, now);

      const positionOverrides = new Map([[tokenDoc.id, { x: resolvedX, y: resolvedY }]]);
      await this.checkWardingBondTokenDistanceOnMove(tokenDoc, positionOverrides);
      await this.handleSpiritGuardiansTokenMove(tokenDoc, positionOverrides);
      await this.handleArcaneBladeTokenMove(tokenDoc, { prevX, prevY, destX: resolvedX, destY: resolvedY, options });
    };

    Hooks.on("preUpdateToken", (tokenDoc, changed, options) => {
      try {
        if (!tokenDoc || (!("x" in changed) && !("y" in changed))) return;
        options._coriaPrevPos = {
          x: Number(tokenDoc._source?.x ?? tokenDoc.x ?? 0),
          y: Number(tokenDoc._source?.y ?? tokenDoc.y ?? 0)
        };
      } catch (_e) {}
    });

    Hooks.on("updateToken", async (tokenDoc, changed, options, userId) => {
      try {
        if (!("x" in changed) && !("y" in changed) && !("elevation" in changed)) return;
        if (!canvas?.ready || !canvas?.scene) return;
        if (game.user?.id !== userId) return;

        const destX = "x" in changed ? changed.x : tokenDoc._source?.x;
        const destY = "y" in changed ? changed.y : tokenDoc._source?.y;
        const prevPos = options?._coriaPrevPos || null;
        await handleMovedTokenDoc(tokenDoc, destX, destY, {
          prevX: prevPos?.x ?? null,
          prevY: prevPos?.y ?? null,
          options
        });
      } catch (err) {
        console.warn("[Altarion & Aitusa] Error in updateToken hook:", err);
      }
    });

    Hooks.on("moveToken", async (tokenDoc, movement, operation, user) => {
      try {
        if (!canvas?.ready || !canvas?.scene) return;
        const userId = typeof user === "string" ? user : user?.id;
        if (userId && game.user?.id !== userId) return;

        const destX = movement?.destination?.x ?? tokenDoc._source?.x;
        const destY = movement?.destination?.y ?? tokenDoc._source?.y;
        const prevX = movement?.origin?.x ?? null;
        const prevY = movement?.origin?.y ?? null;
        await handleMovedTokenDoc(tokenDoc, destX, destY, {
          prevX,
          prevY,
          options: operation || movement || null
        });
      } catch (err) {
        console.warn("[Altarion & Aitusa] Error in moveToken hook:", err);
      }
    });

    // Combat turn expiration for turn-based ActiveEffects + Spirit Guardians Start-of-Turn Save & Ancestral Marking End-of-Turn Save
    Hooks.on("updateCombat", async (combat, changed) => {
      if (!("turn" in changed) && !("round" in changed)) return;
      const currentCombatant = combat.combatant;
      const currentActor = currentCombatant?.actor;
      if (!currentActor) return;

      // 0. Spirit Guardians: If the creature starting its turn has "Spirit Guardians - Affected", trigger Save & Damage!
      if (this.hasStatus(currentActor, "spirit-guardians-affected") && this.isAuthoritativeClientFor(currentActor)) {
        const tokObj = currentCombatant?.token?.object || this.getActorCanvasToken(currentActor);
        await this.triggerSpiritGuardiansSaveAndDamage(tokObj, currentActor, "Start of Turn");
      }

      // 0b. Heroism: At the start of the affected creature's turn, grant Temp HP equal to the caster's Intelligence modifier!
      const heroismEff = this.getHeroismEffect(currentActor);
      if (heroismEff && this.isAuthoritativeClientFor(currentActor)) {
        const turnKey = `${combat.id}:${combat.round}:${combat.turn}:${currentActor.id}`;
        if (this._lastHeroismTurnKey !== turnKey) {
          this._lastHeroismTurnKey = turnKey;
          await this.triggerHeroismStartOfTurn(currentActor, heroismEff);
        }
      }

      // Collect only combatants and active scene token actors (avoids scanning hundreds of off-scene world actors every turn)
      const allCandidateActors = new Set();
      for (const combatant of combat.combatants || []) {
        if (combatant?.actor) allCandidateActors.add(combatant.actor);
      }
      for (const tok of canvas?.tokens?.placeables || []) {
        if (tok?.actor) allCandidateActors.add(tok.actor);
      }

      // 1. Expire "expiresAtStartOfTurnOf" effects when that actor's turn starts
      for (const actor of allCandidateActors) {
        if (!actor.isOwner) continue;
        const toDeleteStart = actor.effects
          .filter(e => {
            const flag = e.flags?.["altarion-aitusa"];
            return (
              flag?.expiresAtStartOfTurnOf === currentActor.id &&
              (combat.round > (flag.appliedRound || 0) || combat.turn !== (flag.appliedTurn || 0))
            );
          })
          .map(e => e.id);
        if (toDeleteStart.length > 0) {
          await this.safeDeleteActorEffects(actor, toDeleteStart);
        }
      }

      // 2. Expire "expiresAtEndOfTurnOf" effects when the previous turn belonged to that actor in a later round
      const prevTurnIndex = (combat.turn - 1 + combat.turns.length) % combat.turns.length;
      const prevCombatant = combat.turns[prevTurnIndex];
      const prevActor = prevCombatant?.actor;
      if (prevActor) {
        // 2a. Ancestral Marking: At the end of a marked creature's turn, post an interactive repeat Wisdom Save card
        if (
          prevCombatant?.id !== currentCombatant?.id &&
          this.hasStatus(prevActor, "ancestral-marking") &&
          this.isAuthoritativeClientFor(prevActor)
        ) {
          const prevTokObj = prevCombatant?.token?.object || this.getActorCanvasToken(prevActor);
          await this.postAncestralMarkingEndOfTurnSaveCard(prevTokObj, prevActor);
        }

        for (const actor of allCandidateActors) {
          if (!actor.isOwner) continue;
          const toDeleteEnd = actor.effects
            .filter(e => {
              const flag = e.flags?.["altarion-aitusa"];
              return flag?.expiresAtEndOfTurnOf === prevActor.id && combat.round > (flag.appliedRound || 0);
            })
            .map(e => e.id);
          if (toDeleteEnd.length > 0) {
            await actor.deleteEmbeddedDocuments("ActiveEffect", toDeleteEnd);
          }
        }
      }
    });

    // Reset Altarion's Arcane Ward when he finishes a Long Rest
    Hooks.on("dnd5e.restCompleted", async (actor, result, config) => {
      try {
        if (!actor || !actor.isOwner || !this.isAltarion(actor)) return;
        const isLongRest = Boolean(result?.longRest || config?.type === "long");
        if (!isLongRest || !this.hasArcaneWardFeature(actor)) return;

        const wasActive =
          Boolean(actor.getFlag("altarion-aitusa", "arcaneWardActive")) ||
          Number(actor.system?.resources?.tertiary?.value ?? 0) > 0;
        const maxWardHp = this.getArcaneWardMaxHp(actor);

        await actor.update(
          {
            "flags.altarion-aitusa.arcaneWardActive": false,
            "system.resources.tertiary.label": "Arcane Ward",
            "system.resources.tertiary.value": 0,
            "system.resources.tertiary.max": maxWardHp,
            "system.resources.tertiary.sr": false,
            "system.resources.tertiary.lr": false
          },
          { altarionBypassWard: true }
        );

        if (wasActive) {
          ui.notifications.info(
            `[Arcane Ward] ${actor.name}'s Arcane Ward faded at the end of the Long Rest (cast a 1st+ level Abjuration spell to weave it anew).`
          );
        }
      } catch (err) {
        console.warn("[Altarion & Aitusa] Error resetting Arcane Ward on Long Rest:", err);
      }
    });

    // Ensure newly placed tokens of Altarion display Token Bar 2 (`resources.tertiary`) for Arcane Ward
    Hooks.on("createToken", async (tokenDoc, _options, userId) => {
      try {
        if (game.user?.id !== userId) return;
        const actor = tokenDoc?.actor;
        if (!actor || !this.isAltarion(actor) || !this.hasArcaneWardFeature(actor) || !tokenDoc.isOwner) return;

        const tokUpdates = {};
        if (tokenDoc.bar2?.attribute !== "resources.tertiary") {
          tokUpdates["bar2.attribute"] = "resources.tertiary";
        }
        if (Number(tokenDoc.displayBars ?? 0) === 0) {
          tokUpdates.displayBars = CONST.TOKEN_DISPLAY_MODES?.OWNER ?? 40;
        }
        if (!foundry.utils.isEmpty(tokUpdates)) {
          await tokenDoc.update(tokUpdates);
        }
      } catch (err) {
        console.warn("[Altarion & Aitusa] Error setting Arcane Ward bar2 on created token:", err);
      }
    });
  }

}
