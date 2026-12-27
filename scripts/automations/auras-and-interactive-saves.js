/**
 * AltarionAutomationManager Domain Slice: AurasAndInteractiveSavesMixin
 * Attached directly onto AltarionAutomationManager via static mixin descriptors.
 */

import { DragonScalingManager } from "../dragon-scaling.js";
import { CoriaAuraEngine } from "../aura-engine.js";
import { createV2Dialog } from "../dialog-v2.js";

export class AurasAndInteractiveSavesMixin {
  static async handleSpiritShroudSpellCast(actor, item, usageConfig, results, activity) {
    const msgFlagLvl = Number(results?.message?.flags?.["altarion-aitusa"]?.castSlotLevel ?? NaN);
    const slotLevel = Math.max(
      3,
      Number.isFinite(msgFlagLvl)
        ? msgFlagLvl
        : this.getEffectiveSpellSlotLevel(actor, item, usageConfig, results?.message, activity)
    );
    // 1d8 at slot 3-4, 2d8 at 5-6, 3d8 at 7-8, 4d8 at 9
    const bonusDice = Math.max(1, Math.floor((slotLevel - 1) / 2));

    const chosenType = await new Promise(resolve => {
      let settled = false;
      const finish = val => {
        if (settled) return;
        settled = true;
        resolve(val);
      };
      createV2Dialog(
        {
          title: `${item.name} (Slot Level ${slotLevel}) — Choose Damage Type`,
          content: `
            <div style="padding: 8px 4px;">
              <p style="margin: 0 0 10px; font-size: 13px;">
                Choose the bonus damage type for <strong>Spirit Shroud (+${bonusDice}d8 within 10 ft)</strong>:
              </p>
              <div style="display: flex; flex-direction: column; gap: 6px;">
                <label style="display: flex; align-items: center; gap: 8px; padding: 6px 10px; border-radius: 6px; background: rgba(250, 204, 21, 0.12); border: 1px solid rgba(250, 204, 21, 0.4); cursor: pointer;">
                  <input type="radio" name="spiritShroudDmgType" value="radiant" checked />
                  <strong><i class="fas fa-sun" style="color: #facc15;"></i> Radiant (+${bonusDice}d8)</strong>
                </label>
                <label style="display: flex; align-items: center; gap: 8px; padding: 6px 10px; border-radius: 6px; background: rgba(168, 85, 247, 0.12); border: 1px solid rgba(168, 85, 247, 0.4); cursor: pointer;">
                  <input type="radio" name="spiritShroudDmgType" value="necrotic" />
                  <strong><i class="fas fa-skull" style="color: #c084fc;"></i> Necrotic (+${bonusDice}d8)</strong>
                </label>
                <label style="display: flex; align-items: center; gap: 8px; padding: 6px 10px; border-radius: 6px; background: rgba(56, 189, 248, 0.12); border: 1px solid rgba(56, 189, 248, 0.4); cursor: pointer;">
                  <input type="radio" name="spiritShroudDmgType" value="cold" />
                  <strong><i class="fas fa-snowflake" style="color: #38bdf8;"></i> Cold (+${bonusDice}d8)</strong>
                </label>
              </div>
            </div>
          `,
          buttons: {
            confirm: {
              icon: '<i class="fas fa-check"></i>',
              label: "Apply Spirit Shroud",
              callback: html => {
                const root = html instanceof HTMLElement ? html : html?.[0];
                const checked = root?.querySelector('input[name="spiritShroudDmgType"]:checked');
                finish(checked?.value || "radiant");
              }
            }
          },
          default: "confirm",
          close: () => finish("radiant")
        },
        { width: 380 }
      ).render(true);
    });

    const damageType = String(chosenType || "radiant").toLowerCase();
    const damageTypeLabel =
      damageType === "necrotic" ? "Necrotic" : damageType === "cold" ? "Cold" : "Radiant";
    const auraStyle = damageType === "necrotic" ? "necrotic" : damageType === "cold" ? "frost" : "sunburst";

    await this.applyOrUpdateStatusEffect(actor, {
      statusId: "spirit-shroud",
      name: `Spirit Shroud (+${bonusDice}d8 ${damageTypeLabel})`,
      img: item.img || "icons/magic/unholy/silhouette-robe-evil-glow.webp",
      description: `<p><strong>Spirit Shroud (Slot Level ${slotLevel}):</strong> Until the spell ends (1 minute), any attack you make deals an extra <strong>${bonusDice}d8 ${damageTypeLabel} damage</strong> when you hit a creature within 10 feet of you.</p>`,
      durationSeconds: 60,
      durationRounds: 10,
      extraFlags: {
        isSpiritShroudEffect: true,
        potency: bonusDice,
        damageType,
        damageTypeLabel,
        bonusDice,
        slotLevel,
        casterId: actor.id,
        coriaAura: CoriaAuraEngine.buildAuraFlag({
          auraId: "spirit-shroud",
          label: `Spirit Shroud (10 ft)`,
          radiusFt: 10,
          style: auraStyle,
          opacity: 0.58,
          showGridHighlight: true,
          showCircularBorder: true
        })
      }
    });

    CoriaAuraEngine.syncAllSceneAuras();

    ui.notifications.info(
      `[Spirit Shroud — Level ${slotLevel}] Active on ${actor.name} (+${bonusDice}d8 ${damageTypeLabel} damage on attacks within 10 ft)!`
    );
  }

