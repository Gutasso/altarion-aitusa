/**
 * AltarionAutomationManager Domain Slice: DialogAndActivityHooksMixin
 * Attached directly onto AltarionAutomationManager via static mixin descriptors.
 */

import { CoriaAuraEngine } from "../aura-engine.js";
import { CoriaRollLedger } from "../roll-ledger.js";

export class DialogAndActivityHooksMixin {
  /* -------------------------------------------- */
  /*  Spell Qualifying & Target Helpers           */
  /* -------------------------------------------- */

  static isSpellEligibleForLinkedCasting(item, activity) {
    if (!item || item.type !== "spell") return false;
    const rangeUnits = String(activity?.range?.units || item.system?.range?.units || "").toLowerCase();
    const affectsType = String(activity?.target?.affects?.type || item.system?.target?.affects?.type || "").toLowerCase();
    const affectsCount = String(activity?.target?.affects?.count ?? item.system?.target?.affects?.count ?? "1").trim();
    const templateType = String(activity?.target?.template?.type || item.system?.target?.template?.type || "").toLowerCase();

    // All Self spells (even if they have a self-emanation or no explicit target type) qualify
    if (rangeUnits === "self" || affectsType === "self") return true;
    if (templateType) return false;
    if (
      ["creature", "ally", "willing", "any", ""].includes(affectsType) &&
      (affectsCount === "" || affectsCount === "1" || Number(affectsCount) === 1)
    ) {
      return true;
    }
    return false;
  }

  /**
   * Select both Altarion and Aitusa as targets on the active canvas (and return both actors & tokens)
   */
  static selectAltarionAndAitusaTargets(altarion = null, aitusa = null) {
    altarion = altarion || this.getAltarionActor();
    aitusa = aitusa || this.getAitusaActor();

    const altarionTok = this.getActorCanvasToken(altarion);
    const aitusaTok = this.getActorCanvasToken(aitusa);

    try {
      if (altarionTok?.setTarget) {
        altarionTok.setTarget(true, { user: game.user, releaseOthers: false, groupSelection: true });
      }
      if (aitusaTok?.setTarget) {
        aitusaTok.setTarget(true, { user: game.user, releaseOthers: false, groupSelection: true });
      }
      if (game.user?.updateTokenTargets) {
        const currentIds = new Set(Array.from(game.user.targets || []).map(t => t.id));
        if (altarionTok) currentIds.add(altarionTok.id);
        if (aitusaTok) currentIds.add(aitusaTok.id);
        if (currentIds.size > 0) {
          game.user.updateTokenTargets(Array.from(currentIds));
        }
      }
    } catch (err) {
      console.warn("[Altarion & Aitusa] Could not set canvas token targets for Linked Casting:", err);
    }

    const recipientSet = new Set();
    for (const tok of game.user?.targets || []) {
      if (tok?.actor) recipientSet.add(tok.actor);
    }
    if (altarion) recipientSet.add(altarion);
    if (aitusa) recipientSet.add(aitusa);

    return {
      recipientActors: Array.from(recipientSet),
      altarionTok,
      aitusaTok
    };
  }

  /**
   * Determine if a given spell/activity roll belongs to an active Linked Casting cast
   */
  static isRollFromLinkedCasting(item) {
    if (!item || item.type !== "spell") return false;
    const itemNameLower = item.name?.trim().toLowerCase().replace(/’/g, "'");

    // 1. Check in-memory tracker (within 2 minutes)
    if (
      this._activeLinkedCast &&
      Date.now() - (this._activeLinkedCast.timestamp || 0) < 120000 &&
      (this._activeLinkedCast.itemId === item.id || this._activeLinkedCast.itemNameLower === itemNameLower)
    ) {
      return true;
    }

    // 2. Check recent ChatMessages for this spell that have the linkedCastingUsed flag
    const allMsgs = game.messages?.contents || Array.from(game.messages || []);
    const recentMsgs = allMsgs.slice(-15).reverse();
    for (const msg of recentMsgs) {
      const linkedFlag = msg.flags?.["altarion-aitusa"]?.linkedCastingUsed;
      if (!linkedFlag) continue;
      const dndItem = msg.flags?.dnd5e?.item;
      const msgItemId = dndItem?.id || dndItem?._id || (typeof msg.flags?.dnd5e?.use?.itemUuid === "string" && msg.flags.dnd5e.use.itemUuid.split(".").pop());
      if (msgItemId === item.id || linkedFlag.spellNameLower === itemNameLower) {
        if (Date.now() - Number(msg.timestamp || 0) < 120000) {
          return true;
        }
      }
    }

    return false;
  }

  /**
   * Apply a spell's ActiveEffects (or create a duration buff status effect for Self/buff spells without embedded effects)
   * to both Altarion and Aitusa when Linked Casting is used.
   */
  static async applyLinkedCastingSpellEffects(item, activity, recipientActors) {
    if (!item || !recipientActors?.length) return;
    const itemNameLower = item.name?.trim().toLowerCase().replace(/’/g, "'");

    // Skip pure instant Temp HP spells or spells with dedicated custom status handlers
    if (
      itemNameLower === "altarion's echoing ward" ||
      itemNameLower === "false life" ||
      itemNameLower === "armor of agathys" ||
      itemNameLower === "arcane armor" ||
      itemNameLower === "shadow armor" ||
      itemNameLower === "abjuration bulwark" ||
      itemNameLower === "aid" ||
      itemNameLower === "bless" ||
      itemNameLower === "blur" ||
      itemNameLower === "mirror image" ||
      itemNameLower === "heroism" ||
      itemNameLower === "longstrider" ||
      itemNameLower === "spirit shroud" ||
      itemNameLower === "spirit guardians" ||
      itemNameLower === "warding bond" ||
      itemNameLower === "shield" ||
      itemNameLower === "silvery barbs" ||
      item.flags?.["altarion-aitusa"]?.isArcaneArmorSpell ||
      item.flags?.["altarion-aitusa"]?.isShadowArmorSpell ||
      item.flags?.["altarion-aitusa"]?.isArmorOfAgathysSpell ||
      item.flags?.["altarion-aitusa"]?.isAbjurationBulwarkSpell
    ) {
      return;
    }

    // 1. If the spell has embedded ActiveEffects in item.effects, apply them to all recipients (Altarion & Aitusa)
    const embeddedEffects = Array.from(item.effects || []);
    if (embeddedEffects.length > 0) {
      for (const targetActor of recipientActors) {
        if (!targetActor) continue;
        for (const eff of embeddedEffects) {
          const alreadyHas = targetActor.effects.some(
            e => !e.disabled && (e.name === eff.name || e.origin === item.uuid)
          );
          if (!alreadyHas) {
            const effData = eff.toObject();
            delete effData._id;
            effData.disabled = false;
            effData.transfer = false;
            effData.origin = item.uuid;
            if (targetActor.isOwner) {
              await targetActor.createEmbeddedDocuments("ActiveEffect", [effData], {
                altarionLinkedMirror: true
              });
            }
          }
        }
      }
      return;
    }

    // 2. If the spell has no embedded ActiveEffects, but has a duration (round, turn, minute, hour, day),
    //    create an ActiveEffect representing the spell buff on both Altarion and Aitusa
    const durUnits = String(activity?.duration?.units || item.system?.duration?.units || "").toLowerCase();
    const durVal = Number(activity?.duration?.value || item.system?.duration?.value || 1) || 1;
    if (!["round", "turn", "minute", "hour", "day"].includes(durUnits)) return;

    let durationSeconds = null;
    let durationRounds = null;
    let durationTurns = null;
    if (durUnits === "round") {
      durationRounds = durVal;
      durationSeconds = durVal * 6;
    } else if (durUnits === "turn") {
      durationTurns = durVal;
      durationSeconds = 6;
    } else if (durUnits === "minute") {
      durationSeconds = durVal * 60;
      durationRounds = durVal * 10;
    } else if (durUnits === "hour") {
      durationSeconds = durVal * 3600;
    } else if (durUnits === "day") {
      durationSeconds = durVal * 86400;
    }

    // Add known mechanical changes for common Self/1-creature spells if they lacked embedded ActiveEffects
    const changes = [];
    if (itemNameLower === "shield") {
      changes.push({
        key: "system.attributes.ac.bonus",
        mode: CONST.ACTIVE_EFFECT_MODES.ADD,
        value: "+5",
        priority: 20
      });
    } else if (itemNameLower === "haste" || itemNameLower === "shield of faith") {
      changes.push({
        key: "system.attributes.ac.bonus",
        mode: CONST.ACTIVE_EFFECT_MODES.ADD,
        value: "+2",
        priority: 20
      });
    } else if (itemNameLower === "longstrider") {
      changes.push({
        key: "system.attributes.movement.walk",
        mode: CONST.ACTIVE_EFFECT_MODES.ADD,
        value: "+10",
        priority: 20
      });
    }

    const statusSlug = `linked-spell-${itemNameLower.replace(/[^a-z0-9]+/g, "-")}`;
    for (const targetActor of recipientActors) {
      if (!targetActor) continue;
      await this.applyOrUpdateStatusEffect(targetActor, {
        statusId: statusSlug,
        name: `${item.name} (Linked Casting)`,
        img: item.img || "modules/altarion-aitusa/dr_icons/ancestral-spellcasting.jpg",
        description: item.system?.description?.value || `<p>Affected by <strong>${item.name}</strong> via Linked Casting.</p>`,
        changes,
        durationSeconds,
        durationRounds,
        durationTurns,
        extraFlags: { isLinkedSpellEffect: true, spellId: item.id }
      }, { allowGmRelay: true });
    }
  }

