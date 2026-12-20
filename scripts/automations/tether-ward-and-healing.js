/**
 * AltarionAutomationManager Domain Slice: TetherWardAndHealingMixin
 * Attached directly onto AltarionAutomationManager via static mixin descriptors.
 */

import { DragonScalingManager } from "../dragon-scaling.js";
import { createV2Dialog } from "../dialog-v2.js";
import { CoriaRollLedger } from "../roll-ledger.js";
import { isIgnoredBackupActor } from "../sync-guard.js";

export class TetherWardAndHealingMixin {
  /* -------------------------------------------- */
  /*  Interactive Dialogs & Chat Cards            */
  /* -------------------------------------------- */

  static async promptAncestralTetherDialog(altarion, item) {
    const aitusa = this.getAitusaActor();
    if (!aitusa) {
      ui.notifications.warn("[Ancestral Tether] Could not find Aitusa actor in the world.");
      return;
    }

    const availableSlots = [];
    for (let lvl = 1; lvl <= 9; lvl++) {
      const slot = altarion.system?.spells?.[`spell${lvl}`];
      const val = Number(slot?.value || 0);
      const max = Number(slot?.max || 0);
      if (val > 0) {
        availableSlots.push({ level: lvl, value: val, max });
      }
    }

    const alreadyTethered = this.hasStatus(altarion, "ancestral-tether") || this.hasStatus(aitusa, "ancestral-tether");

    if (availableSlots.length === 0 && !alreadyTethered) {
      ui.notifications.warn(`[Ancestral Tether] ${altarion.name} has no spell slots of 1st level or higher remaining!`);
      return;
    }

    const optionsHtml = availableSlots
      .map(
        s =>
          `<option value="${s.level}">Level ${s.level} Spell Slot (${s.value}/${s.max} left) — Duration: ${s.level * 2} Hours</option>`
      )
      .join("");

    const content = `
      <div style="padding: 6px 0;">
        <p style="margin-bottom: 8px;">Select a spell slot of 1st level or higher to tether <strong>${altarion.name}</strong>'s Ancestral essence to <strong>${aitusa.name}</strong>:</p>
        ${
          availableSlots.length > 0
            ? `<div class="form-group" style="margin-bottom: 10px;">
                <label style="font-weight: 600;">Spell Slot to Expend:</label>
                <select id="altarion-tether-slot-select" style="width: 100%; margin-top: 4px;">
                  ${optionsHtml}
                </select>
              </div>`
            : `<p style="color: #f87171;">No spell slots available.</p>`
        }
      </div>
    `;

    const buttons = {};
    if (availableSlots.length > 0) {
      buttons.establish = {
        icon: '<i class="fas fa-link"></i>',
        label: "Establish Tether",
        callback: async (html) => {
          const root = html instanceof HTMLElement ? html : html?.[0];
          const selectEl = root?.querySelector("#altarion-tether-slot-select");
          const chosenLvl = Number(selectEl?.value || availableSlots[0].level);
          const hours = chosenLvl * 2;
          const seconds = hours * 3600;

          const curVal = Number(altarion.system?.spells?.[`spell${chosenLvl}`]?.value || 0);
          if (curVal <= 0) return;

          await altarion.update({
            [`system.spells.spell${chosenLvl}.value`]: Math.max(0, curVal - 1)
          });

          const img = item?.img || "modules/altarion-aitusa/dr_icons/draconic-bond.jpg";

          // Apply Ancestral Tether status to Altarion
          await this.applyOrUpdateStatusEffect(altarion, {
            statusId: "ancestral-tether",
            name: `Ancestral Tether (${hours}h)`,
            img,
            description: `<p>Tethered to <strong>${aitusa.name}</strong> (${hours} hours). While tethered, ${aitusa.name} has resistance to all damage, and whenever ${aitusa.name} takes damage, your hit points are reduced by the same amount. Whenever you take damage, ${aitusa.name} can use their reaction and expend 1 Hit Die to heal you both.</p>`,
            durationSeconds: seconds
          });

          // Apply Ancestral Tether status (+ Resistance to ALL damage) to Aitusa
          await this.applyOrUpdateStatusEffect(aitusa, {
            statusId: "ancestral-tether",
            name: `Ancestral Tether: Resistance to All Damage (${hours}h)`,
            img,
            description: `<p>Tethered to <strong>${altarion.name}</strong> (${hours} hours). You have <strong>Resistance to All Damage</strong>. Whenever you take damage, ${altarion.name}'s current hit points are reduced by the same amount.</p>`,
            changes: [
              {
                key: "system.traits.dr.all",
                mode: CONST.ACTIVE_EFFECT_MODES.CUSTOM,
                value: "1",
                priority: 20
              },
              {
                key: "system.traits.dr.value",
                mode: CONST.ACTIVE_EFFECT_MODES.ADD,
                value: "ALL",
                priority: 20
              }
            ],
            durationSeconds: seconds
          });

          ui.notifications.info(
            `[Ancestral Tether] Expended Level ${chosenLvl} Spell Slot — ${altarion.name} and ${aitusa.name} are tethered for ${hours} hours!`
          );
        }
      };
    }

    if (alreadyTethered) {
      buttons.dismiss = {
        icon: '<i class="fas fa-unlink"></i>',
        label: "Dismiss Active Tether",
        callback: async () => {
          await this.removeStatusEffect(altarion, "ancestral-tether");
          await this.removeStatusEffect(aitusa, "ancestral-tether");
          ui.notifications.info(`[Ancestral Tether] Tether dismissed on ${altarion.name} and ${aitusa.name}.`);
        }
      };
    }

    createV2Dialog({
      title: "Ancestral Tether — Select Spell Slot",
      content,
      buttons,
      default: availableSlots.length > 0 ? "establish" : "dismiss"
    }).render(true);
  }

