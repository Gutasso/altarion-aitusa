/**
 * AltarionAutomationManager Domain Slice: ChatHooksMixin
 * Attached directly onto AltarionAutomationManager via static mixin descriptors.
 */

import { CoriaRollLedger } from "../roll-ledger.js";

export class ChatHooksMixin {
  static registerChatHooks() {
    // Detect saving throws (Standard Saves, Concentration Saves, Death Saves) and attack rolls targeting protected creatures:
    //  1) Per-Message Saving Throw Ledger (Ancestral Ward, Ancestral Marking, Enchanter's Echo, Concentration, Death Saves)
    //  2) Ancestral Shielding (ANY attack hit -> roll Temp HP, apply Temp HP, remove Ancestral Shielding, post Undo/Re-apply card)
    //  3) Arcane Armor / Shadow Armor / Armor of Agathys (MELEE attack hit while Temp HP > 0 -> deal Force/Necrotic/Cold retaliation)
    Hooks.on("createChatMessage", async (message) => {
      try {
        if (!message) return;
        const modFlags = message.flags?.["altarion-aitusa"];
        if (
          modFlags?.isArcaneArmorRetaliationCard ||
          modFlags?.isArcaneWardCard ||
          modFlags?.isAncestralShieldingCard ||
          modFlags?.isAncestralWardCard ||
          modFlags?.isSpiritGuardiansDamageCard ||
          modFlags?.isMirrorImageCard ||
          modFlags?.isBlurCard ||
          modFlags?.isHeroismCard ||
          modFlags?.isBlessCard ||
          modFlags?.isLongstriderCard ||
          modFlags?.isHexbladesCurseCard
        ) {
          return;
        }

        const dndFlags = message.flags?.dnd5e || {};
        const rollType = String(dndFlags.roll?.type || "").toLowerCase();
        const actType = String(dndFlags.activity?.type || "").toLowerCase();
        const flavorLower = String(message.flavor || "").toLowerCase();

        // --- BRANCH 1: Standalone Saving Throws, Concentration Saves & Death Saves ---
        const isDeathSave =
          rollType === "death" ||
          flavorLower.includes("death saving throw") ||
          flavorLower.includes("teste de resistência contra a morte");
        const isConcentrationSave =
          !isDeathSave &&
          (rollType === "concentration" ||
            Boolean(dndFlags.roll?.isConcentration) ||
            flavorLower.includes("concentration") ||
            flavorLower.includes("concentração"));
        const isStandardSave =
          !isDeathSave &&
          !isConcentrationSave &&
          (rollType === "save" ||
            rollType === "savingthrow" ||
            (actType === "save" && message.isRoll && rollType !== "damage") ||
            flavorLower.includes("saving throw") ||
            flavorLower.includes("teste de resistência"));

        if ((isDeathSave || isConcentrationSave || isStandardSave) && message.rolls?.length > 0) {
          if (modFlags?.rollLedger || modFlags?.linkedSaveCard) return;

          const scene = message.speaker?.scene ? game.scenes?.get(message.speaker.scene) : canvas?.scene;
          const rollerTokenDoc =
            message.speaker?.token && scene ? scene.tokens?.get(message.speaker.token) : null;
          const rollerActor =
            rollerTokenDoc?.actor ||
            ChatMessage.getSpeakerActor?.(message.speaker) ||
            (message.speaker?.actor ? game.actors?.get(message.speaker.actor) : null);
          if (!rollerActor || !this.isAuthoritativeClientFor(rollerActor)) return;
          if (
            this._rollingInteractiveCardSaveForActor === rollerActor.id ||
            CoriaRollLedger._capturingActorIds?.has(rollerActor.id)
          ) {
            return;
          }

          const roll = message.rolls[0];
          if (isDeathSave) {
            await CoriaRollLedger.registerDeathSaveLedger(message, rollerActor);
            return;
          }

          if (isConcentrationSave) {
            const dc = Number(roll?.options?.target ?? dndFlags.roll?.target ?? 10);
            await CoriaRollLedger.registerConcentrationSaveLedger(message, rollerActor, dc);
            return;
          }

          // Standard Saving Throw: check if Wisdom save matching active _pendingSaveContext or Ancestral Marking repeat
          const abilityId = String(
            dndFlags.roll?.ability || roll?.options?.ability || ""
          ).toLowerCase();
          const isWisSave =
            abilityId === "wis" ||
            flavorLower.includes("wisdom") ||
            flavorLower.includes("sabedoria");

          if (isWisSave) {
            const ctx = this._pendingSaveContext;
            const hasValidCtx = ctx && Date.now() - (ctx.timestamp || 0) <= 2 * 60 * 1000;
            if (hasValidCtx) {
              const hadStatusBeforeRoll =
                ctx.type === "ancestral-ward"
                  ? this.hasStatus(rollerActor, "ancestral-ward-marked")
                  : ctx.type === "ancestral-marking"
                    ? this.hasStatus(rollerActor, "ancestral-marking")
                    : ctx.type === "enchanter-echo"
                      ? this.hasStatus(rollerActor, "charmed")
                      : false;

              await CoriaRollLedger.registerAndEvaluateStandardSave({
                rollMessage: message,
                actor: rollerActor,
                actorUuid: rollerActor.uuid,
                saveType: ctx.type,
                dc: Number(ctx.dc || roll?.options?.target || dndFlags.roll?.target || 14),
                sourceActorId: ctx.sourceActorId,
                img: ctx.img,
                hadStatusBeforeRoll
              });
              return;
            } else if (this.hasStatus(rollerActor, "ancestral-marking")) {
              const altarion = this.getAltarionActor();
              const dc = Number(
                roll?.options?.target ??
                  dndFlags.roll?.target ??
                  this.getDragonRiderSpellSaveDC(altarion)
              );
              await CoriaRollLedger.registerAndEvaluateStandardSave({
                rollMessage: message,
                actor: rollerActor,
                actorUuid: rollerActor.uuid,
                saveType: "ancestral-marking-repeat",
                dc,
                sourceActorId: altarion?.id || "",
                img: "modules/altarion-aitusa/dr_icons/ancestral-marking.jpg",
                hadStatusBeforeRoll: true
              });
              return;
            }
          }
          return;
        }

        // --- BRANCH 2: Attack Rolls ---
        const isAttackRoll =
          rollType === "attack" ||
          (actType === "attack" && message.isRoll && message.rolls?.length > 0 && rollType !== "damage");
        if (!isAttackRoll || !message.rolls?.length) return;

        // Resolve attacker (prefer specific canvas TokenActor so unlinked monster tokens take the retaliatory damage)
        const scene = message.speaker?.scene ? game.scenes?.get(message.speaker.scene) : canvas?.scene;
        const attackerTokenDoc =
          message.speaker?.token && scene ? scene.tokens?.get(message.speaker.token) : null;
        const attackerActor =
          attackerTokenDoc?.actor ||
          ChatMessage.getSpeakerActor?.(message.speaker) ||
          (message.speaker?.actor ? game.actors?.get(message.speaker.actor) : null);
        const attackerName = attackerTokenDoc?.name || attackerActor?.name || message.speaker?.alias || "Attacker";
        const attackerUuid = attackerTokenDoc?.uuid || attackerActor?.uuid || "";

        // Resolve targeted defenders from `dndFlags.targets` or author's active token targets
        const candidateDefenders = [];
        const targetEntries = Array.isArray(dndFlags.targets) ? dndFlags.targets : [];
        for (const tEntry of targetEntries) {
          let defActor = null;
          if (tEntry?.uuid && typeof fromUuidSync === "function") {
            try {
              const doc = fromUuidSync(tEntry.uuid);
              defActor = doc?.documentName === "Token" ? doc.actor : doc?.actor || doc;
            } catch (_e) {
              defActor = null;
            }
          }
          if (!defActor && tEntry?.name) {
            const tLower = tEntry.name.trim().toLowerCase();
            defActor =
              game.actors?.find(a => a.name?.trim().toLowerCase() === tLower) ||
              null;
          }
          if (defActor && !candidateDefenders.some(c => c.actor.id === defActor.id)) {
            candidateDefenders.push({ actor: defActor, acHint: tEntry?.ac ?? null });
          }
        }

        if (candidateDefenders.length === 0) {
          const authorUser = message.author || (message.user ? game.users?.get(message.user) : null);
          for (const tok of authorUser?.targets || []) {
            if (tok?.actor && !candidateDefenders.some(c => c.actor.id === tok.actor.id)) {
              candidateDefenders.push({ actor: tok.actor, acHint: null });
            }
          }
        }

        if (candidateDefenders.length === 0) return;

        const roll = message.rolls[0];
        const total = Number(roll?.total ?? 0);
        const d20Term = roll?.dice?.find(d => d.faces === 20) || roll?.dice?.[0];
        const activeD20 = Number(d20Term?.results?.find(r => r.active)?.result ?? 10);
        const isFumble = Boolean(roll?.isFumble) || activeD20 === 1;
        const isCrit = Boolean(roll?.isCritical) || activeD20 === 20;

        // Check if attack is explicitly Ranged (Arcane Armor / Shadow Armor / Armor of Agathys triggers strictly on melee attacks)
        const atkItemId = dndFlags.item?.id || dndFlags.use?.itemId;
        const atkActId = dndFlags.activity?.id;
        const atkItem =
          (atkItemId && attackerActor?.items?.get?.(atkItemId)) || message.getAssociatedItem?.() || null;
        const atkActivity =
          (atkActId && atkItem?.system?.activities?.get?.(atkActId)) ||
          atkItem?.system?.activities?.contents?.[0] ||
          null;
        const atkTypeVal = String(atkActivity?.attack?.type?.value || "").toLowerCase();
        const legacyActionType = String(atkItem?.system?.actionType || "").toLowerCase();
        const isExplicitlyRanged =
          (atkTypeVal === "ranged" || legacyActionType === "rwak" || legacyActionType === "rsak") &&
          atkTypeVal !== "melee";
        const isMelee = !isExplicitlyRanged;

        const ledgerDefenders = [];
        let anyAuthoritativeProcessed = false;

        for (const { actor: defender, acHint } of candidateDefenders) {
          if (!defender) continue;
          if (attackerActor && attackerActor.uuid === defender.uuid) continue;
          if (!this.isAuthoritativeClientFor(defender)) continue;

          anyAuthoritativeProcessed = true;
          const defenderAc = Number(defender.system?.attributes?.ac?.value ?? acHint ?? 10);
          let isHit = isCrit || (!isFumble && total >= defenderAc);

          // 0. Mirror Image: Before resolving hit/miss on the defender, roll 1d20 to see if an illusory duplicate intercepts!
          let mirrorImageOutcome = null;
          const miEff = this.getMirrorImageEffect(defender);
          if (miEff) {
            mirrorImageOutcome = await this.resolveMirrorImageOnIncomingAttack({
              defender,
              miEff,
              attackerActor,
              attackerName,
              total,
              isCrit,
              isFumble
            });
            if (mirrorImageOutcome?.redirected) {
              // Attack targeted an illusory duplicate instead of the real character
              isHit = false;
            }
          }

          const defEntry = {
            defenderUuid: defender.uuid,
            defenderActorId: defender.id,
            defenderName: defender.name,
            baseAc: defenderAc,
            currentAc: defenderAc,
            wasHit: isHit,
            mirrorImage: mirrorImageOutcome,
            ancestralShielding: null,
            retaliation: null
          };

          // A. Ancestral Shielding: Triggers when ANY attack (melee or ranged) hits a creature with `ancestral-shielding`
          if (isHit && this.hasStatus(defender, "ancestral-shielding")) {
            defEntry.ancestralShielding = await this.triggerAncestralShieldingOnHit({
              defender,
              attackerName,
              total,
              defenderAc,
              isCrit
            });
          }

          // B. Arcane Armor / Shadow Armor / Armor of Agathys melee retaliation
          if (isHit && isMelee) {
            const armEff = this.getRetaliatoryArmorEffect(defender);
            const curTemp = Number(defender.system?.attributes?.hp?.temp ?? 0);
            if (armEff && curTemp > 0) {
              defEntry.retaliation = await this.triggerRetaliatoryArmorOnMeleeHit({
                defender,
                armEff,
                curTemp,
                attackerActor,
                attackerUuid,
                attackerName,
                total,
                defenderAc,
                isCrit
              });
            }
          }

          ledgerDefenders.push(defEntry);
        }

        if (anyAuthoritativeProcessed && ledgerDefenders.length > 0 && (game.user?.isGM || message.isAuthor)) {
          const attackLedger = {
            kind: "attack-roll",
            attackerUuid,
            attackerActorId: attackerActor?.id || "",
            attackerName,
            isMelee,
            origNat: activeD20,
            origTotal: total,
            currentNat: activeD20,
            currentTotal: total,
            defenders: ledgerDefenders
          };
          await message.update({
            "flags.altarion-aitusa.rollLedger": attackLedger
          });
        }
      } catch (err) {
        console.warn("[Altarion & Aitusa] Error processing attack/save roll automations:", err);
      }
    });

    const onRender = (message, html) => {
      const rootEl = html instanceof HTMLElement ? html : html?.[0];
      if (!rootEl) return;

      // 0. Hide any unnecessary [data-action="rollDamage"] or [data-action="rollHealing"] button on fixed-value / reaction-automated spells
      const assocItem = message.getAssociatedItem?.();
      const assocNameLower = assocItem?.name?.trim().toLowerCase().replace(/’/g, "'") || "";
      const cardTitleText = String(rootEl.querySelector(".card-header h3, .item-name, .title")?.textContent || "")
        .trim()
        .toLowerCase()
        .replace(/’/g, "'");
      if (
        [
          "spirit shroud",
          "aid",
          "bless",
          "longstrider",
          "ancestral ward",
          "hexblade's curse",
          "hexblades curse",
          "arcane armor",
          "shadow armor",
          "armor of agathys",
          "shadow rebuke",
          "altarion's echoing ward"
        ].includes(assocNameLower) ||
        [
          "spirit shroud",
          "aid",
          "bless",
          "longstrider",
          "ancestral ward",
          "hexblade's curse",
          "hexblades curse",
          "arcane armor",
          "shadow armor",
          "armor of agathys",
          "shadow rebuke",
          "altarion's echoing ward"
        ].includes(cardTitleText)
      ) {
        for (const rollBtn of rootEl.querySelectorAll(
          '[data-action="rollDamage"], [data-action="rollHealing"], [data-action="rollSave"], button[data-action*="damage" i], button[data-action*="healing" i], button[data-action*="save" i]'
        )) {
          rollBtn.style.display = "none";
        }
      }

      // 0b. Bind Interactive Wisdom Save Roll buttons on Spirit Guardians & Ancestral Marking cards
      for (const saveRollBtn of rootEl.querySelectorAll(".altarion-interactive-save-roll-btn")) {
        if (saveRollBtn.dataset.bound) continue;
        saveRollBtn.dataset.bound = "true";
        saveRollBtn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const tKey = saveRollBtn.getAttribute("data-target-key") || "";
          const msgId = saveRollBtn.getAttribute("data-card-msg-id") || message.id;
          const cardMsg = (msgId && game.messages?.get(msgId)) || message;
          await this.rollInteractiveCardWisdomSave(cardMsg, tKey);
        });
      }