  /* -------------------------------------------- */
  /*  Activity Usage Dialog Injection             */
  /* -------------------------------------------- */

  static registerDialogHooks() {
    Hooks.on("renderActivityUsageDialog", (dialog, html) => {
      try {
        const actor = dialog?.actor;
        const item = dialog?.item;
        const activity = dialog?.activity;
        if (!actor || !item || !activity) return;

        const rootEl = html instanceof HTMLElement ? html : html?.[0];
        if (!rootEl) return;

        // 1. AITUSA SPELLCASTING: Draconic Focus option to consume Altarion's Spell Slot
        //    Restricted to Action or Bonus Action spells (Aitusa casts them using her Action on her turn).
        if (this.isAitusa(actor) && item.type === "spell" && Number(item.system?.level || 0) > 0) {
          const altarion = this.getAltarionActor();
          const riderLvl = this.getRiderLevel(altarion);
          const hasDraconicFocus =
            Boolean(altarion) &&
            (riderLvl >= 7 ||
              altarion.items.some(i => i.type === "feat" && i.name?.trim().toLowerCase() === "draconic focus"));
          const isFocusTimeEligible = this.isSpellEligibleForDraconicFocus(item);
          if (altarion && hasDraconicFocus) {
            const resolveSelectedSpellLevel = () => {
              const baseLvl = Math.max(1, Number(item.system?.level || 1));
              const slotSelect = rootEl.querySelector('select[name="spell.slot"]');
              const rawSlotVal = slotSelect?.value || dialog.config?.spell?.slot || "";
              if (typeof rawSlotVal === "string" && rawSlotVal) {
                if (rawSlotVal === "pact") {
                  return Math.max(
                    baseLvl,
                    Number(altarion.system?.spells?.pact?.level || actor.system?.spells?.pact?.level || baseLvl)
                  );
                }
                const m = /^spell(\d+)$/i.exec(rawSlotVal);
                if (m) return Math.max(baseLvl, Number(m[1]));
                const num = Number(rawSlotVal);
                if (Number.isFinite(num) && num >= baseLvl) return num;
              }
              const scalingInput = rootEl.querySelector('[name="scaling"]');
              if (scalingInput && scalingInput.value !== undefined && scalingInput.value !== "") {
                const sc = Number(scalingInput.value || 0);
                if (Number.isFinite(sc)) return Math.max(baseLvl, baseLvl + sc);
              }
              if (dialog.config?.scaling) {
                return Math.max(baseLvl, baseLvl + Number(dialog.config.scaling || 0));
              }
              return baseLvl;
            };

            let wrapper = rootEl.querySelector(".altarion-draconic-focus-opt");
            if (!wrapper) {
              wrapper = document.createElement("fieldset");
              wrapper.className = "altarion-draconic-focus-opt";
              wrapper.style.margin = "6px 0";
              wrapper.style.border = "1px solid rgba(139, 92, 246, 0.5)";
              wrapper.style.borderRadius = "6px";
              wrapper.style.padding = "6px 10px";
              wrapper.style.background = "rgba(88, 28, 135, 0.15)";
              wrapper.innerHTML = `
                <legend class="altarion-df-legend" style="color: #c4b5fd; font-weight: 700; font-size: 12px;"></legend>
                <div class="form-group">
                  <label class="checkbox" style="display: flex; align-items: center; gap: 6px; cursor: pointer;">
                    <input type="checkbox" name="altarionConsumeSlot">
                    <span class="altarion-df-label-text"></span>
                  </label>
                </div>
              `;

              const checkbox = wrapper.querySelector('input[name="altarionConsumeSlot"]');
              checkbox?.addEventListener("change", (ev) => {
                const checked = Boolean(ev.currentTarget.checked);
                dialog.config.consumeAltarionSlot = checked;
                const ownSlotCheckbox = rootEl.querySelector('input[name="consume.spellSlot"]');
                if (ownSlotCheckbox && checked) {
                  ownSlotCheckbox.checked = false;
                  if (typeof dialog.config.consume === "object" && dialog.config.consume) {
                    dialog.config.consume.spellSlot = false;
                  }
                }
              });

              const footer = rootEl.querySelector("footer, .form-footer");
              if (footer) footer.insertAdjacentElement("beforebegin", wrapper);
              else rootEl.querySelector("form")?.appendChild(wrapper);
            }

            const refreshDraconicFocusBox = () => {
              const spellLvl = resolveSelectedSpellLevel();
              const slotObj = altarion.system?.spells?.[`spell${spellLvl}`];
              const availSlots = Number(slotObj?.value || 0);
              const maxSlots = Number(slotObj?.max || 0);

              const focusItem = altarion.items.find(
                i => i.type === "feat" && i.name?.trim().toLowerCase() === "draconic focus"
              );
              const focusMax = Math.max(
                1,
                Number(focusItem?.system?.uses?.max || altarion.system?.abilities?.int?.mod || 3)
              );
              const focusSpent = Math.clamp(Number(focusItem?.system?.uses?.spent || 0), 0, focusMax);
              const focusAvail = Math.max(0, focusMax - focusSpent);
              const canUseFocus = isFocusTimeEligible && availSlots > 0 && focusAvail > 0;

              const legendEl = wrapper.querySelector(".altarion-df-legend");
              if (legendEl) {
                legendEl.innerHTML = `<i class="fas fa-dragon"></i> Draconic Focus (${focusAvail}/${focusMax} uses left)`;
              }
              const textEl = wrapper.querySelector(".altarion-df-label-text");
              if (textEl) {
                textEl.innerHTML = isFocusTimeEligible
                  ? `Consume <strong>Altarion's Level ${spellLvl} Spell Slot</strong> (${availSlots}/${maxSlots} available) &amp; 1 <strong>Draconic Focus</strong> use (${focusAvail}/${focusMax})`
                  : `<span style="color:#fca5a5;">Draconic Focus permite apenas magias de <strong>Ação</strong> ou <strong>Ação Bônus</strong> (conjuradas com a Ação da Aitusa).</span>`;
              }
              const checkbox = wrapper.querySelector('input[name="altarionConsumeSlot"]');
              if (checkbox) {
                checkbox.disabled = !canUseFocus;
                if (!canUseFocus && checkbox.checked) {
                  checkbox.checked = false;
                  dialog.config.consumeAltarionSlot = false;
                } else {
                  checkbox.checked = Boolean(dialog.config?.consumeAltarionSlot) && canUseFocus;
                }
              }
            };

            refreshDraconicFocusBox();

            for (const ctrl of rootEl.querySelectorAll('select[name="spell.slot"], [name="scaling"]')) {
              if (ctrl.dataset.boundDraconicFocusSync) continue;
              ctrl.dataset.boundDraconicFocusSync = "true";
              ctrl.addEventListener("change", refreshDraconicFocusBox);
              ctrl.addEventListener("input", refreshDraconicFocusBox);
            }
          }
        }

        // 2. ALTARION SPELLCASTING: Linked Casting option to also target Aitusa
        if (this.isAltarion(actor) && this.isSpellEligibleForLinkedCasting(item, activity)) {
          const aitusa = this.getAitusaActor();
          const riderLvl = this.getRiderLevel(actor);
          if (aitusa && riderLvl >= 3 && !rootEl.querySelector(".altarion-linked-casting-opt")) {
            const maxCharges = Math.max(1, Number(aitusa.system?.abilities?.int?.mod ?? 3));
            const curCharges = Number(actor.system?.resources?.secondary?.value ?? maxCharges);
            const isChecked = Boolean(dialog.config?.useLinkedCasting);

            const altarionTok = this.getActorCanvasToken(actor);
            const aitusaTok = this.getActorCanvasToken(aitusa);
            const distFt = this.getTokenDistanceFt(altarionTok, aitusaTok);
            const distText = distFt !== null ? `${distFt} ft away` : "within 30 ft";

            const wrapper = document.createElement("fieldset");
            wrapper.className = "altarion-linked-casting-opt";
            wrapper.style.margin = "6px 0";
            wrapper.style.border = "1px solid rgba(96, 165, 250, 0.5)";
            wrapper.style.borderRadius = "6px";
            wrapper.style.padding = "6px 10px";
            wrapper.style.background = "rgba(30, 58, 138, 0.15)";
            wrapper.innerHTML = `
              <legend style="color: #93c5fd; font-weight: 700; font-size: 12px;">
                <i class="fas fa-link"></i> Linked Casting (Ancestral Spellcasting)
              </legend>
              <div class="form-group">
                <label class="checkbox" style="display: flex; align-items: center; gap: 6px; cursor: pointer;">
                  <input type="checkbox" name="altarionUseLinkedCasting" ${isChecked ? "checked" : ""} ${curCharges <= 0 ? "disabled" : ""}>
                  <span>Also target <strong>${aitusa.name}</strong> (${distText}) — Consumes 1 <strong>Linked Casting</strong> (${curCharges}/${maxCharges} left)</span>
                </label>
              </div>
            `;

            const checkbox = wrapper.querySelector('input[name="altarionUseLinkedCasting"]');
            checkbox?.addEventListener("change", (ev) => {
              const checked = Boolean(ev.currentTarget.checked);
              dialog.config.useLinkedCasting = checked;
              if (checked) {
                this.selectAltarionAndAitusaTargets(actor, aitusa);
              }
            });

            const footer = rootEl.querySelector("footer, .form-footer");
            if (footer) footer.insertAdjacentElement("beforebegin", wrapper);
            else rootEl.querySelector("form")?.appendChild(wrapper);
          }
        }

        // 3. Suppress MeasuredTemplate checkbox for CoriaAuraEngine / custom-automated spells (Spirit Guardians, Spirit Shroud, Spiritual Weapon, Tentacle of the Deeps, Aid, etc.)
        const dlgSpellName = item.name?.trim().toLowerCase().replace(/’/g, "'") || "";
        if (
          (item.type === "spell" &&
            [
              "spirit guardians",
              "spirit shroud",
              "spiritual weapon",
              "aid",
              "mass healing word",
              "palavra curativa em massa",
              "warding bond",
              "arcane armor",
              "shadow armor",
              "armor of agathys",
              "abjuration bulwark"
            ].includes(dlgSpellName)) ||
          dlgSpellName === "tentacle of the deeps"
        ) {
          if (dialog.config) {
            dialog.config.create ??= {};
            dialog.config.create.measuredTemplate = false;
          }
          const tplInput = rootEl.querySelector('input[name="create.measuredTemplate"]');
          if (tplInput) {
            tplInput.checked = false;
            const grp = tplInput.closest(".form-group") || tplInput.parentElement;
            if (grp) grp.style.display = "none";
          }
        }
      } catch (err) {
        console.warn("[Altarion & Aitusa] Error injecting ActivityUsageDialog options:", err);
      }
    });
  }