  static async postAncestralTetherDamageChatCard({ altarion, aitusa, damageTaken, fromAitusaTransfer }) {
    const dragonClass = aitusa.items.find(i => i.type === "class");
    const dragonLvl = Number(dragonClass?.system?.levels || 4);
    const sizeData = DragonScalingManager.getSizeData(dragonLvl);
    const hitDie = dragonClass?.system?.hd?.denomination || sizeData.hitDie || "d8";
    const maxHd = Number(dragonClass?.system?.levels || 4);
    const spentHd = Number(dragonClass?.system?.hd?.spent || 0);
    const remainingHd = Math.max(0, maxHd - spentHd);
    const aitusaIntMod = Number(aitusa.system?.abilities?.int?.mod ?? 3);

    const headerMsg = fromAitusaTransfer
      ? `<strong>${aitusa.name}</strong> took <strong>${damageTaken}</strong> damage while tethered — <strong>${altarion.name}</strong>'s Hit Points were automatically reduced by <strong>${damageTaken}</strong>!`
      : `<strong>${altarion.name}</strong> took <strong>${damageTaken}</strong> damage while tethered to <strong>${aitusa.name}</strong>!`;

    const content = `
      <div class="altarion-aitusa-ward-chat-tag altarion-tether-chat-card" data-altarion-id="${altarion.id}" data-aitusa-id="${aitusa.id}">
        <div class="altarion-ward-header">
          <i class="fas fa-link"></i>
          <span>Ancestral Tether — Shared Essence</span>
        </div>
        <div class="altarion-ward-body">
          ${headerMsg}
          <hr style="margin: 6px 0; border-color: rgba(139, 92, 246, 0.3);">
          <em>Reaction (${aitusa.name}):</em> Expend <strong>1 Hit Die (1${hitDie} + ${aitusaIntMod})</strong> to heal ${altarion.name} (and ${aitusa.name})!
          <div style="margin-top: 4px; font-size: 11px; color: #c4b5fd;">
            ${aitusa.name}'s Hit Dice Remaining: <strong>${remainingHd} / ${maxHd}</strong>
          </div>
        </div>
        <button type="button" class="altarion-aitusa-tether-heal-btn" data-altarion-id="${altarion.id}" data-aitusa-id="${aitusa.id}">
          <i class="fas fa-heart"></i> Use ${aitusa.name}'s Reaction: Expend 1 Hit Die (1${hitDie} + ${aitusaIntMod})
        </button>
      </div>
    `;

    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: altarion }),
      content,
      flags: {
        "altarion-aitusa": {
          isTetherReactionCard: true,
          altarionId: altarion.id,
          aitusaId: aitusa.id
        }
      }
    });
  }

  static async executeTetherHitDieHeal(altarion, aitusa) {
    if (!altarion || !aitusa) return;

    const dragonClass = aitusa.items.find(i => i.type === "class");
    const dragonLvl = Number(dragonClass?.system?.levels || 4);
    const sizeData = DragonScalingManager.getSizeData(dragonLvl);
    const hitDie = dragonClass?.system?.hd?.denomination || sizeData.hitDie || "d8";
    const maxHd = Number(dragonClass?.system?.levels || 4);
    const spentHd = Number(dragonClass?.system?.hd?.spent || 0);
    const remainingHd = Math.max(0, maxHd - spentHd);

    if (remainingHd <= 0) {
      ui.notifications.warn(`[Ancestral Tether] ${aitusa.name} has no Hit Dice remaining!`);
      await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor: aitusa }),
        content: `<div class="altarion-aitusa-ward-chat-tag"><div class="altarion-ward-header"><i class="fas fa-exclamation-triangle"></i> <span>Ancestral Tether — No Hit Dice Left</span></div><div class="altarion-ward-body"><strong>${aitusa.name}</strong> has <strong>0 / ${maxHd}</strong> Hit Dice remaining and cannot expend a Hit Die to heal!</div></div>`
      });
      return;
    }

    const aitusaIntMod = Number(aitusa.system?.abilities?.int?.mod ?? 3);
    const formula = `1${hitDie} + ${aitusaIntMod}`;
    const roll = await new Roll(formula).evaluate();
    const healAmount = Math.max(1, Number(roll.total || 1));

    if (dragonClass) {
      await dragonClass.update({ "system.hd.spent": spentHd + 1 });
    }

    // Heal Altarion & Aitusa
    const altCurHp = Number(altarion.system?.attributes?.hp?.value ?? 0);
    const altMaxHp = Number(altarion.system?.attributes?.hp?.effectiveMax || altarion.system?.attributes?.hp?.max || 1);
    const altNewHp = Math.min(altMaxHp, altCurHp + healAmount);
    await altarion.update({ "system.attributes.hp.value": altNewHp });

    const aitCurHp = Number(aitusa.system?.attributes?.hp?.value ?? 0);
    const aitMaxHp = Number(aitusa.system?.attributes?.hp?.effectiveMax || aitusa.system?.attributes?.hp?.max || 1);
    const aitNewHp = Math.min(aitMaxHp, aitCurHp + healAmount);
    await aitusa.update({ "system.attributes.hp.value": aitNewHp });

    await roll.toMessage({
      speaker: ChatMessage.getSpeaker({ actor: aitusa }),
      flavor: `<strong>Ancestral Tether (Reaction Heal)</strong> — ${aitusa.name} expends 1 Hit Die (${remainingHd - 1}/${maxHd} left) and restores <strong>${healAmount} HP</strong> to ${altarion.name} (and ${aitusa.name})!`
    });
  }

  static async toggleDraconicEnhancementStatus(altarion, item) {
    if (this.hasStatus(altarion, "draconic-enhancement")) {
      await this.removeStatusEffect(altarion, "draconic-enhancement");
      ui.notifications.info(`[Draconic Enhancement] Dismissed on ${altarion.name}.`);
      return;
    }

    const aitusa = this.getAitusaActor();
    const dragonLvl = aitusa?.items.find(i => i.type === "class")?.system?.levels || 18;
    const sizeData = DragonScalingManager.getSizeData(dragonLvl);
    const flySpeed = Number(aitusa?.system?.attributes?.movement?.fly || sizeData.flySpeed || 90);

    await this.applyOrUpdateStatusEffect(altarion, {
      statusId: "draconic-enhancement",
      name: `Draconic Enhancement (+1 AC & ${flySpeed} ft Fly)`,
      img: item?.img || "modules/altarion-aitusa/dr_icons/draconic-enhancement.jpg",
      description: `<p>Your body is enhanced by your bond with <strong>${aitusa?.name || "Aitusa"}</strong>: You gain a <strong>+1 bonus to AC</strong>, a <strong>Flying Speed of ${flySpeed} feet</strong> (equal to your dragon's flying speed), and <strong>Truesight out to 30 feet</strong>.</p>`,
      changes: [
        {
          key: "system.attributes.ac.bonus",
          mode: CONST.ACTIVE_EFFECT_MODES.ADD,
          value: "+1",
          priority: 20
        },
        {
          key: "system.attributes.movement.fly",
          mode: CONST.ACTIVE_EFFECT_MODES.UPGRADE,
          value: String(flySpeed),
          priority: 20
        },
        {
          key: "system.attributes.senses.ranges.truesight",
          mode: CONST.ACTIVE_EFFECT_MODES.UPGRADE,
          value: "30",
          priority: 20
        }
      ]
    });

    ui.notifications.info(
      `[Draconic Enhancement] Activated on ${altarion.name} (+1 AC, ${flySpeed} ft Fly Speed, 30 ft Truesight)!`
    );
  }

  static async promptArcaneStepEchoDialog(altarion) {
    const echoItems = altarion.items.filter(
      i => i.type === "feat" && i.flags?.["altarion-aitusa"]?.isArcaneEcho
    );
    if (echoItems.length === 0) return;

    const enrichFn =
      foundry?.applications?.ux?.TextEditor?.implementation?.enrichHTML?.bind(
        foundry.applications.ux.TextEditor.implementation
      ) ||
      TextEditor?.enrichHTML?.bind(TextEditor) ||
      (async html => html);

    const arcaneStepItem = altarion.items.find(
      i => i.type === "feat" && i.name?.trim().toLowerCase() === "arcane step"
    );
    const defaultStepDesc = await enrichFn(
      arcaneStepItem?.system?.description?.value ||
        `<p>As a bonus action, you can magically teleport up to <strong>30 feet</strong> to an unoccupied space you can see.</p>`,
      { async: true, relativeTo: arcaneStepItem || altarion, rollData: altarion.getRollData?.() || {} }
    );
    const defaultStepIcon =
      arcaneStepItem?.img || "modules/altarion-aitusa/dr_icons/bursting-strike.jpg";

    const echoMetaById = new Map();
    const optionsHtmlParts = [];

    for (const item of echoItems) {
      const maxUses = Number(item.system?.uses?.max || 0);
      const spentUses = Number(item.system?.uses?.spent || 0);
      const remUses = maxUses > 0 ? Math.max(0, maxUses - spentUses) : null;
      const disabled = remUses !== null && remUses <= 0;
      const usesLabel = remUses !== null ? ` (${remUses}/${maxUses} left)` : " (At Will)";
      const usesBadge =
        remUses !== null
          ? `<span style="background: rgba(139, 92, 246, 0.25); border: 1px solid rgba(167, 139, 250, 0.5); border-radius: 4px; padding: 1px 6px; font-size: 11px; color: #ddd6fe;">${remUses}/${maxUses} Uses (Long Rest)</span>`
          : `<span style="background: rgba(56, 189, 248, 0.2); border: 1px solid rgba(56, 189, 248, 0.5); border-radius: 4px; padding: 1px 6px; font-size: 11px; color: #bae6fd;">At Will</span>`;

      const enrichedDesc = await enrichFn(item.system?.description?.value || "", {
        async: true,
        relativeTo: item,
        rollData: typeof item.getRollData === "function" ? item.getRollData() : altarion.getRollData?.() || {}
      });

      echoMetaById.set(item.id, {
        id: item.id,
        name: item.name,
        img: item.img || defaultStepIcon,
        usesBadge,
        enrichedDesc
      });

      optionsHtmlParts.push(
        `<option value="${item.id}" ${disabled ? "disabled" : ""}>${item.name}${usesLabel}</option>`
      );
    }

    const content = `
      <div style="padding: 6px 0;">
        <p style="margin-bottom: 8px;">Choose an <strong>Arcane Echo (Essence Harvest)</strong> to activate with your <strong>Arcane Step</strong> teleport:</p>
        <div class="form-group" style="margin-bottom: 10px;">
          <select id="altarion-echo-select" style="width: 100%; font-weight: 600;">
            <option value="">— None (Teleport 30 ft only) —</option>
            ${optionsHtmlParts.join("")}
          </select>
        </div>
        <div id="altarion-echo-preview-card" style="
          border: 1px solid rgba(139, 92, 246, 0.45);
          border-radius: 8px;
          background: rgba(30, 18, 56, 0.35);
          padding: 10px 12px;
          max-height: 240px;
          overflow-y: auto;
          margin-bottom: 6px;
        ">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; border-bottom: 1px solid rgba(139, 92, 246, 0.3); padding-bottom: 6px; margin-bottom: 8px;">
            <div style="display: flex; align-items: center; gap: 8px;">
              <img id="altarion-echo-preview-img" src="${defaultStepIcon}" style="width: 32px; height: 32px; border-radius: 6px; border: 1px solid #c4b5fd; object-fit: cover;" />
              <strong id="altarion-echo-preview-title" style="font-size: 13px; color: #ede9fe;">Arcane Step (Teleport Only)</strong>
            </div>
            <div id="altarion-echo-preview-badge">
              <span style="background: rgba(148, 163, 184, 0.2); border: 1px solid rgba(148, 163, 184, 0.4); border-radius: 4px; padding: 1px 6px; font-size: 11px; color: #cbd5e1;">No Echo Expended</span>
            </div>
          </div>
          <div id="altarion-echo-preview-desc" class="editor-content" style="font-size: 12.5px; line-height: 1.45;">
            ${defaultStepDesc}
          </div>
        </div>
      </div>
    `;

    createV2Dialog(
      {
        title: "Arcane Step — Trigger Arcane Echo",
        content,
        render: (html) => {
          const root = html instanceof HTMLElement ? html : html?.[0];
          if (!root) return;
          const selectEl = root.querySelector("#altarion-echo-select");
          const imgEl = root.querySelector("#altarion-echo-preview-img");
          const titleEl = root.querySelector("#altarion-echo-preview-title");
          const badgeEl = root.querySelector("#altarion-echo-preview-badge");
          const descEl = root.querySelector("#altarion-echo-preview-desc");

          selectEl?.addEventListener("change", (ev) => {
            const val = ev.currentTarget.value;
            const meta = echoMetaById.get(val);
            if (!meta) {
              if (imgEl) imgEl.src = defaultStepIcon;
              if (titleEl) titleEl.textContent = "Arcane Step (Teleport Only)";
              if (badgeEl) {
                badgeEl.innerHTML = `<span style="background: rgba(148, 163, 184, 0.2); border: 1px solid rgba(148, 163, 184, 0.4); border-radius: 4px; padding: 1px 6px; font-size: 11px; color: #cbd5e1;">No Echo Expended</span>`;
              }
              if (descEl) descEl.innerHTML = defaultStepDesc;
            } else {
              if (imgEl) imgEl.src = meta.img;
              if (titleEl) titleEl.textContent = meta.name;
              if (badgeEl) badgeEl.innerHTML = meta.usesBadge;
              if (descEl) descEl.innerHTML = meta.enrichedDesc;
            }
          });
        },
        buttons: {
          trigger: {
            icon: '<i class="fas fa-sparkles"></i>',
            label: "Complete Arcane Step",
            callback: async (html) => {
              const root = html instanceof HTMLElement ? html : html?.[0];
              const echoId = root?.querySelector("#altarion-echo-select")?.value;
              if (!echoId) return;
              const echoItem = altarion.items.get(echoId);
              if (!echoItem) return;

              const firstActivity = echoItem.system?.activities?.contents?.[0];
              if (firstActivity && typeof firstActivity.use === "function") {
                await firstActivity.use({}, { configure: false });
              } else if (typeof echoItem.use === "function") {
                await echoItem.use({}, { configure: false });
              }
            }
          }
        },
        default: "trigger"
      },
      { width: 480 }
    ).render(true);
  }

  static async placeSelfRadiusTemplate(actor, radiusFt, { excludeSelf = true } = {}) {
    if (!canvas?.ready || !canvas?.scene) return;
    const tok = this.getActorCanvasToken(actor);
    if (!tok) return;

    const gridDist = Number(canvas.scene.grid?.distance || 5);
    const gridSizePx = Number(canvas.scene.grid?.size || 100);
    const pxPerFoot = gridSizePx / gridDist;
    const tokRadiusFt = (Number(tok.document?.width || 1) * gridDist) / 2;
    const totalRadiusFt = radiusFt + tokRadiusFt;

    try {
      await canvas.scene.createEmbeddedDocuments("MeasuredTemplate", [
        {
          t: "circle",
          user: game.user?.id,
          x: tok.center.x,
          y: tok.center.y,
          distance: totalRadiusFt,
          direction: 0,
          fillColor: game.user?.color?.css || game.user?.color || "#8b5cf6"
        }
      ]);
    } catch (_e) {
      // ignore
    }

    const radiusPx = totalRadiusFt * pxPerFoot;
    const targetIds = [];
    for (const other of canvas.tokens?.placeables || []) {
      if (other.document?.hidden) continue;
      if (excludeSelf && other.id === tok.id) continue;
      const dx = other.center.x - tok.center.x;
      const dy = other.center.y - tok.center.y;
      const otherHalfPx = ((Number(other.document?.width || 1) * gridSizePx) / 2) * 0.5;
      if (Math.hypot(dx, dy) <= radiusPx + otherHalfPx) {
        targetIds.push(other.id);
      }
    }
    if (targetIds.length > 0 && game.user?.updateTokenTargets) {
      game.user.updateTokenTargets(targetIds);
    }
  }

  /* -------------------------------------------- */
  /*  Arcane Ward & Arcane Armor Helper Methods   */
  /* -------------------------------------------- */

  static async ensureArcaneWardTokenBar(altarion) {
    if (!altarion || !this.isAltarion(altarion) || !this.hasArcaneWardFeature(altarion)) return;

    const actorUpdates = {};
    if (altarion.prototypeToken?.bar2?.attribute !== "resources.tertiary") {
      actorUpdates["prototypeToken.bar2.attribute"] = "resources.tertiary";
    }
    if (Number(altarion.prototypeToken?.displayBars ?? 0) === 0) {
      actorUpdates["prototypeToken.displayBars"] = CONST.TOKEN_DISPLAY_MODES?.OWNER ?? 40;
    }
    if (!foundry.utils.isEmpty(actorUpdates)) {
      await altarion.update(actorUpdates, { altarionBypassWard: true });
    }

    for (const scene of game.scenes || []) {
      for (const tokDoc of scene.tokens || []) {
        if (tokDoc.actorId !== altarion.id || !tokDoc.isOwner) continue;
        const tokUpdates = {};
        if (tokDoc.bar2?.attribute !== "resources.tertiary") {
          tokUpdates["bar2.attribute"] = "resources.tertiary";
        }
        if (Number(tokDoc.displayBars ?? 0) === 0) {
          tokUpdates.displayBars = CONST.TOKEN_DISPLAY_MODES?.OWNER ?? 40;
        }
        if (!foundry.utils.isEmpty(tokUpdates)) {
          await tokDoc.update(tokUpdates);
        }
      }
    }
  }

  static async handleArcaneWardAbjurationCast(altarion, spellItem, slotLevel) {
    if (!altarion || !this.hasArcaneWardFeature(altarion)) return;

    await this.ensureArcaneWardTokenBar(altarion);

    const maxWardHp = this.getArcaneWardMaxHp(altarion);
    const wasActive = Boolean(altarion.getFlag("altarion-aitusa", "arcaneWardActive"));
    const curWardHp = Math.clamp(Number(altarion.system?.resources?.tertiary?.value ?? 0), 0, maxWardHp);

    let newWardHp = maxWardHp;
    let headerTitle = "";
    let bodyHtml = "";

    if (!wasActive) {
      newWardHp = maxWardHp;
      await altarion.update(
        {
          "flags.altarion-aitusa.arcaneWardActive": true,
          "system.resources.tertiary": {
            label: "Arcane Ward",
            value: newWardHp,
            max: maxWardHp,
            sr: false,
            lr: false
          }
        },
        { altarionBypassWard: true }
      );
      headerTitle = `Arcane Ward — Woven (${newWardHp} / ${maxWardHp} HP)`;
      bodyHtml = `<strong>${altarion.name}</strong> wove an <strong>Arcane Ward</strong> using a strand of <strong>${spellItem.name}</strong> (Slot Level ${slotLevel})! The ward lasts until a Long Rest and absorbs damage before Temporary HP and Hit Points.`;
      ui.notifications.info(`[Arcane Ward] Woven at full strength (${newWardHp} / ${maxWardHp} HP)!`);
    } else {
      const gain = Math.max(2, 2 * Number(slotLevel || 1));
      newWardHp = Math.min(maxWardHp, curWardHp + gain);
      const actualGain = newWardHp - curWardHp;
      await altarion.update(
        {
          "flags.altarion-aitusa.arcaneWardActive": true,
          "system.resources.tertiary.label": "Arcane Ward",
          "system.resources.tertiary.value": newWardHp,
          "system.resources.tertiary.max": maxWardHp
        },
        { altarionBypassWard: true }
      );
      headerTitle = `Arcane Ward — Recharged (+${gain} HP → ${newWardHp} / ${maxWardHp} HP)`;
      bodyHtml = `Casting <strong>${spellItem.name}</strong> (Slot Level ${slotLevel}) restored <strong>+${gain} HP</strong>${
        actualGain < gain ? ` <em>(${actualGain} effective, capped at max)</em>` : ""
      } to <strong>${altarion.name}</strong>'s Arcane Ward (<strong>${curWardHp} → ${newWardHp} / ${maxWardHp} HP</strong>).`;
      ui.notifications.info(`[Arcane Ward] Recharged +${gain} HP (${newWardHp} / ${maxWardHp} HP)!`);
    }

    const pct = Math.round((newWardHp / Math.max(1, maxWardHp)) * 100);
    const content = `
      <div class="altarion-aitusa-ward-chat-tag altarion-arcane-ward-chat-card">
        <div class="altarion-ward-header">
          <i class="fas fa-shield-alt"></i>
          <span>${headerTitle}</span>
        </div>
        <div class="altarion-ward-body">
          ${bodyHtml}
          <div class="altarion-chat-ward-meter">
            <div class="altarion-chat-ward-meter-fill" style="width: ${pct}%;"></div>
            <span class="altarion-chat-ward-meter-label">Arcane Ward: ${newWardHp} / ${maxWardHp} HP</span>
          </div>
        </div>
      </div>
    `;

    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: altarion }),
      content,
      flags: {
        "altarion-aitusa": {
          isArcaneWardCard: true
        }
      }
    });
  }

  static async postArcaneWardAbsorptionChatCard(altarion, absorption) {
    if (!altarion || !absorption || absorption.absorbed <= 0) return;

    const { absorbed, prevWardHp, newWardHp, maxWardHp, remainingDamage, totalIncoming, tempLost, hpLost } =
      absorption;
    const pct = Math.round((newWardHp / Math.max(1, maxWardHp)) * 100);

    let overflowNote = `<strong>0</strong> overflow damage — ${altarion.name}'s Temporary HP and Hit Points remain untouched!`;
    if (remainingDamage > 0) {
      const parts = [];
      if (tempLost > 0) parts.push(`<strong>${tempLost}</strong> to Temporary HP`);
      if (hpLost > 0) parts.push(`<strong>${hpLost}</strong> to Hit Points`);
      overflowNote = `<strong>${remainingDamage}</strong> remaining damage transferred to <strong>${altarion.name}</strong> (${
        parts.join(", ") || `${remainingDamage} overflow`
      }).`;
    }

    const content = `
      <div class="altarion-aitusa-ward-chat-tag altarion-arcane-ward-chat-card">
        <div class="altarion-ward-header">
          <i class="fas fa-shield-alt"></i>
          <span>Arcane Ward — Absorbed ${absorbed} Damage</span>
        </div>
        <div class="altarion-ward-body">
          Incoming Damage: <strong>${totalIncoming}</strong> &bull; Absorbed by Ward: <strong>${absorbed}</strong> (<strong>${prevWardHp} → ${newWardHp} / ${maxWardHp} HP</strong>)<br>
          ${overflowNote}${
            newWardHp === 0
              ? `<br><em>The ward is at 0 HP, but its magic remains until a Long Rest (cast a 1st+ level Abjuration spell to restore 2 &times; Slot Level HP).</em>`
              : ""
          }
          <div class="altarion-chat-ward-meter">
            <div class="altarion-chat-ward-meter-fill" style="width: ${pct}%;"></div>
            <span class="altarion-chat-ward-meter-label">Arcane Ward: ${newWardHp} / ${maxWardHp} HP</span>
          </div>
        </div>
      </div>
    `;

    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: altarion }),
      content,
      flags: {
        "altarion-aitusa": {
          isArcaneWardCard: true
        }
      }
    });
  }

  static async resolveActorFromUuidOrId(actorUuid, actorId) {
    if (actorUuid) {
      try {
        const doc = (await fromUuid(actorUuid)) || null;
        if (doc?.documentName === "Token") return doc.actor || null;
        if (doc?.documentName === "Actor") return doc;
        if (doc?.actor) return doc.actor;
      } catch (_e) {
        // ignore
      }
    }
    if (actorId) {
      return game.actors?.get(actorId) || null;
    }
    return null;
  }

  static async applyRetaliationDamageToTarget({
    attackerUuid = "",
    attackerActorId = "",
    damage = 5,
    damageType = "force",
    armorLabel = "Arcane Armor"
  } = {}) {
    let targetActor = await this.resolveActorFromUuidOrId(attackerUuid, attackerActorId);
    const dmgTypeLower = String(damageType || "force").toLowerCase();
    const dmgTypeLabel =
      dmgTypeLower === "necrotic"
        ? "Necrotic"
        : dmgTypeLower === "cold"
          ? "Cold"
          : dmgTypeLower === "radiant"
            ? "Radiant"
            : "Force";

    // Fallback to currently targeted token or controlled token (excluding Altarion, Aitusa, Kyrion, and Parva)
    if (!targetActor) {
      const userTargets = Array.from(game.user?.targets || [])
        .map(t => t.actor)
        .filter(a => a && !this.isAltarion(a) && !this.isAitusa(a) && !this.isKyrion(a) && !this.isParva(a));
      if (userTargets.length > 0) {
        targetActor = userTargets[0];
      } else {
        const controlled = Array.from(canvas?.tokens?.controlled || [])
          .map(t => t.actor)
          .filter(a => a && !this.isAltarion(a) && !this.isAitusa(a) && !this.isKyrion(a) && !this.isParva(a));
        if (controlled.length > 0) targetActor = controlled[0];
      }
    }

    if (!targetActor) {
      ui.notifications.warn(`[${armorLabel}] Target or select an enemy token first to apply ${dmgTypeLabel} damage.`);
      return { applied: false, targetActor: null };
    }

    if (!targetActor.isOwner) {
      ui.notifications.warn(
        `[${armorLabel}] Only the GM (or an owner of ${targetActor.name}) can apply ${damage} ${dmgTypeLabel} damage to ${targetActor.name}.`
      );
      return { applied: false, targetActor };
    }

    const dmgVal = Math.max(1, Number(damage || 5));
    const RL = globalThis.CoriaRollLedger;
    const beforeLayers = RL?.captureActorVitalLayers ? RL.captureActorVitalLayers(targetActor) : null;

    if (typeof targetActor.applyDamage === "function") {
      await targetActor.applyDamage([{ value: dmgVal, type: dmgTypeLower }], {
        altarionArcaneArmorRetaliation: true
      });
    } else {
      const curTemp = Number(targetActor.system?.attributes?.hp?.temp ?? 0);
      const curHp = Number(targetActor.system?.attributes?.hp?.value ?? 0);
      const tempLost = Math.min(curTemp, dmgVal);
      const hpLost = Math.max(0, dmgVal - tempLost);
      await targetActor.update({
        "system.attributes.hp.temp": Math.max(0, curTemp - tempLost),
        "system.attributes.hp.value": Math.max(0, curHp - hpLost)
      });
    }

    const afterLayers = RL?.captureActorVitalLayers ? RL.captureActorVitalLayers(targetActor) : null;
    const damageLayers =
      beforeLayers && afterLayers && RL?.computeDamageLayersDiff
        ? RL.computeDamageLayersDiff(beforeLayers, afterLayers, dmgVal)
        : null;
    if (damageLayers && RL?.pushActorDamageLayerEvent) {
      RL.pushActorDamageLayerEvent(targetActor, damageLayers, "");
    }

    ui.notifications.info(`[${armorLabel}] Dealt ${dmgVal} ${dmgTypeLabel} damage to ${targetActor.name}!`);
    return { applied: true, targetActor, damageLayers };
  }

  static async applyForceDamageToTarget(opts = {}) {
    return this.applyRetaliationDamageToTarget({ ...opts, damageType: "force", armorLabel: "Arcane Armor" });
  }

  static async undoRetaliationDamageOnTarget({
    attackerUuid = "",
    attackerActorId = "",
    damage = 5,
    armorLabel = "Arcane Armor",
    damageMessage = null,
    damageLayers = null
  } = {}) {
    const targetActor = await this.resolveActorFromUuidOrId(attackerUuid, attackerActorId);
    if (!targetActor || !targetActor.isOwner) {
      ui.notifications.warn(`[${armorLabel}] Only the GM / owner can undo damage on this creature.`);
      return false;
    }
    const healVal = Math.max(1, Number(damage || 5));
    const RL = globalThis.CoriaRollLedger;
    if (RL?.revertActorDamageLayered) {
      const revRes = await RL.revertActorDamageLayered(targetActor, healVal, {
        mode: "undo",
        damageMessage,
        damageLayers
      });
      ui.notifications.info(
        `[${armorLabel}] Restored ${revRes?.summaryText || `+${healVal} HP`} to ${targetActor.name} (Undone).`
      );
      return true;
    }
    const curHp = Number(targetActor.system?.attributes?.hp?.value ?? 0);
    const maxHp = Number(
      targetActor.system?.attributes?.hp?.effectiveMax || targetActor.system?.attributes?.hp?.max || curHp + healVal
    );
    await targetActor.update(
      {
        "system.attributes.hp.value": Math.min(maxHp, curHp + healVal)
      },
      { altarionBypassWard: true, coriaDamageReactionInternal: true, coriaDarkVitalityBypass: true }
    );
    ui.notifications.info(`[${armorLabel}] Restored ${healVal} HP to ${targetActor.name} (Undone).`);
    return true;
  }

  static async undoForceDamageOnTarget(opts = {}) {
    return this.undoRetaliationDamageOnTarget({ ...opts, armorLabel: "Arcane Armor" });
  }

  /* -------------------------------------------- */
  /*  Aid, Spirit Shroud, Warding Bond &          */
  /*  Spirit Guardians Automation Helpers         */
  /* -------------------------------------------- */

  static async handleAidSpellCast(actor, item, usageConfig, results, activity) {
    const msgFlagLvl = Number(results?.message?.flags?.["altarion-aitusa"]?.castSlotLevel ?? NaN);
    const slotLevel = Math.max(
      2,
      Number.isFinite(msgFlagLvl)
        ? msgFlagLvl
        : this.getEffectiveSpellSlotLevel(actor, item, usageConfig, results?.message, activity)
    );
    const aidHpBonus = 5 * Math.max(1, slotLevel - 1);

    const casterTok = this.getActorCanvasToken(actor);
    const preTargetedTokenIds = new Set(Array.from(game.user?.targets || []).map(t => t.id));
    const candidates = [];

    if (canvas?.ready && canvas?.tokens?.placeables?.length) {
      for (const tok of canvas.tokens.placeables) {
        if (!tok?.actor || tok.document?.hidden) continue;
        const dist = casterTok && tok.id !== casterTok.id ? this.getTokenDistanceFt(casterTok, tok) : 0;
        if (dist !== null && dist <= 30) {
          candidates.push({
            tokenId: tok.id,
            actor: tok.actor,
            name: tok.name || tok.actor.name,
            img: tok.document?.texture?.src || tok.actor.img || "icons/svg/mystery-man.svg",
            dist: dist ?? 0,
            isFriendly: Number(tok.document?.disposition ?? 0) === 1 || tok.actor.hasPlayerOwner || tok.actor.id === actor.id
          });
        }
      }
    }

    let recipients = [];
    if (candidates.length > 0) {
      candidates.sort((a, b) => a.dist - b.dist);
      // Pre-select up to 3 currently targeted tokens (or the caster if none are targeted)
      const defaultSelectedIds = [];
      for (const c of candidates) {
        if (preTargetedTokenIds.has(c.tokenId) && defaultSelectedIds.length < 3) {
          defaultSelectedIds.push(c.tokenId);
        }
      }
      if (defaultSelectedIds.length === 0 && casterTok) {
        defaultSelectedIds.push(casterTok.id);
      }

      const rowsHtml = candidates
        .map(c => {
          const checked = defaultSelectedIds.includes(c.tokenId) ? "checked" : "";
          const badge = c.isFriendly
            ? `<span style="font-size:10px;padding:1px 6px;border-radius:4px;background:rgba(34,197,94,0.2);color:#86efac;">Ally</span>`
            : `<span style="font-size:10px;padding:1px 6px;border-radius:4px;background:rgba(239,68,68,0.2);color:#fca5a5;">Creature</span>`;
          return `
            <label class="coria-creature-pick-row" data-token-id="${c.tokenId}" style="display:flex;align-items:center;gap:10px;padding:6px 10px;border-radius:6px;border:1px solid rgba(56,189,248,0.35);background:rgba(15,23,42,0.78);cursor:pointer;margin-bottom:5px;">
              <input type="checkbox" name="aidTargetToken" value="${c.tokenId}" ${checked} />
              <img src="${c.img}" style="width:28px;height:28px;border-radius:4px;object-fit:cover;border:1px solid rgba(255,255,255,0.2);" />
              <span style="flex:1;font-weight:700;color:#f8fafc;">${foundry.utils.escapeHTML(c.name)}</span>
              ${badge}
              <span style="font-size:11px;color:#cbd5e1;">${c.dist === 0 && c.actor.id === actor.id ? "Self" : `${c.dist} ft`}</span>
            </label>
          `;
        })
        .join("");

      const selectedTokenIds = await new Promise(resolve => {
        let settled = false;
        const finish = ids => {
          if (settled) return;
          settled = true;
          this.clearAllTokenHoverRings();
          resolve(ids);
        };
        createV2Dialog(
          {
            title: `Aid (Slot Level ${slotLevel}) — Select up to 3 Targets (within 30 ft)`,
            content: `
              <div style="padding: 6px 2px;">
                <p style="margin: 0 0 6px; font-size: 12px;">
                  Choose <strong>up to 3 creatures within 30 feet</strong> to gain <strong>+${aidHpBonus} Max HP</strong> and <strong>+${aidHpBonus} Current HP</strong> for 8 hours (hover to highlight on canvas):
                </p>
                <div style="margin-bottom: 6px; font-size: 11.5px; color: #93c5fd; font-weight: 700;">
                  Selected: <span class="coria-aid-count">${defaultSelectedIds.length}</span> / 3
                </div>
                <div style="max-height: 280px; overflow-y: auto; padding-right: 4px;">
                  ${rowsHtml}
                </div>
              </div>
            `,
            render: html => {
              const root = html instanceof HTMLElement ? html : html?.[0];
              if (!root) return;
              this.bindTokenHoverHighlightListeners(root, ".coria-creature-pick-row");
              const countEl = root.querySelector(".coria-aid-count");
              const checkboxes = Array.from(root.querySelectorAll('input[name="aidTargetToken"]'));
              for (const cb of checkboxes) {
                cb.addEventListener("change", () => {
                  const checkedBoxes = checkboxes.filter(el => el.checked);
                  if (checkedBoxes.length > 3) {
                    cb.checked = false;
                    ui.notifications.warn("[Aid] You can select at most 3 creatures for Aid.");
                    return;
                  }
                  if (countEl) countEl.textContent = String(checkedBoxes.length);
                });
              }
            },
            buttons: {
              confirm: {
                icon: '<i class="fas fa-heart-pulse"></i>',
                label: `Apply Aid (+${aidHpBonus} HP)`,
                callback: html => {
                  const root = html instanceof HTMLElement ? html : html?.[0];
                  const checked = Array.from(root?.querySelectorAll('input[name="aidTargetToken"]:checked') || [])
                    .map(el => el.value)
                    .slice(0, 3);
                  finish(checked);
                }
              }
            },
            default: "confirm",
            close: () => finish(defaultSelectedIds)
          },
          { width: 440 }
        ).render(true);
      });

      for (const tokId of selectedTokenIds) {
        const cand = candidates.find(c => c.tokenId === tokId);
        if (cand?.actor && !recipients.some(r => r.id === cand.actor.id)) {
          recipients.push(cand.actor);
        }
      }
    }

    if (recipients.length === 0) {
      const targetedActors = [];
      for (const tok of game.user?.targets || []) {
        if (tok?.actor && !targetedActors.some(a => a.id === tok.actor.id)) {
          targetedActors.push(tok.actor);
        }
      }
      recipients = targetedActors.slice(0, 3);
      if (recipients.length === 0) {
        if (this.isAltarion(actor) && usageConfig?.useLinkedCasting) {
          recipients = [actor, this.getAitusaActor()].filter(Boolean);
        } else {
          recipients = [actor];
        }
      }
    }

    for (const targetActor of recipients) {
      const aidPayload = {
        targetActorId: targetActor.id,
        targetUuid: targetActor.uuid,
        aidHpBonus,
        slotLevel,
        img: item.img || "icons/magic/life/heart-cross-strong-flame-blue.webp",
        casterId: actor.id
      };
      if (targetActor.isOwner) {
        await this._applyAidBuffToTargetActor(targetActor, aidPayload);
      } else if (game.socket && game.users?.activeGM) {
        // Relay to the active GM so player-cast Aid cleanly buffs non-owned party allies!
        game.socket.emit("module.altarion-aitusa", {
          type: "coriaApplyAidBuff",
          params: aidPayload
        });
      }
    }

    // Play configured Workshop VFX on the resolved Aid recipients (supports applyToAffectedTokens + followTarget!)
    try {
      const recipTokens = recipients
        .map(r => (r.token?.object && !r.token.object.destroyed ? r.token.object : this.getActorCanvasToken(r)))
        .filter(Boolean);
      if (recipTokens.length > 0) {
        globalThis.CoriaWorkshopVfx?.playForItem?.({ actor, item, targetTokens: recipTokens });
      }
    } catch (_vfxErr) {}

    const content = `
      <div class="altarion-aitusa-ward-chat-tag altarion-arcane-armor-chat-card">
        <div class="altarion-ward-header">
          <i class="fas fa-heart-pulse"></i>
          <span>Aid (Slot Level ${slotLevel}) — +${aidHpBonus} Max &amp; Current HP</span>
        </div>
        <div class="altarion-ward-body">
          <strong>${recipients.map(r => foundry.utils.escapeHTML(r.name)).join(", ")}</strong> gained <strong>+${aidHpBonus} Maximum HP</strong> and <strong>+${aidHpBonus} Current HP</strong> for 8 hours!
        </div>
      </div>
    `;
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content,
      flags: {
        "altarion-aitusa": {
          isAidCard: true,
          chatChannel: "combat"
        }
      }
    });
    ui.notifications.info(
      `[Aid — Level ${slotLevel}] Granted +${aidHpBonus} Max HP and +${aidHpBonus} Current HP to ${recipients.map(r => r.name).join(", ")}!`
    );
  }

  /**
   * Apply the `Aid (+X Max HP)` status effect, net Current HP gain, and token Bar 1 update on a single recipient.
   * Invoked directly if the local client owns `targetActor`, or on the active GM client via `coriaApplyAidBuff` socket relay.
   */
  static async _applyAidBuffToTargetActor(
    targetActor,
    { aidHpBonus = 5, slotLevel = 2, img = "icons/magic/life/heart-cross-strong-flame-blue.webp", casterId = "" } = {}
  ) {
    if (!targetActor || !targetActor.isOwner) return;

    // Enforce "Combining Magical Effects":
    // - If a higher-level Aid is already active (prevBonus > aidHpBonus), keep the higher-level Aid and do not add extra HP.
    // - If an equal or higher-level Aid is cast (aidHpBonus >= prevBonus), upgrade the effect and heal only the net difference.
    const prevAidEff = targetActor.effects?.find(
      e =>
        !e.disabled &&
        (e.flags?.["altarion-aitusa"]?.isAidBuffEffect ||
          e.statuses?.has?.("aid-buff") ||
          e.flags?.["altarion-aitusa"]?.statusId === "aid-buff")
    );
    const prevBonus = Number(prevAidEff?.flags?.["altarion-aitusa"]?.aidHpBonus || 0);

    await this.applyOrUpdateStatusEffect(targetActor, {
      statusId: "aid-buff",
      name: `Aid (+${aidHpBonus} Max HP)`,
      img: img || "icons/magic/life/heart-cross-strong-flame-blue.webp",
      description: `<p><strong>Aid (Slot Level ${slotLevel}):</strong> Your hit point maximum and current hit points increase by <strong>+${aidHpBonus}</strong> for 8 hours.</p>`,
      changes: [
        {
          key: "system.attributes.hp.tempmax",
          mode: CONST.ACTIVE_EFFECT_MODES.ADD,
          value: `+${aidHpBonus}`,
          priority: 20
        }
      ],
      durationSeconds: 28800,
      durationRounds: 4800,
      extraFlags: {
        isAidBuffEffect: true,
        potency: aidHpBonus,
        aidHpBonus,
        slotLevel,
        casterId
      }
    });

    const activeBonus = Math.max(prevBonus, aidHpBonus);
    const curHp = Number(targetActor.system?.attributes?.hp?.value ?? 0);
    const baseMax = Number(targetActor.system?.attributes?.hp?.max ?? curHp);
    const netGain = Math.max(0, aidHpBonus - prevBonus);
    const effectiveMax = baseMax + activeBonus;
    const nextHp = Math.min(effectiveMax, curHp + netGain);

    if (nextHp !== curHp) {
      await targetActor.update(
        { "system.attributes.hp.value": nextHp },
        { altarionBypassWard: true, wardingBondTransfer: true, altarionTetherTransfer: true }
      );
    }

    if (canvas?.ready) {
      for (const tok of canvas.tokens?.placeables || []) {
        if (tok?.actor?.id !== targetActor.id) continue;
        try {
          if (tok.document?.isOwner && tok.document.bar1?.attribute !== "attributes.hp") {
            await tok.document.update({ "bar1.attribute": "attributes.hp" });
          }
          tok.drawBars?.();
        } catch (_e) {
          // ignore
        }
      }
    }
  }

  /* -------------------------------------------- */
  /*  Mass Healing Word Automation                */
  /* -------------------------------------------- */

  static hasBeaconOfHopeEffect(actor) {
    if (!actor?.effects) return false;
    return Boolean(
      actor.effects.find(e => {
        if (!e || e.disabled) return false;
        const n = String(e.name || "").trim().toLowerCase();
        return (
          n === "beacon of hope" ||
          n.startsWith("beacon of hope ") ||
          n.startsWith("beacon of hope(") ||
          n.includes("farol de esperança") ||
          e.statuses?.has?.("beacon-of-hope") ||
          e.flags?.["altarion-aitusa"]?.statusId === "beacon-of-hope"
        );
      })
    );
  }

  static getCreatureUndeadOrConstructTag(actor) {
    if (!actor) return "";
    const rawType = String(actor.system?.details?.type?.value || "").trim().toLowerCase();
    if (rawType === "undead") return "Morto-vivo";
    if (rawType === "construct") return "Construto";
    const raceObj = actor.system?.details?.race;
    const raceStr = String(typeof raceObj === "string" ? raceObj : raceObj?.name || "").trim().toLowerCase();
    if (raceStr.includes("undead")) return "Morto-vivo";
    if (raceStr.includes("construct")) return "Construto";
    return "";
  }

  static resolveSpellcastingAbilityForItem(actor, item, activity = null) {
    const valid = new Set(["str", "dex", "con", "int", "wis", "cha"]);
    if (this.isFlinn(actor)) {
      const flinnAb = String(item?.system?.ability || "int").trim().toLowerCase();
      if (valid.has(flinnAb) && flinnAb !== "wis") return flinnAb;
      return "int";
    }
    const candidates = [
      item?.system?.ability,
      activity?.ability,
      item?.abilityMod,
      actor?.system?.attributes?.spellcasting
    ];
    for (const c of candidates) {
      const k = String(c || "").trim().toLowerCase();
      if (valid.has(k)) return k;
    }
    return "wis";
  }

  static async handleMassHealingWordSpellCast(actor, item, usageConfig, results, activity) {
    if (!actor || !item) return;

    const MAX_TARGETS = 6;
    const RANGE_FT = 60;
    const BASE_LEVEL = 3;

    const msgFlagLvl = Number(results?.message?.flags?.["altarion-aitusa"]?.castSlotLevel ?? NaN);
    let initialSlotLevel = Math.max(
      BASE_LEVEL,
      Number.isFinite(msgFlagLvl)
        ? msgFlagLvl
        : this.getEffectiveSpellSlotLevel(actor, item, usageConfig, results?.message, activity)
    );

    // Detect which spell slot (if any) was actually consumed by dnd5e during this cast
    let consumedSlotKey = "";
    const castCtx =
      this._lastSpellCastContext &&
      this._lastSpellCastContext.actorId === actor.id &&
      this._lastSpellCastContext.itemId === item.id &&
      Date.now() - (this._lastSpellCastContext.timestamp || 0) < 30000
        ? this._lastSpellCastContext
        : null;

    if (castCtx?.preSlotsSnapshot) {
      for (const [sKey, prevVal] of Object.entries(castCtx.preSlotsSnapshot)) {
        const curVal = Number(actor.system?.spells?.[sKey]?.value ?? prevVal);
        if (curVal < prevVal) {
          consumedSlotKey = sKey;
          break;
        }
      }
    }
    if (consumedSlotKey) {
      if (consumedSlotKey === "pact") {
        initialSlotLevel = Math.max(BASE_LEVEL, Number(actor.system?.spells?.pact?.level || initialSlotLevel));
      } else {
        const m = /^spell(\d+)$/i.exec(consumedSlotKey);
        if (m) initialSlotLevel = Math.max(BASE_LEVEL, Number(m[1]));
      }
    }
    initialSlotLevel = Math.clamp(initialSlotLevel, BASE_LEVEL, 9);

    const baseDice = this.detectMassHealingWordBaseDice(item);
    const abilityKey = this.resolveSpellcastingAbilityForItem(actor, item, activity);
    const abilityLabel = abilityKey.toUpperCase();
    const abilityMod = Number(actor.system?.abilities?.[abilityKey]?.mod ?? 0);
    const hasDiscipleOfLife = Boolean(
      actor.items?.some(
        i => i.type === "feat" && String(i.name || "").trim().toLowerCase().includes("disciple of life")
      )
    );
    const sheetHealBonus = String(actor.system?.bonuses?.spell?.heal || "").trim();

    const computeHealSpec = (lvl) => {
      const clampedLvl = Math.clamp(Number(lvl || BASE_LEVEL), BASE_LEVEL, 9);
      const totalDice = baseDice + Math.max(0, clampedLvl - BASE_LEVEL);
      const discipleBonus = hasDiscipleOfLife ? 2 + clampedLvl : 0;
      const flatBonus = abilityMod + discipleBonus;
      let formula = `${totalDice}d4`;
      if (flatBonus > 0) formula += ` + ${flatBonus}`;
      else if (flatBonus < 0) formula += ` - ${Math.abs(flatBonus)}`;
      if (sheetHealBonus) formula += ` + (${sheetHealBonus})`;

      const bonusParts = [`${abilityLabel} ${abilityMod >= 0 ? `+${abilityMod}` : abilityMod}`];
      if (discipleBonus > 0) bonusParts.push(`Disciple of Life +${discipleBonus}`);
      if (sheetHealBonus) bonusParts.push(`Bônus ${sheetHealBonus}`);

      return {
        slotLevel: clampedLvl,
        totalDice,
        flatBonus,
        formula,
        approxMaxHeal: Math.max(1, totalDice * 4 + flatBonus),
        bonusSummary: bonusParts.join(" · ")
      };
    };

    const getSlotAvailability = (lvl) => {
      const key = `spell${lvl}`;
      const obj = actor.system?.spells?.[key];
      const value = Math.max(0, Number(obj?.value ?? 0));
      const max = Math.max(0, Number(obj?.max ?? 0));
      const pactObj = actor.system?.spells?.pact;
      const pactLvl = Number(pactObj?.level ?? 0);
      const pactVal = pactLvl === lvl ? Math.max(0, Number(pactObj?.value ?? 0)) : 0;
      const pactMax = pactLvl === lvl ? Math.max(0, Number(pactObj?.max ?? 0)) : 0;
      return {
        slotKey: key,
        value,
        max,
        pactVal,
        pactMax,
        hasAvailable: value > 0 || pactVal > 0,
        usePactKey: value <= 0 && pactVal > 0 ? "pact" : key
      };
    };

    // Gather all visible creature tokens within 60 ft of the caster (excluding spectral summon tokens)
    const casterTok = this.getActorCanvasToken(actor);
    const preTargetedTokenIds = new Set(Array.from(game.user?.targets || []).map(t => t.id));
    const candidates = [];

    const buildCandidate = ({ token = null, candActor }) => {
      if (!candActor) return null;
      const hpObj = candActor.system?.attributes?.hp || {};
      const hpValue = Math.max(0, Number(hpObj.value ?? 0));
      const baseMax = Math.max(0, Number(hpObj.max ?? 0));
      const tempMax = Number(hpObj.tempmax ?? 0) || 0;
      const hpMax = Math.max(
        1,
        Number(hpObj.effectiveMax ?? (baseMax + tempMax)) || baseMax || hpValue || 1
      );
      const hpMissing = Math.max(0, hpMax - hpValue);
      const hpPct = Math.clamp(Math.round((hpValue / hpMax) * 100), 0, 100);
      const isSelf = candActor.id === actor.id;
      const isFriendly = Boolean(
        isSelf ||
          Number(token?.document?.disposition ?? 1) === 1 ||
          candActor.hasPlayerOwner ||
          candActor.type === "character"
      );
      const hasDarkVitality = this.isDarkVitalityActive(candActor);
      const hasBeaconOfHope = this.hasBeaconOfHopeEffect(candActor);
      const immuneTag = this.getCreatureUndeadOrConstructTag(candActor);
      const dist =
        token && casterTok && token.id !== casterTok.id
          ? this.getTokenDistanceFt(casterTok, token)
          : 0;

      return {
        pickId: token?.id || `actor:${candActor.id}`,
        tokenId: token?.id || "",
        token,
        actor: candActor,
        actorId: candActor.id,
        uuid: token?.document?.uuid || candActor.uuid || "",
        name: token?.name || candActor.name || "Criatura",
        img: token?.document?.texture?.src || candActor.img || "icons/svg/mystery-man.svg",
        dist: dist ?? 0,
        isSelf,
        isFriendly,
        hpValue,
        hpMax,
        hpMissing,
        hpPct,
        isDowned: hpValue <= 0,
        hasDarkVitality,
        hasBeaconOfHope,
        immuneTag,
        isSafeAlly: isFriendly && !hasDarkVitality && !immuneTag
      };
    };

    if (canvas?.ready && canvas?.tokens?.placeables?.length) {
      for (const tok of canvas.tokens.placeables) {
        if (!tok?.actor || tok.document?.hidden) continue;
        if (
          tok.document?.flags?.["altarion-aitusa"]?.summonData?.isCoriaSummonToken ||
          tok.actor?.flags?.["altarion-aitusa"]?.summonData?.isCoriaSummonToken
        ) {
          continue;
        }
        const dist = casterTok && tok.id !== casterTok.id ? this.getTokenDistanceFt(casterTok, tok) : 0;
        if (dist !== null && dist <= RANGE_FT) {
          const cand = buildCandidate({ token: tok, candActor: tok.actor });
          if (cand) candidates.push(cand);
        }
      }
    }

    // Fallback when no scene/tokens exist: list non-backup party character actors
    if (candidates.length === 0 && game.actors) {
      for (const a of game.actors) {
        if (!a || a.type !== "character" || isIgnoredBackupActor(a)) continue;
        if (!a.hasPlayerOwner && a.id !== actor.id) continue;
        const cand = buildCandidate({ token: null, candActor: a });
        if (cand) candidates.push(cand);
      }
    }

    if (candidates.length === 0) {
      const selfCand = buildCandidate({ token: casterTok, candActor: actor });
      if (selfCand) candidates.push(selfCand);
    }

    // Sort candidates: Downed safe allies -> Injured safe allies -> Full safe allies -> Warning allies (Dark Vitality/Immune) -> Other creatures
    candidates.sort((a, b) => {
      const rank = (c) => {
        if (c.isSafeAlly && c.isDowned) return 0;
        if (c.isSafeAlly && c.hpMissing > 0) return 1;
        if (c.isSafeAlly) return 2;
        if (c.isFriendly) return 3;
        return 4;
      };
      const ra = rank(a);
      const rb = rank(b);
      if (ra !== rb) return ra - rb;
      if (ra === 1 && a.hpPct !== b.hpPct) return a.hpPct - b.hpPct;
      return a.dist - b.dist;
    });

    // Smart default pre-selection (up to 6):
    // 1. Explicitly targeted Foundry tokens within 60 ft
    // 2. Otherwise, injured/downed safe allies (never auto-select Dark Vitality or Undead/Construct!)
    // 3. If all allies are full HP, pre-select safe allies (so player can confirm or toggle in 1 click)
    const defaultSelectedIds = [];
    for (const c of candidates) {
      if (c.tokenId && preTargetedTokenIds.has(c.tokenId) && defaultSelectedIds.length < MAX_TARGETS) {
        defaultSelectedIds.push(c.pickId);
      }
    }
    if (defaultSelectedIds.length === 0) {
      for (const c of candidates) {
        if (c.isSafeAlly && c.hpMissing > 0 && defaultSelectedIds.length < MAX_TARGETS) {
          defaultSelectedIds.push(c.pickId);
        }
      }
    }
    if (defaultSelectedIds.length === 0) {
      for (const c of candidates) {
        if (c.isSafeAlly && defaultSelectedIds.length < MAX_TARGETS) {
          defaultSelectedIds.push(c.pickId);
        }
      }
    }

    const levelOptionsHtml = Array.from({ length: 7 }, (_, i) => {
      const lvl = BASE_LEVEL + i;
      const spec = computeHealSpec(lvl);
      const avail = getSlotAvailability(lvl);
      const isInitial = lvl === initialSlotLevel;
      let slotText = "";
      if (isInitial && consumedSlotKey) {
        slotText =
          avail.max > 0
            ? ` — ${avail.value}/${avail.max} rest. (espaço já gasto)`
            : " — espaço já gasto";
      } else if (avail.max > 0) {
        slotText = ` — ${avail.value}/${avail.max} disponível${avail.value === 1 ? "" : "is"}`;
      } else if (avail.pactMax > 0) {
        slotText = ` — Pact ${avail.pactVal}/${avail.pactMax}`;
      } else {
        slotText = " — sem espaços";
      }
      const upcastTag = lvl > BASE_LEVEL ? ` (+${lvl - BASE_LEVEL}d4)` : "";
      return `<option value="${lvl}" ${isInitial ? "selected" : ""}>${lvl}º Círculo (${spec.formula})${upcastTag}${slotText}</option>`;
    }).join("");

    const rowsHtml = candidates
      .map(c => {
        const checked = defaultSelectedIds.includes(c.pickId) ? "checked" : "";
        const hpBarColor = c.isDowned
          ? "#ef4444"
          : c.hpPct <= 45
            ? "#f59e0b"
            : c.hpMissing > 0
              ? "#eab308"
              : "#22c55e";
        const hpTextColor = c.isDowned ? "#fca5a5" : c.hpMissing > 0 ? "#fde68a" : "#86efac";

        const badges = [];
        if (c.isSelf) {
          badges.push(`<span class="coria-mhw-badge is-self">Você</span>`);
        } else if (c.isFriendly) {
          badges.push(`<span class="coria-mhw-badge is-ally">Aliado</span>`);
        } else {
          badges.push(`<span class="coria-mhw-badge is-other">Criatura</span>`);
        }
        if (c.isDowned) {
          badges.push(`<span class="coria-mhw-badge is-downed"><i class="fas fa-skull-crossbones"></i> 0 PV</span>`);
        }
        if (c.hasBeaconOfHope) {
          badges.push(`<span class="coria-mhw-badge is-beacon" title="Beacon of Hope ativo: recupera o valor máximo dos dados!"><i class="fas fa-sun"></i> Cura Máx</span>`);
        }
        if (c.hasDarkVitality) {
          badges.push(`<span class="coria-mhw-badge is-danger" title="Dark Vitality ativo: cura será convertida em dano!"><i class="fas fa-biohazard"></i> Dark Vitality (Cura = Dano)</span>`);
        }
        if (c.immuneTag) {
          badges.push(`<span class="coria-mhw-badge is-muted" title="Na regra 5e (2014), Mass Healing Word não afeta mortos-vivos nem construtos.">${c.immuneTag}</span>`);
        }

        const rowDangerClass = c.hasDarkVitality ? " is-dark-vitality" : c.isDowned ? " is-downed-row" : "";
        return `
          <label class="coria-creature-pick-row coria-mhw-pick-row${rowDangerClass}"
                 data-token-id="${c.tokenId}"
                 data-pick-id="${c.pickId}"
                 data-safe-ally="${c.isSafeAlly ? "true" : "false"}"
                 data-injured="${c.hpMissing > 0 ? "true" : "false"}">
            <input type="checkbox" name="mhwTargetToken" value="${c.pickId}" ${checked} />
            <img src="${c.img}" class="coria-mhw-pick-avatar" />
            <div class="coria-mhw-pick-main">
              <div class="coria-mhw-pick-top">
                <span class="coria-mhw-pick-name">${foundry.utils.escapeHTML(c.name)}</span>
                <span class="coria-mhw-pick-dist">${c.isSelf ? "Você" : `${c.dist} ft`}</span>
              </div>
              <div class="coria-mhw-pick-bottom">
                <div class="coria-mhw-hp-wrap">
                  <div class="coria-mhw-hp-bar"><span style="width:${c.hpPct}%;background:${hpBarColor};"></span></div>
                  <span class="coria-mhw-hp-text" style="color:${hpTextColor};">${c.hpValue}/${c.hpMax} PV${c.hpMissing > 0 ? ` (-${c.hpMissing})` : ""}</span>
                </div>
                <div class="coria-mhw-badges">${badges.join("")}</div>
              </div>
            </div>
          </label>
        `;
      })
      .join("");

    const initialSpec = computeHealSpec(initialSlotLevel);

    const dialogChoice = await new Promise(resolve => {
      let settled = false;
      const finish = res => {
        if (settled) return;
        settled = true;
        this.clearAllTokenHoverRings();
        resolve(res);
      };

      createV2Dialog(
        {
          title: `Mass Healing Word (Nível ${initialSlotLevel}) — Selecione até ${MAX_TARGETS} Alvos (${RANGE_FT} ft)`,
          content: `
            <div class="coria-mhw-dialog-root">
              <div class="coria-mhw-upcast-panel">
                <div class="coria-mhw-upcast-row">
                  <label class="coria-mhw-upcast-label" for="coria-mhw-slot-select">
                    <i class="fas fa-arrow-up-right-dots"></i> Círculo da Magia (Upcast):
                  </label>
                  <select id="coria-mhw-slot-select" name="mhwSlotLevel" class="coria-mhw-slot-select">
                    ${levelOptionsHtml}
                  </select>
                </div>
                <div class="coria-mhw-formula-summary">
                  <span>
                    <i class="fas fa-hand-holding-heart"></i> Cura:
                    <strong class="coria-mhw-formula-val">${initialSpec.formula}</strong>
                    <span class="coria-mhw-upcast-pill" style="${initialSlotLevel > BASE_LEVEL ? "" : "display:none;"}">Upcast Nível ${initialSlotLevel}</span>
                  </span>
                  <span class="coria-mhw-formula-meta">${foundry.utils.escapeHTML(initialSpec.bonusSummary)}</span>
                </div>
                <div class="coria-mhw-slot-adjust-wrap" style="display:none;">
                  <label class="coria-mhw-slot-adjust-label">
                    <input type="checkbox" name="mhwAdjustSlot" checked />
                    <span class="coria-mhw-slot-adjust-text"></span>
                  </label>
                </div>
              </div>

              <div class="coria-mhw-toolbar">
                <div class="coria-mhw-counter">
                  Selecionados: <strong class="coria-mhw-count">${defaultSelectedIds.length}</strong> / ${MAX_TARGETS}
                  <span class="coria-mhw-hint">(passe o mouse para destacar no mapa)</span>
                </div>
                <div class="coria-mhw-quick-btns">
                  <button type="button" class="coria-mhw-quick-btn" data-mhw-quick="injured" title="Selecionar até 6 aliados feridos (ignora Dark Vitality)">
                    <i class="fas fa-kit-medical"></i> Feridos
                  </button>
                  <button type="button" class="coria-mhw-quick-btn" data-mhw-quick="allies" title="Selecionar até 6 aliados seguros (ignora Dark Vitality)">
                    <i class="fas fa-users"></i> Aliados
                  </button>
                  <button type="button" class="coria-mhw-quick-btn" data-mhw-quick="clear" title="Desmarcar todos os alvos">
                    <i class="fas fa-eraser"></i> Limpar
                  </button>
                </div>
              </div>

              <div class="coria-mhw-list">
                ${rowsHtml}
              </div>
            </div>
          `,
          render: html => {
            const root = html instanceof HTMLElement ? html : html?.[0];
            if (!root) return;
            this.bindTokenHoverHighlightListeners(root, ".coria-creature-pick-row");

            const slotSelect = root.querySelector('select[name="mhwSlotLevel"]');
            const formulaValEl = root.querySelector(".coria-mhw-formula-val");
            const formulaMetaEl = root.querySelector(".coria-mhw-formula-meta");
            const upcastPillEl = root.querySelector(".coria-mhw-upcast-pill");
            const adjustWrap = root.querySelector(".coria-mhw-slot-adjust-wrap");
            const adjustCheckbox = root.querySelector('input[name="mhwAdjustSlot"]');
            const adjustText = root.querySelector(".coria-mhw-slot-adjust-text");
            const countEl = root.querySelector(".coria-mhw-count");
            const checkboxes = Array.from(root.querySelectorAll('input[name="mhwTargetToken"]'));
            const confirmBtn = root.querySelector('button[data-button="confirm"]');
            const titleEl = root.querySelector(".window-title");

            const syncUi = () => {
              const lvl = Math.clamp(Number(slotSelect?.value || initialSlotLevel), BASE_LEVEL, 9);
              const spec = computeHealSpec(lvl);
              const checkedCount = checkboxes.filter(el => el.checked).length;

              if (formulaValEl) formulaValEl.textContent = spec.formula;
              if (formulaMetaEl) formulaMetaEl.textContent = spec.bonusSummary;
              if (upcastPillEl) {
                if (lvl > BASE_LEVEL) {
                  upcastPillEl.style.display = "";
                  upcastPillEl.textContent = `Upcast Nível ${lvl}`;
                } else {
                  upcastPillEl.style.display = "none";
                }
              }
              if (titleEl) {
                titleEl.textContent = `Mass Healing Word (Nível ${lvl}) — Selecione até ${MAX_TARGETS} Alvos (${RANGE_FT} ft)`;
              }
              if (countEl) countEl.textContent = String(checkedCount);

              if (adjustWrap && adjustCheckbox && adjustText) {
                if (lvl !== initialSlotLevel) {
                  const avail = getSlotAvailability(lvl);
                  adjustWrap.style.display = "";
                  if (avail.hasAvailable) {
                    adjustCheckbox.disabled = false;
                    if (!adjustCheckbox.dataset.userToggled) adjustCheckbox.checked = true;
                    adjustText.innerHTML = consumedSlotKey
                      ? `Trocar consumo de espaço automaticamente (devolver <strong>${initialSlotLevel}º</strong> e gastar <strong>${lvl}º círculo</strong>).`
                      : `Consumir automaticamente <strong>1 espaço de ${lvl}º círculo</strong>.`;
                  } else {
                    adjustCheckbox.checked = false;
                    adjustCheckbox.disabled = true;
                    adjustText.innerHTML = `<span style="color:#fde68a;">Sem espaços livres de <strong>${lvl}º círculo</strong> — nenhum espaço adicional será descontado automaticamente.</span>`;
                  }
                } else {
                  adjustWrap.style.display = "none";
                }
              }

              if (confirmBtn) {
                confirmBtn.disabled = checkedCount === 0;
                const labelSpan = confirmBtn.querySelector("span") || confirmBtn;
                const btnText =
                  checkedCount > 0
                    ? `Curar ${checkedCount} Alvo${checkedCount > 1 ? "s" : ""} (${spec.formula})`
                    : `Selecione ao menos 1 alvo`;
                if (labelSpan !== confirmBtn) {
                  labelSpan.textContent = btnText;
                } else {
                  confirmBtn.innerHTML = `<i class="fas fa-hand-holding-heart"></i> ${btnText}`;
                }
              }
            };

            adjustCheckbox?.addEventListener("change", () => {
              adjustCheckbox.dataset.userToggled = "true";
            });

            slotSelect?.addEventListener("change", () => {
              if (adjustCheckbox) delete adjustCheckbox.dataset.userToggled;
              syncUi();
            });

            for (const cb of checkboxes) {
              cb.addEventListener("change", () => {
                const checkedBoxes = checkboxes.filter(el => el.checked);
                if (checkedBoxes.length > MAX_TARGETS) {
                  cb.checked = false;
                  ui.notifications.warn(
                    `[Mass Healing Word] Você pode selecionar no máximo ${MAX_TARGETS} criaturas.`
                  );
                  return;
                }
                syncUi();
              });
            }

            for (const qBtn of root.querySelectorAll(".coria-mhw-quick-btn")) {
              qBtn.addEventListener("click", (ev) => {
                ev.preventDefault();
                const mode = qBtn.getAttribute("data-mhw-quick");
                let count = 0;
                for (const cb of checkboxes) {
                  const row = cb.closest(".coria-mhw-pick-row");
                  const isSafe = row?.getAttribute("data-safe-ally") === "true";
                  const isInjured = row?.getAttribute("data-injured") === "true";
                  if (mode === "clear") {
                    cb.checked = false;
                  } else if (mode === "injured") {
                    if (isSafe && isInjured && count < MAX_TARGETS) {
                      cb.checked = true;
                      count++;
                    } else {
                      cb.checked = false;
                    }
                  } else if (mode === "allies") {
                    if (isSafe && count < MAX_TARGETS) {
                      cb.checked = true;
                      count++;
                    } else {
                      cb.checked = false;
                    }
                  }
                }
                if (mode === "injured" && count === 0) {
                  ui.notifications.info("[Mass Healing Word] Nenhum aliado ferido dentro de 60 pés no momento.");
                }
                syncUi();
              });
            }

            syncUi();
          },
          buttons: {
            confirm: {
              icon: '<i class="fas fa-hand-holding-heart"></i>',
              label: `Curar ${defaultSelectedIds.length} Alvo${defaultSelectedIds.length === 1 ? "" : "s"} (${initialSpec.formula})`,
              callback: html => {
                const root = html instanceof HTMLElement ? html : html?.[0];
                const chosenIds = Array.from(root?.querySelectorAll('input[name="mhwTargetToken"]:checked') || [])
                  .map(el => el.value)
                  .slice(0, MAX_TARGETS);
                const chosenLevel = Math.clamp(
                  Number(root?.querySelector('select[name="mhwSlotLevel"]')?.value || initialSlotLevel),
                  BASE_LEVEL,
                  9
                );
                const adjustCb = root?.querySelector('input[name="mhwAdjustSlot"]');
                const shouldAdjustSlot = Boolean(
                  chosenLevel !== initialSlotLevel && adjustCb && !adjustCb.disabled && adjustCb.checked
                );
                finish({
                  cancelled: chosenIds.length === 0,
                  selectedIds: chosenIds,
                  slotLevel: chosenLevel,
                  shouldAdjustSlot
                });
              }
            },
            cancel: {
              icon: '<i class="fas fa-times"></i>',
              label: "Cancelar",
              callback: () => finish({ cancelled: true })
            }
          },
          default: "confirm",
          close: () => finish({ cancelled: true })
        },
        { width: 510 }
      ).render(true);
    });

    if (!dialogChoice || dialogChoice.cancelled || !dialogChoice.selectedIds?.length) {
      // Refund the spell slot automatically if it was consumed during this cast and the user cancelled
      if (consumedSlotKey && actor.isOwner && actor.system?.spells?.[consumedSlotKey]) {
        try {
          const curVal = Number(actor.system.spells[consumedSlotKey].value ?? 0);
          const maxVal = Number(actor.system.spells[consumedSlotKey].max ?? curVal + 1);
          if (curVal < maxVal) {
            await actor.update({ [`system.spells.${consumedSlotKey}.value`]: curVal + 1 });
            ui.notifications.info(
              `[Mass Healing Word] Conjuração cancelada — espaço de magia de ${initialSlotLevel}º círculo devolvido.`
            );
          }
        } catch (_e) {
          // ignore
        }
      }
      return;
    }

    const chosenLevel = dialogChoice.slotLevel;
    let slotAdjustedNote = "";

    // Adjust spell slot consumption cleanly when the player changed upcast level inside the dialog
    if (dialogChoice.shouldAdjustSlot && chosenLevel !== initialSlotLevel && actor.isOwner) {
      const targetAvail = getSlotAvailability(chosenLevel);
      if (targetAvail.hasAvailable) {
        const targetKey = targetAvail.usePactKey;
        const slotUpdates = {};
        if (consumedSlotKey && consumedSlotKey !== targetKey && actor.system?.spells?.[consumedSlotKey]) {
          const prevCur = Number(actor.system.spells[consumedSlotKey].value ?? 0);
          const prevMax = Number(actor.system.spells[consumedSlotKey].max ?? prevCur + 1);
          slotUpdates[`system.spells.${consumedSlotKey}.value`] = Math.min(prevMax, prevCur + 1);
        }
        const nextCur = Number(actor.system?.spells?.[targetKey]?.value ?? 0);
        if (nextCur > 0) {
          slotUpdates[`system.spells.${targetKey}.value`] = Math.max(0, nextCur - 1);
          await actor.update(slotUpdates);
          slotAdjustedNote = consumedSlotKey
            ? `Espaço ajustado: ${initialSlotLevel}º → ${chosenLevel}º círculo`
            : `Espaço de ${chosenLevel}º círculo consumido`;
        }
      }
    }

    const chosenSpec = computeHealSpec(chosenLevel);
    const rollData = typeof actor.getRollData === "function" ? actor.getRollData() : {};
    const healRoll = await new Roll(chosenSpec.formula, rollData).evaluate();
    try {
      if (game.dice3d?.showForRoll) {
        await game.dice3d.showForRoll(healRoll, game.user, true);
      }
    } catch (_e) {
      // ignore
    }

    const rolledHeal = Math.max(1, Math.trunc(Number(healRoll.total || 1)));
    let maxPossibleHeal = chosenSpec.approxMaxHeal;
    const selectedCandidates = dialogChoice.selectedIds
      .map(pid => candidates.find(c => c.pickId === pid))
      .filter(Boolean);

    if (selectedCandidates.some(c => c.hasBeaconOfHope)) {
      try {
        const maxRoll = await new Roll(chosenSpec.formula, rollData).evaluate({ maximize: true });
        maxPossibleHeal = Math.max(rolledHeal, Math.trunc(Number(maxRoll.total || chosenSpec.approxMaxHeal)));
      } catch (_e) {
        maxPossibleHeal = Math.max(rolledHeal, chosenSpec.approxMaxHeal);
      }
    }

    // Format individual dice results nicely for the chat card
    const diceParts = [];
    for (const dTerm of healRoll.dice || []) {
      const vals = (dTerm.results || []).filter(r => r.active !== false).map(r => r.result);
      if (vals.length) diceParts.push(`[${vals.join(", ")}]`);
    }
    const diceBreakdownStr =
      diceParts.length > 0
        ? `${diceParts.join(" + ")}${chosenSpec.flatBonus > 0 ? ` + ${chosenSpec.flatBonus}` : chosenSpec.flatBonus < 0 ? ` - ${Math.abs(chosenSpec.flatBonus)}` : ""} = <strong>${rolledHeal}</strong>`
        : `<strong>${rolledHeal}</strong>`;

    // Apply healing automatically to every selected target (direct if owned, or via GM socket relay!)
    const targetEntries = [];
    const targetPoints = [];
    for (const cand of selectedCandidates) {
      const targetActor = cand.actor;
      const healAmount = cand.hasBeaconOfHope ? maxPossibleHeal : rolledHeal;
      const preHp = cand.hpValue;
      const maxHp = cand.hpMax;
      const darkVitalityActive = this.isDarkVitalityActive(targetActor);

      const healPayload = {
        targetActorId: targetActor.id,
        targetUuid: cand.uuid || targetActor.uuid,
        healAmount,
        slotLevel: chosenLevel,
        casterActorId: actor.id,
        casterName: actor.name,
        spellName: item.name || "Mass Healing Word"
      };

      let postHp = darkVitalityActive ? Math.max(0, preHp - healAmount) : Math.min(maxHp, preHp + healAmount);
      let appliedHpDelta = darkVitalityActive ? 0 : Math.max(0, postHp - preHp);

      if (targetActor.isOwner) {
        const res = await this._applyMassHealingWordToTargetActor(targetActor, healPayload);
        if (res && Number.isFinite(res.postHp)) {
          postHp = res.postHp;
          appliedHpDelta = darkVitalityActive ? 0 : Math.max(0, postHp - preHp);
        }
      } else if (game.socket && game.users?.activeGM) {
        game.socket.emit("module.altarion-aitusa", {
          type: "coriaApplyMassHealingWord",
          params: healPayload
        });
      }

      targetEntries.push({
        targetActorId: targetActor.id,
        targetUuid: cand.uuid || targetActor.uuid,
        tokenId: cand.tokenId || "",
        name: cand.name,
        img: cand.img,
        preHp,
        postHp,
        maxHp,
        healAmount,
        appliedHpDelta,
        wasDowned: cand.isDowned,
        beaconOfHope: cand.hasBeaconOfHope,
        darkVitalityInverted: darkVitalityActive,
        immuneTag: cand.immuneTag
      });

      const tokCenter = cand.token?.center || this.getActorCanvasToken(targetActor)?.center || null;
      if (tokCenter) {
        targetPoints.push({ x: tokCenter.x, y: tokCenter.y });
      }
    }

    // Play any configured Workshop VFX directly on the chosen target tokens!
    try {
      globalThis.CoriaWorkshopVfx?.broadcastAndPlay?.(actor, item, {
        targetPoints: targetPoints.length > 0 ? targetPoints : null
      });
    } catch (_vfxErr) {
      // ignore
    }

    // Build rich combat chat card with per-target breakdown + Undo / Re-apply buttons
    const rowsCardHtml = targetEntries
      .map(e => {
        let statusBadge = "";
        if (e.darkVitalityInverted) {
          statusBadge = `<span class="coria-hl-failure"><i class="fas fa-biohazard"></i> Dark Vitality (Invertido em dano!)</span>`;
        } else if (e.appliedHpDelta > 0) {
          const revived = e.wasDowned ? ` <em>(Reerguido!)</em>` : "";
          const beacon = e.beaconOfHope ? ` <em>[Beacon Máx]</em>` : "";
          statusBadge = `<span class="coria-hl-success">+${e.appliedHpDelta} PV</span> <span style="opacity:0.8;">(${e.preHp} &rarr; ${e.postHp}/${e.maxHp})</span>${revived}${beacon}`;
        } else {
          statusBadge = `<span style="opacity:0.75;">PV já cheios (${e.postHp}/${e.maxHp})</span>`;
        }
        return `
          <div class="coria-mhw-chat-target-row">
            <img src="${e.img}" class="coria-mhw-chat-avatar" />
            <strong class="coria-mhw-chat-name">${foundry.utils.escapeHTML(e.name)}</strong>
            <span class="coria-mhw-chat-result">${statusBadge}</span>
          </div>
        `;
      })
      .join("");

    const undoableCount = targetEntries.filter(e => !e.darkVitalityInverted && e.appliedHpDelta > 0).length;
    const upcastHeaderTag = chosenLevel > BASE_LEVEL ? ` · Upcast` : "";
    const slotNoteHtml = slotAdjustedNote
      ? `<div style="font-size:11px;color:#93c5fd;margin-top:3px;"><i class="fas fa-sparkles"></i> ${foundry.utils.escapeHTML(slotAdjustedNote)}</div>`
      : "";

    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `
        <div class="altarion-aitusa-ward-chat-tag altarion-arcane-armor-chat-card coria-mhw-chat-card">
          <div class="altarion-ward-header">
            <i class="fas fa-hand-holding-heart"></i>
            <span>Mass Healing Word — Nível ${chosenLevel}${upcastHeaderTag} (+${rolledHeal} PV)</span>
          </div>
          <div class="altarion-ward-body">
            <div style="margin-bottom:6px;">
              &bull; <strong>Rolagem (${foundry.utils.escapeHTML(chosenSpec.formula)}):</strong> ${diceBreakdownStr}
              ${slotNoteHtml}
            </div>
            <div class="coria-mhw-chat-targets">
              ${rowsCardHtml}
            </div>
          </div>
          <div class="altarion-arcane-armor-btn-row">
            <button type="button" class="coria-min-card-btn-secondary coria-mhw-undo-btn" ${undoableCount > 0 ? "" : "disabled"}>
              <i class="fas fa-undo"></i> Undo (Desfazer Cura)
            </button>
            <button type="button" class="coria-min-card-btn-primary coria-mhw-reapply-btn" disabled>
              <i class="fas fa-hand-holding-heart"></i> Re-apply (+${rolledHeal} PV)
            </button>
          </div>
        </div>
      `,
      flags: {
        "altarion-aitusa": {
          isMassHealingWordCard: true,
          chatChannel: "combat",
          massHealingWordCard: {
            casterActorId: actor.id,
            casterName: actor.name,
            slotLevel: chosenLevel,
            formula: chosenSpec.formula,
            rolledHeal,
            entries: targetEntries
          }
        }
      }
    });

    ui.notifications.info(
      `[Mass Healing Word — Nível ${chosenLevel}] Curou ${selectedCandidates.map(c => c.name).join(", ")} (+${rolledHeal} PV)!`
    );
  }

  /**
   * Apply Mass Healing Word restoration to a single target actor (via native `applyDamage` healing
   * so token scrolling text, effectiveMax/Aid cap, and Kyrion's Dark Vitality work seamlessly).
   */
  static async _applyMassHealingWordToTargetActor(
    targetActor,
    { healAmount = 1, slotLevel = 3, casterActorId = "" } = {}
  ) {
    if (!targetActor || !targetActor.isOwner) return null;
    const amt = Math.max(1, Math.trunc(Number(healAmount || 1)));
    const preHp = Number(targetActor.system?.attributes?.hp?.value ?? 0);

    if (typeof targetActor.applyDamage === "function") {
      await targetActor.applyDamage([{ value: amt, type: "healing" }], {
        isMassHealingWord: true,
        slotLevel,
        casterId: casterActorId
      });
    } else {
      const hpObj = targetActor.system?.attributes?.hp || {};
      const maxHp = Math.max(
        1,
        Number(hpObj.effectiveMax ?? (Number(hpObj.max ?? 0) + Number(hpObj.tempmax ?? 0))) || preHp + amt
      );
      await targetActor.update({
        "system.attributes.hp.value": Math.min(maxHp, preHp + amt)
      });
    }

    const postHp = Number(targetActor.system?.attributes?.hp?.value ?? preHp);
    if (canvas?.ready) {
      for (const tok of canvas.tokens?.placeables || []) {
        if (tok?.actor?.id === targetActor.id) {
          try {
            tok.drawBars?.();
          } catch (_e) {
            // ignore
          }
        }
      }
    }
    return { preHp, postHp };
  }

  /**
   * Undo Mass Healing Word HP gain on a single target actor without triggering damage reactions,
   * Arcane Ward, Warding Bond, or Dark Vitality.
   */
  static async _undoMassHealingWordOnTargetActor(
    targetActor,
    { appliedHpDelta = 0, preHp = null } = {}
  ) {
    if (!targetActor || !targetActor.isOwner) return false;
    const delta = Math.max(0, Math.trunc(Number(appliedHpDelta || 0)));
    if (delta <= 0) return false;

    const curHp = Number(targetActor.system?.attributes?.hp?.value ?? 0);
    const nextHp =
      preHp !== null && preHp !== undefined && curHp >= Number(preHp)
        ? Math.max(0, curHp - delta)
        : Math.max(0, curHp - delta);

    if (nextHp !== curHp) {
      await targetActor.update(
        { "system.attributes.hp.value": nextHp },
        {
          altarionBypassWard: true,
          coriaDamageReactionInternal: true,
          coriaDarkVitalityBypass: true,
          wardingBondTransfer: true,
          altarionTetherTransfer: true
        }
      );
    }
    if (canvas?.ready) {
      for (const tok of canvas.tokens?.placeables || []) {
        if (tok?.actor?.id === targetActor.id) {
          try {
            tok.drawBars?.();
          } catch (_e) {
            // ignore
          }
        }
      }
    }
    return true;
  }

}