  static async handleWardingBondSpellCast(actor, item, _usageConfig, _results, _activity) {
    let targetActor = Array.from(game.user?.targets || [])
      .map(t => t.actor)
      .find(a => a && a.id !== actor.id);

    if (!targetActor && this.isAitusa(actor)) {
      targetActor = this.getAltarionActor();
    }

    // If still no target selected, prompt from tokens within 60 ft on canvas
    if (!targetActor && canvas?.ready) {
      const casterTok = this.getActorCanvasToken(actor);
      const candidates = [];
      for (const tok of canvas.tokens?.placeables || []) {
        if (!tok?.actor || tok.actor.id === actor.id || tok.document?.hidden) continue;
        const dist = casterTok ? this.getTokenDistanceFt(casterTok, tok) : 0;
        if (dist !== null && dist <= 60) {
          candidates.push({
            tokenId: tok.id,
            actor: tok.actor,
            name: tok.name || tok.actor.name,
            img: tok.document?.texture?.src || tok.actor.img,
            dist
          });
        }
      }
      if (candidates.length > 0) {
        const rowsHtml = candidates
          .map(
            (c, idx) => `
            <label class="coria-creature-pick-row" data-token-id="${c.tokenId}" style="display:flex;align-items:center;gap:10px;padding:6px 10px;border-radius:6px;border:1px solid rgba(250,204,21,0.35);background:rgba(15,23,42,0.75);cursor:pointer;margin-bottom:5px;">
              <input type="radio" name="wardingBondTarget" value="${idx}" ${idx === 0 ? "checked" : ""} />
              <img src="${c.img}" style="width:28px;height:28px;border-radius:4px;object-fit:cover;" />
              <span style="flex:1;font-weight:700;color:#f8fafc;">${foundry.utils.escapeHTML(c.name)}</span>
              <span style="font-size:11px;color:#cbd5e1;">${c.dist} ft</span>
            </label>`
          )
          .join("");

        targetActor = await new Promise(resolve => {
          let settled = false;
          const finish = val => {
            if (settled) return;
            settled = true;
            this.clearAllTokenHoverRings();
            resolve(val);
          };
          createV2Dialog(
            {
              title: "Warding Bond — Select Target Creature (within 60 ft)",
              content: `<div style="padding:6px 2px;"><p style="margin:0 0 8px;font-size:12px;">Hover to highlight on canvas and choose the willing creature to bond with:</p>${rowsHtml}</div>`,
              render: html => {
                const root = html instanceof HTMLElement ? html : html?.[0];
                this.bindTokenHoverHighlightListeners(root, ".coria-creature-pick-row");
              },
              buttons: {
                confirm: {
                  icon: '<i class="fas fa-link"></i>',
                  label: "Apply Warding Bond",
                  callback: html => {
                    const root = html instanceof HTMLElement ? html : html?.[0];
                    const checked = root?.querySelector('input[name="wardingBondTarget"]:checked');
                    const idx = Number(checked?.value ?? 0);
                    finish(candidates[idx]?.actor || candidates[0]?.actor || null);
                  }
                }
              },
              default: "confirm",
              close: () => finish(candidates[0]?.actor || null)
            },
            { width: 420 }
          ).render(true);
        });
      }
    }

    if (!targetActor) {
      ui.notifications.warn("[Warding Bond] Please target a willing creature (T) before casting Warding Bond.");
      return;
    }

    const allDamageTypes = [
      "acid",
      "bludgeoning",
      "cold",
      "fire",
      "force",
      "lightning",
      "necrotic",
      "piercing",
      "poison",
      "psychic",
      "radiant",
      "slashing",
      "thunder"
    ];

    const drChanges = allDamageTypes.map(dt => ({
      key: "system.traits.dr.value",
      mode: CONST.ACTIVE_EFFECT_MODES.ADD,
      value: dt,
      priority: 20
    }));

    await this.applyOrUpdateStatusEffect(targetActor, {
      statusId: "warding-bond",
      name: `Warding Bond (+1 AC, +1 Saves, Resistance All — ${actor.name})`,
      img: item.img || "icons/magic/defensive/shield-barrier-flaming-diamond-gold.webp",
      description: `<p><strong>Warding Bond (Caster: ${actor.name}):</strong> While within 60 feet of ${actor.name}, you gain a <strong>+1 bonus to AC and saving throws</strong>, and you have <strong>resistance to all damage</strong>. Also, each time you take damage, ${actor.name} takes the same amount of damage.</p>`,
      changes: [
        {
          key: "system.attributes.ac.bonus",
          mode: CONST.ACTIVE_EFFECT_MODES.ADD,
          value: "+1",
          priority: 20
        },
        {
          key: "system.bonuses.abilities.save",
          mode: CONST.ACTIVE_EFFECT_MODES.ADD,
          value: "+1",
          priority: 20
        },
        {
          key: "system.traits.dr.all",
          mode: CONST.ACTIVE_EFFECT_MODES.OVERRIDE,
          value: "true",
          priority: 20
        },
        ...drChanges
      ],
      durationSeconds: 3600,
      durationRounds: 600,
      extraFlags: {
        isWardingBondTargetEffect: true,
        casterActorId: actor.id,
        casterName: actor.name,
        targetActorId: targetActor.id
      }
    }, { allowGmRelay: true });

    await this.applyOrUpdateStatusEffect(actor, {
      statusId: "warding-bond-caster",
      name: `Warding Bond: Linked to ${targetActor.name}`,
      img: item.img || "icons/magic/defensive/shield-barrier-flaming-diamond-gold.webp",
      description: `<p><strong>Warding Bond (Warding ${targetActor.name}):</strong> While ${targetActor.name} is within 60 feet of you, ${targetActor.name} has +1 AC, +1 saving throws, and resistance to all damage. Each time ${targetActor.name} takes damage, you take the same amount of damage. Ends if you drop to 0 HP or move more than 60 feet apart.</p>`,
      durationSeconds: 3600,
      durationRounds: 600,
      extraFlags: {
        isWardingBondCasterEffect: true,
        casterActorId: actor.id,
        targetActorId: targetActor.id,
        targetName: targetActor.name
      }
    });

    const content = `
      <div class="altarion-aitusa-ward-chat-tag altarion-arcane-armor-chat-card">
        <div class="altarion-ward-header">
          <i class="fas fa-link"></i>
          <span>Warding Bond Active — ${actor.name} &amp; ${targetActor.name}</span>
        </div>
        <div class="altarion-ward-body">
          <strong>${targetActor.name}</strong> gains <strong>+1 AC</strong>, <strong>+1 to all Saving Throws</strong>, and <strong>Resistance to All Damage</strong> (1 hour, within 60 ft).<br>
          Whenever <strong>${targetActor.name}</strong> takes damage, <strong>${actor.name}</strong> takes the same amount of damage.
        </div>
      </div>
    `;
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content
    });
    ui.notifications.info(`[Warding Bond] Linked ${actor.name} and ${targetActor.name} for 1 hour!`);
  }

  static async postWardingBondDamageChatCard({ caster, target, damageTaken }) {
    const content = `
      <div class="altarion-aitusa-ward-chat-tag altarion-arcane-armor-chat-card">
        <div class="altarion-ward-header">
          <i class="fas fa-link"></i>
          <span>Warding Bond — Shared Damage (${damageTaken})</span>
        </div>
        <div class="altarion-ward-body">
          <strong>${target.name}</strong> took <strong>${damageTaken}</strong> damage while protected by <strong>Warding Bond</strong>.<br>
          <strong>${caster.name}</strong> automatically takes <strong>${damageTaken}</strong> shared damage!
        </div>
      </div>
    `;
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: caster }),
      content
    });
  }

  static async checkWardingBondTokenDistanceOnMove(_movedTokenDoc, positionOverrides = null) {
    if (!canvas?.ready || !canvas?.tokens?.placeables?.length) return;
    const checkedActorIds = new Set();
    for (const targetTok of canvas.tokens.placeables) {
      const actor = targetTok?.actor;
      if (!actor || targetTok.destroyed) continue;
      if (checkedActorIds.has(actor.id)) continue;
      checkedActorIds.add(actor.id);

      const wbEff = actor.effects?.find(
        e =>
          !e.disabled &&
          (e.flags?.["altarion-aitusa"]?.isWardingBondTargetEffect ||
            e.statuses?.has?.("warding-bond") ||
            e.flags?.["altarion-aitusa"]?.statusId === "warding-bond")
      );
      if (!wbEff) continue;
      const casterId = wbEff.flags?.["altarion-aitusa"]?.casterActorId;
      const casterActor = casterId ? game.actors?.get(casterId) : null;
      if (!casterActor) continue;

      const casterTok = this.getActorCanvasToken(casterActor);
      if (!casterTok) continue;

      const distFt = this.getTokenDistanceFt(casterTok, targetTok, positionOverrides);
      if (distFt !== null && distFt > 60) {
        await this.removeStatusEffect(actor, "warding-bond", { allowGmRelay: true });
        await this.removeStatusEffect(casterActor, "warding-bond-caster", { allowGmRelay: true });
        const content = `
          <div class="altarion-aitusa-ward-chat-tag altarion-arcane-armor-chat-card">
            <div class="altarion-ward-header">
              <i class="fas fa-unlink"></i>
              <span>Warding Bond Ended — Distance Exceeded 60 ft (${distFt} ft)</span>
            </div>
            <div class="altarion-ward-body">
              <strong>${casterActor.name}</strong> and <strong>${actor.name}</strong> moved more than 60 feet apart (<strong>${distFt} ft</strong>). The <strong>Warding Bond</strong> spell ends!
            </div>
          </div>
        `;
        await ChatMessage.create({
          speaker: ChatMessage.getSpeaker({ actor: casterActor }),
          content
        });
        ui.notifications.warn(
          `[Warding Bond] Ended between ${casterActor.name} and ${actor.name} (distance ${distFt} ft > 60 ft)!`
        );
      }
    }
  }

  static async handleSpiritGuardiansSpellCast(actor, item, usageConfig, results, activity) {
    const msgFlagLvl = Number(results?.message?.flags?.["altarion-aitusa"]?.castSlotLevel ?? NaN);
    const slotLevel = Math.max(
      3,
      Number.isFinite(msgFlagLvl)
        ? msgFlagLvl
        : this.getEffectiveSpellSlotLevel(actor, item, usageConfig, results?.message, activity)
    );
    const spellDc =
      Number(actor.system?.attributes?.spell?.dc) ||
      8 + Number(actor.system?.abilities?.wis?.mod ?? 3) + Number(actor.system?.attributes?.prof ?? 2);

    // 1. Dialog 1: Choose Damage Type (Radiant or Necrotic)
    const chosenDamageType = await new Promise(resolve => {
      let settled = false;
      const finish = val => {
        if (settled) return;
        settled = true;
        resolve(val);
      };
      createV2Dialog(
        {
          title: `Spirit Guardians (Slot Level ${slotLevel}) — Choose Damage Type`,
          content: `
            <div style="padding: 8px 4px;">
              <p style="margin: 0 0 10px; font-size: 13px;">
                Choose the damage type for <strong>Spirit Guardians (${slotLevel}d8, 15-ft aura)</strong>:
              </p>
              <div style="display: flex; flex-direction: column; gap: 6px;">
                <label style="display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 6px; background: rgba(250, 204, 21, 0.14); border: 1px solid rgba(250, 204, 21, 0.45); cursor: pointer;">
                  <input type="radio" name="sgDmgType" value="radiant" checked />
                  <strong><i class="fas fa-sun" style="color: #facc15;"></i> Radiant (${slotLevel}d8)</strong>
                </label>
                <label style="display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 6px; background: rgba(168, 85, 247, 0.14); border: 1px solid rgba(168, 85, 247, 0.45); cursor: pointer;">
                  <input type="radio" name="sgDmgType" value="necrotic" />
                  <strong><i class="fas fa-skull" style="color: #c084fc;"></i> Necrotic (${slotLevel}d8)</strong>
                </label>
              </div>
            </div>
          `,
          buttons: {
            next: {
              icon: '<i class="fas fa-arrow-right"></i>',
              label: "Next: Select Immune Creatures",
              callback: html => {
                const root = html instanceof HTMLElement ? html : html?.[0];
                const checked = root?.querySelector('input[name="sgDmgType"]:checked');
                finish(checked?.value || "radiant");
              }
            }
          },
          default: "next",
          close: () => finish("radiant")
        },
        { width: 390 }
      ).render(true);
    });

    const damageType = String(chosenDamageType || "radiant").toLowerCase();
    const damageTypeLabel = damageType === "necrotic" ? "Necrotic" : "Radiant";

    // 2. Dialog 2: Multi-select list of all tokens on canvas (hover highlights token on canvas)
    const casterTok = this.getActorCanvasToken(actor);
    const otherTokens = (canvas?.tokens?.placeables || []).filter(
      t => t?.actor && (!casterTok || t.id !== casterTok.id) && !t.document?.hidden
    );

    let selectedImmuneTokenIds = [];
    if (otherTokens.length > 0) {
      const tokenRowsHtml = otherTokens
        .map(t => {
          const disp = Number(t.document?.disposition ?? 0);
          const isFriendly = disp === 1 || t.actor?.hasPlayerOwner;
          const badge = isFriendly
            ? `<span style="font-size:10px;padding:1px 6px;border-radius:4px;background:rgba(34,197,94,0.2);color:#86efac;">Ally</span>`
            : `<span style="font-size:10px;padding:1px 6px;border-radius:4px;background:rgba(239,68,68,0.2);color:#fca5a5;">Creature</span>`;
          const img = t.document?.texture?.src || t.actor?.img || "icons/svg/mystery-man.svg";
          const dist = casterTok ? this.getTokenDistanceFt(casterTok, t) : null;
          return `
            <label class="coria-creature-pick-row" data-token-id="${t.id}" style="display:flex;align-items:center;gap:10px;padding:6px 10px;border-radius:6px;border:1px solid rgba(250,204,21,0.3);background:rgba(15,23,42,0.78);cursor:pointer;margin-bottom:5px;">
              <input type="checkbox" name="sgImmuneToken" value="${t.id}" ${isFriendly ? "checked" : ""} />
              <img src="${img}" style="width:28px;height:28px;border-radius:4px;object-fit:cover;border:1px solid rgba(255,255,255,0.2);" />
              <span style="flex:1;font-weight:700;color:#f8fafc;">${foundry.utils.escapeHTML(t.name || t.actor.name)}</span>
              ${badge}
              ${dist !== null ? `<span style="font-size:11px;color:#cbd5e1;">${dist} ft</span>` : ""}
            </label>
          `;
        })
        .join("");

      selectedImmuneTokenIds = await new Promise(resolve => {
        let settled = false;
        const finish = ids => {
          if (settled) return;
          settled = true;
          this.clearAllTokenHoverRings();
          resolve(ids);
        };
        createV2Dialog(
          {
            title: "Spirit Guardians — Designate Unaffected (Immune) Creatures",
            content: `
              <div style="padding: 6px 2px;">
                <p style="margin: 0 0 8px; font-size: 12px;">
                  Select any number of tokens on the canvas to receive <strong>"Spirit Guardians - Immune"</strong> (hover over a creature to highlight its token on the canvas):
                </p>
                <div style="max-height: 290px; overflow-y: auto; padding-right: 4px;">
                  ${tokenRowsHtml}
                </div>
              </div>
            `,
            render: html => {
              const root = html instanceof HTMLElement ? html : html?.[0];
              this.bindTokenHoverHighlightListeners(root, ".coria-creature-pick-row");
            },
            buttons: {
              confirm: {
                icon: '<i class="fas fa-shield-halved"></i>',
                label: "Confirm & Activate Aura",
                callback: html => {
                  const root = html instanceof HTMLElement ? html : html?.[0];
                  const checked = Array.from(root?.querySelectorAll('input[name="sgImmuneToken"]:checked') || []).map(
                    el => el.value
                  );
                  finish(checked);
                }
              }
            },
            default: "confirm",
            close: () => finish([])
          },
          { width: 440 }
        ).render(true);
      });
    }

    const hasNonOwnedTokens = (canvas?.tokens?.placeables || []).some(
      t => t?.actor && !t.actor.isOwner && !t.document?.hidden
    );
    const willRelayToGm = Boolean(hasNonOwnedTokens && game.socket && game.users?.activeGM && !game.user?.isGM);

    // Clean up any previous Spirit Guardians effects from this caster first
    await this.cleanupSpiritGuardiansForCaster(actor.id, null, { skipSocketRelay: willRelayToGm });

    // 3. Apply "Spirit Guardians - Immune" to selected tokens
    const spellImg = item.img || "icons/magic/light/projectiles-salvo-blue.webp";
    const immuneActorIds = [];
    for (const tokId of selectedImmuneTokenIds) {
      const tok = canvas?.tokens?.get(tokId);
      const tActor = tok?.actor;
      if (!tActor) continue;
      if (!immuneActorIds.includes(tActor.id)) immuneActorIds.push(tActor.id);
      if (tActor.isOwner) {
        await this.applyOrUpdateStatusEffect(tActor, {
          statusId: "spirit-guardians-immune",
          name: "Spirit Guardians - Immune",
          img: spellImg,
          description: `<p>Designated by <strong>${actor.name}</strong> to be unaffected by <strong>Spirit Guardians</strong>.</p>`,
          durationSeconds: 600,
          durationRounds: 100,
          extraFlags: {
            isSpiritGuardiansImmune: true,
            casterActorId: actor.id,
            tokenId: tok.id
          }
        });
      }
    }

    const casterFlags = {
      isSpiritGuardiansCaster: true,
      casterActorId: actor.id,
      casterTokenId: casterTok?.id || null,
      potency: slotLevel,
      slotLevel,
      damageType,
      damageTypeLabel,
      spellDc,
      immuneTokenIds: selectedImmuneTokenIds,
      immuneActorIds,
      coriaAura: CoriaAuraEngine.buildAuraFlag({
        auraId: "spirit-guardians",
        label: `Spirit Guardians (15 ft)`,
        radiusFt: 15,
        style: damageType === "necrotic" ? "necrotic" : "sunburst",
        showGridHighlight: true,
        showCircularBorder: true
      })
    };

    // 4. Apply "Spirit Guardians (Aura Active)" on the caster (rendered at 60 FPS via CoriaAuraEngine!)
    await this.applyOrUpdateStatusEffect(actor, {
      statusId: "spirit-guardians-caster",
      name: `Spirit Guardians (${slotLevel}d8 ${damageTypeLabel}, DC ${spellDc})`,
      img: spellImg,
      description: `<p><strong>Spirit Guardians (Slot Level ${slotLevel}, 15-ft radius):</strong> Affected creatures within 15 feet have their speed halved and must make a <strong>DC ${spellDc} Wisdom saving throw</strong> when affected or at the start of their turn, taking <strong>${slotLevel}d8 ${damageTypeLabel} damage</strong> on a failed save, or half as much on a successful one.</p>`,
      durationSeconds: 600,
      durationRounds: 100,
      extraFlags: casterFlags
    });

    CoriaAuraEngine.syncAllSceneAuras();

    // 5. Immediately evaluate all tokens on the canvas (apply "Spirit Guardians - Affected" & post Save + Damage card!)
    //    When a player casts the spell, also relay to the active GM so non-owned enemies inside the 15-ft aura
    //    immediately receive damage and non-owned allies receive the Immune status effect!
    if (willRelayToGm) {
      game.socket.emit("module.altarion-aitusa", {
        type: "coriaEvaluateSpiritGuardians",
        params: {
          sceneId: canvas?.scene?.id || "",
          casterActorId: actor.id,
          casterTokenId: casterTok?.id || "",
          triggerEntryDamage: true,
          triggerReason: "Cast Aura",
          cleanupFirst: true,
          immuneTokenIds: selectedImmuneTokenIds,
          immuneActorIds,
          slotLevel,
          damageType,
          damageTypeLabel,
          spellDc,
          img: spellImg
        }
      });
    }
    await this.evaluateSpiritGuardiansAuraForScene({
      triggerEntryDamage: true,
      triggerReason: "Cast Aura",
      forceCasterActorId: actor.id,
      casterFlagsOverride: casterFlags
    });
  }

  static _sgEvalLock = Promise.resolve();
  static _sgRecentTriggerKeys = new Map();

  static async cleanupSpiritGuardiansForCaster(casterActorId, templateId = null, { skipSocketRelay = false } = {}) {
    if (!canvas?.ready || !canvas?.scene) return;
    try {
      const templatesToDelete = canvas.scene.templates
        .filter(
          t =>
            t.id === templateId ||
            t.flags?.["altarion-aitusa"]?.spiritGuardiansCasterId === casterActorId
        )
        .map(t => t.id);
      if (templatesToDelete.length > 0) {
        await canvas.scene.deleteEmbeddedDocuments("MeasuredTemplate", templatesToDelete);
      }
    } catch (_e) {
      // ignore
    }

    const seenActorUuids = new Set();
    for (const tok of canvas.tokens?.placeables || []) {
      const tActor = tok?.actor;
      if (!tActor || !tActor.isOwner) continue;
      const actorKey = tActor.uuid || tActor.id;
      if (seenActorUuids.has(actorKey)) continue;
      seenActorUuids.add(actorKey);

      const effIds = tActor.effects
        .filter(e => {
          const f = e.flags?.["altarion-aitusa"];
          const isSgSubStatus =
            f?.isSpiritGuardiansAffected ||
            f?.isSpiritGuardiansImmune ||
            this.doesEffectMatchStatusFamily(e, "spirit-guardians-affected") ||
            this.doesEffectMatchStatusFamily(e, "spirit-guardians-immune");
          return isSgSubStatus && (!casterActorId || !f?.casterActorId || f.casterActorId === casterActorId);
        })
        .map(e => e.id);
      if (effIds.length > 0) {
        await this.safeDeleteActorEffects(tActor, effIds);
      }
    }

    CoriaAuraEngine.syncAllSceneAuras();

    if (!skipSocketRelay && !game.user?.isGM && game.socket && game.users?.activeGM && casterActorId) {
      game.socket.emit("module.altarion-aitusa", {
        type: "coriaCleanupSpiritGuardians",
        params: { casterActorId, templateId }
      });
    }
  }

  static async handleSpiritGuardiansTokenMove(_movedTokenDoc, positionOverrides = null) {
    if (!canvas?.ready || !canvas?.scene) return;
    // Re-evaluate Spirit Guardians tokens using destination coordinates (CoriaAuraEngine already tracks positions in O(1)!)
    await this.evaluateSpiritGuardiansAuraForScene({ triggerEntryDamage: true, positionOverrides });
  }

  static async evaluateSpiritGuardiansAuraForScene({
    triggerEntryDamage = true,
    positionOverrides = null,
    triggerReason = "Entered Aura",
    forceCasterActorId = "",
    casterFlagsOverride = null
  } = {}) {
    const run = this._sgEvalLock
      .catch(() => {})
      .then(() =>
        this._evaluateSpiritGuardiansAuraForSceneImpl({
          triggerEntryDamage,
          positionOverrides,
          triggerReason,
          forceCasterActorId,
          casterFlagsOverride
        })
      );
    this._sgEvalLock = run;
    return run;
  }

  static async _evaluateSpiritGuardiansAuraForSceneImpl({
    triggerEntryDamage = true,
    positionOverrides = null,
    triggerReason = "Entered Aura",
    forceCasterActorId = "",
    casterFlagsOverride = null
  } = {}) {
    if (!canvas?.ready || !canvas?.scene) return;

    // Collect all active Spirit Guardians casters on the scene
    const activeCasters = [];
    for (const tok of canvas.tokens?.placeables || []) {
      const act = tok?.actor;
      if (!act) continue;
      const casterEff = act.effects?.find(
        e =>
          !e.disabled &&
          (e.flags?.["altarion-aitusa"]?.isSpiritGuardiansCaster ||
            e.statuses?.has?.("spirit-guardians-caster") ||
            e.flags?.["altarion-aitusa"]?.statusId === "spirit-guardians-caster")
      );
      if (casterEff) {
        const baseFlags = casterEff.flags?.["altarion-aitusa"] || {};
        activeCasters.push({
          casterToken: tok,
          casterActor: act,
          flags:
            forceCasterActorId && act.id === forceCasterActorId && casterFlagsOverride
              ? { ...baseFlags, ...casterFlagsOverride }
              : baseFlags
        });
      }
    }

    // If relayed via socket immediately on cast before `createActiveEffect` finishes replicating to the GM,
    // inject the forced caster entry directly so immediate cast damage never misses!
    if (forceCasterActorId && casterFlagsOverride && !activeCasters.some(c => c.casterActor.id === forceCasterActorId)) {
      const forcedActor = game.actors?.get(forceCasterActorId) || null;
      const forcedTok =
        (casterFlagsOverride.casterTokenId ? canvas.tokens?.get(casterFlagsOverride.casterTokenId) : null) ||
        (forcedActor ? this.getActorCanvasToken(forcedActor) : null);
      if (forcedActor && forcedTok) {
        activeCasters.push({
          casterToken: forcedTok,
          casterActor: forcedActor,
          flags: casterFlagsOverride
        });
      }
    }

    if (activeCasters.length === 0) return;

    // Group non-hidden tokens by unique Actor UUID:
    // - Unlinked synthetic NPC tokens each have a unique `Scene.X.Token.Y.Actor.Z` UUID (tracked 100% independently!)
    // - Linked actors with multiple tokens share `Actor.Z`, so they are affected if ANY of their tokens is inside an aura
    //   and only leave when ALL of their tokens are outside all active auras.
    const actorTokenGroups = new Map();
    for (const tok of canvas.tokens?.placeables || []) {
      const tActor = tok?.actor;
      if (!tActor || !tActor.isOwner || tok.document?.hidden) continue;
      const key = tActor.uuid || tok.id;
      if (!actorTokenGroups.has(key)) {
        actorTokenGroups.set(key, { actor: tActor, tokens: [] });
      }
      actorTokenGroups.get(key).tokens.push(tok);
    }

    for (const { actor: tActor, tokens } of actorTokenGroups.values()) {
      let insideEntry = null;
      let isAnySelfCaster = false;

      for (const tok of tokens) {
        for (const casterEntry of activeCasters) {
          const { casterToken, casterActor, flags } = casterEntry;
          if (tok.id === casterToken.id || tActor.uuid === casterActor.uuid) {
            isAnySelfCaster = true;
            continue;
          }

          const immuneTokIds = Array.isArray(flags.immuneTokenIds) ? flags.immuneTokenIds : [];
          const isImmune =
            immuneTokIds.includes(tok.id) || this.hasStatus(tActor, "spirit-guardians-immune");
          if (isImmune) continue;

          const distFt = this.getTokenDistanceFt(casterToken, tok, positionOverrides);
          if (distFt !== null && distFt <= 15) {
            insideEntry = { tok, casterActor, flags };
            break;
          }
        }
        if (insideEntry) break;
      }

      if (isAnySelfCaster && !insideEntry) continue;

      const alreadyAffected = this.hasStatus(tActor, "spirit-guardians-affected");

      if (insideEntry && !alreadyAffected) {
        const { tok, casterActor, flags } = insideEntry;
        // Creature just entered (or started inside) the 15-ft aura -> Apply "Spirit Guardians - Affected" (speed halved)
        await this.applyOrUpdateStatusEffect(tActor, {
          statusId: "spirit-guardians-affected",
          name: "Spirit Guardians - Affected",
          img: "icons/magic/light/projectiles-salvo-blue.webp",
          description: `<p>Within 15 feet of <strong>${casterActor.name}</strong>'s <strong>Spirit Guardians</strong>: Movement speed is <strong>halved</strong>. Takes <strong>${flags.slotLevel || 3}d8 ${flags.damageTypeLabel || "Radiant"} damage</strong> (DC ${flags.spellDc || 14} Wisdom save for half) when affected and at the start of its turn.</p>`,
          changes: [
            {
              key: "system.attributes.movement.walk",
              mode: CONST.ACTIVE_EFFECT_MODES.MULTIPLY,
              value: "0.5",
              priority: 20
            },
            {
              key: "system.attributes.movement.fly",
              mode: CONST.ACTIVE_EFFECT_MODES.MULTIPLY,
              value: "0.5",
              priority: 20
            },
            {
              key: "system.attributes.movement.swim",
              mode: CONST.ACTIVE_EFFECT_MODES.MULTIPLY,
              value: "0.5",
              priority: 20
            },
            {
              key: "system.attributes.movement.climb",
              mode: CONST.ACTIVE_EFFECT_MODES.MULTIPLY,
              value: "0.5",
              priority: 20
            },
            {
              key: "system.attributes.movement.burrow",
              mode: CONST.ACTIVE_EFFECT_MODES.MULTIPLY,
              value: "0.5",
              priority: 20
            }
          ],
          durationSeconds: 600,
          durationRounds: 100,
          extraFlags: {
            isSpiritGuardiansAffected: true,
            casterActorId: casterActor.id,
            slotLevel: flags.slotLevel || 3,
            damageType: flags.damageType || "radiant",
            damageTypeLabel: flags.damageTypeLabel || "Radiant",
            spellDc: flags.spellDc || 14
          }
        });

        if (triggerEntryDamage && this.isAuthoritativeClientFor(tActor)) {
          await this.triggerSpiritGuardiansSaveAndDamage(tok, tActor, triggerReason || "Entered Aura", casterActor, flags);
        }
      } else if (!insideEntry && alreadyAffected) {
        const displayName = tokens[0]?.name || tActor.name;
        // Creature left the 15-ft aura -> Remove "Spirit Guardians - Affected"
        await this.removeStatusEffect(tActor, "spirit-guardians-affected");
        ui.notifications.info(`[Spirit Guardians] ${displayName} left the aura and is no longer affected.`);
      }
    }
  }

  /**
   * Build the HTML content for an interactive Saving Throw card (`spirit-guardians`, `shadow-rebuke`, or `ancestral-marking`).
   */
  static buildInteractiveSaveCardHtml(cardState, cardMessageId = "") {
    if (!cardState) return "";

    if (
      cardState.cardType === "spirit-guardians" ||
      cardState.cardType === "shadow-rebuke" ||
      cardState.cardType === "resonant-moon"
    ) {
      const isShadowRebuke = cardState.cardType === "shadow-rebuke";
      const isResonantMoon = cardState.cardType === "resonant-moon";
      const {
        slotLevel = isShadowRebuke ? 1 : 3,
        damageType = isShadowRebuke ? "necrotic" : isResonantMoon ? "psychic" : "radiant",
        damageTypeLabel = isShadowRebuke ? "Necrotic" : isResonantMoon ? "Psychic" : "Radiant",
        spellDc = 14,
        triggerReason = isShadowRebuke ? "Damaged Kyrion" : isResonantMoon ? "Card of the Resonant Arcana" : "Entered Aura",
        rawDamage = 10
      } = cardState;
      const spellTitle = isShadowRebuke
        ? "Shadow Rebuke"
        : isResonantMoon
          ? "The Moon"
          : "Spirit Guardians";
      const headerLabel = isResonantMoon
        ? `Card of the Resonant Arcana (The Moon) — ${foundry.utils.escapeHTML(triggerReason)}`
        : `${spellTitle} (Lvl ${slotLevel}) — ${foundry.utils.escapeHTML(triggerReason)}`;
      const iconClass = isShadowRebuke ? "fa-fire-alt" : isResonantMoon ? "fa-moon" : "fa-dharmachakra";
      const saveLabel = isShadowRebuke ? "Dexterity Save" : "Wisdom Save";
      const diceFormula =
        cardState.diceFormula ||
        (isShadowRebuke ? `${Number(slotLevel || 1) + 1}d10` : isResonantMoon ? "3d6" : `${slotLevel}d8`);
      const t = cardState.targets?.sgTarget || {};
      const targetName = t.targetName || "Creature";
      const targetUuid = t.targetUuid || "";
      const targetActorId = t.targetActorId || "";
      const resolvedDoc = targetUuid && typeof fromUuidSync === "function" ? fromUuidSync(targetUuid) : null;
      const targetActor =
        resolvedDoc?.actor ||
        (resolvedDoc?.documentName === "Actor" ? resolvedDoc : null) ||
        (targetActorId ? game.actors?.get(targetActorId) : null);

      if (!t.rolled) {
        return `
          <div class="altarion-aitusa-ward-chat-tag altarion-arcane-armor-chat-card" data-interactive-card-id="${cardMessageId}">
            <div class="altarion-ward-header">
              <i class="fas ${iconClass}"></i>
              <span>${headerLabel}</span>
            </div>
            <div class="altarion-ward-body">
              <strong>${foundry.utils.escapeHTML(targetName)}</strong> (${foundry.utils.escapeHTML(triggerReason)}):<br>
              &bull; <strong>Base Damage Roll (${diceFormula} ${damageTypeLabel}):</strong> <strong>${rawDamage}</strong> <em>(${Math.max(1, Math.floor(rawDamage / 2))} on successful save)</em>${isResonantMoon ? `<br>&bull; <strong>On Failure:</strong> Full Psychic damage + <strong>Frightened</strong> until the end of ${foundry.utils.escapeHTML(cardState.casterName || "Parva")}'s next turn.` : ""}<br>
              &bull; <strong>${saveLabel} (DC ${spellDc}):</strong> <span class="coria-hl-gold">Awaiting roll...</span>
            </div>
            <div class="altarion-arcane-armor-btn-row">
              <button type="button" class="altarion-interactive-save-roll-btn coria-min-card-btn-primary"
                      data-card-msg-id="${cardMessageId}"
                      data-target-key="sgTarget">
                <i class="fas fa-dice-d20"></i> Roll ${saveLabel} (DC ${spellDc}) — ${foundry.utils.escapeHTML(targetName)}
              </button>
            </div>
          </div>
        `;
      }

      const saveSuccess = Boolean(t.saveSuccess);
      const saveTotal = Number(t.saveTotal ?? 10);
      const saveNat = Number(t.saveNat ?? 10);
      const appliedDamage = Number(t.appliedDamage ?? rawDamage);
      const modNote = t.modifiedBy ? ` <em class="coria-hl-info">[${foundry.utils.escapeHTML(t.modifiedBy)}]</em>` : "";
      const saveBadge = saveSuccess
        ? `<span class="coria-hl-success">Succeeded (${saveTotal} vs DC ${spellDc}) — Half Damage${isResonantMoon ? ", Not Frightened" : ""}</span>${modNote}`
        : `<span class="coria-hl-failure">Failed (${saveTotal} vs DC ${spellDc}) — Full Damage${isResonantMoon ? " + Frightened!" : ""}</span>${modNote}`;
      const moonCondLine = isResonantMoon
        ? saveSuccess
          ? `<br>&bull; <strong>Condition:</strong> <em>Not Frightened (saved).</em>`
          : `<br>&bull; <strong>Condition Applied:</strong> <strong class="coria-hl-failure">Frightened</strong> until the end of <strong>${foundry.utils.escapeHTML(cardState.casterName || "Parva")}'s next turn</strong>!`
        : "";

      const reactHtml =
        typeof globalThis.FlinnManager?.buildSavingThrowReactionButtonsHtml === "function"
          ? globalThis.FlinnManager.buildSavingThrowReactionButtonsHtml({
              rollerActor: targetActor,
              rollerName: targetName,
              origNat: saveNat,
              origTotal: saveTotal,
              saveDc: spellDc,
              cardMessageId,
              targetKey: "sgTarget",
              originMsgId: t.rollMessageId || "",
              isSpellCard: !isResonantMoon,
              spellCardName: spellTitle,
              spellCardSchool: isShadowRebuke ? "evo" : "con",
              spellCardSourceName: cardState.casterName || ""
            })
          : "";

      return `
        <div class="altarion-aitusa-ward-chat-tag altarion-arcane-armor-chat-card" data-interactive-card-id="${cardMessageId}">
          <div class="altarion-ward-header">
            <i class="fas ${iconClass}"></i>
            <span>${headerLabel}</span>
          </div>
          <div class="altarion-ward-body">
            <strong>${foundry.utils.escapeHTML(targetName)}</strong> (${foundry.utils.escapeHTML(triggerReason)}):<br>
            &bull; <strong>${saveLabel}:</strong> ${saveBadge}<br>
            &bull; <strong>Damage Roll (${diceFormula} ${damageTypeLabel}):</strong> Rolled <strong>${rawDamage}</strong> &rarr; Applied <strong>${appliedDamage} ${damageTypeLabel} damage</strong>!${moonCondLine}
          </div>
          <div class="altarion-arcane-armor-btn-row">
            <button type="button" class="altarion-arcane-armor-undo-btn"
                    data-attacker-uuid="${targetUuid}"
                    data-attacker-id="${targetActorId}"
                    data-damage="${appliedDamage}"
                    data-armor-label="${spellTitle}"
                    ${t.autoApplied ? "" : "disabled"}>
              <i class="fas fa-undo"></i> Undo (+${appliedDamage} HP)
            </button>
            <button type="button" class="altarion-arcane-armor-apply-btn"
                    data-attacker-uuid="${targetUuid}"
                    data-attacker-id="${targetActorId}"
                    data-damage="${appliedDamage}"
                    data-damage-type="${damageType}"
                    data-armor-label="${spellTitle}">
              <i class="fas fa-burst"></i> Re-apply ${appliedDamage} ${damageTypeLabel}
            </button>
          </div>
          ${reactHtml}
        </div>
      `;
    }

    if (cardState.cardType === "ancestral-marking" || cardState.cardType === "ancestral-marking-eot") {
      const isEot = cardState.cardType === "ancestral-marking-eot";
      const spellDc = Number(cardState.spellDc || 14);
      const headerTitle = isEot
        ? `Ancestral Marking — End of Turn Save (DC ${spellDc})`
        : `Ancestral Marking — Wisdom Saves (DC ${spellDc})`;
      const targetEntries = Object.entries(cardState.targets || {});

      const rowsHtml = targetEntries
        .map(([tKey, t]) => {
          const targetName = t.targetName || "Creature";
          const targetActor = t.targetActorId ? game.actors?.get(t.targetActorId) : null;
          const img = t.img || targetActor?.img || "icons/svg/mystery-man.svg";

          if (!t.rolled) {
            return `
              <div style="padding: 6px 8px; margin: 5px 0; border-radius: 6px; background: rgba(15, 23, 42, 0.65); border: 1px solid rgba(139, 92, 246, 0.35);">
                <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 5px;">
                  <div style="display: flex; align-items: center; gap: 7px;">
                    <img src="${img}" style="width: 24px; height: 24px; border-radius: 4px; object-fit: cover;" />
                    <strong>${foundry.utils.escapeHTML(targetName)}</strong>
                  </div>
                  <span style="font-size: 11px; color: #fde047;">Awaiting Save...</span>
                </div>
                <button type="button" class="altarion-interactive-save-roll-btn coria-min-card-btn-primary"
                        style="width: 100%;"
                        data-card-msg-id="${cardMessageId}"
                        data-target-key="${tKey}">
                  <i class="fas fa-dice-d20"></i> Roll Wisdom Save (DC ${spellDc}) — ${foundry.utils.escapeHTML(targetName)}
                </button>
              </div>
            `;
          }

          const saveSuccess = Boolean(t.saveSuccess);
          const saveTotal = Number(t.saveTotal ?? 10);
          const saveNat = Number(t.saveNat ?? 10);
          const modNote = t.modifiedBy ? ` <em class="coria-hl-info">[${foundry.utils.escapeHTML(t.modifiedBy)}]</em>` : "";
          const outcomeBadge = saveSuccess
            ? isEot
              ? `<span class="coria-hl-success">Succeeded (${saveTotal} vs DC ${spellDc}) — Marking Ended!</span>${modNote}`
              : `<span class="coria-hl-success">Succeeded (${saveTotal} vs DC ${spellDc}) — Not Marked</span>${modNote}`
            : isEot
              ? `<span class="coria-hl-failure">Failed (${saveTotal} vs DC ${spellDc}) — Remains Marked!</span>${modNote}`
              : `<span class="coria-hl-failure">Failed (${saveTotal} vs DC ${spellDc}) — Ancestral Marking Applied!</span>${modNote}`;

          const reactHtml =
            typeof globalThis.FlinnManager?.buildSavingThrowReactionButtonsHtml === "function"
              ? globalThis.FlinnManager.buildSavingThrowReactionButtonsHtml({
                  rollerActor: targetActor,
                  rollerName: targetName,
                  origNat: saveNat,
                  origTotal: saveTotal,
                  saveDc: spellDc,
                  cardMessageId,
                  targetKey: tKey,
                  originMsgId: t.rollMessageId || ""
                })
              : "";

          return `
            <div style="padding: 6px 8px; margin: 5px 0; border-radius: 6px; background: rgba(15, 23, 42, 0.65); border: 1px solid ${saveSuccess ? "rgba(34, 197, 94, 0.45)" : "rgba(239, 68, 68, 0.45)"};">
              <div style="display: flex; align-items: center; gap: 7px; margin-bottom: 4px;">
                <img src="${img}" style="width: 24px; height: 24px; border-radius: 4px; object-fit: cover;" />
                <strong>${foundry.utils.escapeHTML(targetName)}</strong>
              </div>
              <div style="font-size: 12px;">
                &bull; <strong>Wisdom Save:</strong> ${outcomeBadge}
              </div>
              ${reactHtml}
            </div>
          `;
        })
        .join("");

      return `
        <div class="altarion-aitusa-ward-chat-tag altarion-arcane-armor-chat-card" data-interactive-card-id="${cardMessageId}">
          <div class="altarion-ward-header">
            <i class="fas fa-dragon"></i>
            <span>${headerTitle}</span>
          </div>
          <div class="altarion-ward-body">
            ${
              isEot
                ? `At the end of its turn, a creature marked by <strong>Ancestral Marking</strong> repeats the <strong>DC ${spellDc} Wisdom saving throw</strong>, ending the effect on a success:`
                : `Selected creatures must make a <strong>DC ${spellDc} Wisdom saving throw</strong> or have <strong>disadvantage</strong> on attacks against creatures other than Altarion or Aitusa for 1 minute:`
            }
            ${rowsHtml}
          </div>
        </div>
      `;
    }

    return "";
  }

  static async triggerSpiritGuardiansSaveAndDamage(
    targetToken,
    targetActor,
    triggerReason = "Entered Aura",
    casterActorOpt = null,
    sgFlagsOpt = null
  ) {
    if (!targetActor) return;

    const affEff = targetActor.effects?.find(
      e =>
        !e.disabled &&
        (e.flags?.["altarion-aitusa"]?.isSpiritGuardiansAffected ||
          e.statuses?.has?.("spirit-guardians-affected") ||
          e.flags?.["altarion-aitusa"]?.statusId === "spirit-guardians-affected")
    );
    const sgFlags = sgFlagsOpt || affEff?.flags?.["altarion-aitusa"] || {};
    const casterActor =
      casterActorOpt || (sgFlags.casterActorId ? game.actors?.get(sgFlags.casterActorId) : null);

    const slotLevel = Math.max(3, Number(sgFlags.slotLevel || 3));
    const damageType = String(sgFlags.damageType || "radiant").toLowerCase();
    const damageTypeLabel = sgFlags.damageTypeLabel || (damageType === "necrotic" ? "Necrotic" : "Radiant");
    const spellDc =
      Number(sgFlags.spellDc) ||
      Number(casterActor?.system?.attributes?.spell?.dc) ||
      14;

    const targetName = targetToken?.name || targetActor.name;
    const targetUuid = targetToken?.document?.uuid || targetActor.uuid || "";

    // Short 2.5s dedupe guard so rapid cast/socket/movement triggers never post duplicate damage cards
    const sgDedupeKey = `${casterActor?.id || ""}:${targetUuid || targetActor.id}:${triggerReason}`;
    const nowTs = Date.now();
    const prevSgTs = this._sgRecentTriggerKeys.get(sgDedupeKey) || 0;
    if (nowTs - prevSgTs < 2500) return;
    this._sgRecentTriggerKeys.set(sgDedupeKey, nowTs);

    // Roll the base Spirit Guardians Damage (${slotLevel}d8) up front; the GM/player clicks the button to roll the Wisdom Save!
    const dmgRoll = await new Roll(`${slotLevel}d8`).evaluate();
    try {
      if (game.dice3d) await game.dice3d.showForRoll(dmgRoll, game.user, true);
    } catch (_e) {
      // ignore
    }
    const rawDamage = Math.max(1, Number(dmgRoll.total ?? slotLevel));

    const cardState = {
      cardType: "spirit-guardians",
      casterActorId: casterActor?.id || "",
      slotLevel,
      damageType,
      damageTypeLabel,
      spellDc,
      triggerReason,
      rawDamage,
      targets: {
        sgTarget: {
          targetKey: "sgTarget",
          targetActorId: targetActor.id,
          targetTokenId: targetToken?.id || "",
          targetUuid,
          targetName,
          rolled: false,
          saveTotal: null,
          saveNat: null,
          saveSuccess: false,
          appliedDamage: 0,
          autoApplied: false,
          rollMessageId: "",
          modifiedBy: ""
        }
      }
    };

    const msg = await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: casterActor || targetActor }),
      content: this.buildInteractiveSaveCardHtml(cardState, ""),
      flags: {
        "altarion-aitusa": {
          isSpiritGuardiansDamageCard: true,
          interactiveSaveCard: cardState
        }
      }
    });

    if (msg?.id) {
      await msg.update({
        content: this.buildInteractiveSaveCardHtml(cardState, msg.id)
      });
    }
  }

  /**
   * Ancestral Marking: Open target picker dialog for all creatures within range (`15/30/60 ft` based on Aitusa's size)
   * of Altarion OR Aitusa (up to Altarion's INT modifier), and post an interactive Wisdom Save chat card.
   */
  static async handleAncestralMarkingActivation(altarion, item, spellDc) {
    if (!altarion) return;
    const aitusa = this.getAitusaActor();
    const riderLvl = this.getRiderLevel(altarion);
    const dragonLvl = aitusa?.items.find(i => i.type === "class")?.system?.levels || riderLvl || 4;
    const sizeData = DragonScalingManager.getSizeData(dragonLvl);
    const markingRange = sizeData.sizeLabel === "Huge" ? 60 : sizeData.sizeLabel === "Large" ? 30 : 15;
    const maxTargets = Math.max(1, Number(altarion.system?.abilities?.int?.mod ?? 3));

    const altarionTok = this.getActorCanvasToken(altarion);
    const aitusaTok = aitusa ? this.getActorCanvasToken(aitusa) : null;
    const preTargetedTokenIds = new Set(Array.from(game.user?.targets || []).map(t => t.id));

    const candidates = [];
    if (canvas?.ready && canvas?.tokens?.placeables?.length) {
      for (const tok of canvas.tokens.placeables) {
        if (!tok?.actor || tok.document?.hidden) continue;
        if (this.isAltarion(tok.actor) || this.isAitusa(tok.actor)) continue;

        const distAlt = altarionTok ? this.getTokenDistanceFt(altarionTok, tok) : null;
        const distAit = aitusaTok ? this.getTokenDistanceFt(aitusaTok, tok) : null;
        const validAlt = distAlt !== null && distAlt <= markingRange;
        const validAit = distAit !== null && distAit <= markingRange;
        if (!validAlt && !validAit) continue;

        const minDist =
          distAlt !== null && distAit !== null
            ? Math.min(distAlt, distAit)
            : distAlt !== null
              ? distAlt
              : distAit ?? 0;
        const originLabel =
          distAlt !== null && distAit !== null
            ? distAlt <= distAit
              ? `${distAlt} ft (${altarion.name})`
              : `${distAit} ft (${aitusa.name})`
            : distAlt !== null
              ? `${distAlt} ft (${altarion.name})`
              : `${distAit} ft (${aitusa?.name || "Aitusa"})`;

        candidates.push({
          tokenId: tok.id,
          actor: tok.actor,
          uuid: tok.document?.uuid || tok.actor.uuid,
          name: tok.name || tok.actor.name,
          img: tok.document?.texture?.src || tok.actor.img || "icons/svg/mystery-man.svg",
          minDist,
          originLabel,
          isHostile: Number(tok.document?.disposition ?? -1) <= 0 && !tok.actor.hasPlayerOwner
        });
      }
    }

    if (candidates.length === 0) {
      ui.notifications.warn(
        `[Ancestral Marking] No creatures found within ${markingRange} ft of ${altarion.name} or ${aitusa?.name || "Aitusa"}!`
      );
      return;
    }

    candidates.sort((a, b) => a.minDist - b.minDist);
    const defaultSelectedIds = [];
    for (const c of candidates) {
      if (preTargetedTokenIds.has(c.tokenId) && defaultSelectedIds.length < maxTargets) {
        defaultSelectedIds.push(c.tokenId);
      }
    }
    if (defaultSelectedIds.length === 0) {
      for (const c of candidates) {
        if (c.isHostile && defaultSelectedIds.length < maxTargets) {
          defaultSelectedIds.push(c.tokenId);
        }
      }
    }

    const rowsHtml = candidates
      .map(c => {
        const checked = defaultSelectedIds.includes(c.tokenId) ? "checked" : "";
        return `
          <label class="coria-creature-pick-row" data-token-id="${c.tokenId}" style="display:flex;align-items:center;gap:10px;padding:6px 10px;border-radius:6px;border:1px solid rgba(167,139,250,0.4);background:rgba(15,23,42,0.78);cursor:pointer;margin-bottom:5px;">
            <input type="checkbox" name="ancestralMarkingTarget" value="${c.tokenId}" ${checked} />
            <img src="${c.img}" style="width:28px;height:28px;border-radius:4px;object-fit:cover;border:1px solid rgba(255,255,255,0.2);" />
            <span style="flex:1;font-weight:700;color:#f8fafc;">${foundry.utils.escapeHTML(c.name)}</span>
            <span style="font-size:11px;color:#c4b5fd;">${foundry.utils.escapeHTML(c.originLabel)}</span>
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
          title: `Ancestral Marking — Select up to ${maxTargets} Targets (within ${markingRange} ft)`,
          content: `
            <div style="padding: 6px 2px;">
              <p style="margin: 0 0 6px; font-size: 12px;">
                Choose up to <strong>${maxTargets} creatures</strong> (INT modifier) within <strong>${markingRange} feet</strong> of <strong>${altarion.name}</strong> or <strong>${aitusa?.name || "Aitusa"}</strong> to make a <strong>DC ${spellDc} Wisdom saving throw</strong> (hover to highlight on canvas):
              </p>
              <div style="margin-bottom: 6px; font-size: 11.5px; color: #c4b5fd; font-weight: 700;">
                Selected: <span class="coria-marking-count">${defaultSelectedIds.length}</span> / ${maxTargets}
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
            const countEl = root.querySelector(".coria-marking-count");
            const checkboxes = Array.from(root.querySelectorAll('input[name="ancestralMarkingTarget"]'));
            for (const cb of checkboxes) {
              cb.addEventListener("change", () => {
                const checkedBoxes = checkboxes.filter(el => el.checked);
                if (checkedBoxes.length > maxTargets) {
                  cb.checked = false;
                  ui.notifications.warn(`[Ancestral Marking] You can select at most ${maxTargets} creatures (INT modifier).`);
                  return;
                }
                if (countEl) countEl.textContent = String(checkedBoxes.length);
              });
            }
          },
          buttons: {
            confirm: {
              icon: '<i class="fas fa-dragon"></i>',
              label: `Post Wisdom Save Card (DC ${spellDc})`,
              callback: html => {
                const root = html instanceof HTMLElement ? html : html?.[0];
                const checked = Array.from(root?.querySelectorAll('input[name="ancestralMarkingTarget"]:checked') || [])
                  .map(el => el.value)
                  .slice(0, maxTargets);
                finish(checked);
              }
            }
          },
          default: "confirm",
          close: () => finish([])
        },
        { width: 460 }
      ).render(true);
    });

    if (!selectedTokenIds || selectedTokenIds.length === 0) return;

    const targetsMap = {};
    for (const tokId of selectedTokenIds) {
      const c = candidates.find(cand => cand.tokenId === tokId);
      if (!c) continue;
      const tKey = `tok_${c.tokenId}`;
      targetsMap[tKey] = {
        targetKey: tKey,
        targetActorId: c.actor.id,
        targetTokenId: c.tokenId,
        targetUuid: c.uuid,
        targetName: c.name,
        img: c.img,
        rolled: false,
        saveTotal: null,
        saveNat: null,
        saveSuccess: false,
        rollMessageId: "",
        modifiedBy: ""
      };
    }

    const cardState = {
      cardType: "ancestral-marking",
      casterActorId: altarion.id,
      spellDc,
      icon: item?.img || "modules/altarion-aitusa/dr_icons/ancestral-marking.jpg",
      targets: targetsMap
    };

    const msg = await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: altarion }),
      content: this.buildInteractiveSaveCardHtml(cardState, ""),
      flags: {
        "altarion-aitusa": {
          isAncestralMarkingCard: true,
          interactiveSaveCard: cardState
        }
      }
    });

    if (msg?.id) {
      await msg.update({
        content: this.buildInteractiveSaveCardHtml(cardState, msg.id)
      });
    }
  }

  /**
   * At the end of a creature's turn in combat, if it is affected by `ancestral-marking`,
   * post an interactive card prompting it to repeat the Wisdom Save to end the effect.
   */
  static async postAncestralMarkingEndOfTurnSaveCard(targetToken, targetActor) {
    if (!targetActor) return;
    const altarion = this.getAltarionActor();
    const markEff = targetActor.effects?.find(
      e =>
        !e.disabled &&
        (e.statuses?.has?.("ancestral-marking") || e.flags?.["altarion-aitusa"]?.statusId === "ancestral-marking")
    );
    const spellDc =
      Number(markEff?.flags?.["altarion-aitusa"]?.saveDc) ||
      Number(altarion?.system?.attributes?.spell?.dc) ||
      8 + Number(altarion?.system?.abilities?.int?.mod ?? 3) + Number(altarion?.system?.attributes?.prof ?? 2);

    const targetName = targetToken?.name || targetActor.name;
    const tKey = `eot_${targetToken?.id || targetActor.id}`;
    const cardState = {
      cardType: "ancestral-marking-eot",
      casterActorId: altarion?.id || "",
      spellDc,
      icon: markEff?.img || "modules/altarion-aitusa/dr_icons/ancestral-marking.jpg",
      targets: {
        [tKey]: {
          targetKey: tKey,
          targetActorId: targetActor.id,
          targetTokenId: targetToken?.id || "",
          targetUuid: targetToken?.document?.uuid || targetActor.uuid || "",
          targetName,
          img: targetToken?.document?.texture?.src || targetActor.img || "icons/svg/mystery-man.svg",
          rolled: false,
          saveTotal: null,
          saveNat: null,
          saveSuccess: false,
          rollMessageId: "",
          modifiedBy: ""
        }
      }
    };

    const msg = await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: altarion || targetActor }),
      content: this.buildInteractiveSaveCardHtml(cardState, ""),
      flags: {
        "altarion-aitusa": {
          isAncestralMarkingCard: true,
          interactiveSaveCard: cardState
        }
      }
    });

    if (msg?.id) {
      await msg.update({
        content: this.buildInteractiveSaveCardHtml(cardState, msg.id)
      });
    }
  }

  /**
   * Post an interactive Spirit-Guardians-style Dexterity Save card for Kyrion's "Shadow Rebuke" reaction spell.
   */
  static async postShadowRebukeInteractiveSaveCard({
    kyrion,
    attackerActor,
    attackerUuid = "",
    attackerName = "Attacker",
    slotLevel = 1
  } = {}) {
    if (!kyrion) return;
    const effSlot = Math.max(1, Number(slotLevel || 1));
    const diceCount = effSlot + 1;
    const diceFormula = `${diceCount}d10`;
    const spellDc =
      Number(kyrion.system?.attributes?.spell?.dc) ||
      8 + Number(kyrion.system?.abilities?.cha?.mod ?? 3) + Number(kyrion.system?.attributes?.prof ?? 2);

    const dmgRoll = await new Roll(diceFormula).evaluate();
    try {
      if (game.dice3d) await game.dice3d.showForRoll(dmgRoll, game.user, true);
    } catch (_e) {
      // ignore
    }
    const rawDamage = Math.max(1, Number(dmgRoll.total || diceCount));

    const cardState = {
      cardType: "shadow-rebuke",
      saveAbility: "dex",
      casterActorId: kyrion.id,
      slotLevel: effSlot,
      diceFormula,
      damageType: "necrotic",
      damageTypeLabel: "Necrotic",
      spellDc,
      triggerReason: `Abyssal Retaliation vs ${attackerName}`,
      rawDamage,
      targets: {
        sgTarget: {
          targetKey: "sgTarget",
          targetActorId: attackerActor?.id || "",
          targetUuid: attackerUuid || attackerActor?.uuid || "",
          targetName: attackerName || attackerActor?.name || "Attacker",
          rolled: false,
          saveTotal: null,
          saveNat: null,
          saveSuccess: false,
          appliedDamage: 0,
          autoApplied: false,
          rollMessageId: "",
          modifiedBy: ""
        }
      }
    };

    const msg = await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: kyrion }),
      content: this.buildInteractiveSaveCardHtml(cardState, ""),
      flags: {
        "altarion-aitusa": {
          isSpiritGuardiansDamageCard: true,
          isShadowRebukeDamageCard: true,
          interactiveSaveCard: cardState
        }
      }
    });

    if (msg?.id) {
      await msg.update({
        content: this.buildInteractiveSaveCardHtml(cardState, msg.id)
      });
    }
    return msg;
  }

  /**
   * Post an interactive Wisdom Save card for Parva's "Card of the Resonant Arcana (The Moon)".
   * Failure: 3d6 Psychic damage + Frightened until the end of Parva's next turn.
   * Success: Half Psychic damage, not Frightened.
   */
  static async postResonantMoonInteractiveSaveCard({
    parva,
    targetActor,
    targetUuid = "",
    targetName = "Target"
  } = {}) {
    if (!parva) return;
    const diceFormula = "3d6";
    const spellDc =
      Number(parva.system?.attributes?.spell?.dc) ||
      8 + Number(parva.system?.abilities?.cha?.mod ?? 4) + Number(parva.system?.attributes?.prof ?? 2);

    const dmgRoll = await new Roll(diceFormula).evaluate();
    try {
      if (game.dice3d) await game.dice3d.showForRoll(dmgRoll, game.user, true);
    } catch (_e) {}
    const rawDamage = Math.max(1, Number(dmgRoll.total || 3));

    const cardState = {
      cardType: "resonant-moon",
      saveAbility: "wis",
      casterActorId: parva.id,
      casterName: parva.name || "Parva",
      diceFormula,
      damageType: "psychic",
      damageTypeLabel: "Psychic",
      spellDc,
      triggerReason: `Lunar Dread vs ${targetName}`,
      rawDamage,
      targets: {
        sgTarget: {
          targetKey: "sgTarget",
          targetActorId: targetActor?.id || "",
          targetUuid: targetUuid || targetActor?.uuid || "",
          targetName: targetName || targetActor?.name || "Target",
          rolled: false,
          saveTotal: null,
          saveNat: null,
          saveSuccess: false,
          appliedDamage: 0,
          autoApplied: false,
          rollMessageId: "",
          modifiedBy: ""
        }
      }
    };

    const msg = await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: parva }),
      content: this.buildInteractiveSaveCardHtml(cardState, ""),
      flags: {
        "altarion-aitusa": {
          isSpiritGuardiansDamageCard: true,
          isResonantMoonCard: true,
          isResonantArcanaCard: true,
          chatChannel: "combat",
          interactiveSaveCard: cardState
        }
      }
    });

    if (msg?.id) {
      await msg.update({
        content: this.buildInteractiveSaveCardHtml(cardState, msg.id)
      });
    }
    return msg;
  }

  /**
   * Execute a Saving Throw (Wisdom for Spirit Guardians / Ancestral Marking, Dexterity for Shadow Rebuke)
   * via Foundry's standard saving throw dialog when the GM or player clicks the "Roll Save (DC X)" button.
   */
  static async rollInteractiveCardWisdomSave(cardMessage, targetKey) {
    if (!cardMessage || !targetKey) return;
    const cardState = foundry.utils.deepClone(cardMessage.flags?.["altarion-aitusa"]?.interactiveSaveCard);
    if (!cardState || !cardState.targets?.[targetKey]) return;

    const t = cardState.targets[targetKey];
    const targetActor = await this.resolveActorFromUuidOrId(t.targetUuid, t.targetActorId);
    if (!targetActor || !targetActor.isOwner) {
      ui.notifications.warn("Apenas o Mestre ou o jogador responsável por esta criatura pode rolar sua salvaguarda.");
      return;
    }

    const spellDc = Number(cardState.spellDc || 14);
    const saveAbility = String(
      cardState.saveAbility || (cardState.cardType === "shadow-rebuke" ? "dex" : "wis")
    ).toLowerCase();
    let rollResult = null;
    let createdRollMsg = null;

    const hookId = Hooks.on("createChatMessage", (msg) => {
      const spkActor = msg?.speaker?.actor;
      if (spkActor === targetActor.id && msg?.rolls?.length) {
        createdRollMsg = msg;
      }
    });

    this._rollingInteractiveCardSaveForActor = targetActor.id;
    try {
      if (typeof targetActor.rollSavingThrow === "function") {
        const res = await targetActor.rollSavingThrow(
          { ability: saveAbility, target: spellDc },
          { configure: true },
          {
            data: {
              flags: {
                "altarion-aitusa": {
                  linkedSaveCard: {
                    cardMessageId: cardMessage.id,
                    targetKey,
                    cardType: cardState.cardType,
                    saveDc: spellDc
                  }
                }
              }
            }
          }
        );
        rollResult = Array.isArray(res) ? res[0] : res?.rolls?.[0] || res;
      }
    } catch (_e) {
      // Cancelled or fallback
    } finally {
      this._rollingInteractiveCardSaveForActor = null;
      Hooks.off("createChatMessage", hookId);
    }

    if ((!rollResult || typeof rollResult.total !== "number") && createdRollMsg?.rolls?.length) {
      rollResult = createdRollMsg.rolls[0];
    }
    if (!rollResult || typeof rollResult.total !== "number") return;

    if (createdRollMsg && !createdRollMsg.flags?.["altarion-aitusa"]?.linkedSaveCard) {
      await this.safeUpdateChatMessage(createdRollMsg, {
        "flags.altarion-aitusa.linkedSaveCard": {
          cardMessageId: cardMessage.id,
          targetKey,
          cardType: cardState.cardType,
          saveDc: spellDc
        }
      });
    }

    const d20Term =
      rollResult.terms?.find(term => term?.faces === 20) ||
      rollResult.dice?.find(d => d?.faces === 20) ||
      null;
    const saveNat = Number(
      d20Term?.results?.find(r => r.active)?.result ??
        d20Term?.results?.[0]?.result ??
        d20Term?.total ??
        10
    );
    const saveTotal = Number(rollResult.total ?? 10);
    const saveSuccess = saveTotal >= spellDc;

    t.rolled = true;
    t.saveNat = saveNat;
    t.saveTotal = saveTotal;
    t.saveSuccess = saveSuccess;
    t.rollMessageId = createdRollMsg?.id || "";
    t.modifiedBy = "";

    let customDamageUpdate = null;
    if (
      cardState.cardType === "spirit-guardians" ||
      cardState.cardType === "shadow-rebuke" ||
      cardState.cardType === "resonant-moon"
    ) {
      const isShadowRebuke = cardState.cardType === "shadow-rebuke";
      const isResonantMoon = cardState.cardType === "resonant-moon";
      const spellLabel = isShadowRebuke ? "Shadow Rebuke" : isResonantMoon ? "The Moon" : "Spirit Guardians";
      const dmgType = cardState.damageType || (isShadowRebuke ? "necrotic" : isResonantMoon ? "psychic" : "radiant");
      const dmgTypeLabel =
        cardState.damageTypeLabel ||
        (dmgType === "necrotic"
          ? "Necrotic"
          : dmgType === "psychic"
            ? "Psychic"
            : dmgType === "radiant"
              ? "Radiant"
              : "Force");
      const rawDamage = Math.max(1, Number(cardState.rawDamage || 1));
      const appliedDamage = saveSuccess ? Math.max(1, Math.floor(rawDamage / 2)) : rawDamage;
      t.appliedDamage = appliedDamage;

      const preHp = Number(targetActor.system?.attributes?.hp?.value ?? 0);
      const preTemp = Number(targetActor.system?.attributes?.hp?.temp ?? 0);

      const res = await this.applyRetaliationDamageToTarget({
        attackerUuid: t.targetUuid,
        attackerActorId: targetActor.id,
        damage: appliedDamage,
        damageType: dmgType,
        armorLabel: spellLabel
      });
      t.autoApplied = Boolean(res.applied);
      t.damageLayers = res.damageLayers || null;

      // The Moon (Parva): Apply Frightened until end of Parva's next turn on failed Wisdom Save!
      if (isResonantMoon && !saveSuccess && targetActor?.isOwner) {
        const casterName = cardState.casterName || "Parva";
        await this.applyOrUpdateStatusEffect(targetActor, {
          statusId: "resonant-moon-frightened",
          extraStatuses: ["frightened"],
          name: `Frightened (The Moon — ${casterName})`,
          img: "icons/sundries/gaming/rune-card.webp",
          description: `<p><strong>Card of the Resonant Arcana (The Moon):</strong> Failed Wisdom Saving Throw (DC ${spellDc}). <strong>Frightened</strong> of <strong>${foundry.utils.escapeHTML(casterName)}</strong> until the end of ${foundry.utils.escapeHTML(casterName)}'s next turn.</p>`,
          changes: [],
          durationRounds: 1,
          durationTurns: 1,
          expiresAtEndOfTurnOf: cardState.casterActorId || null,
          extraFlags: {
            isResonantMoonFrightened: true,
            casterActorId: cardState.casterActorId || ""
          }
        });
      }

      const casterActor = cardState.casterActorId ? game.actors?.get(cardState.casterActorId) : null;
      customDamageUpdate = {
        cardKind: isShadowRebuke ? "shadow-rebuke" : isResonantMoon ? "resonant-moon" : "spirit-guardians",
        sourceName: spellLabel,
        attackerActorId: casterActor?.id || cardState.casterActorId || "",
        attackerUuid: casterActor?.uuid || "",
        attackerName: casterActor?.name || spellLabel,
        targetActorId: targetActor.id,
        targetUuid: targetActor.uuid || t.targetUuid || "",
        targetName: t.targetName || targetActor.name,
        damageType: dmgType,
        damageTypeLabel: dmgTypeLabel,
        origDamage: appliedDamage,
        currentDamage: appliedDamage,
        autoApplied: Boolean(res.applied),
        preHp,
        preTemp,
        damageLayers: res.damageLayers || null
      };
    } else if (cardState.cardType === "ancestral-marking") {
      if (!saveSuccess) {
        await this.applyOrUpdateStatusEffect(targetActor, {
          statusId: "ancestral-marking",
          name: "Ancestral Marking: Disadvantage vs Others",
          img: cardState.icon || "modules/altarion-aitusa/dr_icons/ancestral-marking.jpg",
          description: `<p>Failed Wisdom Save against <strong>Ancestral Marking (DC ${spellDc})</strong>: For 1 minute, this creature has <strong>disadvantage</strong> on all attack rolls made against any creature other than Altarion or Aitusa. Repeats the Wisdom Save at the end of each of its turns, ending the effect on a success.</p>`,
          durationSeconds: 60,
          durationRounds: 10,
          extraFlags: {
            casterActorId: cardState.casterActorId,
            saveDc: spellDc
          }
        });
      }
    } else if (cardState.cardType === "ancestral-marking-eot") {
      if (saveSuccess) {
        await this.removeStatusEffect(targetActor, "ancestral-marking");
        ui.notifications.info(`[Ancestral Marking] ${t.targetName} succeeded on the Wisdom Save and is no longer marked!`);
      }
    }

    await this.safeUpdateChatMessage(cardMessage, {
      content: this.buildInteractiveSaveCardHtml(cardState, cardMessage.id),
      "flags.altarion-aitusa.interactiveSaveCard": cardState,
      ...(customDamageUpdate ? { "flags.altarion-aitusa.coriaCustomDamage": customDamageUpdate } : {})
    });
  }

  /**
   * Post a minimalist Arcane-Armor / Spirit-Guardians-style chat card for class features and spells.
   */
  static async sendMinimalistFeatureCard(
    actor,
    { icon = "fa-sparkles", title = "", bodyHtml = "", buttonsHtml = "", flags = {} } = {}
  ) {
    const content = `
      <div class="altarion-aitusa-ward-chat-tag altarion-arcane-armor-chat-card">
        <div class="altarion-ward-header">
          <i class="fas ${icon}"></i>
          <span>${title}</span>
        </div>
        <div class="altarion-ward-body">
          ${bodyHtml}
        </div>
        ${buttonsHtml ? `<div class="altarion-arcane-armor-btn-row" style="flex-wrap:wrap;">${buttonsHtml}</div>` : ""}
      </div>
    `;
    return ChatMessage.create({
      speaker: actor ? ChatMessage.getSpeaker({ actor }) : ChatMessage.getSpeaker(),
      content,
      flags: {
        "altarion-aitusa": {
          ...flags
        }
      }
    });
  }

  /**
   * Called automatically when `Paths of Destiny`, `Portent`, `Halfling Lucky`, `Lucky Feat`, `Silvery Barbs`, or `Legendary Resistance`
   * modifies a Saving Throw's total. Updates the corresponding `Spirit Guardians`, `Shadow Rebuke`, or `Ancestral Marking`
   * card in place and automatically adjusts the applied damage or status effect!
   */
  static async onSavingThrowTotalModified({
    rollMessageId = "",
    cardMessageId = "",
    targetKey = "",
    rollerActorId = "",
    newTotal,
    newNat,
    forceSuccess = false,
    sourceLabel = "Reaction"
  } = {}) {
    if (!Number.isFinite(Number(newTotal)) && !forceSuccess) return;

    let cardMessage = cardMessageId ? game.messages?.get(cardMessageId) : null;
    let resolvedTargetKey = targetKey;

    // Fallback: Locate the recent interactive save card matching `rollMessageId` or `rollerActorId`
    if (!cardMessage) {
      const allMsgs = game.messages?.contents || Array.from(game.messages || []);
      const recentMsgs = allMsgs.slice(-30).reverse();
      for (const m of recentMsgs) {
        const st = m.flags?.["altarion-aitusa"]?.interactiveSaveCard;
        if (!st?.targets) continue;
        for (const [k, tEntry] of Object.entries(st.targets)) {
          if (
            (rollMessageId && tEntry.rollMessageId === rollMessageId) ||
            (!rollMessageId && rollerActorId && tEntry.targetActorId === rollerActorId && tEntry.rolled)
          ) {
            cardMessage = m;
            resolvedTargetKey = k;
            break;
          }
        }
        if (cardMessage) break;
      }
    }

    if (!cardMessage || !resolvedTargetKey) return;
    const cardState = foundry.utils.deepClone(cardMessage.flags?.["altarion-aitusa"]?.interactiveSaveCard);
    if (!cardState?.targets?.[resolvedTargetKey]) return;

    const t = cardState.targets[resolvedTargetKey];
    const targetActor = await this.resolveActorFromUuidOrId(t.targetUuid, t.targetActorId);
    const spellDc = Number(cardState.spellDc || 14);
    const updatedTotal = Number.isFinite(Number(newTotal)) ? Number(newTotal) : Number(t.saveTotal ?? 10);
    const updatedNat = Number.isFinite(Number(newNat)) ? Number(newNat) : t.saveNat;
    const newSuccess = Boolean(forceSuccess) || updatedTotal >= spellDc;

    const prevAppliedDamage = Number(t.appliedDamage || 0);
    const prevAutoApplied = Boolean(t.autoApplied);

    t.rolled = true;
    t.saveTotal = updatedTotal;
    t.saveNat = updatedNat;
    t.saveSuccess = newSuccess;
    t.modifiedBy = forceSuccess ? `${sourceLabel} — Auto Success` : `${sourceLabel} → ${updatedTotal}`;

    let customDamageUpdate = null;
    if (
      cardState.cardType === "spirit-guardians" ||
      cardState.cardType === "shadow-rebuke" ||
      cardState.cardType === "resonant-moon"
    ) {
      const isShadowRebuke = cardState.cardType === "shadow-rebuke";
      const isResonantMoon = cardState.cardType === "resonant-moon";
      const spellLabel = isShadowRebuke ? "Shadow Rebuke" : isResonantMoon ? "The Moon" : "Spirit Guardians";
      const dmgType = cardState.damageType || (isShadowRebuke ? "necrotic" : isResonantMoon ? "psychic" : "radiant");
      const dmgTypeLabel =
        cardState.damageTypeLabel ||
        (dmgType === "necrotic"
          ? "Necrotic"
          : dmgType === "psychic"
            ? "Psychic"
            : dmgType === "radiant"
              ? "Radiant"
              : "Force");
      const rawDamage = Math.max(1, Number(cardState.rawDamage || 1));
      const newAppliedDamage = newSuccess ? Math.max(1, Math.floor(rawDamage / 2)) : rawDamage;
      t.appliedDamage = newAppliedDamage;

      let preHp = Number(targetActor?.system?.attributes?.hp?.value ?? 0);
      let preTemp = Number(targetActor?.system?.attributes?.hp?.temp ?? 0);
      let newDamageLayers = t.damageLayers || null;
      if (targetActor?.isOwner && prevAutoApplied && newAppliedDamage !== prevAppliedDamage) {
        await this.undoRetaliationDamageOnTarget({
          attackerUuid: t.targetUuid,
          attackerActorId: targetActor.id,
          damage: prevAppliedDamage,
          armorLabel: spellLabel,
          damageMessage: cardMessage,
          damageLayers: t.damageLayers || null
        });
        preHp = Number(targetActor.system?.attributes?.hp?.value ?? 0);
        preTemp = Number(targetActor.system?.attributes?.hp?.temp ?? 0);
        const res = await this.applyRetaliationDamageToTarget({
          attackerUuid: t.targetUuid,
          attackerActorId: targetActor.id,
          damage: newAppliedDamage,
          damageType: dmgType,
          armorLabel: spellLabel
        });
        t.autoApplied = Boolean(res.applied);
        t.damageLayers = res.damageLayers || null;
        newDamageLayers = res.damageLayers || null;
      }

      // Sync The Moon's Frightened condition when a reroll/intervention flips the Wisdom Save outcome!
      if (isResonantMoon && targetActor) {
        if (!newSuccess) {
          const casterName = cardState.casterName || "Parva";
          await this.applyOrUpdateStatusEffect(targetActor, {
            statusId: "resonant-moon-frightened",
            extraStatuses: ["frightened"],
            name: `Frightened (The Moon — ${casterName})`,
            img: "icons/sundries/gaming/rune-card.webp",
            description: `<p><strong>Card of the Resonant Arcana (The Moon):</strong> Failed Wisdom Saving Throw (DC ${spellDc}). <strong>Frightened</strong> of <strong>${foundry.utils.escapeHTML(casterName)}</strong> until the end of ${foundry.utils.escapeHTML(casterName)}'s next turn.</p>`,
            changes: [],
            durationRounds: 1,
            durationTurns: 1,
            expiresAtEndOfTurnOf: cardState.casterActorId || null,
            extraFlags: {
              isResonantMoonFrightened: true,
              casterActorId: cardState.casterActorId || ""
            }
          }, { allowGmRelay: true });
        } else {
          await this.removeStatusEffect(targetActor, "resonant-moon-frightened", { allowGmRelay: true });
        }
      }

      const casterActor = cardState.casterActorId ? game.actors?.get(cardState.casterActorId) : null;
      customDamageUpdate = {
        cardKind: isShadowRebuke ? "shadow-rebuke" : isResonantMoon ? "resonant-moon" : "spirit-guardians",
        sourceName: spellLabel,
        attackerActorId: casterActor?.id || cardState.casterActorId || "",
        attackerUuid: casterActor?.uuid || "",
        attackerName: casterActor?.name || spellLabel,
        targetActorId: targetActor?.id || t.targetActorId || "",
        targetUuid: targetActor?.uuid || t.targetUuid || "",
        targetName: t.targetName || targetActor?.name || "",
        damageType: dmgType,
        damageTypeLabel: dmgTypeLabel,
        origDamage: newAppliedDamage,
        currentDamage: newAppliedDamage,
        autoApplied: Boolean(t.autoApplied),
        preHp,
        preTemp,
        damageLayers: newDamageLayers
      };
    } else if (cardState.cardType === "ancestral-marking" || cardState.cardType === "ancestral-marking-eot") {
      if (targetActor) {
        if (!newSuccess) {
          await this.applyOrUpdateStatusEffect(targetActor, {
            statusId: "ancestral-marking",
            name: "Ancestral Marking: Disadvantage vs Others",
            img: cardState.icon || "modules/altarion-aitusa/dr_icons/ancestral-marking.jpg",
            description: `<p>Failed Wisdom Save against <strong>Ancestral Marking (DC ${spellDc})</strong>: For 1 minute, this creature has <strong>disadvantage</strong> on all attack rolls made against any creature other than Altarion or Aitusa. Repeats the Wisdom Save at the end of each of its turns, ending the effect on a success.</p>`,
            durationSeconds: 60,
            durationRounds: 10,
            extraFlags: {
              casterActorId: cardState.casterActorId,
              saveDc: spellDc
            }
          }, { allowGmRelay: true });
        } else {
          await this.removeStatusEffect(targetActor, "ancestral-marking", { allowGmRelay: true });
        }
      }
    }

    await this.safeUpdateChatMessage(cardMessage, {
      content: this.buildInteractiveSaveCardHtml(cardState, cardMessage.id),
      "flags.altarion-aitusa.interactiveSaveCard": cardState,
      ...(customDamageUpdate ? { "flags.altarion-aitusa.coriaCustomDamage": customDamageUpdate } : {})
    });
  }

  /* -------------------------------------------- */
  /*  Chat Message Rendering & Attack Hit Hooks   */
  /* -------------------------------------------- */

  static async triggerAncestralShieldingOnHit({ defender, attackerName, total, defenderAc, isCrit }) {
    if (!defender || !this.hasStatus(defender, "ancestral-shielding")) return null;

    const shEff = defender.effects?.find(
      e =>
        !e.disabled &&
        (e.flags?.["altarion-aitusa"]?.isAncestralShieldingEffect ||
          e.statuses?.has?.("ancestral-shielding") ||
          e.flags?.["altarion-aitusa"]?.statusId === "ancestral-shielding")
    );
    const shFlags = shEff?.flags?.["altarion-aitusa"] || {};
    const altarion =
      (shFlags.casterActorId && game.actors?.get(shFlags.casterActorId)) || this.getAltarionActor();
    const riderLevel = Number(shFlags.riderLevel || this.getRiderLevel(altarion) || 4);
    const intMod = Number(shFlags.intMod ?? altarion?.system?.abilities?.int?.mod ?? 3);
    const halfIntUp = Math.max(1, Math.ceil(intMod / 2));
    const shieldDice =
      riderLevel >= 18
        ? "6d6"
        : riderLevel >= 14
          ? "5d6"
          : riderLevel >= 10
            ? "4d6"
            : riderLevel >= 6
              ? "3d6"
              : "2d6";
    const formula = `${shieldDice} + ${halfIntUp}`;

    const tempRoll = await new Roll(formula).evaluate();
    try {
      if (game.dice3d) await game.dice3d.showForRoll(tempRoll, game.user, true);
    } catch (_e) {
      // ignore
    }
    const rolledTempHp = Math.max(1, Number(tempRoll.total ?? halfIntUp));
    const prevTempHp = Number(defender.system?.attributes?.hp?.temp ?? 0);

    // 1. Apply the rolled Temporary HP to the protected creature
    await this.relayApplyTempHp(defender, rolledTempHp);

    // 2. Remove the Ancestral Shielding status effect now that an attack hit
    await this.removeStatusEffect(defender, "ancestral-shielding", { allowGmRelay: true });

    // 3. Post chat card with Undo / Re-apply buttons (which also re-apply / remove the Ancestral Shielding status effect)
    const shieldCardContent = `
      <div class="altarion-aitusa-ward-chat-tag altarion-arcane-armor-chat-card">
        <div class="altarion-ward-header">
          <i class="fas fa-shield-alt"></i>
          <span>Ancestral Shielding Triggered — +${rolledTempHp} Temp HP!</span>
        </div>
        <div class="altarion-ward-body">
          <strong>${foundry.utils.escapeHTML(attackerName)}</strong> hit <strong>${foundry.utils.escapeHTML(defender.name)}</strong> (${
            isCrit ? "Critical Hit!" : `Attack ${total}`
          }) while <strong>Ancestral Shielding</strong> was active.<br>
          &bull; <strong>Temp HP Roll (${formula}):</strong> Rolled <strong>${rolledTempHp}</strong> &rarr; Applied <strong>${rolledTempHp} Temporary HP</strong> to <strong>${foundry.utils.escapeHTML(defender.name)}</strong>!<br>
          &bull; <strong>Ancestral Shielding (+${halfIntUp} AC)</strong> has ended on <strong>${foundry.utils.escapeHTML(defender.name)}</strong>.
        </div>
        <div class="altarion-arcane-armor-btn-row">
          <button type="button" class="altarion-shielding-undo-btn"
                  data-defender-uuid="${defender.uuid}"
                  data-defender-id="${defender.id}"
                  data-prev-temp="${prevTempHp}"
                  data-rolled-temp="${rolledTempHp}"
                  data-ac-bonus="${halfIntUp}"
                  data-int-mod="${intMod}"
                  data-rider-level="${riderLevel}"
                  data-caster-id="${altarion?.id || ""}">
            <i class="fas fa-undo"></i> Undo Temp HP &amp; Restore +${halfIntUp} AC
          </button>
          <button type="button" class="altarion-shielding-reapply-btn"
                  data-defender-uuid="${defender.uuid}"
                  data-defender-id="${defender.id}"
                  data-prev-temp="${prevTempHp}"
                  data-rolled-temp="${rolledTempHp}"
                  data-ac-bonus="${halfIntUp}"
                  data-int-mod="${intMod}"
                  data-rider-level="${riderLevel}"
                  data-caster-id="${altarion?.id || ""}">
            <i class="fas fa-shield-heart"></i> Re-apply +${rolledTempHp} Temp HP
          </button>
        </div>
      </div>
    `;

    const createdCard = await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: altarion || defender }),
      content: shieldCardContent,
      flags: {
        "altarion-aitusa": {
          isAncestralShieldingCard: true
        }
      }
    });

    return {
      triggered: true,
      rolledTempHp,
      prevTempHp,
      acBonus: halfIntUp,
      intMod,
      riderLevel,
      casterActorId: altarion?.id || "",
      cardMsgId: createdCard?.id || ""
    };
  }

  static async triggerRetaliatoryArmorOnMeleeHit({
    defender,
    armEff,
    curTemp,
    attackerActor,
    attackerUuid,
    attackerName,
    total,
    defenderAc,
    isCrit
  }) {
    if (!defender || !armEff || curTemp <= 0) return null;

    const effFlags = armEff.flags?.["altarion-aitusa"] || {};
    const isShadow = Boolean(effFlags.isShadowArmorEffect || armEff.statuses?.has?.("shadow-armor"));
    const isAgathys = Boolean(effFlags.isArmorOfAgathysEffect || armEff.statuses?.has?.("armor-of-agathys"));
    const armorLabel =
      effFlags.armorLabel || (isShadow ? "Shadow Armor" : isAgathys ? "Armor of Agathys" : "Arcane Armor");
    const dmgType =
      effFlags.retaliationDamageType || (isShadow ? "necrotic" : isAgathys ? "cold" : "force");
    const dmgTypeLabel =
      dmgType === "necrotic" ? "Necrotic" : dmgType === "cold" ? "Cold" : "Force";
    const slotLevel = Number(effFlags.slotLevel || 1);
    const retalDmg = Number(effFlags.retaliationDamage || 5 * slotLevel);

    const preHp = Number(attackerActor?.system?.attributes?.hp?.value ?? 0);
    const preTemp = Number(attackerActor?.system?.attributes?.hp?.temp ?? 0);

    let autoApplied = false;
    let retalDamageLayers = null;
    if (attackerActor?.isOwner) {
      const res = await this.applyRetaliationDamageToTarget({
        attackerUuid,
        attackerActorId: attackerActor.id,
        damage: retalDmg,
        damageType: dmgType,
        armorLabel
      });
      autoApplied = Boolean(res.applied);
      retalDamageLayers = res.damageLayers || null;
    }

    const statusLine = autoApplied
      ? `Automatically dealt <strong><span class="coria-custom-dmg-num">${retalDmg}</span> ${dmgTypeLabel} damage</strong> to <strong>${attackerName}</strong>!`
      : `<strong>${attackerName}</strong> takes <strong><span class="coria-custom-dmg-num">${retalDmg}</span> ${dmgTypeLabel} damage</strong>!`;

    const actionButtonsHtml = autoApplied
      ? `<div class="altarion-arcane-armor-btn-row">
           <button type="button" class="altarion-arcane-armor-undo-btn" data-attacker-uuid="${attackerUuid}" data-attacker-id="${attackerActor?.id || ""}" data-damage="${retalDmg}" data-armor-label="${armorLabel}" title="Undo if Shield or another reaction turned the hit into a miss">
             <i class="fas fa-undo"></i> Undo (+${retalDmg} HP)
           </button>
           <button type="button" class="altarion-arcane-armor-apply-btn" data-attacker-uuid="${attackerUuid}" data-attacker-id="${attackerActor?.id || ""}" data-damage="${retalDmg}" data-damage-type="${dmgType}" data-armor-label="${armorLabel}">
             <i class="fas fa-burst"></i> Re-apply ${retalDmg} ${dmgTypeLabel}
           </button>
         </div>`
      : `<div class="altarion-arcane-armor-btn-row">
           <button type="button" class="altarion-arcane-armor-undo-btn" data-attacker-uuid="${attackerUuid}" data-attacker-id="${attackerActor?.id || ""}" data-damage="${retalDmg}" data-armor-label="${armorLabel}" disabled>
             <i class="fas fa-undo"></i> Undo (+${retalDmg} HP)
           </button>
           <button type="button" class="altarion-arcane-armor-apply-btn" data-attacker-uuid="${attackerUuid}" data-attacker-id="${attackerActor?.id || ""}" data-damage="${retalDmg}" data-damage-type="${dmgType}" data-armor-label="${armorLabel}">
             <i class="fas fa-burst"></i> Apply ${retalDmg} ${dmgTypeLabel} Damage to ${attackerName}
           </button>
         </div>`;

    const content = `
      <div class="altarion-aitusa-ward-chat-tag altarion-arcane-armor-chat-card">
        <div class="altarion-ward-header">
          <i class="fas fa-bolt"></i>
          <span>${armorLabel} (Lvl ${slotLevel}) — ${dmgTypeLabel} Retaliation!</span>
        </div>
        <div class="altarion-ward-body">
          <strong>${attackerName}</strong> hit <strong>${defender.name}</strong> in melee (${
            isCrit ? `Critical Hit!` : `Attack ${total}`
          }) while <strong>${armorLabel}</strong> (${curTemp} Temp HP) is active.<br>
          ${statusLine}
        </div>
        ${actionButtonsHtml}
      </div>
    `;

    const createdCard = await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: defender }),
      content,
      flags: {
        "altarion-aitusa": {
          isArcaneArmorRetaliationCard: true,
          armorLabel,
          damageType: dmgType,
          slotLevel,
          retaliationDamage: retalDmg,
          attackerUuid,
          attackerActorId: attackerActor?.id || "",
          autoApplied,
          coriaCustomDamage: {
            cardKind: "retaliation-armor",
            sourceName: `${armorLabel} (Retaliation)`,
            attackerActorId: defender.id,
            attackerUuid: defender.uuid,
            attackerName: defender.name,
            targetActorId: attackerActor?.id || "",
            targetUuid: attackerActor?.uuid || attackerUuid || "",
            targetName: attackerName,
            damageType: dmgType,
            damageTypeLabel: dmgTypeLabel,
            origDamage: retalDmg,
            currentDamage: retalDmg,
            autoApplied,
            preHp,
            preTemp,
            damageLayers: retalDamageLayers
          }
        }
      }
    });

    return {
      triggered: true,
      armorLabel,
      damage: retalDmg,
      damageType: dmgType,
      damageTypeLabel: dmgTypeLabel,
      slotLevel,
      autoApplied,
      cardMsgId: createdCard?.id || ""
    };
  }

}