  /* -------------------------------------------- */
  /*  Activity Pre/Post & Consumption Hooks       */
  /* -------------------------------------------- */

  static registerActivityHooks() {
    // 1. Pre-use activity: Sanitize fixed-value & aura spells (Aid, Arcane Armor, Shadow Armor, Armor of Agathys,
    //    Abjuration Bulwark, Spirit Shroud, Spirit Guardians, Spiritual Weapon, Warding Bond, Tentacle of the Deeps)
    //    so they NEVER trigger an unnecessary healing/damage roll dialog, MeasuredTemplate placement prompt, or duplicate compendium ActiveEffect!
    Hooks.on("dnd5e.preUseActivity", async (activity, usageConfig, dialogConfig) => {
      const item = activity?.item;
      const actor = item?.actor;
      if (!item || !actor) return;

      const itemNameLower = item.name?.trim().toLowerCase().replace(/’/g, "'") || "";
      const isNoRollOrAuraSpell =
        (item.type === "spell" &&
          (itemNameLower === "spirit guardians" ||
            itemNameLower === "spirit shroud" ||
            itemNameLower === "spiritual weapon" ||
            itemNameLower === "aid" ||
            itemNameLower === "ajuda" ||
            Boolean(item.flags?.["altarion-aitusa"]?.isAutomatedAidSpell) ||
            this.isMassHealingWordSpell(item) ||
            itemNameLower === "warding bond" ||
            itemNameLower === "blur" ||
            itemNameLower === "mirror image" ||
            itemNameLower === "heroism" ||
            itemNameLower === "bless" ||
            itemNameLower === "longstrider" ||
            this.isHexSpell(item) ||
            itemNameLower === "arcane armor" ||
            itemNameLower === "shadow armor" ||
            itemNameLower === "armor of agathys" ||
            itemNameLower === "abjuration bulwark" ||
            Boolean(item.flags?.["altarion-aitusa"]?.isArcaneArmorSpell) ||
            Boolean(item.flags?.["altarion-aitusa"]?.isShadowArmorSpell) ||
            Boolean(item.flags?.["altarion-aitusa"]?.isArmorOfAgathysSpell) ||
            Boolean(item.flags?.["altarion-aitusa"]?.isAbjurationBulwarkSpell) ||
            Boolean(item.flags?.["altarion-aitusa"]?.isSpiritualWeaponSpell))) ||
        (item.type === "feat" &&
          (itemNameLower === "tentacle of the deeps" ||
            itemNameLower === "shadow summoning" ||
            itemNameLower === "ancestral ward" ||
            itemNameLower === "hexblade's curse" ||
            itemNameLower === "hexblades curse" ||
            itemNameLower.includes("abjurer's echo") ||
            Boolean(item.flags?.["altarion-aitusa"]?.isTentacleOfTheDeepsFeat)));

      if (isNoRollOrAuraSpell) {
        // 1a. Prevent MeasuredTemplate placement on cast (CoriaAuraEngine & Summon Token placement handle map visuals!)
        if (usageConfig) {
          usageConfig.create ??= {};
          usageConfig.create.measuredTemplate = false;
        }

        // 1b. Prevent HealActivity / DamageActivity / SaveActivity / AttackActivity from opening a second Roll Dialog after the Cast Spell dialog
        if (activity && typeof activity === "object") {
          activity._triggerSubsequentActions = async () => {};
        }
        if (itemNameLower === "ancestral ward" && dialogConfig) {
          dialogConfig.configure = false;
        }

        try {
          if (actor.isOwner) {
            if (itemNameLower === "spiritual weapon") {
              await globalThis.FlinnManager?.ensureSpiritualWeaponConfigured?.(actor);
            } else if (
              (itemNameLower === "aid" ||
                itemNameLower === "ajuda" ||
                Boolean(item.flags?.["altarion-aitusa"]?.isAutomatedAidSpell)) &&
              this.isFlinn(actor)
            ) {
              await globalThis.FlinnManager?.ensureAidSpellConfigured?.(actor);
            } else if (this.isMassHealingWordSpell(item)) {
              const detectedBase = this.detectMassHealingWordBaseDice(item);
              if (item.id) this._mhwDetectedBaseDice.set(item.id, detectedBase);
              if (this.isFlinn(actor)) {
                await globalThis.FlinnManager?.ensureMassHealingWordSpellConfigured?.(actor);
              }
            } else if (itemNameLower === "tentacle of the deeps") {
              await globalThis.ParvaManager?.ensureTentacleOfTheDeepsConfigured?.(actor);
            } else if (itemNameLower.includes("abjurer's echo")) {
              await this.sanitizeAbjurersEchoItem(item);
            } else if (itemNameLower === "longstrider") {
              await this.ensureLongstriderSpellIsRitual(item);
            }

            // 1c. Delete any raw compendium embedded ActiveEffects on the spell item so dnd5e never applies duplicates
            const rawEffectIds = Array.from(item.effects || []).map(e => e.id).filter(Boolean);
            if (rawEffectIds.length > 0) {
              await item.deleteEmbeddedDocuments("ActiveEffect", rawEffectIds);
            }

            // 1d. Clear template type on Spirit Guardians / Spirit Shroud / Spiritual Weapon / Tentacle of the Deeps and clear heal/damage formulas on fixed buff spells
            const itemUpdates = {};
            if (
              (itemNameLower === "spirit guardians" ||
                itemNameLower === "spirit shroud" ||
                itemNameLower === "spiritual weapon" ||
                itemNameLower === "tentacle of the deeps") &&
              item.system?.target?.template?.type
            ) {
              itemUpdates["system.target.template.type"] = "";
            }

            if (item.system?.activities && itemNameLower !== "spirit guardians") {
              const entries =
                typeof item.system.activities.entries === "function"
                  ? Array.from(item.system.activities.entries())
                  : Object.entries(item.system.activities);
              for (const [actId, actDoc] of entries) {
                if (!actDoc) continue;
                const hasDmgParts = Array.isArray(actDoc.damage?.parts) && actDoc.damage.parts.length > 0;
                const hasHealBonus = Boolean(actDoc.healing?.bonus || actDoc.healing?.number || actDoc.healing?.custom?.formula);
                if (hasDmgParts || hasHealBonus) {
                  itemUpdates[`system.activities.${actId}.damage.parts`] = [];
                  itemUpdates[`system.activities.${actId}.healing.bonus`] = "";
                  itemUpdates[`system.activities.${actId}.healing.number`] = null;
                  itemUpdates[`system.activities.${actId}.healing.denomination`] = null;
                  itemUpdates[`system.activities.${actId}.healing.custom.enabled`] = false;
                  itemUpdates[`system.activities.${actId}.healing.custom.formula`] = "";
                }
              }
            }
            if (!foundry.utils.isEmpty(itemUpdates)) {
              await item.update(itemUpdates);
            }
          }
        } catch (_e) {
          // ignore
        }
      }

      // If Altarion is casting a Self / 1-creature spell that normally skips the configuration dialog (e.g. Self spell or cantrip),
      // force the dialog to open if Linked Casting charges are available so the player can toggle Linked Casting
      if (
        this.isAltarion(actor) &&
        this.isSpellEligibleForLinkedCasting(item, activity) &&
        Number(actor.system?.resources?.secondary?.value ?? 0) > 0 &&
        dialogConfig
      ) {
        usageConfig.hasConsumption = true;
        dialogConfig.configure = true;
      }

      // Evoker's Echo (Forceful Step): Place a 5 ft circular template centered on Altarion and target creatures inside
      if (this.isAltarion(actor) && itemNameLower.includes("evoker's echo")) {
        await this.placeSelfRadiusTemplate(actor, 5, { excludeSelf: true });
      }

      // Shadow Blast (Kyrion): Dynamically apply Eldritch Spear range (300 ft vs 120 ft)
      if (item.flags?.["altarion-aitusa"]?.isShadowBlastSpell || itemNameLower === "shadow blast") {
        const hasEldritchSpear = Boolean(
          actor.items?.some(i => i.type === "feat" && i.name?.trim().toLowerCase().includes("eldritch spear"))
        );
        const targetRange = hasEldritchSpear ? 300 : 120;
        if (Number(item.system?.range?.value) !== targetRange && actor.isOwner) {
          await item.update({
            "system.range.value": targetRange,
            "system.activities.shadowBlastAtk01.range.value": targetRange
          });
        }
      }
    });

    // 2. Pre-Activity Consumption: Handle Draconic Focus (Altarion slot) & Linked Casting resource consumption
    Hooks.on("dnd5e.preActivityConsumption", async (activity, usageConfig, messageConfig) => {
      const item = activity?.item;
      const actor = item?.actor;
      if (!item || !actor) return;

      // Record exact effective spell slot level before consumption mutates usageConfig
      if (item.type === "spell") {
        const itemNameLower = item.name?.trim().toLowerCase().replace(/’/g, "'") || "";
        if (
          [
            "spirit guardians",
            "spirit shroud",
            "spiritual weapon",
            "aid",
            "mass healing word",
            "palavra curativa em massa",
            "warding bond",
            "blur",
            "mirror image",
            "heroism",
            "bless",
            "longstrider",
            "arcane armor",
            "shadow armor",
            "armor of agathys",
            "abjuration bulwark"
          ].includes(itemNameLower)
        ) {
          if (usageConfig) {
            usageConfig.create ??= {};
            usageConfig.create.measuredTemplate = false;
          }
          if (activity && typeof activity === "object") {
            activity._triggerSubsequentActions = async () => {};
          }
        }

        const slotLevel = this.getEffectiveSpellSlotLevel(actor, item, usageConfig, null, activity);
        const preSlotsSnapshot = {};
        for (let lvl = 1; lvl <= 9; lvl++) {
          const sk = `spell${lvl}`;
          if (actor.system?.spells?.[sk]) {
            preSlotsSnapshot[sk] = Number(actor.system.spells[sk].value ?? 0);
          }
        }
        if (actor.system?.spells?.pact) {
          preSlotsSnapshot.pact = Number(actor.system.spells.pact.value ?? 0);
        }
        const consumeFlag =
          usageConfig?.consume === true ||
          (typeof usageConfig?.consume === "object" && usageConfig?.consume?.spellSlot !== false);
        const intendedSlotKey =
          typeof usageConfig?.spell?.slot === "string" && usageConfig.spell.slot
            ? usageConfig.spell.slot
            : slotLevel >= 1
              ? `spell${slotLevel}`
              : "";

        this._lastSpellCastContext = {
          actorId: actor.id,
          itemId: item.id,
          itemNameLower,
          school: String(item.system?.school || "").toLowerCase(),
          baseLevel: Number(item.system?.level || 0),
          slotLevel,
          consumeSpellSlot: Boolean(consumeFlag),
          intendedSlotKey,
          preSlotsSnapshot,
          useLinkedCasting: Boolean(usageConfig?.useLinkedCasting),
          timestamp: Date.now()
        };
        if (messageConfig) {
          foundry.utils.setProperty(messageConfig, "data.flags.altarion-aitusa.castSlotLevel", slotLevel);
        }
      }

      // A. Aitusa consuming Altarion's Spell Slot via Draconic Focus
      if (this.isAitusa(actor) && usageConfig?.consumeAltarionSlot) {
        const altarion = this.getAltarionActor();
        if (!altarion) return;

        if (!this.isSpellEligibleForDraconicFocus(item)) {
          ui.notifications.warn(
            `[Draconic Focus] Aitusa só pode canalizar magias com tempo de conjuração de Ação ou Ação Bônus (usando sua Ação).`
          );
          return false;
        }

        const focusItem = altarion.items.find(
          i => i.type === "feat" && i.name?.trim().toLowerCase() === "draconic focus"
        );
        const focusMax = Math.max(
          1,
          Number(focusItem?.system?.uses?.max || altarion.system?.abilities?.int?.mod || 3)
        );
        const focusSpent = Math.clamp(Number(focusItem?.system?.uses?.spent || 0), 0, focusMax);
        const focusAvail = Math.max(0, focusMax - focusSpent);
        if (focusAvail <= 0) {
          ui.notifications.warn(`[Draconic Focus] No Draconic Focus uses remaining (0/${focusMax})!`);
          return false;
        }

        const effectiveLevel = this.getEffectiveSpellSlotLevel(actor, item, usageConfig, null, activity);
        const slotKey = usageConfig.spell?.slot || `spell${effectiveLevel}`;
        const slotObj = altarion.system?.spells?.[slotKey];
        const curSlots = Number(slotObj?.value || 0);

        if (curSlots <= 0) {
          ui.notifications.warn(
            `[Draconic Focus] ${altarion.name} has no Level ${effectiveLevel} spell slots remaining!`
          );
          return false;
        }

        // Prevent Aitusa from consuming her own spell slot
        if (usageConfig.consume === true) {
          usageConfig.consume = { resources: true, spellSlot: false };
        } else if (typeof usageConfig.consume === "object" && usageConfig.consume) {
          usageConfig.consume.spellSlot = false;
        }

        if (focusItem) {
          await focusItem.update({ "system.uses.spent": Math.min(focusMax, focusSpent + 1) });
        }
        await altarion.update({
          [`system.spells.${slotKey}.value`]: Math.max(0, curSlots - 1)
        });
        await this.syncAltarionAitusaSpellSlots(altarion, actor);

        foundry.utils.setProperty(
          messageConfig,
          "data.flags.altarion-aitusa.draconicFocusUsed",
          {
            altarionName: altarion.name,
            slotLevel: slotObj?.level || effectiveLevel,
            remainingFocus: Math.max(0, focusAvail - 1),
            maxFocus: focusMax
          }
        );
      }

      // B. Altarion using Linked Casting to also target Aitusa
      if (this.isAltarion(actor) && usageConfig?.useLinkedCasting) {
        const aitusa = this.getAitusaActor();
        const curCharges = Number(actor.system?.resources?.secondary?.value ?? 0);
        if (curCharges <= 0) {
          ui.notifications.warn("[Linked Casting] No Linked Casting uses remaining!");
          return false;
        }

        const altarionTok = this.getActorCanvasToken(actor);
        const aitusaTok = this.getActorCanvasToken(aitusa);
        const distFt = this.getTokenDistanceFt(altarionTok, aitusaTok);
        if (distFt !== null && distFt > 30) {
          ui.notifications.warn(
            `[Linked Casting] ${aitusa?.name || "Aitusa"} is ${distFt} ft away (must be within 30 ft)!`
          );
          return false;
        }

        await actor.update({
          "system.resources.secondary.value": Math.max(0, curCharges - 1)
        });

        // Automatically select both Altarion and Aitusa as targets on the canvas and record active Linked Cast
        const { recipientActors, altarionTok: altTok, aitusaTok: aitTok } = this.selectAltarionAndAitusaTargets(
          actor,
          aitusa
        );

        this._activeLinkedCast = {
          itemId: item.id,
          itemNameLower: item.name?.trim().toLowerCase().replace(/’/g, "'"),
          actorId: actor.id,
          recipientActorIds: recipientActors.map(a => a.id),
          timestamp: Date.now()
        };

        // Ensure both Altarion and Aitusa are listed in the chat message's dnd5e targets (even for Self spells)
        const existingTargets = Array.isArray(foundry.utils.getProperty(messageConfig, "data.flags.dnd5e.targets"))
          ? [...foundry.utils.getProperty(messageConfig, "data.flags.dnd5e.targets")]
          : [];
        for (const [act, tok] of [
          [actor, altTok],
          [aitusa, aitTok]
        ]) {
          if (!act) continue;
          const uuid = tok?.actor?.uuid || act.uuid;
          if (!existingTargets.some(t => t.uuid === uuid || t.name === act.name)) {
            existingTargets.push({
              name: tok?.name || act.name,
              img: tok?.document?.texture?.src || act.img,
              uuid,
              ac: act.system?.attributes?.ac?.value ?? null
            });
          }
        }
        foundry.utils.setProperty(messageConfig, "data.flags.dnd5e.targets", existingTargets);

        foundry.utils.setProperty(
          messageConfig,
          "data.flags.altarion-aitusa.linkedCastingUsed",
          {
            altarionName: actor.name,
            aitusaName: aitusa?.name || "Aitusa",
            spellNameLower: item.name?.trim().toLowerCase().replace(/’/g, "'"),
            remainingUses: Math.max(0, curCharges - 1),
            maxUses: Number(actor.system?.resources?.secondary?.max ?? 3)
          }
        );
      }
    });

    // 2b. Pre-Create Usage Message: Ensure Linked Casting targets (both Altarion & Aitusa) persist on the chat card
    Hooks.on("dnd5e.preCreateUsageMessage", (activity, messageConfig) => {
      const linkedUsed = foundry.utils.getProperty(messageConfig, "data.flags.altarion-aitusa.linkedCastingUsed");
      if (!linkedUsed) return;

      const altarion = this.getAltarionActor();
      const aitusa = this.getAitusaActor();
      const { altarionTok, aitusaTok } = this.selectAltarionAndAitusaTargets(altarion, aitusa);

      const existingTargets = Array.isArray(foundry.utils.getProperty(messageConfig, "data.flags.dnd5e.targets"))
        ? [...foundry.utils.getProperty(messageConfig, "data.flags.dnd5e.targets")]
        : [];

      for (const [act, tok] of [
        [altarion, altarionTok],
        [aitusa, aitusaTok]
      ]) {
        if (!act) continue;
        const uuid = tok?.actor?.uuid || act.uuid;
        if (!existingTargets.some(t => t.uuid === uuid || t.name === act.name)) {
          existingTargets.push({
            name: tok?.name || act.name,
            img: tok?.document?.texture?.src || act.img,
            uuid,
            ac: act.system?.attributes?.ac?.value ?? null
          });
        }
      }
      foundry.utils.setProperty(messageConfig, "data.flags.dnd5e.targets", existingTargets);
    });

    // 3. Post-Use Activity: Handle feature activations, status effects & Echo prompts
    Hooks.on("dnd5e.postUseActivity", async (activity, usageConfig, results) => {
      const item = activity?.item;
      const actor = item?.actor;
      if (!item || !actor || !actor.isOwner) return;

      const itemNameLower = item.name?.trim().toLowerCase().replace(/’/g, "'");
      const spellDc =
        actor.system?.attributes?.spell?.dc ||
        8 + Number(actor.system?.abilities?.int?.mod ?? 3) + Number(actor.system?.abilities?.prof ?? 2);

      // Break Veiled Step invisibility if Altarion forces a saving throw
      if (this.isAltarion(actor) && activity.type === "save" && this.hasStatus(actor, "invisible")) {
        await this.removeStatusEffect(actor, "invisible");
      }

      // 0. Linked Casting: Ensure both Altarion & Aitusa are targeted and apply the spell's ActiveEffects/buffs to both
      if (this.isAltarion(actor) && usageConfig?.useLinkedCasting) {
        const aitusa = this.getAitusaActor();
        const { recipientActors } = this.selectAltarionAndAitusaTargets(actor, aitusa);
        await this.applyLinkedCastingSpellEffects(item, activity, recipientActors);
      }

      // 0a. Arcane Blade (Altarion) & Dark Blade (Kyrion) direct spell activation:
      //     Applies the Sheathed status effect until the start of the caster's next turn + plays HD Hit VFX!
      const isArcaneBladeCast =
        this.isAltarion(actor) &&
        (Boolean(item.flags?.["altarion-aitusa"]?.isArcaneBladeSpell) || itemNameLower === "arcane blade") &&
        activity?._id !== "arcaneBladeMove1" &&
        !String(activity?.name || "").toLowerCase().includes("movement");
      const isDarkBladeCast =
        this.isKyrion(actor) &&
        (Boolean(item.flags?.["altarion-aitusa"]?.isDarkBladeSpell) || itemNameLower === "dark blade") &&
        activity?._id !== "darkBladeMove1" &&
        !String(activity?.name || "").toLowerCase().includes("movement");

      if (isArcaneBladeCast || isDarkBladeCast) {
        const charLvl = Math.max(1, Number(actor.system?.details?.level ?? 4));
        const moveDice = Math.floor((charLvl + 1) / 6) + 1;
        await this.handleArcaneBladeHitTrigger(actor, {
          moveDice,
          damageType: isDarkBladeCast ? "necrotic" : "force",
          bladeName: isDarkBladeCast ? "Dark Blade" : "Arcane Blade"
        });
      }

      // 0b. Arcane Armor (Altarion / Aitusa), Shadow Armor (Kyrion), & Armor of Agathys (Parva / others):
      //     Automatically apply 5 * Slot Level Temporary Hit Points AND 1-hour status effect (with Linked Casting & Combining Magical Effects)!
      const isArcaneArmor =
        Boolean(item.flags?.["altarion-aitusa"]?.isArcaneArmorSpell) || itemNameLower === "arcane armor";
      const isShadowArmor =
        Boolean(item.flags?.["altarion-aitusa"]?.isShadowArmorSpell) || itemNameLower === "shadow armor";
      const isArmorOfAgathys =
        Boolean(item.flags?.["altarion-aitusa"]?.isArmorOfAgathysSpell) || itemNameLower === "armor of agathys";

      if (
        ((this.isAltarion(actor) || this.isAitusa(actor)) && isArcaneArmor) ||
        (this.isKyrion(actor) && isShadowArmor) ||
        isArmorOfAgathys
      ) {
        const msgFlagLvl = Number(results?.message?.flags?.["altarion-aitusa"]?.castSlotLevel ?? NaN);
        const slotLevel = Math.max(
          1,
          Number.isFinite(msgFlagLvl)
            ? msgFlagLvl
            : this.getEffectiveSpellSlotLevel(actor, item, usageConfig, results?.message, activity)
        );
        const tempHpAmount = 5 * slotLevel;
        const armorLabel = isShadowArmor
          ? "Shadow Armor"
          : isArmorOfAgathys
            ? "Armor of Agathys"
            : "Arcane Armor";
        const statusId = isShadowArmor
          ? "shadow-armor"
          : isArmorOfAgathys
            ? "armor-of-agathys"
            : "arcane-armor";
        const dmgType = isShadowArmor ? "necrotic" : isArmorOfAgathys ? "cold" : "force";
        const dmgTypeLabel = isShadowArmor ? "Necrotic" : isArmorOfAgathys ? "Cold" : "Force";
        const defaultIcon = isShadowArmor
          ? "modules/altarion-aitusa/kyrion_icons/shadow-armor.jpg"
          : isArmorOfAgathys
            ? item.img || "icons/magic/water/barrier-ice-crystal-wall-jagged-blue.webp"
            : "modules/altarion-aitusa/dr_icons/arcane-armor.jpg";

        this._lastSpellCastContext = {
          actorId: actor.id,
          itemId: item.id,
          itemNameLower,
          school: "abj",
          baseLevel: 1,
          slotLevel,
          useLinkedCasting: Boolean(usageConfig?.useLinkedCasting),
          timestamp: Date.now()
        };

        const aitusa = this.getAitusaActor();
        const isLinked = Boolean(this.isAltarion(actor) && usageConfig?.useLinkedCasting);
        const recipients = isLinked ? [actor, aitusa].filter(Boolean) : [actor];

        const arcaneArmorFullDesc = `<div class="rd__b  rd__b--2"><p>A protective magical force surrounds you, manifesting as crystalline plates of pure arcane energy that cover you and your gear. You gain <strong>${tempHpAmount} temporary hit points</strong> for the duration (Slot Level ${slotLevel}). If a creature hits you with a melee attack while you have these temporary hit points, the creature takes <strong>${tempHpAmount} force damage</strong> <em>(converted from cold damage via Dragon Ancestry)</em>.</p><div class="rd__b  rd__b--3"><span class="rd__h rd__h--3" data-title-index="1"> <span class="entry-title-inner">At Higher Levels.</span></span> <p>When you cast this spell using a spell slot of 2nd level or higher, both the temporary hit points and the force damage increase by <strong>5</strong> for each slot level above 1st (<strong>5 &times; Spell Slot Level</strong>).</p></div></div>`;

        const shadowArmorFullDesc = `<p><strong>Shadow Armor (Slot Level ${slotLevel}):</strong> Protected for 1 hour with <strong>${tempHpAmount} Temporary Hit Points</strong>. While you have these Temporary Hit Points, any creature that hits you with a melee attack takes <strong>${tempHpAmount} Necrotic damage</strong>.</p>`;

        const agathysArmorFullDesc = `<p><strong>Armor of Agathys (Slot Level ${slotLevel}):</strong> Protected for 1 hour with <strong>${tempHpAmount} Temporary Hit Points</strong>. While you have these Temporary Hit Points, any creature that hits you with a melee attack takes <strong>${tempHpAmount} Cold damage</strong>.</p>`;

        for (const targetActor of recipients) {
          if (!isArmorOfAgathys) {
            const legacyAgathysEffIds = targetActor.effects
              .filter(e => {
                const en = String(e.name || "").trim().toLowerCase();
                return (
                  en.includes("armor of agathys") ||
                  e.flags?.["altarion-aitusa"]?.statusId === "linked-spell-armor-of-agathys"
                );
              })
              .map(e => e.id);
            if (legacyAgathysEffIds.length > 0) {
              await this.safeDeleteActorEffects(targetActor, legacyAgathysEffIds, { allowGmRelay: true });
            }
          }

          // Apply 5 * Slot Level Temporary Hit Points immediately upon casting!
          await this.relayApplyTempHp(targetActor, tempHpAmount);

          const effectDisplayName = isShadowArmor
            ? `Shadow Armor (${tempHpAmount} Necrotic Retaliation)`
            : isArmorOfAgathys
              ? `Armor of Agathys (${tempHpAmount} Cold Retaliation)`
              : isLinked
                ? "Arcane Armor (Linked Casting)"
                : "Arcane Armor";

          await this.applyOrUpdateStatusEffect(targetActor, {
            statusId,
            name: effectDisplayName,
            img: isShadowArmor || isArmorOfAgathys ? (item.img || defaultIcon) : defaultIcon,
            description: isShadowArmor
              ? shadowArmorFullDesc
              : isArmorOfAgathys
                ? agathysArmorFullDesc
                : arcaneArmorFullDesc,
            durationSeconds: 3600,
            durationRounds: 600,
            extraFlags: {
              ...(isShadowArmor
                ? { isShadowArmorEffect: true }
                : isArmorOfAgathys
                   ? { isArmorOfAgathysEffect: true }
                  : { isArcaneArmorEffect: true }),
              armorLabel,
              slotLevel,
              potency: tempHpAmount,
              retaliationDamage: tempHpAmount,
              retaliationDamageType: dmgType,
              casterId: actor.id,
              isLinkedCast: isLinked,
              awaitingInitialTempHpRoll: false
            }
          }, { allowGmRelay: true });
        }

        const cardHtml = `
          <div class="altarion-aitusa-ward-chat-tag altarion-arcane-armor-chat-card">
            <div class="altarion-ward-header">
              <i class="fas fa-shield-alt"></i>
              <span>${armorLabel} (Slot Level ${slotLevel}) — +${tempHpAmount} Temporary HP</span>
            </div>
            <div class="altarion-ward-body">
              <strong>${recipients.map(r => r.name).join(" & ")}</strong> gained <strong>+${tempHpAmount} Temporary Hit Points</strong> for 1 hour!<br>
              While these Temporary Hit Points remain, any creature that hits ${
                recipients.length > 1 ? "them" : recipients[0].name
              } with a melee attack takes <strong>${tempHpAmount} ${dmgTypeLabel} damage</strong>.
            </div>
          </div>
        `;
        await ChatMessage.create({
          speaker: ChatMessage.getSpeaker({ actor }),
          content: cardHtml
        });

        ui.notifications.info(
          `[${armorLabel} — Level ${slotLevel}] Applied +${tempHpAmount} Temporary Hit Points and ${tempHpAmount} ${dmgTypeLabel} melee retaliation to ${recipients.map(r => r.name).join(" and ")}!`
        );
      }

      // 0b-1b. Abjuration Bulwark (Altarion / Aitusa):
      //        Applies "Abjuration Bulwark" status effect (2 hours at 2nd level; +1 hour per level above 1st at 3rd+ level)
      const isAbjurationBulwark =
        Boolean(item.flags?.["altarion-aitusa"]?.isAbjurationBulwarkSpell) ||
        itemNameLower === "abjuration bulwark";

      if ((this.isAltarion(actor) || this.isAitusa(actor)) && isAbjurationBulwark) {
        const isFreeCast = activity.consumption?.spellSlot === false;
        const msgFlagLvl = Number(results?.message?.flags?.["altarion-aitusa"]?.castSlotLevel ?? NaN);
        const slotLevel = isFreeCast
          ? 2
          : Math.max(
              2,
              Number.isFinite(msgFlagLvl)
                ? msgFlagLvl
                : this.getEffectiveSpellSlotLevel(actor, item, usageConfig, results?.message, activity)
            );
        const durationHours = slotLevel >= 3 ? 2 + (slotLevel - 1) : 2;
        const durationSeconds = durationHours * 3600;
        const durationRounds = durationHours * 600;

        const aitusa = this.getAitusaActor();
        const isLinked = Boolean(this.isAltarion(actor) && usageConfig?.useLinkedCasting);
        const recipients = isLinked ? [actor, aitusa].filter(Boolean) : [actor];

        for (const targetActor of recipients) {
          const charLvl = Math.max(1, Number(targetActor.system?.details?.level ?? 4));
          const maxStackThreshold = 4 * charLvl;
          await this.applyOrUpdateStatusEffect(targetActor, {
            statusId: "abjuration-bulwark",
            name: isLinked ? "Abjuration Bulwark (Linked Casting)" : "Abjuration Bulwark",
            img: "modules/altarion-aitusa/dr_icons/abjuration-bulwark.jpg",
            description: `<div class="rd__b  rd__b--2"><p><strong>Abjuration Bulwark (Duration: ${durationHours} hours):</strong> You increase your body's capacity to gather Abjuration energy. For the duration, whenever you would gain temporary hit points while you already have an amount of temporary hit points that is fewer than <strong>4 times your character's level (${maxStackThreshold} Temp HP)</strong>, you add the value to the total.</p></div>`,
            durationSeconds,
            durationRounds,
            extraFlags: {
              isAbjurationBulwarkEffect: true,
              slotLevel,
              durationHours,
              casterId: actor.id
            }
          }, { allowGmRelay: true });
        }

        ui.notifications.info(
          `[Abjuration Bulwark] Active on ${recipients.map(r => r.name).join(" and ")} for ${durationHours} hours (stacks Temp HP while current Temp HP < 4 × character level)!`
        );
      }

      // 0b-2. Kyrion Shadow Extraction: Tag usage message so interactive Shadow Storage buttons appear in chat
      if (this.isKyrion(actor) && itemNameLower === "shadow extraction" && results?.message) {
        try {
          await this.safeUpdateChatMessage(results.message, {
            "flags.altarion-aitusa.kyrionShadowExtraction": {
              actorId: actor.id
            }
          });
        } catch (_e) {
          // ignore
        }
      }

      // 0c. Arcane Ward (School of Abjuration): Weave or Recharge (+2 * Slot Level) when Altarion casts a 1st+ level Abjuration spell
      if (
        this.isAltarion(actor) &&
        item.type === "spell" &&
        Number(item.system?.level || 0) >= 1 &&
        String(item.system?.school || "").toLowerCase() === "abj" &&
        this.hasArcaneWardFeature(actor)
      ) {
        const triggerKey = results?.message?.id || `${actor.id}:${item.id}:${Math.floor(Date.now() / 600)}`;
        if (this._lastArcaneWardSpellTriggerKey !== triggerKey) {
          this._lastArcaneWardSpellTriggerKey = triggerKey;
          const msgFlagLvl = Number(results?.message?.flags?.["altarion-aitusa"]?.castSlotLevel ?? NaN);
          const slotLevel = Math.max(
            Number(item.system?.level || 1),
            Number.isFinite(msgFlagLvl)
              ? msgFlagLvl
              : this.getEffectiveSpellSlotLevel(actor, item, usageConfig, results?.message)
          );
          await this.handleArcaneWardAbjurationCast(actor, item, slotLevel);
        }
      }

      // 0d. Aid Spell Automation (+5 * (Slot Level - 1) Max HP & Current HP for 8 hours)
      if (
        item.type === "spell" &&
        (itemNameLower === "aid" ||
          itemNameLower === "ajuda" ||
          Boolean(item.flags?.["altarion-aitusa"]?.isAutomatedAidSpell))
      ) {
        await this.handleAidSpellCast(actor, item, usageConfig, results, activity);
      }

      // 0d2. Mass Healing Word Spell Automation (Up to 6 targets within 60 ft, upcasting 3rd–9th level, auto-roll & heal + Undo/Re-apply)
      if (this.isMassHealingWordSpell(item)) {
        const triggerKey = results?.message?.id || `${actor.id}:${item.id}:${Math.floor(Date.now() / 600)}`;
        if (this._lastMassHealingWordTriggerKey !== triggerKey) {
          this._lastMassHealingWordTriggerKey = triggerKey;
          await this.handleMassHealingWordSpellCast(actor, item, usageConfig, results, activity);
        }
      }

      // 0e. Spirit Shroud Spell Automation (Choose Radiant / Necrotic / Cold; +Xd8 on attacks within 10 ft for 1 min)
      if (item.type === "spell" && itemNameLower === "spirit shroud") {
        await this.handleSpiritShroudSpellCast(actor, item, usageConfig, results, activity);
      }

      // 0f. Warding Bond Spell Automation (+1 AC, +1 Saves, All Damage Resistance, Damage Replication, 60 ft limit)
      if (item.type === "spell" && itemNameLower === "warding bond") {
        await this.handleWardingBondSpellCast(actor, item, usageConfig, results, activity);
      }

      // 0g. Spirit Guardians Spell Automation (Choose Radiant / Necrotic, Immune tokens dialog, 15 ft moving aura & save/damage)
      if (item.type === "spell" && itemNameLower === "spirit guardians") {
        await this.handleSpiritGuardiansSpellCast(actor, item, usageConfig, results, activity);
      }

      // 0h. Altarion's Echoing Ward direct sheet cast (when not already handled by a Damage Reaction button click)
      if (
        item.type === "spell" &&
        itemNameLower === "altarion's echoing ward" &&
        !CoriaRollLedger._castingEchoingWardReaction
      ) {
        const msgFlagLvl = Number(results?.message?.flags?.["altarion-aitusa"]?.castSlotLevel ?? NaN);
        const slotLevel = Math.max(
          1,
          Number.isFinite(msgFlagLvl)
            ? msgFlagLvl
            : this.getEffectiveSpellSlotLevel(actor, item, usageConfig, results?.message, activity)
        );
        const targets = Array.from(game.user?.targets || [])
          .map(t => t.actor)
          .filter(Boolean);
        const targetActor = targets[0] || actor;
        await CoriaRollLedger.rollAndApplyEchoingWardTempHp({
          caster: actor,
          victim: targetActor,
          slotLevel
        });
      }

      // 0i. Monster Legendary Resistance direct sheet use (applies Automatic Save Success via CoriaRollLedger to most recent saving throw)
      if (
        item.type === "feat" &&
        (itemNameLower.includes("legendary resistance") || itemNameLower.includes("resistência lendária")) &&
        !globalThis.FlinnManager?._usingLegendaryResistanceReactionBtn
      ) {
        const allMsgs = game.messages?.contents || Array.from(game.messages || []);
        const recentSaveMsg = allMsgs
          .slice(-25)
          .reverse()
          .find(m => {
            if (!m?.rolls?.length) return false;
            const rType = String(
              m.flags?.dnd5e?.roll?.type ||
                m.flags?.dnd5e?.activity?.type ||
                m.rolls[0]?.options?.type ||
                ""
            ).toLowerCase();
            const isSave = rType === "save" || rType === "savingthrow" || rType === "concentration";
            if (!isSave) return false;
            return m.speaker?.actor === actor.id;
          });
        if (recentSaveMsg) {
          const linked = recentSaveMsg.flags?.["altarion-aitusa"]?.linkedSaveCard || {};
          await CoriaRollLedger.applyRollIntervention({
            rollMessageId: recentSaveMsg.id,
            cardMessageId: linked.cardMessageId || "",
            targetKey: linked.targetKey || "",
            rollerActorId: actor.id,
            forceSuccess: true,
            sourceLabel: "Legendary Resistance"
          });
        }
      }

      // 0j. Spiritual Weapon (Flinn / Cleric): Interactive map token placement + Double-click token spell attack!
      if (
        item.type === "spell" &&
        (itemNameLower === "spiritual weapon" || Boolean(item.flags?.["altarion-aitusa"]?.isSpiritualWeaponSpell))
      ) {
        const msgFlagLvl = Number(results?.message?.flags?.["altarion-aitusa"]?.castSlotLevel ?? NaN);
        const slotLevel = Math.max(
          2,
          Number.isFinite(msgFlagLvl)
            ? msgFlagLvl
            : this.getEffectiveSpellSlotLevel(actor, item, usageConfig, results?.message, activity)
        );
        await this.handleSummonTokenPlacement(actor, item, {
          summonType: "spiritual-weapon",
          slotLevel
        });
      }

      // 0k. Tentacle of the Deeps (Parva / Fathomless Warlock): Interactive map token placement + Double-click token spell attack!
      if (
        item.type === "feat" &&
        (itemNameLower === "tentacle of the deeps" ||
          Boolean(item.flags?.["altarion-aitusa"]?.isTentacleOfTheDeepsFeat))
      ) {
        await this.handleSummonTokenPlacement(actor, item, {
          summonType: "tentacle-of-the-deeps",
          slotLevel: 1
        });
      }

      // 0k-2. Shadow Summoning (Kyrion): Open Shadow Horde in Summon Selection mode -> interactive grid placement!
      if (
        item.type === "feat" &&
        (itemNameLower === "shadow summoning" ||
          Boolean(item.flags?.["altarion-aitusa"]?.isShadowSummoningFeat))
      ) {
        globalThis.CoriaShadowHorde?.openHordeDialog?.({
          mode: "summon",
          caster: actor,
          item
        });
      }

      // 0l. Blur: Status effect forcing Disadvantage on attack rolls against the protected character
      if (item.type === "spell" && itemNameLower === "blur") {
        await this.handleBlurSpellCast(actor, item, usageConfig);
      }

      // 0m. Mirror Image: Status effect with 3 illusory duplicates + automatic d20 redirect & Duplicate AC resolution
      if (item.type === "spell" && itemNameLower === "mirror image") {
        await this.handleMirrorImageSpellCast(actor, item, usageConfig);
      }

      // 0n. Heroism: Status effect granting Immunity to Frightened & Temp HP = caster's INT mod at the start of each turn
      if (item.type === "spell" && itemNameLower === "heroism") {
        await this.handleHeroismSpellCast(actor, item, usageConfig);
      }

      // 0o. Bless: Target Picker dialog (up to 3 + upcast creatures within 30 ft) -> +1d4 on Attacks & Saves
      if (item.type === "spell" && itemNameLower === "bless") {
        await this.handleBlessSpellCast(actor, item, usageConfig, results, activity);
      }

      // 0p. Longstrider: Ritual-tagged spell applying +10 ft Speed status effect (1 hour)
      if (item.type === "spell" && itemNameLower === "longstrider") {
        await this.handleLongstriderSpellCast(actor, item, usageConfig, results, activity);
      }

      // 0q. Hexblade's Curse (Kyrion / Warlock): Apply status effect on target -> Crit on 19-20 & auto-check +PB damage
      if (item.type === "feat" && (itemNameLower === "hexblade's curse" || itemNameLower === "hexblades curse")) {
        await this.handleHexbladesCurseActivation(actor, item);
      }

      // 0q2. Hex (Warlock — works on ALL existing & newly imported Hex spell instances):
      //      Suppresses damage dialog on cast, applies Hex status effect to target, and adds +1d6 Necrotic on caster damage!
      if (this.isHexSpell(item)) {
        await this.handleHexSpellCast(actor, item, usageConfig, results, activity);
      }

      // 0r. Ancestral Ward (Altarion): Auto-roll & apply Temp HP WITHOUT roll dialog + strictly deduplicated status effect!
      if (this.isAltarion(actor) && itemNameLower === "ancestral ward") {
        await this.handleAncestralWardActivation(actor, item);
      }

      // 1. Ancestral Shielding: Apply +ceil(INT/2) AC status effect to target (or Altarion) until end of Altarion's next turn
      if (this.isAltarion(actor) && itemNameLower === "ancestral shielding") {
        const intMod = Number(actor.system?.abilities?.int?.mod ?? 3);
        const acBonus = Math.max(1, Math.ceil(intMod / 2));
        const riderLevel = this.getRiderLevel(actor);
        const targets = Array.from(game.user?.targets || [])
          .map(t => t.actor)
          .filter(Boolean);
        const recipients = targets.length > 0 ? targets : [actor];

        for (const targetActor of recipients) {
          await this.applyOrUpdateStatusEffect(targetActor, {
            statusId: "ancestral-shielding",
            name: `Ancestral Shielding (+${acBonus} AC)`,
            img: item.img || "modules/altarion-aitusa/dr_icons/ancestral-shielding.jpg",
            description: `<p>Granted by <strong>Ancestral Shielding</strong>: You gain a <strong>+${acBonus} bonus to AC</strong> until the end of ${actor.name}'s next turn. If an attack hits you before then, you gain temporary hit points equal to <strong>${riderLevel >= 18 ? "6d6" : riderLevel >= 14 ? "5d6" : riderLevel >= 10 ? "4d6" : riderLevel >= 6 ? "3d6" : "2d6"} + ${acBonus}</strong>, and this bonus to AC ends.</p>`,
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
            expiresAtEndOfTurnOf: actor.id,
            extraFlags: {
              isAncestralShieldingEffect: true,
              casterActorId: actor.id,
              acBonus,
              intMod,
              riderLevel
            }
          }, { allowGmRelay: true });
        }
      }

      // 2. Ancestral Marking: Open target picker dialog (within range of Altarion OR Aitusa) & post interactive Wisdom Save card
      if (this.isAltarion(actor) && itemNameLower === "ancestral marking") {
        this._pendingSaveContext = {
          type: "ancestral-marking",
          dc: spellDc,
          sourceActorId: actor.id,
          img: item.img || "modules/altarion-aitusa/dr_icons/ancestral-marking.jpg",
          timestamp: Date.now()
        };
        await this.handleAncestralMarkingActivation(actor, item, spellDc);
      }

      // 3. Ancestral Tether: Open Spell Slot Selection Dialog & apply Tether status to Altarion and Aitusa
      if (this.isAltarion(actor) && itemNameLower === "ancestral tether") {
        await this.promptAncestralTetherDialog(actor, item);
      }

      // 4. Draconic Enhancement: Toggle +1 AC & Fly Speed = Aitusa's Fly Speed & 30 ft Truesight on Altarion
      if (this.isAltarion(actor) && itemNameLower === "draconic enhancement") {
        await this.toggleDraconicEnhancementStatus(actor, item);
      }

      // 5. Ancestral Form: Apply 1-minute status effect on Altarion (+INT mod Force damage on Ancestral Weapon when >50% HP)
      if (this.isAltarion(actor) && itemNameLower === "ancestral form") {
        const intMod = Math.max(1, Number(actor.system?.abilities?.int?.mod ?? 3));
        await this.applyOrUpdateStatusEffect(actor, {
          statusId: "ancestral-form",
          name: `Ancestral Form (+${intMod} Force Damage >50% HP)`,
          img: item.img || "modules/altarion-aitusa/dr_icons/draconic-enhancement.jpg",
          description: `<p>For 1 minute, while you have more than half of your hit points remaining, your <strong>Ancestral Weapon</strong> attacks deal an extra <strong>+${intMod} Force damage</strong> (Intelligence modifier).</p>`,
          durationSeconds: 60,
          durationRounds: 10
        });
        ui.notifications.info(`[Ancestral Form] Activated on ${actor.name} for 1 minute!`);
      }

      // 6. Arcane Step: Prompt to optionally trigger one of the 8 Arcane Echoes
      if (this.isAltarion(actor) && itemNameLower === "arcane step") {
        await this.promptArcaneStepEchoDialog(actor);
      }

      // 7. Individual Arcane Echoes when activated directly (or via Arcane Step)
      if (this.isAltarion(actor)) {
        if (itemNameLower.includes("abjurer's echo")) {
          const prof = Number(actor.system?.attributes?.prof ?? 2);
          const intMod = Number(actor.system?.abilities?.int?.mod ?? 3);
          const tempHp = Math.max(1, prof + intMod);
          await actor.applyTempHP(tempHp);
          ui.notifications.info(`[Abjurer's Echo] Applied ${tempHp} Temporary Hit Points to ${actor.name}!`);
        } else if (itemNameLower.includes("necromancer's echo")) {
          const targets = Array.from(game.user?.targets || [])
            .map(t => t.actor)
            .filter(Boolean);
          for (const tActor of targets) {
            await this.applyOrUpdateStatusEffect(tActor, {
              statusId: "weakening-step",
              name: "Weakening Step (Save Disadvantage)",
              img: item.img,
              description: `<p>The next time this creature makes a saving throw against a spell cast by ${actor.name} before the end of ${actor.name}'s next turn, it has <strong>disadvantage</strong> on the roll.</p>`,
              durationRounds: 1,
              durationTurns: 1,
              expiresAtEndOfTurnOf: actor.id
            }, { allowGmRelay: true });
          }
          if (targets.length > 0) {
            ui.notifications.info(
              `[Necromancer's Echo] Applied Weakening Step (Save Disadvantage) to ${targets.map(a => a.name).join(", ")}.`
            );
          }
        } else if (itemNameLower.includes("illusionist's echo")) {
          await this.applyOrUpdateStatusEffect(actor, {
            statusId: "invisible",
            name: "Invisible (Veiled Step)",
            img: item.img,
            description: `<p>You are <strong>Invisible</strong> until the start of your next turn, or until you attack, make a damage roll, or force a creature to make a saving throw.</p>`,
            durationRounds: 1,
            expiresAtStartOfTurnOf: actor.id,
            extraFlags: { isVeiledStepInvisibility: true }
          });
          ui.notifications.info(`[Illusionist's Echo] ${actor.name} is now Invisible until the start of next turn!`);
        } else if (itemNameLower.includes("transmuter's echo")) {
          const targets = Array.from(game.user?.targets || [])
            .map(t => t.actor)
            .filter(a => a && a.id !== actor.id);
          const aitusa = this.getAitusaActor();
          const ally = targets[0] || aitusa;
          const recipients = [actor, ally].filter(Boolean);
          for (const rActor of recipients) {
            await this.applyOrUpdateStatusEffect(rActor, {
              statusId: "warping-step",
              name: "Warping Step (+2 AC)",
              img: item.img,
              description: `<p>Granted by <strong>Transmuter's Echo (Warping Step)</strong>: +2 bonus to AC until the end of ${actor.name}'s next turn.</p>`,
              changes: [
                {
                  key: "system.attributes.ac.bonus",
                  mode: CONST.ACTIVE_EFFECT_MODES.ADD,
                  value: "+2",
                  priority: 20
                }
              ],
              durationRounds: 1,
              durationTurns: 1,
              expiresAtEndOfTurnOf: actor.id
            }, { allowGmRelay: true });
          }
          ui.notifications.info(
            `[Transmuter's Echo] Granted +2 AC to ${recipients.map(r => r.name).join(" and ")}!`
          );
        } else if (itemNameLower.includes("diviner's echo")) {
          await this.applyOrUpdateStatusEffect(actor, {
            statusId: "fated-step",
            name: "Fated Step (Advantage on Next Roll)",
            img: item.img,
            description: `<p>You have <strong>advantage</strong> on the next attack roll, ability check, or saving throw you make before the end of your next turn.</p>`,
            durationRounds: 1,
            durationTurns: 1,
            expiresAtEndOfTurnOf: actor.id
          });
          ui.notifications.info(`[Diviner's Echo] ${actor.name} gains Advantage on the next d20 roll!`);
        } else if (itemNameLower.includes("enchanter's echo")) {
          this._pendingSaveContext = {
            type: "enchanter-echo",
            dc: spellDc,
            sourceActorId: actor.id,
            img: item.img,
            timestamp: Date.now()
          };
        }
      }
    });
  }

}
