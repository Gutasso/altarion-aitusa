/**
 * AltarionAutomationManager Domain Slice: SummonTokensMixin
 * Attached directly onto AltarionAutomationManager via static mixin descriptors.
 */

import { createV2Dialog } from "../dialog-v2.js";
import { CoriaRollLedger } from "../roll-ledger.js";

export class SummonTokensMixin {
  static _cancelActiveSummonPlacement = null;

  static registerSummonTokenHooks() {
    const manager = this;
    const wrapTokenDoubleClick = () => {
      const tokenClass = CONFIG.Token?.objectClass;
      if (!tokenClass?.prototype || tokenClass.prototype._coriaSummonClick2Wrapped) return;
      tokenClass.prototype._coriaSummonClick2Wrapped = true;

      const origOnClickLeft2 = tokenClass.prototype._onClickLeft2;
      tokenClass.prototype._onClickLeft2 = function (event) {
        const shadowTokenData = this.document?.flags?.["altarion-aitusa"]?.shadowHordeToken;
        const isShadowToken = Boolean(
          shadowTokenData?.isShadowHordeToken ||
            globalThis.CoriaShadowHorde?.isShadowHordeToken?.(this)
        );
        if (
          isShadowToken &&
          (game.user?.isGM || this.actor?.isOwner || globalThis.CoriaShadowHorde?.isKyrionController?.())
        ) {
          event?.preventDefault?.();
          event?.stopPropagation?.();
          globalThis.CoriaShadowHorde?.openShadowTokenActionDialog?.(this);
          return;
        }
        const summonData =
          this.document?.flags?.["altarion-aitusa"]?.summonData ||
          this.actor?.flags?.["altarion-aitusa"]?.summonData;
        if (summonData?.isCoriaSummonToken) {
          event?.preventDefault?.();
          event?.stopPropagation?.();
          manager.openSummonTokenAttackDialog(this, summonData);
          return;
        }
        return origOnClickLeft2.call(this, event);
      };
    };

    if (CONFIG.Token?.objectClass) wrapTokenDoubleClick();
    Hooks.once("ready", wrapTokenDoubleClick);
    Hooks.on("canvasReady", wrapTokenDoubleClick);

    // Safety net: if an ActorSheet ever tries to open for a Spiritual Weapon / Tentacle of the Deeps summon actor,
    // close it immediately and open the Summon Attack Dialog instead!
    const interceptSummonSheet = (sheet) => {
      try {
        const actor = sheet?.actor || sheet?.document;
        const summonData = actor?.flags?.["altarion-aitusa"]?.summonData;
        if (!summonData?.isCoriaSummonToken) return;
        setTimeout(() => {
          try {
            sheet.close?.();
          } catch (_e) {
            // ignore
          }
        }, 10);
        const tok =
          (canvas?.tokens?.placeables || []).find(
            t =>
              t.actor?.id === actor.id ||
              t.document?.flags?.["altarion-aitusa"]?.summonData?.summonType === summonData.summonType
          ) || null;
        this.openSummonTokenAttackDialog(tok, summonData);
      } catch (_e) {
        // ignore
      }
    };
    Hooks.on("renderActorSheet", interceptSummonSheet);
    Hooks.on("renderActorSheetV2", interceptSummonSheet);

    // GM Socket listener for spawning summon tokens and applying damage/slow to non-owned target tokens
    const bindSummonSocket = () => {
      if (!game.socket) return;
      game.socket.on("module.altarion-aitusa", async (payload) => {
        try {
          if (payload?.type === "coriaPromptConcentrationCheck" && payload.params) {
            await this.handleConcentrationPromptPayload(payload.params);
            return;
          }
          if (!game.user?.isGM || game.users?.activeGM?.id !== game.user.id) return;
          if (payload?.type === "coriaBreakConcentration") {
            await this.executeBreakConcentration(payload.params || {});
          } else if (payload?.type === "coriaRestoreConcentration") {
            const p = payload.params || {};
            const msg = p.messageId ? game.messages?.get(p.messageId) : null;
            if (msg) {
              await this.restoreConcentrationFromCardMessage(msg, {
                requestedBy: p.requestedBy || "",
                requestedByUserId: p.requestedByUserId || ""
              });
            }
          } else if (payload?.type === "coriaRelayApplyStatusEffect") {
            const p = payload.params || {};
            const targetActor = await this.resolveActorFromUuidOrId(p.actorUuid, p.actorId);
            if (targetActor?.isOwner && p.config) {
              await this.applyOrUpdateStatusEffect(targetActor, p.config, { _fromSocket: true });
            }
          } else if (payload?.type === "coriaRelayRemoveStatusEffect") {
            const p = payload.params || {};
            const targetActor = await this.resolveActorFromUuidOrId(p.actorUuid, p.actorId);
            if (targetActor?.isOwner && p.statusId) {
              await this.removeStatusEffect(targetActor, p.statusId, { ...(p.options || {}), _fromSocket: true });
            }
          } else if (payload?.type === "coriaRelayDeleteActorEffects") {
            const p = payload.params || {};
            const targetActor = await this.resolveActorFromUuidOrId(p.actorUuid, p.actorId);
            if (targetActor?.isOwner && Array.isArray(p.ids) && p.ids.length > 0) {
              await this.safeDeleteActorEffects(targetActor, p.ids, { ...(p.options || {}), _fromSocket: true });
            }
          } else if (payload?.type === "coriaRelayUpdateChatMessage") {
            const p = payload.params || {};
            const msg = p.messageId ? game.messages?.get(p.messageId) : null;
            if (msg && p.updateData && typeof p.updateData === "object") {
              const safeEntries = Object.entries(p.updateData).filter(
                ([k]) => k === "content" || k === "rolls" || k === "flags.altarion-aitusa" || k.startsWith("flags.altarion-aitusa.")
              );
              if (safeEntries.length > 0) {
                await msg.update(Object.fromEntries(safeEntries));
              }
            }
          } else if (payload?.type === "coriaRelayApplyDamage") {
            const p = payload.params || {};
            const targetActor = await this.resolveActorFromUuidOrId(p.targetUuid, p.targetActorId);
            if (targetActor?.isOwner && Array.isArray(p.damages) && p.damages.length > 0) {
              if (typeof targetActor.applyDamage === "function") {
                await targetActor.applyDamage(p.damages, p.options || {});
              }
            }
          } else if (payload?.type === "coriaRelayRestoreActorVitals") {
            const p = payload.params || {};
            const targetActor = await this.resolveActorFromUuidOrId(p.targetUuid, p.targetActorId);
            if (targetActor?.isOwner && p.updateData && typeof p.updateData === "object") {
              const allowed = new Set([
                "system.attributes.hp.value",
                "system.attributes.hp.temp",
                "system.attributes.hp.tempmax",
                "system.resources.tertiary.value"
              ]);
              const safeEntries = Object.entries(p.updateData).filter(([k]) => allowed.has(k));
              if (safeEntries.length > 0) {
                await targetActor.update(Object.fromEntries(safeEntries), p.options || {});
              }
            }
          } else if (payload?.type === "coriaRelayWardingBondTransfer") {
            const p = payload.params || {};
            const dmg = Math.max(0, Number(p.damageTaken || 0));
            const casterActor = await this.resolveActorFromUuidOrId(p.casterUuid, p.casterActorId);
            const targetActor = await this.resolveActorFromUuidOrId(p.targetUuid, p.targetActorId);
            if (casterActor?.isOwner && targetActor && dmg > 0 && casterActor.id !== targetActor.id) {
              const cTemp = Number(casterActor.system?.attributes?.hp?.temp ?? 0);
              const cHp = Number(casterActor.system?.attributes?.hp?.value ?? 0);
              const cTempLost = Math.min(cTemp, dmg);
              const cHpLost = Math.max(0, dmg - cTempLost);
              await casterActor.update(
                {
                  "system.attributes.hp.temp": Math.max(0, cTemp - cTempLost),
                  "system.attributes.hp.value": Math.max(0, cHp - cHpLost)
                },
                { wardingBondTransfer: true, altarionTetherTransfer: true }
              );
              await this.postWardingBondDamageChatCard({ caster: casterActor, target: targetActor, damageTaken: dmg });
            }
          } else if (payload?.type === "coriaRelayDnd5eChatEffect") {
            const p = payload.params || {};
            const msg = p.messageId ? game.messages?.get(p.messageId) : null;
            const targetActor = await this.resolveActorFromUuidOrId(p.targetActorUuid, p.targetActorId);
            if (targetActor?.isOwner) {
              let effect = p.effectId ? msg?.getAssociatedItem?.()?.effects?.get?.(p.effectId) : null;
              if (!effect && p.effectUuid) {
                try {
                  effect = (await fromUuid(p.effectUuid)) || null;
                } catch (_e) {}
              }
              if (effect) {
                const concentration = msg?.getAssociatedActor?.()?.effects?.get?.(msg?.system?.concentration) || null;
                const origin = concentration ?? effect;
                const effectFlags = {
                  flags: {
                    dnd5e: {
                      dependentOn: origin.uuid,
                      scaling: msg?.system?.scaling,
                      spellLevel: msg?.system?.spellLevel
                    }
                  }
                };
                const existingEffect = targetActor.effects?.find(e => e.origin === origin.uuid);
                if (existingEffect) {
                  const initDur =
                    typeof effect.constructor?.getInitialDuration === "function"
                      ? effect.constructor.getInitialDuration()
                      : {};
                  await existingEffect.update(foundry.utils.mergeObject({ ...initDur, disabled: false }, effectFlags));
                } else {
                  const effectData = foundry.utils.mergeObject(
                    { ...effect.toObject(), disabled: false, transfer: false, origin: origin.uuid },
                    effectFlags
                  );
                  delete effectData._id;
                  await ActiveEffect.implementation.create(effectData, { parent: targetActor });
                }
              }
            }
          } else if (payload?.type === "coriaSpawnSummonToken") {
            await this._gmSpawnSummonedTokenPayload(payload.params || {});
          } else if (payload?.type === "coriaApplySummonAttackEffect") {
            await this._gmApplySummonAttackEffectPayload(payload.params || {});
          } else if (payload?.type === "coriaUndoSummonAttackEffect") {
            await this._gmUndoSummonAttackEffectPayload(payload.params || {});
          } else if (payload?.type === "coriaApplyAidBuff") {
            const p = payload.params || {};
            const targetActor = await this.resolveActorFromUuidOrId?.(p.targetUuid, p.targetActorId);
            if (targetActor) {
              await this._applyAidBuffToTargetActor(targetActor, p);
            }
          } else if (payload?.type === "coriaApplyMassHealingWord") {
            const p = payload.params || {};
            const targetActor = await this.resolveActorFromUuidOrId?.(p.targetUuid, p.targetActorId);
            if (targetActor) {
              await this._applyMassHealingWordToTargetActor(targetActor, p);
            }
          } else if (payload?.type === "coriaUndoMassHealingWord") {
            const p = payload.params || {};
            const targetActor = await this.resolveActorFromUuidOrId?.(p.targetUuid, p.targetActorId);
            if (targetActor) {
              await this._undoMassHealingWordOnTargetActor(targetActor, p);
            }
          } else if (payload?.type === "coriaApplyHeroismBuff") {
            const p = payload.params || {};
            const targetActor = await this.resolveActorFromUuidOrId?.(p.targetUuid, p.targetActorId);
            if (targetActor) {
              await this._applyHeroismBuffToTargetActor(targetActor, p);
            }
          } else if (payload?.type === "coriaApplyBlessBuff") {
            const p = payload.params || {};
            const targetActor = await this.resolveActorFromUuidOrId?.(p.targetUuid, p.targetActorId);
            if (targetActor) {
              await this._applyBlessBuffToTargetActor(targetActor, p);
            }
          } else if (payload?.type === "coriaApplyLongstriderBuff") {
            const p = payload.params || {};
            const targetActor = await this.resolveActorFromUuidOrId?.(p.targetUuid, p.targetActorId);
            if (targetActor) {
              await this._applyLongstriderBuffToTargetActor(targetActor, p);
            }
          } else if (payload?.type === "coriaApplyHexbladeCurse") {
            const p = payload.params || {};
            const targetActor = await this.resolveActorFromUuidOrId?.(p.targetUuid, p.targetActorId);
            if (targetActor) {
              await this._applyHexbladesCurseToTargetActor(targetActor, p);
            }
          } else if (payload?.type === "coriaApplyHexStatus") {
            const p = payload.params || {};
            const targetActor = await this.resolveActorFromUuidOrId?.(p.targetUuid, p.targetActorId);
            if (targetActor) {
              await this._applyHexToTargetActor(targetActor, p);
            }
          } else if (payload?.type === "coriaApplyArcaneBladeStatus") {
            const p = payload.params || {};
            const targetActor = await this.resolveActorFromUuidOrId?.(p.targetUuid, p.targetActorId);
            if (targetActor) {
              await this._applyArcaneBladeSheathedToTargetActor(targetActor, p);
            }
          } else if (payload?.type === "coriaTriggerArcaneBladeMove") {
            const p = payload.params || {};
            const targetActor = await this.resolveActorFromUuidOrId?.(p.targetUuid, p.targetActorId);
            const effect = targetActor?.effects?.get(p.effectId) ||
              targetActor?.effects?.find(e => !e.disabled && (
                e.flags?.["altarion-aitusa"]?.isArcaneBladeSheathed ||
                e.flags?.["altarion-aitusa"]?.statusId === "arcane-blade-sheathed" ||
                e.flags?.["altarion-aitusa"]?.statusId === "dark-blade-sheathed"
              ));
            if (targetActor && effect) {
              await this._executeArcaneBladeMovementDetonation(targetActor, effect, {
                destCenter: p.destCenter || null
              });
            }
          } else if (payload?.type === "coriaCleanupSpellStatusByCaster") {
            const p = payload.params || {};
            if (p.statusId && p.casterActorId) {
              await this.cleanupSpellStatusByCaster(p.statusId, p.casterActorId, p.excludeActorIds || []);
            }
          } else if (payload?.type === "coriaCreatePortentGmMessage") {
            const p = payload.params || {};
            if (globalThis.FlinnManager?.createPortentGmOnlyChatMessage) {
              await globalThis.FlinnManager.createPortentGmOnlyChatMessage(p);
            }
          } else if (payload?.type === "coriaSyncSpellSlots") {
            const p = payload.params || {};
            const targetActor = await this.resolveActorFromUuidOrId?.(p.targetUuid, p.targetActorId);
            if (targetActor?.isOwner && p.updates && !foundry.utils.isEmpty(p.updates)) {
              await targetActor.update(p.updates, { altarionSlotSync: true });
            }
          } else if (payload?.type === "coriaApplyTempHp") {
            const p = payload.params || {};
            const targetActor = await this.resolveActorFromUuidOrId?.(p.targetUuid, p.targetActorId);
            const amt = Math.max(0, Number(p.amount || 0));
            if (targetActor?.isOwner && amt > 0) {
              if (typeof targetActor.applyTempHP === "function") {
                await targetActor.applyTempHP(amt);
              } else if (amt > Number(targetActor.system?.attributes?.hp?.temp ?? 0)) {
                await targetActor.update(
                  { "system.attributes.hp.temp": amt },
                  { altarionBypassWard: true, coriaDamageReactionInternal: true, coriaDarkVitalityBypass: true }
                );
              }
            }
          } else if (payload?.type === "coriaEvaluateSpiritGuardians") {
            const p = payload.params || {};
            if (p.sceneId && canvas?.scene?.id && p.sceneId !== canvas.scene.id) return;
            const casterActor = p.casterActorId ? game.actors?.get(p.casterActorId) : null;
            if (!casterActor) return;
            if (p.cleanupFirst) {
              await this.cleanupSpiritGuardiansForCaster(casterActor.id, null, { skipSocketRelay: true });
            }
            const immuneIds = Array.isArray(p.immuneTokenIds) ? p.immuneTokenIds : [];
            for (const tokId of immuneIds) {
              const tok = canvas?.tokens?.get(tokId);
              const tActor = tok?.actor;
              if (!tActor || !tActor.isOwner) continue;
              await this.applyOrUpdateStatusEffect(tActor, {
                statusId: "spirit-guardians-immune",
                name: "Spirit Guardians - Immune",
                img: p.img || "icons/magic/light/projectiles-salvo-blue.webp",
                description: `<p>Designated by <strong>${casterActor.name}</strong> to be unaffected by <strong>Spirit Guardians</strong>.</p>`,
                durationSeconds: 600,
                durationRounds: 100,
                extraFlags: {
                  isSpiritGuardiansImmune: true,
                  casterActorId: casterActor.id,
                  tokenId: tok.id
                }
              });
            }
            await this.evaluateSpiritGuardiansAuraForScene({
              triggerEntryDamage: p.triggerEntryDamage !== false,
              triggerReason: p.triggerReason || "Cast Aura",
              forceCasterActorId: casterActor.id,
              casterFlagsOverride: {
                isSpiritGuardiansCaster: true,
                casterActorId: casterActor.id,
                casterTokenId: p.casterTokenId || null,
                slotLevel: Math.max(3, Number(p.slotLevel || 3)),
                damageType: p.damageType || "radiant",
                damageTypeLabel: p.damageTypeLabel || "Radiant",
                spellDc: Number(p.spellDc || 14),
                immuneTokenIds: immuneIds,
                immuneActorIds: Array.isArray(p.immuneActorIds) ? p.immuneActorIds : []
              }
            });
          } else if (payload?.type === "coriaCleanupSpiritGuardians") {
            const p = payload.params || {};
            if (p.casterActorId) {
              await this.cleanupSpiritGuardiansForCaster(p.casterActorId, p.templateId || null, { skipSocketRelay: true });
            }
          } else if (payload?.type === "coriaUpdateSummonCardMessages") {
            const p = payload.params || {};
            const cardMsg = p.cardMsgId ? game.messages?.get(p.cardMsgId) : null;
            if (cardMsg && p.cardContent) {
              await cardMsg.update({
                content: p.cardContent,
                ...(p.coriaCustomDamage
                  ? { "flags.altarion-aitusa.coriaCustomDamage": p.coriaCustomDamage }
                  : {})
              });
            }
            const atkMsg = p.attackMsgId ? game.messages?.get(p.attackMsgId) : null;
            if (atkMsg && p.summonAttackContext) {
              await atkMsg.update({
                "flags.altarion-aitusa.summonAttackContext": p.summonAttackContext
              });
            }
          }
        } catch (err) {
          console.warn("[Altarion & Aitusa] Error handling summon token socket:", err);
        }
      });
    };
    if (game?.ready) bindSummonSocket();
    else Hooks.once("ready", bindSummonSocket);
  }