      // 0c. Bind Inline Saving Throw Reaction buttons (Paths of Destiny, Portent, Silvery Barbs) on Spirit Guardians & Ancestral Marking cards
      if (typeof globalThis.FlinnManager?.bindInlineSavingThrowReactionButtons === "function") {
        globalThis.FlinnManager.bindInlineSavingThrowReactionButtons(rootEl, message.id);
      }

      // 1. Bind Ancestral Tether Reaction Hit Die Heal Button
      const tetherBtn = rootEl.querySelector(".altarion-aitusa-tether-heal-btn");
      if (tetherBtn && !tetherBtn.dataset.bound) {
        tetherBtn.dataset.bound = "true";
        tetherBtn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const altarion = this.getAltarionActor();
          const aitusa = this.getAitusaActor();
          await this.executeTetherHitDieHeal(altarion, aitusa);
        });
      }

      // 1b. Render Arcane Armor / Shadow Armor / Armor of Agathys Cast Summary Badge
      const armorCast = message.flags?.["altarion-aitusa"]?.arcaneArmorCast;
      if (armorCast && !rootEl.querySelector(".altarion-arcane-armor-cast-badge")) {
        const armorLabel = armorCast.armorLabel || "Arcane Armor";
        const dmgTypeLabel = armorCast.damageTypeLabel || "Force";
        const div = document.createElement("div");
        div.className = "altarion-aitusa-ward-chat-tag altarion-arcane-armor-chat-card altarion-arcane-armor-cast-badge";
        div.innerHTML = `
          <div class="altarion-ward-header">
            <i class="fas fa-bolt"></i>
            <span>${armorLabel} (Slot Level ${armorCast.slotLevel}) Active</span>
          </div>
          <div class="altarion-ward-body">
            Click the roll button above to apply <strong>${armorCast.tempHpAmount} Temporary Hit Points</strong> (1 hour) to <strong>${(
              armorCast.recipients || ["Caster"]
            ).join(" & ")}</strong>.<br>
            Melee attackers that hit while Temp HP remain take <strong>${armorCast.retaliationDamage} ${dmgTypeLabel} damage</strong>.
          </div>
        `;
        (rootEl.querySelector(".message-content") || rootEl).appendChild(div);
      }

      // 1c. Bind Arcane Armor / Shadow Armor / Armor of Agathys / Spirit Guardians / Shadow Rebuke Apply & Undo Buttons (Toggleable!)
      // Strictly guard against non-retaliation buttons so other minimalist cards never trigger retaliation damage or undo.
      for (const applyBtn of rootEl.querySelectorAll(".altarion-arcane-armor-apply-btn")) {
        if (
          applyBtn.classList.contains("altarion-interactive-save-roll-btn") ||
          applyBtn.classList.contains("kyrion-storage-chat-btn") ||
          applyBtn.classList.contains("coria-paths-choice-btn") ||
          applyBtn.classList.contains("coria-blade-move-roll-btn") ||
          applyBtn.classList.contains("coria-blade-move-apply-btn") ||
          applyBtn.classList.contains("altarion-echoing-ward-reapply-btn") ||
          !applyBtn.hasAttribute("data-damage")
        ) {
          continue;
        }
        if (applyBtn.dataset.bound) continue;
        applyBtn.dataset.bound = "true";
        applyBtn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const attackerUuid = applyBtn.getAttribute("data-attacker-uuid") || "";
          const attackerActorId = applyBtn.getAttribute("data-attacker-id") || "";
          const damage = Number(applyBtn.getAttribute("data-damage") || 5);
          const damageType = applyBtn.getAttribute("data-damage-type") || "force";
          const armorLabel = applyBtn.getAttribute("data-armor-label") || "Arcane Armor";
          const res = await this.applyRetaliationDamageToTarget({
            attackerUuid,
            attackerActorId,
            damage,
            damageType,
            armorLabel
          });
          if (res?.applied) {
            // Store fresh damageLayers in memory so subsequent Undo clicks accurately reverse the re-applied damage
            if (res.damageLayers && message?.flags?.["altarion-aitusa"]?.coriaCustomDamage) {
              message.flags["altarion-aitusa"].coriaCustomDamage.damageLayers = foundry.utils.deepClone(res.damageLayers);
            }
            if (res.damageLayers && res.targetActor) {
              globalThis.CoriaRollLedger?.pushActorDamageLayerEvent?.(res.targetActor, res.damageLayers, message?.id || "");
            }
            applyBtn.disabled = true;
            // Re-enable the paired Undo button so the user can toggle Undo / Re-apply repeatedly
            const row = applyBtn.closest(".altarion-arcane-armor-btn-row") || rootEl;
            const pairedUndoBtn = row.querySelector(".altarion-arcane-armor-undo-btn");
            if (pairedUndoBtn) {
              pairedUndoBtn.disabled = false;
              pairedUndoBtn.innerHTML = `<i class="fas fa-undo"></i> Undo (+${damage} HP)`;
            }
          }
        });
      }

      for (const undoBtn of rootEl.querySelectorAll(".altarion-arcane-armor-undo-btn")) {
        if (
          undoBtn.classList.contains("kyrion-storage-chat-btn") ||
          undoBtn.classList.contains("coria-paths-choice-btn") ||
          undoBtn.classList.contains("altarion-echoing-ward-undo-btn") ||
          !undoBtn.hasAttribute("data-damage")
        ) {
          continue;
        }
        if (undoBtn.dataset.bound) continue;
        undoBtn.dataset.bound = "true";
        undoBtn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const attackerUuid = undoBtn.getAttribute("data-attacker-uuid") || "";
          const attackerActorId = undoBtn.getAttribute("data-attacker-id") || "";
          const damage = Number(undoBtn.getAttribute("data-damage") || 5);
          const armorLabel = undoBtn.getAttribute("data-armor-label") || "Arcane Armor";
          const ok = await this.undoRetaliationDamageOnTarget({
            attackerUuid,
            attackerActorId,
            damage,
            armorLabel,
            damageMessage: message
          });
          if (ok) {
            undoBtn.disabled = true;
            undoBtn.innerHTML = `<i class="fas fa-check"></i> Undone`;
            const row = undoBtn.closest(".altarion-arcane-armor-btn-row") || rootEl;
            const pairedApplyBtn = row.querySelector(".altarion-arcane-armor-apply-btn");
            if (pairedApplyBtn) {
              pairedApplyBtn.disabled = false;
            }
          }
        });
      }

      // 1c-2. Bind Ancestral Shielding Undo & Re-apply Temp HP Buttons (Toggleable: also re-applies/removes Ancestral Shielding status!)
      for (const shUndoBtn of rootEl.querySelectorAll(".altarion-shielding-undo-btn")) {
        if (shUndoBtn.dataset.bound) continue;
        shUndoBtn.dataset.bound = "true";
        shUndoBtn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const defUuid = shUndoBtn.getAttribute("data-defender-uuid") || "";
          const defId = shUndoBtn.getAttribute("data-defender-id") || "";
          const prevTemp = Math.max(0, Number(shUndoBtn.getAttribute("data-prev-temp") || 0));
          const defActor = await this.resolveActorFromUuidOrId(defUuid, defId);
          const altarion =
            (shUndoBtn.getAttribute("data-caster-id") && game.actors?.get(shUndoBtn.getAttribute("data-caster-id"))) ||
            this.getAltarionActor();
          const canOperateShield = Boolean(
            defActor && (game.user?.isGM || defActor.isOwner || (altarion?.isOwner && game.users?.activeGM))
          );
          if (!canOperateShield) {
            ui.notifications.warn("[Ancestral Shielding] Apenas o Mestre ou o dono da ficha pode desfazer.");
            return;
          }
          const intMod = Number(shUndoBtn.getAttribute("data-int-mod") ?? altarion?.system?.abilities?.int?.mod ?? 3);
          const acBonus = Math.max(1, Number(shUndoBtn.getAttribute("data-ac-bonus") || Math.ceil(intMod / 2)));
          const riderLevel = Number(shUndoBtn.getAttribute("data-rider-level") || this.getRiderLevel(altarion) || 4);

          await this.relayRestoreActorVitals(defActor, { "system.attributes.hp.temp": prevTemp }, { altarionBypassWard: true });
          await this.applyOrUpdateStatusEffect(defActor, {
            statusId: "ancestral-shielding",
            name: `Ancestral Shielding (+${acBonus} AC)`,
            img: "modules/altarion-aitusa/dr_icons/ancestral-shielding.jpg",
            description: `<p>Granted by <strong>Ancestral Shielding</strong>: You gain a <strong>+${acBonus} bonus to AC</strong> until the end of ${altarion?.name || "Altarion"}'s next turn. If an attack hits you before then, you gain temporary hit points equal to <strong>${riderLevel >= 18 ? "6d6" : riderLevel >= 14 ? "5d6" : riderLevel >= 10 ? "4d6" : riderLevel >= 6 ? "3d6" : "2d6"} + ${acBonus}</strong>, and this bonus to AC ends.</p>`,
            changes: [
              {
                key: "system.attributes.ac.bonus",
                mode: CONST.ACTIVE_EFFECT_MODES.ADD,
                value: `+${acBonus}`,
                priority: 20
              }
            ],
            durationRounds: 1,
            durationTurns: 1,
            expiresAtEndOfTurnOf: altarion?.id || defActor.id,
            extraFlags: {
              isAncestralShieldingEffect: true,
              casterActorId: altarion?.id || defActor.id,
              acBonus,
              intMod,
              riderLevel
            }
          }, { allowGmRelay: true });

          shUndoBtn.disabled = true;
          shUndoBtn.innerHTML = `<i class="fas fa-check"></i> Undone (+${acBonus} AC Restored)`;
          const row = shUndoBtn.closest(".altarion-arcane-armor-btn-row") || rootEl;
          const reapplyBtn = row.querySelector(".altarion-shielding-reapply-btn");
          if (reapplyBtn) reapplyBtn.disabled = false;
          ui.notifications.info(
            `[Ancestral Shielding] Restored ${defActor.name}'s Temp HP to ${prevTemp} and re-applied Ancestral Shielding (+${acBonus} AC)!`
          );
        });
      }

      for (const shReapplyBtn of rootEl.querySelectorAll(".altarion-shielding-reapply-btn")) {
        if (shReapplyBtn.dataset.bound) continue;
        shReapplyBtn.dataset.bound = "true";
        shReapplyBtn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const defUuid = shReapplyBtn.getAttribute("data-defender-uuid") || "";
          const defId = shReapplyBtn.getAttribute("data-defender-id") || "";
          const prevTemp = Math.max(0, Number(shReapplyBtn.getAttribute("data-prev-temp") || 0));
          const rolledTemp = Math.max(1, Number(shReapplyBtn.getAttribute("data-rolled-temp") || 1));
          const acBonus = Math.max(1, Number(shReapplyBtn.getAttribute("data-ac-bonus") || 2));
          const defActor = await this.resolveActorFromUuidOrId(defUuid, defId);
          const altarionRe =
            (shReapplyBtn.getAttribute("data-caster-id") && game.actors?.get(shReapplyBtn.getAttribute("data-caster-id"))) ||
            this.getAltarionActor();
          if (!defActor || (!game.user?.isGM && !defActor.isOwner && !(altarionRe?.isOwner && game.users?.activeGM))) {
            ui.notifications.warn("[Ancestral Shielding] Apenas o Mestre ou o dono da ficha pode reaplicar.");
            return;
          }
          await this.relayApplyTempHp(defActor, rolledTemp);
          await this.removeStatusEffect(defActor, "ancestral-shielding", { allowGmRelay: true });

          const row = shReapplyBtn.closest(".altarion-arcane-armor-btn-row") || rootEl;
          const undoBtn = row.querySelector(".altarion-shielding-undo-btn");
          if (undoBtn) {
            undoBtn.disabled = false;
            undoBtn.innerHTML = `<i class="fas fa-undo"></i> Undo Temp HP &amp; Restore +${acBonus} AC`;
          }
          ui.notifications.info(
            `[Ancestral Shielding] Re-applied ${rolledTemp} Temporary HP to ${defActor.name} and removed Ancestral Shielding (+${acBonus} AC)!`
          );
        });
      }

      // 1d. Render Shadow Blast Eldritch Invocation Riders (Kyrion)
      const sbRiders = message.flags?.["altarion-aitusa"]?.shadowBlastInvocations;
      if (Array.isArray(sbRiders) && sbRiders.length > 0 && !rootEl.querySelector(".kyrion-shadow-blast-riders")) {
        const div = document.createElement("div");
        div.className = "altarion-aitusa-ward-chat-tag altarion-arcane-armor-chat-card kyrion-shadow-blast-riders";
        div.innerHTML = `
          <div class="altarion-ward-header">
            <i class="fas fa-skull"></i>
            <span>Shadow Blast — Eldritch Invocations</span>
          </div>
          <div class="altarion-ward-body">
            ${sbRiders.join("<br>")}
          </div>
        `;
        (rootEl.querySelector(".message-content") || rootEl).appendChild(div);
      }

      // 1e. Render Kyrion Shadow Extraction interactive Shadow Storage management controls
      const shadowExt = message.flags?.["altarion-aitusa"]?.kyrionShadowExtraction;
      if (shadowExt && !rootEl.querySelector(".kyrion-shadow-extraction-card")) {
        const kyrion = game.actors?.get(shadowExt.actorId) || this.getKyrionActor();
        const prof = Number(kyrion?.system?.attributes?.prof ?? 2);
        const chaMod = Number(kyrion?.system?.abilities?.cha?.mod ?? 0);
        const maxStorage = Math.max(1, prof + chaMod);
        const curStorage = Math.clamp(Number(kyrion?.system?.resources?.secondary?.value ?? 0), 0, maxStorage);

        const div = document.createElement("div");
        div.className = "altarion-aitusa-ward-chat-tag altarion-arcane-armor-chat-card kyrion-shadow-extraction-card";
        div.innerHTML = `
          <div class="altarion-ward-header">
            <i class="fas fa-ghost"></i>
            <span>Shadow Storage (<strong class="kyrion-chat-storage-val">${curStorage} / ${maxStorage}</strong>)</span>
          </div>
          <div class="altarion-ward-body">
            On a failed Charisma Save, capture the creature's shadow into your Shadow Storage <em>(Shadow Lieutenant = 2 slots)</em>:
          </div>
          <div class="altarion-arcane-armor-btn-row" style="flex-wrap: wrap;">
            <button type="button" class="coria-min-card-btn-primary kyrion-storage-chat-btn" data-actor-id="${kyrion?.id || ""}" data-delta="1">
              <i class="fas fa-plus"></i> Capture Shadow (+1)
            </button>
            <button type="button" class="coria-min-card-btn-primary kyrion-storage-chat-btn" data-actor-id="${kyrion?.id || ""}" data-delta="2">
              <i class="fas fa-crown"></i> Lieutenant (+2)
            </button>
            <button type="button" class="coria-min-card-btn-secondary kyrion-storage-chat-btn" data-actor-id="${kyrion?.id || ""}" data-delta="-1">
              <i class="fas fa-trash-alt"></i> Release (-1)
            </button>
            <button type="button" class="coria-min-card-btn-secondary kyrion-open-horde-chat-btn">
              <i class="fas fa-skull"></i> Shadow Horde
            </button>
          </div>
        `;
        div.querySelector(".kyrion-open-horde-chat-btn")?.addEventListener("click", ev => {
          ev.preventDefault();
          ev.stopPropagation();
          globalThis.CoriaShadowHorde?.openHordeDialog?.({ mode: "browse", caster: kyrion });
        });
        for (const btn of div.querySelectorAll(".kyrion-storage-chat-btn")) {
          btn.addEventListener("click", async (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            const act = game.actors?.get(btn.getAttribute("data-actor-id")) || this.getKyrionActor();
            if (!act || !act.isOwner) {
              ui.notifications.warn("[Shadow Storage] Only Kyrion's owner or the GM can modify Shadow Storage.");
              return;
            }
            const delta = Number(btn.getAttribute("data-delta") || 0);
            const p = Number(act.system?.attributes?.prof ?? 2);
            const c = Number(act.system?.abilities?.cha?.mod ?? 0);
            const cap = Math.max(1, p + c);
            const cur = Math.clamp(Number(act.system?.resources?.secondary?.value ?? 0), 0, cap);
            if (delta > 0 && cur + delta > cap) {
              ui.notifications.warn(
                `[Shadow Storage] Storage limit reached (${cur}/${cap})! Release a stored shadow first (permanently destroying it) before capturing a new one.`
              );
              return;
            }
            const nextVal = Math.clamp(cur + delta, 0, cap);
            await act.update({
              "system.resources.secondary.label": "Shadow Storage",
              "system.resources.secondary.value": nextVal,
              "system.resources.secondary.max": cap,
              "system.resources.secondary.sr": false,
              "system.resources.secondary.lr": false
            });
            const labelEl = div.querySelector(".kyrion-chat-storage-val");
            if (labelEl) labelEl.textContent = `${nextVal} / ${cap}`;
            ui.notifications.info(
              delta > 0
                ? `[Shadow Storage] Captured shadow! Storage: ${nextVal} / ${cap}.`
                : `[Shadow Storage] Released & destroyed 1 stored shadow. Storage: ${nextVal} / ${cap}.`
            );
          });
        }
        (rootEl.querySelector(".message-content") || rootEl).appendChild(div);
      }

      // 2. Render Draconic Focus badge if used
      const focusData = message.flags?.["altarion-aitusa"]?.draconicFocusUsed;
      if (focusData && !rootEl.querySelector(".altarion-focus-chat-badge")) {
        const div = document.createElement("div");
        div.className = "altarion-aitusa-ward-chat-tag altarion-focus-chat-badge";
        div.innerHTML = `
          <div class="altarion-ward-header">
            <i class="fas fa-dragon"></i>
            <span>Draconic Focus — Channeled Spell</span>
          </div>
          <div class="altarion-ward-body">
            Expended <strong>${focusData.altarionName}'s Level ${focusData.slotLevel} Spell Slot</strong> to cast this spell through Aitusa!
          </div>
        `;
        (rootEl.querySelector(".message-content") || rootEl).appendChild(div);
      }

      // 3. Render Linked Casting badge if used
      const linkedData = message.flags?.["altarion-aitusa"]?.linkedCastingUsed;
      if (linkedData && !rootEl.querySelector(".altarion-linked-chat-badge")) {
        const div = document.createElement("div");
        div.className = "altarion-aitusa-ward-chat-tag altarion-linked-chat-badge";
        div.innerHTML = `
          <div class="altarion-ward-header">
            <i class="fas fa-link"></i>
            <span>Linked Casting Active (${linkedData.remainingUses}/${linkedData.maxUses} left)</span>
          </div>
          <div class="altarion-ward-body">
            This spell also targets <strong>${linkedData.aitusaName}</strong>!
          </div>
        `;
        (rootEl.querySelector(".message-content") || rootEl).appendChild(div);
      }

      // 4. Render Ancient Connection Save Bonus badge if triggered
      const ancientConn = message.flags?.["altarion-aitusa"]?.ancientConnectionBonus;
      if (ancientConn && !rootEl.querySelector(".altarion-ancient-conn-badge")) {
        const div = document.createElement("div");
        div.className = "altarion-aitusa-ward-chat-tag altarion-ancient-conn-badge";
        div.innerHTML = `
          <div class="altarion-ward-header">
            <i class="fas fa-star"></i>
            <span>Ancient Connection (+${ancientConn.bonus} Save Bonus)</span>
          </div>
          <div class="altarion-ward-body">
            <strong>${ancientConn.partnerName}</strong> is conscious and within 30 ft${
              ancientConn.distanceFt !== null ? ` (${ancientConn.distanceFt} ft)` : ""
            }: Added <strong>+${ancientConn.bonus}</strong> to this Saving Throw!
          </div>
        `;
        (rootEl.querySelector(".message-content") || rootEl).appendChild(div);
      }

      // 5. Render Ancestral Form Damage Bonus badge if triggered
      const formBonus = message.flags?.["altarion-aitusa"]?.ancestralFormBonus;
      if (formBonus && !rootEl.querySelector(".altarion-form-bonus-badge")) {
        const div = document.createElement("div");
        div.className = "altarion-aitusa-ward-chat-tag altarion-form-bonus-badge";
        div.innerHTML = `
          <div class="altarion-ward-header">
            <i class="fas fa-fire-alt"></i>
            <span>Ancestral Form (+${formBonus} Force Damage)</span>
          </div>
          <div class="altarion-ward-body">
            Altarion has more than half of his Hit Points remaining: Added <strong>+${formBonus} Force damage</strong> (INT modifier)!
          </div>
        `;
        (rootEl.querySelector(".message-content") || rootEl).appendChild(div);
      }

      // 6. Bind Spiritual Weapon & Tentacle of the Deeps Roll Damage / Undo / Re-apply Buttons
      for (const sRollBtn of rootEl.querySelectorAll(".coria-summon-roll-dmg-btn")) {
        if (sRollBtn.dataset.bound) continue;
        sRollBtn.dataset.bound = "true";
        sRollBtn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const atkMsgId = sRollBtn.getAttribute("data-attack-msg-id") || "";
          const cardMsgId = sRollBtn.getAttribute("data-card-msg-id") || message.id;
          await this.rollSummonHitDamageFromCard(atkMsgId, cardMsgId);
        });
      }

      for (const sUndoBtn of rootEl.querySelectorAll(".coria-summon-atk-undo-btn")) {
        if (sUndoBtn.dataset.bound) continue;
        sUndoBtn.dataset.bound = "true";
        sUndoBtn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const targetUuid = sUndoBtn.getAttribute("data-target-uuid") || "";
          const targetActorId = sUndoBtn.getAttribute("data-target-actor-id") || "";
          const damage = Math.max(1, Number(sUndoBtn.getAttribute("data-damage") || 1));
          const summonLabel = sUndoBtn.getAttribute("data-summon-label") || "Spiritual Weapon";
          const removeSlow = sUndoBtn.getAttribute("data-remove-slow") === "true";

          await this.undoSummonAttackEffect({
            targetUuid,
            targetActorId,
            damage,
            summonLabel,
            removeSlow,
            cardMsgId: message?.id || ""
          });

          sUndoBtn.disabled = true;
          sUndoBtn.innerHTML = `<i class="fas fa-check"></i> Undone`;
          const row = sUndoBtn.closest(".altarion-arcane-armor-btn-row") || rootEl;
          const reapplyBtn = row.querySelector(".coria-summon-atk-reapply-btn");
          if (reapplyBtn) reapplyBtn.disabled = false;
        });
      }

      for (const sReapplyBtn of rootEl.querySelectorAll(".coria-summon-atk-reapply-btn")) {
        if (sReapplyBtn.dataset.bound) continue;
        sReapplyBtn.dataset.bound = "true";
        sReapplyBtn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const targetUuid = sReapplyBtn.getAttribute("data-target-uuid") || "";
          const targetActorId = sReapplyBtn.getAttribute("data-target-actor-id") || "";
          const damage = Math.max(1, Number(sReapplyBtn.getAttribute("data-damage") || 1));
          const damageType = sReapplyBtn.getAttribute("data-damage-type") || "force";
          const summonLabel = sReapplyBtn.getAttribute("data-summon-label") || "Spiritual Weapon";
          const applySlow = sReapplyBtn.getAttribute("data-apply-slow") === "true";
          const casterActorId = sReapplyBtn.getAttribute("data-caster-actor-id") || "";

          const RL = globalThis.CoriaRollLedger;
          const targetPre = await this.resolveActorFromUuidOrId(targetUuid, targetActorId);
          const beforeLayers = targetPre && RL?.captureActorVitalLayers ? RL.captureActorVitalLayers(targetPre) : null;

          await this.applySummonAttackEffect({
            targetUuid,
            targetActorId,
            damage,
            damageType,
            summonLabel,
            applySlow,
            casterActorId
          });

          const targetPost = await this.resolveActorFromUuidOrId(targetUuid, targetActorId);
          const afterLayers = targetPost && RL?.captureActorVitalLayers ? RL.captureActorVitalLayers(targetPost) : null;
          if (beforeLayers && afterLayers && RL?.computeDamageLayersDiff) {
            const freshLayers = RL.computeDamageLayersDiff(beforeLayers, afterLayers, damage);
            if (message?.flags?.["altarion-aitusa"]?.coriaCustomDamage) {
              message.flags["altarion-aitusa"].coriaCustomDamage.damageLayers = foundry.utils.deepClone(freshLayers);
            }
            if (targetPost) RL.pushActorDamageLayerEvent?.(targetPost, freshLayers, message?.id || "");
          }

          sReapplyBtn.disabled = true;
          const row = sReapplyBtn.closest(".altarion-arcane-armor-btn-row") || rootEl;
          const undoBtn = row.querySelector(".coria-summon-atk-undo-btn");
          if (undoBtn) {
            undoBtn.disabled = false;
            undoBtn.innerHTML = `<i class="fas fa-undo"></i> Undo (+${damage} HP${applySlow ? " & Speed" : ""})`;
          }
        });
      }

      // 7. Bind Kyrion's Dark Vitality Undo / Re-apply Buttons (Healing Inversion & Necrotic/Poison Absorption)
      for (const dvUndoBtn of rootEl.querySelectorAll(".coria-dv-undo-btn")) {
        if (dvUndoBtn.dataset.bound) continue;
        dvUndoBtn.dataset.bound = "true";
        dvUndoBtn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const targetUuid = dvUndoBtn.getAttribute("data-target-uuid") || "";
          const targetId = dvUndoBtn.getAttribute("data-target-actor-id") || "";
          const dmg = Math.max(0, Number(dvUndoBtn.getAttribute("data-damage") || 0));
          const target = await this.resolveActorFromUuidOrId(targetUuid, targetId);
          if (!target || !target.isOwner) {
            ui.notifications.warn("[Dark Vitality] Apenas o Mestre ou dono da ficha pode desfazer.");
            return;
          }
          if (dmg > 0) {
            const RL = globalThis.CoriaRollLedger;
            if (RL?.revertActorDamageLayered) {
              const revRes = await RL.revertActorDamageLayered(target, dmg, {
                mode: "undo",
                damageMessage: message
              });
              ui.notifications.info(
                `[Dark Vitality] Restored ${revRes?.summaryText || `+${dmg} HP`} to ${target.name} (Undone).`
              );
            } else {
              const curHp = Number(target.system?.attributes?.hp?.value ?? 0);
              const maxHp = Number(
                target.system?.attributes?.hp?.effectiveMax || target.system?.attributes?.hp?.max || curHp + dmg
              );
              await target.update(
                { "system.attributes.hp.value": Math.min(maxHp, curHp + dmg) },
                { altarionBypassWard: true, coriaDamageReactionInternal: true, coriaDarkVitalityBypass: true }
              );
            }
          }
          dvUndoBtn.disabled = true;
          dvUndoBtn.innerHTML = `<i class="fas fa-check"></i> Undone`;
          const row = dvUndoBtn.closest(".altarion-arcane-armor-btn-row") || rootEl;
          const reapply = row.querySelector(".coria-dv-reapply-btn");
          if (reapply) reapply.disabled = false;
        });
      }

      for (const dvReapplyBtn of rootEl.querySelectorAll(".coria-dv-reapply-btn")) {
        if (dvReapplyBtn.dataset.bound) continue;
        dvReapplyBtn.dataset.bound = "true";
        dvReapplyBtn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const targetUuid = dvReapplyBtn.getAttribute("data-target-uuid") || "";
          const targetId = dvReapplyBtn.getAttribute("data-target-actor-id") || "";
          const dmg = Math.max(0, Number(dvReapplyBtn.getAttribute("data-damage") || 0));
          const target = await this.resolveActorFromUuidOrId(targetUuid, targetId);
          if (!target || !target.isOwner) {
            ui.notifications.warn("[Dark Vitality] Apenas o Mestre ou dono da ficha pode reaplicar.");
            return;
          }
          if (dmg > 0) {
            const curTemp = Number(target.system?.attributes?.hp?.temp ?? 0);
            const curHp = Number(target.system?.attributes?.hp?.value ?? 0);
            const remAfterTemp = Math.max(0, dmg - curTemp);
            await target.update(
              {
                "system.attributes.hp.temp": Math.max(0, curTemp - dmg),
                "system.attributes.hp.value": Math.max(0, curHp - remAfterTemp)
              },
              { altarionBypassWard: true, coriaDamageReactionInternal: true, coriaDarkVitalityBypass: true }
            );
          }
          dvReapplyBtn.disabled = true;
          const row = dvReapplyBtn.closest(".altarion-arcane-armor-btn-row") || rootEl;
          const undo = row.querySelector(".coria-dv-undo-btn");
          if (undo) {
            undo.disabled = false;
            undo.innerHTML = `<i class="fas fa-undo"></i> Undo (+${dmg} HP)`;
          }
        });
      }

      for (const dvAbsorbUndo of rootEl.querySelectorAll(".coria-dv-absorb-undo-btn")) {
        if (dvAbsorbUndo.dataset.bound) continue;
        dvAbsorbUndo.dataset.bound = "true";
        dvAbsorbUndo.addEventListener("click", async (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const targetUuid = dvAbsorbUndo.getAttribute("data-target-uuid") || "";
          const targetId = dvAbsorbUndo.getAttribute("data-target-actor-id") || "";
          const prevHp = Math.max(0, Number(dvAbsorbUndo.getAttribute("data-prev-hp") || 0));
          const target = await this.resolveActorFromUuidOrId(targetUuid, targetId);
          if (!target || !target.isOwner) {
            ui.notifications.warn("[Dark Vitality] Apenas o Mestre ou dono da ficha pode desfazer.");
            return;
          }
          await target.update(
            { "system.attributes.hp.value": prevHp },
            { altarionBypassWard: true, coriaDamageReactionInternal: true, coriaDarkVitalityBypass: true }
          );
          dvAbsorbUndo.disabled = true;
          dvAbsorbUndo.innerHTML = `<i class="fas fa-check"></i> Undone (HP → ${prevHp})`;
        });
      }

      // 8. Bind Mass Healing Word Undo / Re-apply Buttons (Direct + GM Socket Relay for non-owned allies)
      for (const mhwUndoBtn of rootEl.querySelectorAll(".coria-mhw-undo-btn")) {
        if (mhwUndoBtn.dataset.bound) continue;
        mhwUndoBtn.dataset.bound = "true";
        mhwUndoBtn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const cardData = message?.flags?.["altarion-aitusa"]?.massHealingWordCard;
          const entries = Array.isArray(cardData?.entries) ? cardData.entries : [];
          if (!entries.length) return;

          const casterActor = cardData.casterActorId ? game.actors?.get(cardData.casterActorId) : null;
          const canOperate = Boolean(game.user?.isGM || casterActor?.isOwner);
          if (!canOperate) {
            ui.notifications.warn("[Mass Healing Word] Apenas o Mestre ou o conjurador pode desfazer esta cura.");
            return;
          }

          let undoneCount = 0;
          for (const entry of entries) {
            if (entry.darkVitalityInverted || Number(entry.appliedHpDelta || 0) <= 0) continue;
            const target = await this.resolveActorFromUuidOrId(entry.targetUuid, entry.targetActorId);
            if (!target) continue;
            const undoPayload = {
              targetUuid: entry.targetUuid || target.uuid,
              targetActorId: entry.targetActorId || target.id,
              appliedHpDelta: Number(entry.appliedHpDelta || 0),
              preHp: entry.preHp
            };
            if (target.isOwner) {
              await this._undoMassHealingWordOnTargetActor(target, undoPayload);
              undoneCount++;
            } else if (game.socket && game.users?.activeGM) {
              game.socket.emit("module.altarion-aitusa", {
                type: "coriaUndoMassHealingWord",
                params: undoPayload
              });
              undoneCount++;
            }
          }

          mhwUndoBtn.disabled = true;
          mhwUndoBtn.innerHTML = `<i class="fas fa-check"></i> Cura Desfeita`;
          const row = mhwUndoBtn.closest(".altarion-arcane-armor-btn-row") || rootEl;
          const reapply = row.querySelector(".coria-mhw-reapply-btn");
          if (reapply) reapply.disabled = false;
          if (undoneCount > 0) {
            ui.notifications.info(
              `[Mass Healing Word] Cura desfeita em ${undoneCount} alvo${undoneCount > 1 ? "s" : ""}.`
            );
          }
        });
      }

      for (const mhwReapplyBtn of rootEl.querySelectorAll(".coria-mhw-reapply-btn")) {
        if (mhwReapplyBtn.dataset.bound) continue;
        mhwReapplyBtn.dataset.bound = "true";
        mhwReapplyBtn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const cardData = message?.flags?.["altarion-aitusa"]?.massHealingWordCard;
          const entries = Array.isArray(cardData?.entries) ? cardData.entries : [];
          if (!entries.length) return;

          const casterActor = cardData.casterActorId ? game.actors?.get(cardData.casterActorId) : null;
          const canOperate = Boolean(game.user?.isGM || casterActor?.isOwner);
          if (!canOperate) {
            ui.notifications.warn("[Mass Healing Word] Apenas o Mestre ou o conjurador pode reaplicar esta cura.");
            return;
          }

          let reappliedCount = 0;
          for (const entry of entries) {
            if (entry.darkVitalityInverted) continue;
            const target = await this.resolveActorFromUuidOrId(entry.targetUuid, entry.targetActorId);
            if (!target) continue;
            const healPayload = {
              targetUuid: entry.targetUuid || target.uuid,
              targetActorId: entry.targetActorId || target.id,
              healAmount: Math.max(1, Number(entry.healAmount || cardData.rolledHeal || 1)),
              slotLevel: Number(cardData.slotLevel || 3),
              casterActorId: cardData.casterActorId || ""
            };
            if (target.isOwner) {
              await this._applyMassHealingWordToTargetActor(target, healPayload);
              reappliedCount++;
            } else if (game.socket && game.users?.activeGM) {
              game.socket.emit("module.altarion-aitusa", {
                type: "coriaApplyMassHealingWord",
                params: healPayload
              });
              reappliedCount++;
            }
          }

          mhwReapplyBtn.disabled = true;
          const row = mhwReapplyBtn.closest(".altarion-arcane-armor-btn-row") || rootEl;
          const undo = row.querySelector(".coria-mhw-undo-btn");
          if (undo) {
            undo.disabled = false;
            undo.innerHTML = `<i class="fas fa-undo"></i> Undo (Desfazer Cura)`;
          }
          if (reappliedCount > 0) {
            ui.notifications.info(
              `[Mass Healing Word] Cura reaplicada em ${reappliedCount} alvo${reappliedCount > 1 ? "s" : ""}!`
            );
          }
        });
      }

      // 9. Bind Concentration Broken Undo Button (Direct + GM Socket Relay for full multi-target restore)
      for (const concUndoBtn of rootEl.querySelectorAll(".coria-conc-undo-btn")) {
        if (concUndoBtn.dataset.bound) continue;
        concUndoBtn.dataset.bound = "true";
        const initialCard = message?.flags?.["altarion-aitusa"]?.concentrationBrokenCard;
        if (initialCard?.restored) {
          concUndoBtn.disabled = true;
          continue;
        }
        concUndoBtn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const freshMsg = message?.id ? game.messages?.get(message.id) || message : message;
          const cardState = freshMsg?.flags?.["altarion-aitusa"]?.concentrationBrokenCard;
          if (!cardState || cardState.restored) {
            concUndoBtn.disabled = true;
            return;
          }

          const casterActor = await this.resolveActorFromUuidOrId(cardState.actorUuid, cardState.actorId);
          const canOperate = Boolean(game.user?.isGM || casterActor?.isOwner);
          if (!canOperate) {
            ui.notifications.warn(
              "[Concentração] Apenas o Mestre ou o dono do personagem pode desfazer a quebra de concentração."
            );
            return;
          }

          concUndoBtn.disabled = true;
          concUndoBtn.innerHTML = `<i class="fas fa-spinner fa-spin"></i> Restaurando...`;

          if (!game.user?.isGM && game.users?.activeGM && game.socket && freshMsg?.id) {
            game.socket.emit("module.altarion-aitusa", {
              type: "coriaRestoreConcentration",
              params: {
                messageId: freshMsg.id,
                requestedBy: game.user?.name || "",
                requestedByUserId: game.user?.id || ""
              }
            });
            // Safety fallback: if the GM did not confirm within 6s, re-enable so the user isn't stuck
            setTimeout(() => {
              const latest = game.messages?.get(freshMsg.id);
              if (!latest?.flags?.["altarion-aitusa"]?.concentrationBrokenCard?.restored) {
                concUndoBtn.disabled = false;
                concUndoBtn.innerHTML = `<i class="fas fa-undo"></i> Undo (Restaurar Concentração)`;
                ui.notifications?.warn?.(
                  "[Concentração] Sem resposta do Mestre para restaurar. Tente novamente."
                );
              }
            }, 6000);
            return;
          }

          try {
            await this.restoreConcentrationFromCardMessage(freshMsg, {
              requestedBy: game.user?.name || "",
              requestedByUserId: game.user?.id || ""
            });
            if (!freshMsg?.isOwner) {
              concUndoBtn.disabled = true;
              concUndoBtn.classList.add("is-done");
              concUndoBtn.innerHTML = `<i class="fas fa-check"></i> Concentração Restaurada`;
            }
          } catch (err) {
            console.warn("[Altarion & Aitusa] Error restoring concentration:", err);
            concUndoBtn.disabled = false;
            concUndoBtn.innerHTML = `<i class="fas fa-undo"></i> Undo (Restaurar Concentração)`;
            ui.notifications?.error?.("[Concentração] Erro ao restaurar concentração. Veja o console.");
          }
        });
      }
    };

    Hooks.on("renderChatMessageHTML", onRender);
  }

  /* -------------------------------------------------------------------------- */
  /*  SPIRITUAL WEAPON (Flinn) & TENTACLE OF THE DEEPS (Parva)                  */
  /*  Interactive Map Space Placement, Token Spawning & Double-Click Attack     */
  /* -------------------------------------------------------------------------- */

}