  /**
   * Prompt the user (`Flinn` or `Parva` or `GM`) to click any space on the active canvas map
   * to place the `Spiritual Weapon` or `Tentacle of the Deeps` token.
   */
  static async handleSummonTokenPlacement(
    caster,
    item,
    { summonType = "spiritual-weapon", slotLevel = 2 } = {}
  ) {
    if (!caster || !canvas?.ready || !canvas?.scene) {
      ui.notifications?.warn?.("Open an active scene map to place the summoned token.");
      return;
    }

    // Cancel any previous placement preview
    if (typeof this._cancelActiveSummonPlacement === "function") {
      this._cancelActiveSummonPlacement();
    }

    const isSpiritualWeapon = summonType === "spiritual-weapon";
    const tokenName = isSpiritualWeapon ? "Spiritual Weapon" : "Tentacle of the Deeps";
    const actorName = `${tokenName} (${caster.name})`;
    const img = isSpiritualWeapon
      ? "modules/altarion-aitusa/flinn_icons/spiritual-weapon-tophat.jpg"
      : "modules/altarion-aitusa/flinn_icons/tentacle-of-the-deeps-spectral.jpg";
    const accentHex = isSpiritualWeapon ? "#facc15" : "#38bdf8";
    const accentColor = isSpiritualWeapon ? 0xfacc15 : 0x38bdf8;
    const effSlot = isSpiritualWeapon ? Math.max(2, Number(slotLevel || 2)) : 1;

    // Minimise caster sheet if open so the map is unobstructed
    const wasSheetMaximized = Boolean(caster.sheet?.rendered && !caster.sheet?._minimized);
    try {
      if (wasSheetMaximized && typeof caster.sheet?.minimize === "function") {
        await caster.sheet.minimize();
      }
    } catch (_e) {
      // ignore
    }

    // Floating top instruction banner
    let banner = document.getElementById("coria-summon-placement-banner");
    if (banner) banner.remove();
    banner = document.createElement("div");
    banner.id = "coria-summon-placement-banner";
    banner.style.cssText = `
      position: fixed;
      top: 72px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 2147483645;
      background: linear-gradient(135deg, rgba(7, 11, 22, 0.96) 0%, rgba(17, 25, 44, 0.96) 100%);
      border: 2px solid ${accentHex};
      border-radius: 10px;
      padding: 10px 18px;
      color: #f8fafc;
      font-size: 13.5px;
      font-weight: 700;
      display: flex;
      align-items: center;
      gap: 12px;
      box-shadow: 0 8px 28px rgba(0, 0, 0, 0.8), 0 0 16px ${accentHex}55;
      pointer-events: auto;
    `;
    banner.innerHTML = `
      <img src="${img}" style="width: 34px; height: 34px; border-radius: 50%; border: 1.5px solid ${accentHex}; object-fit: cover;" />
      <div>
        <div style="color: ${accentHex}; font-size: 14px; font-weight: 900;">
          ${tokenName}${isSpiritualWeapon ? ` (Slot Level ${effSlot})` : ""} — Posicionar no Mapa
        </div>
        <div style="font-size: 12px; color: #cbd5e1; font-weight: 600;">
          Clique com o <strong>botão esquerdo</strong> no espaço desejado do mapa para invocar o token (<strong>Clique direito</strong> ou <strong>ESC</strong> para cancelar).
        </div>
      </div>
      <button type="button" class="coria-summon-cancel-place-btn" style="padding: 5px 10px; border-radius: 6px; background: rgba(127, 29, 29, 0.85); border: 1px solid #f87171; color: #fecaca; font-weight: 800; cursor: pointer;">
        <i class="fas fa-times"></i> Cancelar
      </button>
    `;
    document.body.appendChild(banner);

    // Create PIXI ghost preview on canvas
    const gridSize = Number(canvas.grid?.size || canvas.scene?.grid?.size || 100);
    let previewContainer = null;
    if (window.PIXI) {
      previewContainer = new PIXI.Container();
      previewContainer.eventMode = "none";
      previewContainer.interactiveChildren = false;

      const ring = new PIXI.Graphics();
      ring.lineStyle(3, accentColor, 0.95);
      ring.beginFill(accentColor, 0.22);
      ring.drawRoundedRect(0, 0, gridSize, gridSize, 14);
      ring.endFill();
      previewContainer.addChild(ring);

      try {
        const previewImg = isSpiritualWeapon
          ? "modules/altarion-aitusa/assets/vfx/summons/spectral-tophat-hd.png"
          : "modules/altarion-aitusa/assets/vfx/summons/spectral-tentacle-hd.png";
        const tex = PIXI.Texture.from(previewImg);
        if (tex) {
          const spr = new PIXI.Sprite(tex);
          spr.width = gridSize;
          spr.height = gridSize;
          spr.x = 0;
          spr.y = 0;
          spr.alpha = 0.88;
          previewContainer.addChild(spr);
        }
      } catch (_e) {
        // fallback to ring only
      }

      const casterTok = this.getActorCanvasToken(caster);
      previewContainer.x = casterTok ? casterTok.document.x : 0;
      previewContainer.y = casterTok ? casterTok.document.y : 0;
      (canvas.interface || canvas.stage)?.addChild(previewContainer);
    }

    const snapToGridTopLeft = (worldX, worldY) => {
      try {
        if (typeof canvas.grid?.getTopLeftPoint === "function") {
          const pt = canvas.grid.getTopLeftPoint({ x: worldX, y: worldY });
          if (pt && Number.isFinite(pt.x) && Number.isFinite(pt.y)) {
            return { x: Math.round(pt.x), y: Math.round(pt.y) };
          }
        }
        if (typeof canvas.grid?.getTopLeft === "function") {
          const [gx, gy] = canvas.grid.getTopLeft(worldX, worldY);
          if (Number.isFinite(gx) && Number.isFinite(gy)) {
            return { x: Math.round(gx), y: Math.round(gy) };
          }
        }
      } catch (_e) {
        // fallback below
      }
      return {
        x: Math.floor(worldX / gridSize) * gridSize,
        y: Math.floor(worldY / gridSize) * gridSize
      };
    };

    const getCanvasWorldPos = (clientX, clientY) => {
      if (canvas.stage?.toLocal) {
        const pt = canvas.stage.toLocal({ x: clientX, y: clientY });
        if (pt && Number.isFinite(pt.x) && Number.isFinite(pt.y)) return pt;
      }
      return { x: clientX, y: clientY };
    };

    let currentSnapped = {
      x: previewContainer?.x || 0,
      y: previewContainer?.y || 0
    };

    const onMouseMove = (ev) => {
      const worldPt = getCanvasWorldPos(ev.clientX, ev.clientY);
      currentSnapped = snapToGridTopLeft(worldPt.x, worldPt.y);
      if (previewContainer) {
        previewContainer.x = currentSnapped.x;
        previewContainer.y = currentSnapped.y;
      }
    };

    const cleanupPlacement = () => {
      window.removeEventListener("pointermove", onMouseMove, true);
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
      if (banner?.parentNode) banner.remove();
      if (previewContainer) {
        try {
          previewContainer.parent?.removeChild(previewContainer);
          previewContainer.destroy?.({ children: true });
        } catch (_e) {
          // ignore
        }
      }
      this._cancelActiveSummonPlacement = null;
      try {
        if (wasSheetMaximized && typeof caster.sheet?.maximize === "function") {
          caster.sheet.maximize();
        }
      } catch (_e) {
        // ignore
      }
    };

    const onKeyDown = (ev) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        cleanupPlacement();
        ui.notifications?.info?.(`[${tokenName}] Posicionamento cancelado.`);
      }
    };

    const onPointerDown = async (ev) => {
      if (banner && banner.contains(ev.target)) return;
      if (ev.button === 2) {
        ev.preventDefault();
        ev.stopPropagation();
        cleanupPlacement();
        ui.notifications?.info?.(`[${tokenName}] Posicionamento cancelado.`);
        return;
      }
      if (ev.button !== 0) return;

      // Ensure click is on the canvas board
      const boardEl = document.getElementById("board") || canvas?.app?.view;
      if (boardEl && ev.target !== boardEl && !boardEl.contains?.(ev.target)) return;

      ev.preventDefault();
      ev.stopPropagation();

      const worldPt = getCanvasWorldPos(ev.clientX, ev.clientY);
      const dest = snapToGridTopLeft(worldPt.x, worldPt.y);
      cleanupPlacement();

      await this.spawnSummonedTokenAt({
        caster,
        summonType,
        slotLevel: effSlot,
        tokenName,
        actorName,
        img,
        x: dest.x,
        y: dest.y
      });
    };

    banner.querySelector(".coria-summon-cancel-place-btn")?.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      cleanupPlacement();
      ui.notifications?.info?.(`[${tokenName}] Posicionamento cancelado.`);
    });

    this._cancelActiveSummonPlacement = cleanupPlacement;
    window.addEventListener("pointermove", onMouseMove, true);
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
  }

  static async spawnSummonedTokenAt({
    caster,
    summonType,
    slotLevel = 2,
    tokenName,
    actorName,
    img,
    x,
    y
  }) {
    if (!caster || !canvas?.scene) return;
    const payload = {
      sceneId: canvas.scene.id,
      casterActorId: caster.id,
      casterName: caster.name,
      summonType,
      slotLevel: Number(slotLevel || 1),
      tokenName,
      actorName,
      img,
      x: Number(x || 0),
      y: Number(y || 0)
    };

    if (game.user?.isGM) {
      await this._gmSpawnSummonedTokenPayload(payload);
    } else if (game.socket && game.users?.activeGM) {
      game.socket.emit("module.altarion-aitusa", {
        type: "coriaSpawnSummonToken",
        params: payload
      });
    } else {
      // Fallback: attempt direct token creation if player has TOKEN_CREATE permission
      await this._gmSpawnSummonedTokenPayload(payload);
    }

    const isSpiritualWeapon = summonType === "spiritual-weapon";
    const diceCount = isSpiritualWeapon
      ? 1 + Math.floor((Math.max(2, Number(slotLevel || 2)) - 2) / 2)
      : Math.max(
          Number(caster.system?.details?.level || 0),
          Number(
            caster.items?.find(i => i.type === "class" && i.system?.identifier === "warlock")?.system?.levels || 4
          )
        ) >= 10
        ? 2
        : 1;
    const abilKey = isSpiritualWeapon ? "wis" : "cha";
    const abilMod = Number(caster.system?.abilities?.[abilKey]?.mod ?? 3);
    const dmgPreview = isSpiritualWeapon
      ? `${diceCount}d8 ${abilMod >= 0 ? `+ ${abilMod}` : `- ${Math.abs(abilMod)}`} Force`
      : `${diceCount}d8 Cold (+ -10 ft Speed)`;

    await this.sendMinimalistFeatureCard(caster, {
      icon: isSpiritualWeapon ? "fa-hat-wizard" : "fa-water",
      title: `${tokenName}${isSpiritualWeapon ? ` (Slot Level ${slotLevel})` : ""} — Summoned on Map`,
      bodyHtml: `
        <strong>${foundry.utils.escapeHTML(caster.name)}</strong> summoned <strong class="coria-hl-info">${foundry.utils.escapeHTML(tokenName)}</strong> onto the battlefield!<br>
        &bull; <strong>Movement:</strong> Move the token freely on your turn (${isSpiritualWeapon ? "up to 20 ft" : "up to 30 ft"}).<br>
        &bull; <strong>Attack (${dmgPreview}):</strong> <strong>Double-click</strong> the <strong>${foundry.utils.escapeHTML(tokenName)}</strong> token on the map to execute a Melee Spell Attack against a target!
      `
    });
  }

  static async _gmSpawnSummonedTokenPayload({
    sceneId,
    casterActorId,
    casterName,
    summonType,
    slotLevel = 2,
    tokenName,
    actorName,
    img,
    x = 0,
    y = 0
  }) {
    const scene = (sceneId && game.scenes?.get(sceneId)) || canvas?.scene;
    if (!scene) return;

    const transparentTokenSrc = "modules/altarion-aitusa/assets/vfx/summons/transparent-token.png";
    const summonData = {
      isCoriaSummonToken: true,
      animatedSpriteOnly: true,
      summonType,
      casterActorId,
      casterName,
      slotLevel: Number(slotLevel || 1),
      tokenName,
      img
    };

    // 1. Ensure a dedicated world NPC Actor exists for this summon with OWNER permission for players
    let summonActor =
      game.actors?.find(
        a =>
          a.flags?.["altarion-aitusa"]?.summonData?.isCoriaSummonToken &&
          a.flags?.["altarion-aitusa"]?.summonData?.summonType === summonType &&
          a.flags?.["altarion-aitusa"]?.summonData?.casterActorId === casterActorId
      ) ||
      game.actors?.find(a => a.name === actorName) ||
      null;

    const ownership = {
      default: CONST.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3
    };

    if (!summonActor) {
      try {
        summonActor = await Actor.create({
          name: actorName,
          type: "npc",
          img,
          ownership,
          system: {
            attributes: {
              hp: { value: 1, max: 1 },
              ac: { flat: 20, calc: "flat" },
              movement: {
                walk: summonType === "spiritual-weapon" ? 0 : 30,
                fly: summonType === "spiritual-weapon" ? 20 : 0,
                hover: summonType === "spiritual-weapon"
              }
            },
            details: {
              type: { value: "custom", custom: "Magical Construct / Summon" }
            }
          },
          prototypeToken: {
            name: tokenName,
            texture: { src: transparentTokenSrc },
            width: 1,
            height: 1,
            disposition: CONST.TOKEN_DISPOSITIONS?.FRIENDLY ?? 1,
            actorLink: true,
            displayName: CONST.TOKEN_DISPLAY_MODES?.HOVER ?? 30,
            displayBars: CONST.TOKEN_DISPLAY_MODES?.NONE ?? 0,
            flags: {
              "altarion-aitusa": {
                summonData
              }
            }
          },
          flags: {
            "altarion-aitusa": {
              summonData
            }
          }
        });
      } catch (err) {
        console.warn("[Altarion & Aitusa] Could not create world summon actor:", err);
      }
    } else if (summonActor.isOwner) {
      await summonActor.update({
        img,
        ownership,
        "prototypeToken.name": tokenName,
        "prototypeToken.texture.src": transparentTokenSrc,
        "prototypeToken.flags.altarion-aitusa.summonData": summonData,
        "flags.altarion-aitusa.summonData": summonData
      });
    }

    // 2. Remove any previous token of this same summonType + casterActorId on the scene
    const existingIds = (scene.tokens || [])
      .filter(t => {
        const tf =
          t.flags?.["altarion-aitusa"]?.summonData ||
          t.actor?.flags?.["altarion-aitusa"]?.summonData;
        return (
          tf?.isCoriaSummonToken &&
          tf?.summonType === summonType &&
          tf?.casterActorId === casterActorId
        );
      })
      .map(t => t.id);

    if (existingIds.length > 0) {
      try {
        await scene.deleteEmbeddedDocuments("Token", existingIds);
      } catch (_e) {
        // ignore
      }
    }

    // 3. Create the new Token on the scene at `{ x, y }` using transparent placeholder texture so ONLY the 60 FPS animated summon renders!
    const tokenDocData = {
      name: tokenName,
      actorId: summonActor?.id || null,
      actorLink: true,
      x: Number(x || 0),
      y: Number(y || 0),
      width: 1,
      height: 1,
      texture: { src: transparentTokenSrc },
      disposition: CONST.TOKEN_DISPOSITIONS?.FRIENDLY ?? 1,
      displayName: CONST.TOKEN_DISPLAY_MODES?.HOVER ?? 30,
      displayBars: CONST.TOKEN_DISPLAY_MODES?.NONE ?? 0,
      flags: {
        "altarion-aitusa": {
          summonData
        }
      }
    };

    await scene.createEmbeddedDocuments("Token", [tokenDocData]);
    try {
      setTimeout(() => globalThis.CoriaWorkshopVfx?.syncAllSummonTokens?.(), 60);
    } catch (_e) {}
  }

  /**
   * Open the Attack Dialog when the controller (`Flinn`, `Parva`, or `GM`) double-clicks
   * a `Spiritual Weapon` or `Tentacle of the Deeps` token on the canvas!
   */
  static async openSummonTokenAttackDialog(summonToken, summonData = null) {
    summonData =
      summonData ||
      summonToken?.document?.flags?.["altarion-aitusa"]?.summonData ||
      summonToken?.actor?.flags?.["altarion-aitusa"]?.summonData;
    if (!summonData?.isCoriaSummonToken) return;

    const isSpiritualWeapon = summonData.summonType === "spiritual-weapon";
    const caster =
      (summonData.casterActorId && game.actors?.get(summonData.casterActorId)) ||
      (isSpiritualWeapon ? globalThis.FlinnManager?.getFlinnActor?.() : this.getParvaActor());

    if (!caster) {
      ui.notifications?.warn?.("Could not locate the caster actor for this summoned token.");
      return;
    }

    if (!caster.isOwner && !game.user?.isGM) {
      ui.notifications?.warn?.(`Only ${caster.name}'s controller or the GM can attack with ${summonData.tokenName || "this token"}.`);
      return;
    }

    const tokenName = summonData.tokenName || (isSpiritualWeapon ? "Spiritual Weapon" : "Tentacle of the Deeps");
    const img = isSpiritualWeapon
      ? "modules/altarion-aitusa/flinn_icons/spiritual-weapon-tophat.jpg"
      : "modules/altarion-aitusa/flinn_icons/tentacle-of-the-deeps-spectral.jpg";

    // Compute caster's Spell Attack Modifier & Damage Formula
    const prof = Number(caster.system?.attributes?.prof ?? 2);
    let abilKey = isSpiritualWeapon ? "wis" : "cha";
    if (isSpiritualWeapon) {
      const casterNameLow = String(caster.name || "").trim().toLowerCase();
      const isFlinnCaster = casterNameLow === "flinn" || casterNameLow.startsWith("flinn ");
      if (isFlinnCaster) {
        // Flinn's Cleric & Wizard Spellcasting both use Intelligence
        abilKey = "int";
      } else {
        const swItem = caster.items?.find(
          i => i.type === "spell" && i.name?.trim().toLowerCase() === "spiritual weapon"
        );
        const itemAbil = String(swItem?.system?.ability || "").toLowerCase();
        if (["int", "wis", "cha"].includes(itemAbil)) {
          abilKey = itemAbil;
        } else {
          const origin =
            swItem?.flags?.["altarion-aitusa"]?.flinnSpellOrigin ||
            (swItem?.system?.sourceItem === "class:wizard" ? "wizard" : "cleric");
          abilKey = origin === "wizard" ? "int" : "wis";
        }
      }
    }
    const abilLabel = abilKey === "int" ? "INT" : abilKey === "wis" ? "WIS" : "CHA";
    const abilMod = Number(caster.system?.abilities?.[abilKey]?.mod ?? 3);
    const inheritedAtkPreview = this.collectInheritedCasterAttackBonuses({
      caster,
      summonActor: summonToken?.actor || null,
      isMelee: true,
      isSpell: true
    });
    const rawSpellBonusStr = String(
      caster.system?.bonuses?.msak?.attack ?? caster.system?.bonuses?.rsak?.attack ?? ""
    ).trim();
    const isRawSpellBonusNumeric = /^[+-]?\d+(?:\.\d+)?$/.test(rawSpellBonusStr);
    const msakBonus = isRawSpellBonusNumeric
      ? Number(rawSpellBonusStr) - Number(inheritedAtkPreview.casterFlatNumericSum || 0)
      : 0;
    const spellAttackMod = abilMod + prof + msakBonus;
    const spellAttackModStr = spellAttackMod >= 0 ? `+${spellAttackMod}` : `${spellAttackMod}`;
    const previewBonusTags = [
      ...inheritedAtkPreview.labels,
      ...inheritedAtkPreview.advantageSources.map(s => `${s.label} (Vantagem)`)
    ];
    const inheritedAtkBannerHtml =
      previewBonusTags.length > 0
        ? `<div class="coria-summon-sub" style="font-size: 0.74rem; color: #86efac; margin-top: 3px;">
             <i class="fas fa-sparkles"></i> Bônus ativos de ${foundry.utils.escapeHTML(caster.name)}: <strong>${foundry.utils.escapeHTML(previewBonusTags.join(", "))}</strong>
           </div>`
        : "";

    const initialSlotLvl = isSpiritualWeapon ? Math.max(2, Number(summonData.slotLevel || 2)) : 1;
    const warlockCls = caster.items?.find(i => i.type === "class" && i.system?.identifier === "warlock");
    const parvaLevel = Math.max(
      Number(caster.system?.details?.level || 0),
      Number(warlockCls?.system?.levels || 4)
    );
    const tentacleDice = parvaLevel >= 10 ? 2 : 1;

    const getDamageFormulaForSlot = (lvl) => {
      if (!isSpiritualWeapon) return `${tentacleDice}d8`;
      const dice = 1 + Math.floor((Math.max(2, Number(lvl || 2)) - 2) / 2);
      if (abilMod === 0) return `${dice}d8`;
      return `${dice}d8 ${abilMod > 0 ? `+ ${abilMod}` : `- ${Math.abs(abilMod)}`}`;
    };

    const damageType = isSpiritualWeapon ? "force" : "cold";
    const damageTypeLabel = isSpiritualWeapon ? "Force" : "Cold";

    // Build candidate target list from active canvas tokens
    const currentUserTargetIds = new Set(Array.from(game.user?.targets || []).map(t => t.id));
    const placeables = (canvas?.tokens?.placeables || []).filter(t => {
      if (!t?.actor) return false;
      if (summonToken && t.id === summonToken.id) return false;
      if (t.document?.flags?.["altarion-aitusa"]?.summonData?.isCoriaSummonToken) return false;
      return true;
    });

    const candidates = placeables
      .map(tok => {
        const distFt = summonToken ? this.getTokenDistanceFt(summonToken, tok) : null;
        const isTargeted = currentUserTargetIds.has(tok.id);
        return {
          token: tok,
          tokenId: tok.id,
          actor: tok.actor,
          uuid: tok.actor?.uuid || tok.document?.uuid || "",
          name: tok.name || tok.actor.name,
          img: tok.document?.texture?.src || tok.actor.img || "icons/svg/mystery-man.svg",
          ac: Number(tok.actor?.system?.attributes?.ac?.value ?? 10),
          distFt,
          isTargeted
        };
      })
      .sort((a, b) => {
        if (a.isTargeted !== b.isTargeted) return a.isTargeted ? -1 : 1;
        return (a.distFt ?? 999) - (b.distFt ?? 999);
      });

    if (candidates.length === 0) {
      ui.notifications?.warn?.(`[${tokenName}] No targetable creature tokens found on the active scene.`);
      return;
    }

    const preselectedTokenId = candidates[0].tokenId;

    const targetsHtml = candidates
      .map(c => {
        const distBadge =
          c.distFt !== null
            ? `<span class="coria-summon-dist-badge ${c.distFt <= 10 ? "is-in-reach" : ""}" style="font-size: 0.69rem; padding: 1px 6px; border-radius: 4px; background: ${
                c.distFt <= 10 ? "rgba(22, 163, 74, 0.3)" : "rgba(71, 85, 105, 0.4)"
              }; border: 1px solid ${
                c.distFt <= 10 ? "#4ade80" : "#94a3b8"
              }; color: ${c.distFt <= 10 ? "#bbf7d0" : "#e2e8f0"};">${c.distFt} ft</span>`
            : "";
        return `
          <label class="coria-creature-pick-row coria-summon-target-row ${c.isTargeted ? "is-targeted" : ""}" data-token-id="${c.tokenId}" style="display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 4px 8px; border-radius: 6px; background: rgba(15, 23, 42, 0.78); border: 1px solid ${
            c.isTargeted ? "#facc15" : "rgba(255, 255, 255, 0.14)"
          }; cursor: pointer; flex-shrink: 0;">
            <div style="display: flex; align-items: center; gap: 7px; min-width: 0;">
              <input type="radio" name="coriaSummonTargetToken" value="${c.tokenId}" ${
                c.tokenId === preselectedTokenId ? "checked" : ""
              } />
              <img class="coria-summon-target-img" src="${c.img}" style="width: 26px; height: 26px; border-radius: 5px; object-fit: cover; border: 1px solid rgba(255,255,255,0.25);" />
              <div style="display: flex; flex-direction: column; text-align: left;">
                <strong class="coria-summon-target-name" style="color: #f8fafc; font-size: 0.8rem;">${foundry.utils.escapeHTML(c.name)}</strong>
                ${
                  c.isTargeted
                    ? `<span class="coria-summon-targeted-lbl" style="color: #fde047; font-size: 0.67rem; font-weight: 700;"><i class="fas fa-crosshairs"></i> Alvo Atual (Targeted)</span>`
                    : ""
                }
              </div>
            </div>
            <div style="display: flex; align-items: center; gap: 5px; flex-shrink: 0;">
              ${distBadge}
            </div>
          </label>
        `;
      })
      .join("");

    const slotSelectHtml = isSpiritualWeapon
      ? `
        <div style="margin-bottom: 7px; text-align: left; flex-shrink: 0;">
          <label class="coria-summon-label is-accent" style="display: block; font-size: 0.73rem; font-weight: 700; color: #fde047; margin-bottom: 3px;">
            Nível do Espaço Conjurado (Escala +1d8 a cada 2 níveis acima do 2º):
          </label>
          <select id="coria-summon-slot-select" class="coria-summon-slot-select" style="width: 100%; padding: 4px 8px; border-radius: 5px; background: #090e1a; color: #f8fafc; border: 1px solid #facc15; font-size: 0.78rem; font-weight: 700;">
            ${[2, 3, 4, 5, 6, 7, 8, 9]
              .map(
                lvl =>
                  `<option value="${lvl}" ${lvl === initialSlotLvl ? "selected" : ""}>${lvl}º Círculo — ${getDamageFormulaForSlot(
                    lvl
                  )} Force</option>`
              )
              .join("")}
          </select>
        </div>
      `
      : "";

    const d = createV2Dialog(
      {
        title: `${tokenName} — Melee Spell Attack (${caster.name})`,
        content: `
          <div class="coria-arcane-box coria-summon-action-box" style="text-align: left; padding: 9px 11px;">
            <div class="coria-summon-action-head" style="display: flex; align-items: center; gap: 9px; margin-bottom: 7px; padding-bottom: 6px; border-bottom: 1px solid rgba(255,255,255,0.12); flex-shrink: 0;">
              <img class="coria-summon-avatar" src="${img}" style="width: 36px; height: 36px; border-radius: 7px; border: 1.5px solid ${
                isSpiritualWeapon ? "#facc15" : "#38bdf8"
              }; object-fit: cover; flex-shrink: 0;" />
              <div>
                <h3 class="coria-summon-title" style="margin: 0; font-size: 0.92rem; color: #ffffff;">${foundry.utils.escapeHTML(tokenName)}</h3>
                <div class="coria-summon-meta" style="font-size: 0.74rem; color: #cbd5e1;">
                  Conjurador: <strong>${foundry.utils.escapeHTML(caster.name)}</strong> &bull;
                  Ataque Mágico: <strong class="coria-hl-info">${spellAttackModStr}</strong> (${abilLabel}) &bull;
                  Dano: <strong id="coria-summon-dmg-preview" class="coria-hl-gold">${getDamageFormulaForSlot(
                    initialSlotLvl
                  )} ${damageTypeLabel}</strong>
                </div>
                ${
                  !isSpiritualWeapon
                    ? `<div class="coria-summon-sub" style="font-size: 0.7rem; color: #7dd3fc; margin-top: 2px;">
                         <i class="fas fa-snowflake"></i> Ao acertar: reduz o deslocamento do alvo em <strong>10 ft</strong> até o início do próximo turno de ${foundry.utils.escapeHTML(
                           caster.name
                         )}.
                       </div>`
                    : ""
                }
                ${inheritedAtkBannerHtml}
              </div>
            </div>

            ${slotSelectHtml}

            <div class="coria-summon-target-section">
              <label class="coria-summon-label" style="display: block; font-size: 0.73rem; font-weight: 700; color: #bae6fd; margin-bottom: 4px; flex-shrink: 0;">
                Selecione o Alvo do Ataque (passe o mouse para destacar no mapa):
              </label>
              <div class="coria-summon-target-list">
                ${targetsHtml}
              </div>
            </div>

            <div style="margin-bottom: 6px; text-align: left; flex-shrink: 0;">
              <label class="coria-summon-label" style="display: block; font-size: 0.73rem; font-weight: 700; color: #bae6fd; margin-bottom: 3px;">
                Bônus Situacional no Ataque (opcional — ex.: +1d4, +1d8, +2):
              </label>
              <input type="text" id="coria-summon-sit-bonus" class="coria-summon-sit-input" placeholder="Ex.: +1d4, +1d8, +2, -1d4" style="width: 100%; padding: 4px 8px; border-radius: 5px; background: #090e1a; color: #f8fafc; border: 1px solid rgba(56, 189, 248, 0.55); font-size: 0.78rem; font-weight: 700;" />
            </div>

            <div style="display: flex; gap: 6px; justify-content: center; margin-top: 3px; flex-shrink: 0;">
              <label class="coria-summon-rollmode-pill is-normal" style="flex: 1; display: flex; align-items: center; justify-content: center; gap: 4px; padding: 5px 6px; border-radius: 6px; background: rgba(15, 23, 42, 0.88); border: 1px solid rgba(148, 163, 184, 0.45); cursor: pointer; font-size: 0.76rem; font-weight: 700; color: #f8fafc;">
                <input type="radio" name="coriaSummonRollMode" value="normal" checked />
                <span>Normal</span>
              </label>
              <label class="coria-summon-rollmode-pill is-adv" style="flex: 1; display: flex; align-items: center; justify-content: center; gap: 4px; padding: 5px 6px; border-radius: 6px; background: rgba(15, 23, 42, 0.88); border: 1px solid rgba(74, 222, 128, 0.5); cursor: pointer; font-size: 0.76rem; font-weight: 700; color: #bbf7d0;">
                <input type="radio" name="coriaSummonRollMode" value="advantage" />
                <span>Vantagem</span>
              </label>
              <label class="coria-summon-rollmode-pill is-dis" style="flex: 1; display: flex; align-items: center; justify-content: center; gap: 4px; padding: 5px 6px; border-radius: 6px; background: rgba(15, 23, 42, 0.88); border: 1px solid rgba(248, 113, 113, 0.5); cursor: pointer; font-size: 0.76rem; font-weight: 700; color: #fecaca;">
                <input type="radio" name="coriaSummonRollMode" value="disadvantage" />
                <span>Desvantagem</span>
              </label>
            </div>
          </div>
        `,
        buttons: {
          attack: {
            icon: '<i class="fas fa-crosshairs"></i>',
            label: `Atacar com ${tokenName}`,
            callback: async (html) => {
              this.clearAllTokenHoverRings();
              const root = html instanceof HTMLElement ? html : html?.[0];
              const chosenTokId =
                root?.querySelector('input[name="coriaSummonTargetToken"]:checked')?.value || preselectedTokenId;
              const rollMode =
                root?.querySelector('input[name="coriaSummonRollMode"]:checked')?.value || "normal";
              const chosenSlotLvl = isSpiritualWeapon
                ? Number(root?.querySelector("#coria-summon-slot-select")?.value || initialSlotLvl)
                : 1;
              const situationalBonus = String(
                root?.querySelector("#coria-summon-sit-bonus")?.value || ""
              ).trim();

              const targetCand = candidates.find(c => c.tokenId === chosenTokId) || candidates[0];
              if (!targetCand) return;

              // Update stored slotLevel on the token if changed
              if (isSpiritualWeapon && chosenSlotLvl !== initialSlotLvl && summonToken?.document?.isOwner) {
                try {
                  await summonToken.document.update({
                    "flags.altarion-aitusa.summonData.slotLevel": chosenSlotLvl
                  });
                } catch (_e) {
                  // ignore
                }
              }

              await this.executeSummonTokenSpellAttack({
                caster,
                summonToken,
                summonType: summonData.summonType,
                tokenName,
                img,
                slotLevel: chosenSlotLvl,
                spellAttackMod,
                situationalBonus,
                damageFormula: getDamageFormulaForSlot(chosenSlotLvl),
                damageType,
                damageTypeLabel,
                targetCand,
                rollMode
              });
            }
          },
          cancel: {
            icon: '<i class="fas fa-times"></i>',
            label: "Cancelar",
            callback: () => {
              this.clearAllTokenHoverRings();
            }
          }
        },
        default: "attack",
        render: (html) => {
          const root = html instanceof HTMLElement ? html : html?.[0];
          if (!root) return;
          root.querySelector('button[data-button="attack"], button[data-action="attack"]')?.classList.add("btn-arcane");
          this.bindTokenHoverHighlightListeners(root, ".coria-creature-pick-row");

          const themeProfile = isSpiritualWeapon ? "summon-spiritual-weapon" : "summon-tentacle-of-the-deeps";
          globalThis.CoriaWindowThemeManager?.bindCustomTheme?.(caster, root, {
            themeKey: themeProfile,
            profileKey: themeProfile,
            windowLabel: tokenName
          });

          const slotSel = root.querySelector("#coria-summon-slot-select");
          const dmgPrev = root.querySelector("#coria-summon-dmg-preview");
          if (slotSel && dmgPrev) {
            slotSel.addEventListener("change", () => {
              const lvl = Number(slotSel.value || initialSlotLvl);
              dmgPrev.textContent = `${getDamageFormulaForSlot(lvl)} ${damageTypeLabel}`;
            });
          }
        },
        close: () => {
          this.clearAllTokenHoverRings();
        }
      },
      {
        classes: [
          "coria-dialog",
          "coria-summon-action-dialog",
          isSpiritualWeapon ? "is-spiritual-weapon" : "is-tentacle"
        ],
        width: 420,
        minWidth: 320,
        minHeight: 280,
        resizable: true,
        persistSizeKey: `summon-action-v2:${summonData.summonType || (isSpiritualWeapon ? "spiritual-weapon" : "tentacle-of-the-deeps")}`
      }
    );
    d.render(true);
  }

  /**
   * Execute the Melee Spell Attack roll for `Spiritual Weapon` or `Tentacle of the Deeps`,
   * post the Attack Roll ChatMessage (tagged as an attack roll so all `CoriaRollLedger` d20 reactions work on it!),
   * and evaluate its Hit / Miss outcome (showing a "Roll Damage" button on Hit instead of auto-rolling damage).
   */
  static async executeSummonTokenSpellAttack({
    caster,
    summonToken,
    summonType,
    tokenName,
    img,
    slotLevel = 2,
    spellAttackMod = 5,
    situationalBonus = "",
    damageFormula = "1d8",
    damageType = "force",
    damageTypeLabel = "Force",
    targetCand,
    rollMode = "normal"
  }) {
    if (!caster || !targetCand?.actor) return;

    // Select the target token on the canvas so dnd5e & reactions see it as the active target
    if (targetCand.token?.setTarget) {
      try {
        targetCand.token.setTarget(true, { user: game.user, releaseOthers: true, groupSelection: false });
      } catch (_e) {
        // ignore
      }
    }

    // Collect inherited caster attack bonuses & one-shot advantage sources (Bless, Bane, Silvery Barbs, etc.)
    const inheritedAtk = this.collectInheritedCasterAttackBonuses({
      caster,
      summonActor: summonToken?.actor || null,
      isMelee: true,
      isSpell: true
    });

    // Resolve Advantage / Disadvantage (including Blur & Silvery Barbs / Fated Step)
    let hasAdv = rollMode === "advantage";
    let hasDis = rollMode === "disadvantage";
    if (this.hasStatus(targetCand.actor, "blur") && !this.getActorBlurImmunityReason(caster)) {
      hasDis = true;
      ui.notifications?.info?.(
        `[Blur] ${targetCand.actor.name} está borrado (Blur) — Desvantagem aplicada ao ataque de ${tokenName}!`
      );
    }
    if (!hasAdv && inheritedAtk.advantageSources.length > 0) {
      const advSrc = inheritedAtk.advantageSources[0];
      hasAdv = true;
      await this.removeStatusEffect(advSrc.actor, advSrc.statusId, { allowGmRelay: true });
      ui.notifications?.info?.(
        `[${advSrc.label}] Vantagem aplicada ao ataque de ${tokenName}!`
      );
    }
    const effectiveRollMode = hasAdv && !hasDis ? "advantage" : hasDis && !hasAdv ? "disadvantage" : "normal";
    const modSign = spellAttackMod >= 0 ? `+ ${spellAttackMod}` : `- ${Math.abs(spellAttackMod)}`;

    let sitExpr = "";
    const cleanSit = String(situationalBonus || "").trim();
    if (cleanSit) {
      sitExpr = /^[+-]/.test(cleanSit) ? cleanSit : `+ ${cleanSit}`;
    }

    const inherited = this.collectInheritedCasterDamageBonuses({
      caster,
      summonToken,
      targetActor: targetCand.actor,
      targetToken: targetCand.token || null,
      isMelee: true,
      isSpell: true,
      primaryDamageType: damageType
    });
    const critThreshold = inherited.critThreshold;

    const rollRes = await this.rollSummonD20Attack({
      effectiveRollMode,
      critThreshold,
      modSign,
      bonusExprs: inheritedAtk.exprs,
      sitExpr,
      cleanSit,
      rollData: caster.getRollData?.() || {},
      label: tokenName
    });
    const atkRoll = rollRes.roll;
    sitExpr = rollRes.usedSitExpr;

    const d20Term =
      atkRoll.terms?.find(t => t?.faces === 20) ||
      atkRoll.dice?.find(d => d?.faces === 20) ||
      null;
    const nat = Number(
      d20Term?.results?.find(r => r.active)?.result ??
        d20Term?.results?.[0]?.result ??
        10
    );
    const total = Number(atkRoll.total ?? 10);
    const targetAc = Number(targetCand.actor?.system?.attributes?.ac?.value ?? targetCand.ac ?? 10);

    const baseDmgPart = { formula: damageFormula, type: damageType, typeLabel: damageTypeLabel };
    const combinedDamageParts = [baseDmgPart, ...inherited.bonusParts];

    const summonAttackContext = {
      summonType,
      tokenName,
      img,
      casterActorId: caster.id,
      casterName: caster.name,
      summonTokenId: summonToken?.id || "",
      slotLevel: Number(slotLevel || 1),
      critThreshold,
      critReasons: inherited.critReasons,
      isMelee: true,
      isSpell: true,
      damageFormula,
      damageType,
      damageTypeLabel,
      damageParts: combinedDamageParts,
      inheritedBonusLabels: inherited.labels,
      targetUuid: targetCand.uuid,
      targetActorId: targetCand.actor.id,
      targetTokenId: targetCand.tokenId,
      targetName: targetCand.name,
      targetAc,
      lastTotal: total,
      lastNat: nat,
      lastSourceLabel: "",
      damageRolled: false,
      rolledFormulaText: "",
      appliedDamage: 0,
      slowApplied: false,
      outcomeCardMsgId: ""
    };

    // Play 60 FPS Summon Token Attack animation (Top Hat lean-charge / Tentacle shake-smash) + synced Trail/Area VFX originating from the summon token!
    try {
      globalThis.CoriaWorkshopVfx?.broadcastAndPlaySummonAttack?.({
        caster,
        summonToken,
        summonType,
        tokenName,
        targetToken: targetCand.token || null,
        targetPoint: targetCand.token?.center || null
      });
    } catch (_vfxErr) {}

    const atkMsg = await atkRoll.toMessage({
      speaker: ChatMessage.getSpeaker({ actor: caster }),
      flavor: `<strong>${foundry.utils.escapeHTML(tokenName)} — Melee Spell Attack</strong> vs <strong>${foundry.utils.escapeHTML(
        targetCand.name
      )}</strong>${
        effectiveRollMode === "advantage"
          ? " (Vantagem)"
          : effectiveRollMode === "disadvantage"
            ? " (Desvantagem)"
            : ""
      }${inheritedAtk.labels.length ? ` <em>[${foundry.utils.escapeHTML(inheritedAtk.labels.join(", "))}]</em>` : ""}${sitExpr ? ` <em>[Bônus: ${foundry.utils.escapeHTML(sitExpr)}]</em>` : ""}`,
      flags: {
        dnd5e: {
          roll: {
            type: "attack"
          },
          targets: [
            {
              name: targetCand.name,
              img: targetCand.img,
              uuid: targetCand.uuid,
              ac: targetAc
            }
          ]
        },
        "altarion-aitusa": {
          isSummonSpellAttack: true,
          summonAttackContext
        }
      }
    });

    await this.evaluateSummonAttackOutcome({
      attackMessage: atkMsg,
      total,
      nat,
      targetAc,
      sourceLabel: ""
    });
  }

  /**
   * Build the HTML for a Spiritual Weapon / Tentacle of the Deeps Hit/Miss Outcome Chat Card.
   * - On Hit before damage is rolled: shows a "Roll Damage" button (clickable by Flinn, Parva, or GM).
   * - On Hit after damage is rolled: displays the rolled damage breakdown, automatic application confirmation,
   *   and toggleable Undo / Re-apply buttons.
   * - On Miss: displays the Miss outcome cleanly.
   */
  static buildSummonOutcomeCardHtml(ctx, { attackMsgId = "", cardMsgId = "", isHit = false, isCrit = false, total = 10, nat = 10, effAc = 10, sourceLabel = "" } = {}) {
    const isTentacle = ctx.summonType === "tentacle-of-the-deeps";
    const isShadow = ctx.summonType === "shadow-horde" || ctx.theme === "shadow";
    const damageRolled = Boolean(ctx.damageRolled && Number(ctx.appliedDamage || 0) > 0);
    const damageTotal = Number(ctx.appliedDamage || 0);
    const doubleDice = f => String(f || "1d8").replace(/(\d+)d(\d+)/gi, (_m, c, faces) => `${Number(c) * 2}d${faces}`);

    const partsList =
      Array.isArray(ctx.damageParts) && ctx.damageParts.length > 0
        ? ctx.damageParts
        : [{ formula: ctx.damageFormula || "1d8", type: ctx.damageType || "force", typeLabel: ctx.damageTypeLabel || "Force" }];
    const displayDamageButtonLabel = partsList
      .map(p => `${isCrit ? doubleDice(p.formula) : p.formula} ${p.typeLabel || ""}`.trim())
      .join(" + ");
    const uniqueTypeLabels = [...new Set(partsList.map(p => p.typeLabel).filter(Boolean))];
    const combinedTypeLabel =
      uniqueTypeLabels.length > 0
        ? uniqueTypeLabels.join(" / ")
        : ctx.damageTypeLabel || "Force";
    const inheritedLineHtml =
      Array.isArray(ctx.inheritedBonusLabels) && ctx.inheritedBonusLabels.length > 0
        ? `<br>&bull; <strong style="color:#c4b5fd;">Bônus de ${foundry.utils.escapeHTML(ctx.casterName || "conjurador")}:</strong> ${ctx.inheritedBonusLabels.map(l => foundry.utils.escapeHTML(l)).join(", ")}`
        : "";

    const modBanner = sourceLabel
      ? `<div style="margin-bottom: 4px; color: #7dd3fc; font-weight: 700;"><i class="fas fa-bolt"></i> Modified by <strong>${foundry.utils.escapeHTML(
          sourceLabel
        )}</strong> &rarr; Total <strong>${total}</strong> (d20 = ${nat})</div>`
      : "";

    let title = "";
    let bodyHtml = "";
    let buttonsHtml = "";

    if (!isHit) {
      title = `${ctx.tokenName} — Attack Missed${sourceLabel ? ` (${sourceLabel})` : ""}`;
      bodyHtml = `
        ${modBanner}
        <strong>${foundry.utils.escapeHTML(ctx.tokenName)}</strong> missed <strong>${foundry.utils.escapeHTML(
          ctx.targetName
        )}</strong> (<strong class="coria-hl-failure">Attack ${total}</strong>).
      `;
    } else if (!damageRolled) {
      title = `${ctx.tokenName} — ${isCrit ? "Critical Hit!" : "Attack Hit!"}`;
      bodyHtml = `
        ${modBanner}
        <strong>${foundry.utils.escapeHTML(ctx.tokenName)}</strong> hit <strong>${foundry.utils.escapeHTML(
          ctx.targetName
        )}</strong> (<strong class="coria-hl-success">Attack ${total}</strong>${
          isCrit
            ? ` — <strong class="coria-hl-gold">CRITICAL!${
                Array.isArray(ctx.critReasons) && ctx.critReasons.length && nat < 20
                  ? ` (${foundry.utils.escapeHTML(ctx.critReasons[0])})`
                  : ""
              }</strong>`
            : ""
        })!
        ${inheritedLineHtml}
        ${
          isTentacle
            ? `<br>&bull; <strong class="coria-hl-info">Tentacle of the Deeps:</strong> <strong>${foundry.utils.escapeHTML(
                ctx.targetName
              )}</strong>'s movement speed is reduced by <strong>10 feet</strong> until the start of <strong>${foundry.utils.escapeHTML(
                ctx.casterName
              )}</strong>'s next turn!`
            : ""
        }
        ${
          ctx.secondarySaveNote
            ? `<br>&bull; <strong style="color:#d8b4fe;">${foundry.utils.escapeHTML(ctx.secondarySaveNote)}</strong>`
            : ""
        }
      `;
      buttonsHtml = `
        <button type="button" class="coria-min-card-btn-primary coria-summon-roll-dmg-btn"
                data-attack-msg-id="${attackMsgId}"
                data-card-msg-id="${cardMsgId}">
          <i class="fas fa-dice-d20"></i> Roll Damage (${foundry.utils.escapeHTML(displayDamageButtonLabel)})
        </button>
      `;
    } else {
      title = `${ctx.tokenName} — ${isCrit ? "Critical Hit!" : "Attack Hit!"} (${damageTotal} ${combinedTypeLabel})`;
      const breakdownLine = ctx.rolledFormulaText
        ? `<div class="coria-summon-roll-breakdown"><i class="fas fa-dice"></i> Roll: <code>${foundry.utils.escapeHTML(
            ctx.rolledFormulaText
          )}</code> &rarr; <strong class="coria-summon-dmg-val"><span class="coria-custom-dmg-num">${damageTotal}</span> ${foundry.utils.escapeHTML(
            combinedTypeLabel
          )}</strong></div>`
        : "";
      bodyHtml = `
        ${modBanner}
        <strong>${foundry.utils.escapeHTML(ctx.tokenName)}</strong> hit <strong>${foundry.utils.escapeHTML(
          ctx.targetName
        )}</strong> (<strong class="coria-hl-success">Attack ${total}</strong>) and automatically applied <strong><span class="coria-custom-dmg-num">${damageTotal}</span> ${foundry.utils.escapeHTML(
          combinedTypeLabel
        )} damage</strong>!
        ${breakdownLine}
        ${inheritedLineHtml}
        ${
          isTentacle
            ? `<br>&bull; <strong class="coria-hl-info">Tentacle of the Deeps:</strong> <strong>${foundry.utils.escapeHTML(
                ctx.targetName
              )}</strong>'s movement speed is reduced by <strong>10 feet</strong> until the start of <strong>${foundry.utils.escapeHTML(
                ctx.casterName
              )}</strong>'s next turn!`
            : ""
        }
        ${
          ctx.secondarySaveNote
            ? `<br>&bull; <strong style="color:#d8b4fe;">${foundry.utils.escapeHTML(ctx.secondarySaveNote)}</strong>`
            : ""
        }
      `;
      buttonsHtml = `
        <button type="button" class="coria-min-card-btn-secondary coria-summon-atk-undo-btn"
                data-target-uuid="${ctx.targetUuid}"
                data-target-actor-id="${ctx.targetActorId}"
                data-damage="${damageTotal}"
                data-summon-label="${foundry.utils.escapeHTML(ctx.tokenName)}"
                data-remove-slow="${isTentacle ? "true" : "false"}">
          <i class="fas fa-undo"></i> Undo (+${damageTotal} HP${isTentacle ? " & Speed" : ""})
        </button>
        <button type="button" class="coria-min-card-btn-primary coria-summon-atk-reapply-btn"
                data-target-uuid="${ctx.targetUuid}"
                data-target-actor-id="${ctx.targetActorId}"
                data-damage="${damageTotal}"
                data-damage-type="${ctx.damageType}"
                data-summon-label="${foundry.utils.escapeHTML(ctx.tokenName)}"
                data-apply-slow="${isTentacle ? "true" : "false"}"
                data-caster-actor-id="${ctx.casterActorId}"
                disabled>
          <i class="fas fa-bolt"></i> Re-apply (${damageTotal} ${foundry.utils.escapeHTML(combinedTypeLabel)})
        </button>
      `;
    }

    const headerIcon = isShadow ? "fa-skull" : isTentacle ? "fa-water" : "fa-hat-wizard";
    const cardExtraCls = isShadow ? " coria-shadow-chat-card" : "";
    const hdrExtraCls = isShadow ? " coria-shadow-chat-header" : "";
    const bodyExtraCls = isShadow ? " coria-shadow-chat-body" : "";

    return `
      <div class="altarion-aitusa-ward-chat-tag altarion-arcane-armor-chat-card${cardExtraCls}">
        <div class="altarion-ward-header${hdrExtraCls}">
          <i class="fas ${headerIcon}"></i>
          <span>${foundry.utils.escapeHTML(title)}</span>
        </div>
        <div class="altarion-ward-body${bodyExtraCls}">
          ${bodyHtml}
        </div>
        ${buttonsHtml ? `<div class="altarion-arcane-armor-btn-row" style="flex-wrap:wrap;">${buttonsHtml}</div>` : ""}
      </div>
    `;
  }

  /**
   * Evaluate (or re-evaluate after a `CoriaRollLedger` reaction like `Portent`, `Lucky`, `Paths of Destiny`,
   * `Silvery Barbs`, or `Shield`) a `Spiritual Weapon` or `Tentacle of the Deeps` attack roll!
   */
  static async evaluateSummonAttackOutcome({
    attackMessage,
    total,
    nat,
    targetAc = null,
    sourceLabel = ""
  }) {
    if (!attackMessage) return;
    const ctx = foundry.utils.deepClone(attackMessage.flags?.["altarion-aitusa"]?.summonAttackContext);
    if (!ctx) return;

    const caster = game.actors?.get(ctx.casterActorId) || null;
    const effAc = Number.isFinite(Number(targetAc)) ? Number(targetAc) : Number(ctx.targetAc || 10);
    ctx.targetAc = effAc;
    ctx.lastTotal = Number(total);
    ctx.lastNat = Number(nat);
    ctx.lastSourceLabel = sourceLabel || "";

    const critThreshold = Math.clamp(Number(ctx.critThreshold || 20), 2, 20);
    const isCrit = Number(nat) >= critThreshold;
    const isFumble = Number(nat) === 1;
    const isHit = isCrit || (!isFumble && Number(total) >= effAc);
    const isTentacle = ctx.summonType === "tentacle-of-the-deeps";

    // Case 1: Previously Hit, Now Missed (e.g. after Shield / Silvery Barbs / Portent) -> Revert damage & speed reduction!
    if (!isHit && (Number(ctx.appliedDamage || 0) > 0 || ctx.slowApplied)) {
      const prevDmg = Number(ctx.appliedDamage || 0);
      await this.undoSummonAttackEffect({
        targetUuid: ctx.targetUuid,
        targetActorId: ctx.targetActorId,
        damage: prevDmg,
        summonLabel: ctx.tokenName,
        removeSlow: Boolean(ctx.slowApplied)
      });
      ctx.appliedDamage = 0;
      ctx.damageRolled = false;
      ctx.rolledFormulaText = "";
      ctx.slowApplied = false;
    }

    // Case 2: Hit! For Tentacle of the Deeps, apply -10 ft Speed immediately on hit (damage awaits the Roll Damage button!)
    if (isHit && isTentacle && !ctx.slowApplied) {
      await this.applySummonAttackEffect({
        targetUuid: ctx.targetUuid,
        targetActorId: ctx.targetActorId,
        damage: 0,
        damageType: ctx.damageType,
        summonLabel: ctx.tokenName,
        applySlow: true,
        casterActorId: ctx.casterActorId
      });
      ctx.slowApplied = true;
    }

    const existingCard = ctx.outcomeCardMsgId ? game.messages?.get(ctx.outcomeCardMsgId) : null;
    if (existingCard) {
      const cardContent = this.buildSummonOutcomeCardHtml(ctx, {
        attackMsgId: attackMessage.id,
        cardMsgId: existingCard.id,
        isHit,
        isCrit,
        total,
        nat,
        effAc,
        sourceLabel
      });
      if (existingCard.isOwner) {
        await existingCard.update({ content: cardContent });
      } else if (game.socket && game.users?.activeGM) {
        game.socket.emit("module.altarion-aitusa", {
          type: "coriaUpdateSummonCardMessages",
          params: {
            cardMsgId: existingCard.id,
            cardContent,
            attackMsgId: attackMessage.id,
            summonAttackContext: ctx
          }
        });
      }
    } else {
      const initialContent = this.buildSummonOutcomeCardHtml(ctx, {
        attackMsgId: attackMessage.id,
        cardMsgId: "",
        isHit,
        isCrit,
        total,
        nat,
        effAc,
        sourceLabel
      });
      const created = await ChatMessage.create({
        speaker: caster ? ChatMessage.getSpeaker({ actor: caster }) : ChatMessage.getSpeaker(),
        content: initialContent
      });
      if (created?.id) {
        ctx.outcomeCardMsgId = created.id;
        const finalizedContent = this.buildSummonOutcomeCardHtml(ctx, {
          attackMsgId: attackMessage.id,
          cardMsgId: created.id,
          isHit,
          isCrit,
          total,
          nat,
          effAc,
          sourceLabel
        });
        await created.update({ content: finalizedContent });
      }
    }

    if (attackMessage.isOwner && attackMessage.update) {
      await attackMessage.update({
        "flags.altarion-aitusa.summonAttackContext": ctx
      });
    }
  }

  /**
   * Triggered when Flinn, Parva, or the GM clicks the "Roll Damage" button on a Spiritual Weapon /
   * Tentacle of the Deeps Hit card:
   * - Opens Foundry dnd5e's standard Damage Roll Configuration Dialog (`DamageRoll.build`) with `{ create: false }`
   *   so NO default damage roll message is sent to chat.
   * - Automatically applies the rolled damage to the target (directly or via GM socket).
   * - Edits the Hit card in-place to show the rolled damage breakdown and Undo/Re-apply controls!
   */
  static async rollSummonHitDamageFromCard(attackMsgId, cardMsgId) {
    const attackMessage = attackMsgId ? game.messages?.get(attackMsgId) : null;
    if (!attackMessage) {
      ui.notifications?.warn?.("Could not find the originating attack message for this damage roll.");
      return;
    }
    const ctx = foundry.utils.deepClone(attackMessage.flags?.["altarion-aitusa"]?.summonAttackContext);
    if (!ctx) return;

    const caster = game.actors?.get(ctx.casterActorId) || null;
    const shadowActor = ctx.shadowActorId ? game.actors?.get(ctx.shadowActorId) : null;
    const canRoll = Boolean(game.user?.isGM || caster?.isOwner || shadowActor?.isOwner);
    if (!canRoll) {
      ui.notifications?.warn?.(
        `Apenas ${ctx.casterName || "o conjurador"} ou o Mestre pode rolar o dano de ${ctx.tokenName}!`
      );
      return;
    }

    if (ctx.damageRolled && Number(ctx.appliedDamage || 0) > 0) return;

    const nat = Number(ctx.lastNat ?? 10);
    const total = Number(ctx.lastTotal ?? 10);
    const effAc = Number(ctx.targetAc ?? 10);
    const critThreshold = Math.clamp(Number(ctx.critThreshold || 20), 2, 20);
    const isCrit = nat >= critThreshold;
    const isTentacle = ctx.summonType === "tentacle-of-the-deeps";
    const isShadow = ctx.summonType === "shadow-horde" || ctx.theme === "shadow";
    const rollSubject = isShadow ? shadowActor || caster : caster;

    const partsToRoll =
      Array.isArray(ctx.damageParts) && ctx.damageParts.length > 0
        ? ctx.damageParts
        : [
            {
              formula: ctx.damageFormula || "1d8",
              type: ctx.damageType || "force",
              typeLabel: ctx.damageTypeLabel || "Force"
            }
          ];

    let evaluatedRolls = [];
    try {
      const DamageRollCls = CONFIG.Dice?.DamageRoll;
      if (DamageRollCls && typeof DamageRollCls.build === "function") {
        const critReasonText = isCrit
          ? (Array.isArray(ctx.critReasons) && ctx.critReasons.length && nat < 20
              ? ctx.critReasons.join(", ")
              : `Natural ${nat}`)
          : "";
        const rolls = await DamageRollCls.build(
          {
            rolls: partsToRoll.map(p => ({
              parts: [p.formula || "1d8"],
              data: rollSubject?.getRollData?.() || {},
              options: {
                type: p.type || ctx.damageType || "force",
                types: [p.type || ctx.damageType || "force"],
                properties: isShadow ? [] : ["mgc"],
                ...(p.options || {}),
                isCritical: false
              }
            })),
            isCritical: false,
            _coriaSmartDamage: {
              isCritical: isCrit,
              critReason: critReasonText,
              d20Val: nat,
              critThreshold,
              allowCritical: true,
              autoDetected: true
            },
            subject: rollSubject
          },
          {
            configure: true,
            options: {
              defaultButton: isCrit ? "critical" : "normal",
              title: `${ctx.tokenName} — Damage Roll (${[...new Set(partsToRoll.map(p => p.typeLabel).filter(Boolean))].join(" / ") || ctx.damageTypeLabel || "Force"})`
            }
          },
          {
            create: false
          }
        );
        evaluatedRolls = Array.isArray(rolls) ? rolls.filter(Boolean) : rolls ? [rolls] : [];
      } else {
        for (const p of partsToRoll) {
          let rollFormula = p.formula || "1d8";
          if (isCrit) {
            rollFormula = rollFormula.replace(/(\d+)d(\d+)/gi, (_m, c, f) => `${Number(c) * 2}d${f}`);
          }
          const r = await new Roll(rollFormula, rollSubject?.getRollData?.() || {}).evaluate();
          r.options = { ...(r.options || {}), type: p.type || ctx.damageType || "force" };
          evaluatedRolls.push(r);
        }
      }
    } catch (_e) {
      // User closed/cancelled the standard Damage Roll Dialog
      return;
    }

    if (!evaluatedRolls.length || typeof evaluatedRolls[0]?.total !== "number") return;

    // Show Dice So Nice 3D roll animation without posting a separate default chat message
    try {
      if (game.dice3d) {
        for (const r of evaluatedRolls) {
          await game.dice3d.showForRoll(r, game.user, true);
        }
      }
    } catch (_e) {
      // ignore
    }

    const usedPartIdx = new Set();
    const matchPartMeta = (r, idx) => {
      const ro = r?.options || {};
      const byFlag = partsToRoll.findIndex((p, i) => {
        if (usedPartIdx.has(i) || !p?.options) return false;
        if (ro.coriaHexDamage && p.options.coriaHexDamage) return true;
        if (ro.coriaInheritedHexCurse && p.options.coriaInheritedHexCurse) return true;
        if (ro.coriaInheritedSpiritShroud && p.options.coriaInheritedSpiritShroud) return true;
        if (ro.coriaInheritedStrength && p.options.coriaInheritedStrength) return true;
        if (ro.coriaInheritedEffectId && p.options.coriaInheritedEffectId === ro.coriaInheritedEffectId) return true;
        return false;
      });
      if (byFlag >= 0) {
        usedPartIdx.add(byFlag);
        return partsToRoll[byFlag];
      }
      if (!usedPartIdx.has(idx) && partsToRoll[idx] && (!ro.type || !partsToRoll[idx].type || partsToRoll[idx].type === ro.type)) {
        usedPartIdx.add(idx);
        return partsToRoll[idx];
      }
      return {};
    };

    const rolledWasCrit = evaluatedRolls.some(r => Boolean(r?.isCritical));
    const perPartResults = evaluatedRolls.map((r, idx) => {
      const partMeta = matchPartMeta(r, idx);
      const val = Math.max(0, Number(r.total || 0));
      const dType = r.options?.type || partMeta.type || ctx.damageType || "force";
      const dLabel =
        partMeta.typeLabel ||
        CONFIG.DND5E?.damageTypes?.[dType]?.label ||
        (dType ? dType.charAt(0).toUpperCase() + dType.slice(1) : ctx.damageTypeLabel || "Force");
      const sourceTag =
        partMeta.label ||
        (r.options?.coriaHexDamage ? "Hex" : r.options?.coriaInheritedHexCurse ? "Hexblade's Curse" : "");
      const suffix = sourceTag ? `${dLabel} — ${sourceTag}` : dLabel;
      return {
        total: val,
        type: dType,
        typeLabel: dLabel,
        text: `${r.formula || partMeta.formula} = ${r.result || val}${evaluatedRolls.length > 1 || sourceTag ? ` (${suffix})` : ""}`
      };
    });

    const damageTotal = Math.max(
      1,
      perPartResults.reduce((s, p) => s + p.total, 0)
    );
    const rolledFormulaText = perPartResults.map(p => p.text).join(" + ");

    const targetActorPre = await this.resolveActorFromUuidOrId(ctx.targetUuid, ctx.targetActorId);
    const RL = globalThis.CoriaRollLedger;
    const beforeLayers =
      targetActorPre && RL?.captureActorVitalLayers ? RL.captureActorVitalLayers(targetActorPre) : null;
    const preHp = Number(targetActorPre?.system?.attributes?.hp?.value ?? 0);
    const preTemp = Number(targetActorPre?.system?.attributes?.hp?.temp ?? 0);

    for (let i = 0; i < perPartResults.length; i++) {
      const pr = perPartResults[i];
      if (pr.total <= 0 && !(isTentacle && i === 0)) continue;
      await this.applySummonAttackEffect({
        targetUuid: ctx.targetUuid,
        targetActorId: ctx.targetActorId,
        damage: pr.total,
        damageType: pr.type,
        summonLabel: ctx.tokenName,
        applySlow: i === 0 && isTentacle && !ctx.slowApplied,
        casterActorId: ctx.casterActorId
      });
    }

    const targetActorPost = await this.resolveActorFromUuidOrId(ctx.targetUuid, ctx.targetActorId);
    const afterLayers =
      targetActorPost && RL?.captureActorVitalLayers ? RL.captureActorVitalLayers(targetActorPost) : null;
    const summonDamageLayers =
      beforeLayers && afterLayers && RL?.computeDamageLayersDiff
        ? RL.computeDamageLayersDiff(beforeLayers, afterLayers, damageTotal)
        : null;

    ctx.damageRolled = true;
    ctx.appliedDamage = damageTotal;
    ctx.rolledFormulaText = rolledFormulaText;
    if (isTentacle) ctx.slowApplied = true;

    const coriaCustomDamage = {
      cardKind: "summon-attack",
      sourceName: ctx.tokenName,
      attackerActorId: caster?.id || ctx.casterActorId || "",
      attackerUuid: caster?.uuid || "",
      attackerName: ctx.casterName || caster?.name || ctx.tokenName,
      targetActorId: targetActorPre?.id || ctx.targetActorId || "",
      targetUuid: targetActorPre?.uuid || ctx.targetUuid || "",
      targetName: ctx.targetName,
      damageType: ctx.damageType || "force",
      damageTypeLabel: ctx.damageTypeLabel || "Force",
      origDamage: damageTotal,
      currentDamage: damageTotal,
      autoApplied: true,
      preHp,
      preTemp,
      damageLayers: summonDamageLayers
    };

    const targetCardId = cardMsgId || ctx.outcomeCardMsgId;
    const cardMsg = targetCardId ? game.messages?.get(targetCardId) : null;
    const updatedHtml = this.buildSummonOutcomeCardHtml(ctx, {
      attackMsgId: attackMessage.id,
      cardMsgId: targetCardId,
      isHit: true,
      isCrit: rolledWasCrit,
      total,
      nat,
      effAc,
      sourceLabel: ctx.lastSourceLabel || ""
    });

    if (cardMsg?.isOwner) {
      await cardMsg.update({
        content: updatedHtml,
        "flags.altarion-aitusa.coriaCustomDamage": coriaCustomDamage
      });
      if (attackMessage.isOwner) {
        await attackMessage.update({ "flags.altarion-aitusa.summonAttackContext": ctx });
      }
    } else if (game.socket && game.users?.activeGM) {
      game.socket.emit("module.altarion-aitusa", {
        type: "coriaUpdateSummonCardMessages",
        params: {
          cardMsgId: targetCardId,
          cardContent: updatedHtml,
          coriaCustomDamage,
          attackMsgId: attackMessage.id,
          summonAttackContext: ctx
        }
      });
    }
  }

  static async applySummonAttackEffect({
    targetUuid = "",
    targetActorId = "",
    damage = 0,
    damageType = "force",
    summonLabel = "Spiritual Weapon",
    applySlow = false,
    casterActorId = ""
  }) {
    const targetActor = await this.resolveActorFromUuidOrId(targetUuid, targetActorId);
    if (targetActor?.isOwner) {
      await this._gmApplySummonAttackEffectPayload({
        targetUuid,
        targetActorId,
        damage,
        damageType,
        summonLabel,
        applySlow,
        casterActorId
      });
    } else if (game.socket && game.users?.activeGM) {
      game.socket.emit("module.altarion-aitusa", {
        type: "coriaApplySummonAttackEffect",
        params: {
          targetUuid,
          targetActorId,
          damage,
          damageType,
          summonLabel,
          applySlow,
          casterActorId
        }
      });
    }
  }

  static async undoSummonAttackEffect({
    targetUuid = "",
    targetActorId = "",
    damage = 0,
    summonLabel = "Spiritual Weapon",
    removeSlow = false,
    cardMsgId = ""
  }) {
    const targetActor = await this.resolveActorFromUuidOrId(targetUuid, targetActorId);
    if (targetActor?.isOwner) {
      await this._gmUndoSummonAttackEffectPayload({
        targetUuid,
        targetActorId,
        damage,
        summonLabel,
        removeSlow,
        cardMsgId
      });
    } else if (game.socket && game.users?.activeGM) {
      game.socket.emit("module.altarion-aitusa", {
        type: "coriaUndoSummonAttackEffect",
        params: {
          targetUuid,
          targetActorId,
          damage,
          summonLabel,
          removeSlow,
          cardMsgId
        }
      });
    }
  }

  static async _gmApplySummonAttackEffectPayload({
    targetUuid = "",
    targetActorId = "",
    damage = 0,
    damageType = "force",
    summonLabel = "Spiritual Weapon",
    applySlow = false,
    casterActorId = ""
  }) {
    const targetActor = await this.resolveActorFromUuidOrId(targetUuid, targetActorId);
    if (!targetActor || !targetActor.isOwner) return;

    const dmgVal = Math.max(0, Number(damage || 0));
    if (dmgVal > 0) {
      await this.applyRetaliationDamageToTarget({
        attackerUuid: targetUuid,
        attackerActorId: targetActor.id,
        damage: dmgVal,
        damageType,
        armorLabel: summonLabel
      });
    }

    if (applySlow) {
      const caster = (casterActorId && game.actors?.get(casterActorId)) || this.getParvaActor();
      await this.applyOrUpdateStatusEffect(targetActor, {
        statusId: "tentacle-of-the-deeps-slow",
        name: "Tentacle of the Deeps (-10 ft Speed)",
        img: "modules/altarion-aitusa/flinn_icons/tentacle-of-the-deeps-spectral.jpg",
        description: `<p>Hit by <strong>${caster?.name || "Parva"}</strong>'s <strong>Tentacle of the Deeps</strong>: Your movement speed is reduced by <strong>10 feet</strong> until the start of ${caster?.name || "Parva"}'s next turn.</p>`,
        changes: [
          {
            key: "system.attributes.movement.walk",
            mode: CONST.ACTIVE_EFFECT_MODES.ADD,
            value: "-10",
            priority: 20
          }
        ],
        durationRounds: 1,
        durationTurns: 1,
        expiresAtStartOfTurnOf: caster?.id || casterActorId,
        extraFlags: {
          isTentacleOfTheDeepsSlow: true,
          casterActorId: caster?.id || casterActorId
        }
      });
    }
  }

  static async _gmUndoSummonAttackEffectPayload({
    targetUuid = "",
    targetActorId = "",
    damage = 0,
    summonLabel = "Spiritual Weapon",
    removeSlow = false,
    cardMsgId = ""
  }) {
    const targetActor = await this.resolveActorFromUuidOrId(targetUuid, targetActorId);
    if (!targetActor || !targetActor.isOwner) return;

    const cardMessage = cardMsgId ? game.messages?.get(cardMsgId) : null;
    const dmgVal = Math.max(0, Number(damage || 0));
    if (dmgVal > 0) {
      await this.undoRetaliationDamageOnTarget({
        attackerUuid: targetUuid,
        attackerActorId: targetActor.id,
        damage: dmgVal,
        armorLabel: summonLabel,
        damageMessage: cardMessage
      });
    }

    if (removeSlow) {
      await this.removeStatusEffect(targetActor, "tentacle-of-the-deeps-slow");
    }
  }

}
