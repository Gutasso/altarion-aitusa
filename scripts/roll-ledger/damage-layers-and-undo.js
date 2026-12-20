/**
 * CoriaRollLedger Domain Slice: DamageLayersAndUndoMixin
 */

const MODULE_ID = "altarion-aitusa";

export class DamageLayersAndUndoMixin {
  /* -------------------------------------------------------------------------- */
  /*  LAYERED DAMAGE TRACKING & REVERSAL ENGINE (Arcane Ward -> Temp HP -> HP)  */
  /* -------------------------------------------------------------------------- */

  static _actorDamageLayerHistory = new Map();

  /**
   * Capture a live snapshot of an actor's damage-absorbing layers (Arcane Ward, Temporary HP, HP).
   */
  static captureActorVitalLayers(actor) {
    if (!actor) {
      return {
        actorId: "",
        actorUuid: "",
        hp: 0,
        maxHp: 0,
        temp: 0,
        ward: 0,
        wardMax: 0,
        wardActive: false
      };
    }
    const AM = globalThis.AltarionAutomationManager;
    const isAltarion = Boolean(AM?.isAltarion?.(actor));
    const wardState = isAltarion ? AM.getArcaneWardState?.(actor) : null;
    const hpVal = Number(actor.system?.attributes?.hp?.value ?? 0);
    const maxHp = Number(
      actor.system?.attributes?.hp?.effectiveMax || actor.system?.attributes?.hp?.max || hpVal
    );
    const tempVal = Number(actor.system?.attributes?.hp?.temp ?? 0);
    const wardVal = wardState?.eligible && wardState?.active ? Number(wardState.current ?? 0) : 0;
    const wardMax = wardState?.eligible ? Number(wardState.max ?? 0) : 0;
    return {
      actorId: actor.id || "",
      actorUuid: actor.uuid || "",
      hp: hpVal,
      maxHp,
      temp: tempVal,
      ward: wardVal,
      wardMax,
      wardActive: Boolean(wardState?.eligible && wardState?.active)
    };
  }

  /**
   * Compute the exact damage absorbed by each vital layer (`Arcane Ward`, `Temp HP`, `HP`)
   * between a `before` and `after` vital snapshot, including whether Ward or Temp HP hit 0!
   */
  static computeDamageLayersDiff(before, after, expectedTotal = 0) {
    const wardBefore = Math.max(0, Number(before?.ward ?? 0));
    const wardAfter = Math.max(0, Number(after?.ward ?? 0));
    const wardMax = Math.max(0, Number(before?.wardMax ?? after?.wardMax ?? 0));
    const wardActive = Boolean(before?.wardActive || after?.wardActive || wardBefore > 0);
    const wardAbsorbed = Math.max(0, wardBefore - wardAfter);

    const tempBefore = Math.max(0, Number(before?.temp ?? 0));
    const tempAfter = Math.max(0, Number(after?.temp ?? 0));
    const tempAbsorbed = Math.max(0, tempBefore - tempAfter);

    const hpBefore = Math.max(0, Number(before?.hp ?? 0));
    const hpAfter = Math.max(0, Number(after?.hp ?? 0));
    const hpLost = Math.max(0, hpBefore - hpAfter);

    const measuredTotal = wardAbsorbed + tempAbsorbed + hpLost;
    return {
      timestamp: Date.now(),
      wardBefore,
      wardAfter,
      wardMax,
      wardActive,
      wardReducedToZero: wardBefore > 0 && wardAfter === 0,
      wardAbsorbed,
      tempBefore,
      tempAfter,
      tempReducedToZero: tempBefore > 0 && tempAfter === 0,
      tempAbsorbed,
      hpBefore,
      hpAfter,
      hpLost,
      totalApplied: measuredTotal > 0 ? measuredTotal : Math.max(0, Number(expectedTotal || 0)),
      remainingWardToUndo: wardAbsorbed,
      remainingTempToUndo: tempAbsorbed,
      remainingHpToUndo: hpLost
    };
  }

  /**
   * Store a damage-layer event in the per-actor ring buffer (last 15 events) so Undo buttons
   * and Roll Ledger reactions always know if Arcane Ward or Temp HP absorbed (or got reduced to 0 by) that hit.
   */
  static pushActorDamageLayerEvent(actor, layerEvent, messageId = "") {
    if (!actor || !layerEvent) return;
    const total =
      Number(layerEvent.wardAbsorbed || 0) +
      Number(layerEvent.tempAbsorbed || 0) +
      Number(layerEvent.hpLost || 0);
    if (total <= 0) return;

    const entry = {
      ...foundry.utils.deepClone(layerEvent),
      messageId: messageId || layerEvent.messageId || "",
      timestamp: Number(layerEvent.timestamp || Date.now())
    };
    const keys = [actor.uuid, !actor.isToken ? actor.id : null].filter(Boolean);
    for (const k of keys) {
      let arr = this._actorDamageLayerHistory.get(k);
      if (!Array.isArray(arr)) {
        arr = [];
        this._actorDamageLayerHistory.set(k, arr);
      }
      // Deduplicate identical event recorded within 350ms (e.g. both preUpdateActor and custom card wrapper)
      const prev = arr[arr.length - 1];
      if (
        prev &&
        Math.abs(entry.timestamp - prev.timestamp) < 350 &&
        prev.wardAbsorbed === entry.wardAbsorbed &&
        prev.tempAbsorbed === entry.tempAbsorbed &&
        prev.hpLost === entry.hpLost &&
        prev.hpAfter === entry.hpAfter &&
        prev.tempAfter === entry.tempAfter &&
        prev.wardAfter === entry.wardAfter
      ) {
        if (entry.messageId && !prev.messageId) prev.messageId = entry.messageId;
        continue;
      }
      arr.push(entry);
      if (arr.length > 15) arr.splice(0, arr.length - 15);
    }
  }

  /**
   * Locate the best matching `damageLayers` record for `actor` (checking explicit `damageLayers`,
   * `damageMessage.flags.coriaCustomDamage.damageLayers`, `damageLedger.actorsState`, and `_actorDamageLayerHistory`).
   */
  static findBestDamageLayerEvent(actor, { damageMessage = null, damageLayers = null, amount = 0 } = {}) {
    if (damageLayers && typeof damageLayers === "object") {
      return { source: "explicit", layers: damageLayers };
    }

    const customDmg = damageMessage?.flags?.[MODULE_ID]?.coriaCustomDamage;
    if (customDmg?.damageLayers) {
      return { source: "custom-msg", layers: customDmg.damageLayers };
    }

    const ledger = damageMessage ? this.getDamageLedger(damageMessage) : null;
    if (ledger?.actorsState && actor) {
      const st = ledger.actorsState[actor.uuid] || ledger.actorsState[actor.id];
      if (st?.damageLayers) {
        return { source: "damage-ledger", layers: st.damageLayers };
      }
    }

    if (actor) {
      const keys = [actor.uuid, !actor.isToken ? actor.id : null].filter(Boolean);
      const now = Date.now();
      for (const k of keys) {
        const arr = this._actorDamageLayerHistory.get(k);
        if (!Array.isArray(arr) || arr.length === 0) continue;
        // Prefer exact messageId match first
        if (damageMessage?.id) {
          const byMsg = [...arr]
            .reverse()
            .find(
              e =>
                e.messageId === damageMessage.id &&
                e.remainingWardToUndo + e.remainingTempToUndo + e.remainingHpToUndo > 0
            );
          if (byMsg) return { source: "history", layers: byMsg };
        }
        // Prefer exact amount match within 10 minutes
        if (amount > 0) {
          const byAmt = [...arr]
            .reverse()
            .find(
              e =>
                now - (e.timestamp || 0) < 600000 &&
                e.remainingWardToUndo + e.remainingTempToUndo + e.remainingHpToUndo > 0 &&
                (e.totalApplied === amount ||
                  e.remainingWardToUndo + e.remainingTempToUndo + e.remainingHpToUndo === amount)
            );
          if (byAmt) return { source: "history", layers: byAmt };
        }
        // Fallback: most recent event with remaining undoable layers within 5 minutes
        const latest = [...arr]
          .reverse()
          .find(
            e =>
              now - (e.timestamp || 0) < 300000 &&
              e.remainingWardToUndo + e.remainingTempToUndo + e.remainingHpToUndo > 0
          );
        if (latest) return { source: "history", layers: latest };
      }
    }

    return { source: "none", layers: null };
  }

  /**
   * Format a concise human-readable breakdown string of restored layers (e.g. "+6 Arcane Ward, +5 Temp HP, +4 HP").
   */
  static formatRestoredLayersSummary({ wardRestored = 0, tempRestored = 0, hpRestored = 0 } = {}) {
    const parts = [];
    if (wardRestored > 0) parts.push(`+${wardRestored} Arcane Ward`);
    if (tempRestored > 0) parts.push(`+${tempRestored} Temp HP`);
    if (hpRestored > 0) parts.push(`+${hpRestored} HP`);
    return parts.length > 0 ? parts.join(", ") : "+0 HP";
  }

  /**
   * Layer-aware damage reversal on `actor`:
   * 1. Restores Altarion's Arcane Ward if it absorbed damage (including if it was reduced to 0 HP by that hit!)
   * 2. Restores Temporary Hit Points if Temp HP absorbed damage (including if Temp HP was reduced to 0 by that hit!)
   * 3. Restores regular Hit Points for any remaining/overflow damage.
   *
   * Modes:
   * - `onlyHp: true` -> strictly restores HP only (used for Dark Vitality Necrotic/Poison Absorption undo).
   * - `mode: "undo"` -> restores exact lost layers up to `amount` (Ward -> Temp HP -> HP).
   * - `mode: "reaction-reduction"` -> reverses partial damage reduction so resulting state matches taking `(D - amount)` originally!
   */
  static async revertActorDamageLayered(
    actor,
    amount,
    { mode = "undo", damageMessage = null, damageLayers = null, onlyHp = false, persistMessageUpdate = false } = {}
  ) {
    const refund = Math.max(0, Math.floor(Number(amount || 0)));
    if (!actor || refund <= 0 || !actor.isOwner) {
      return {
        applied: false,
        wardRestored: 0,
        tempRestored: 0,
        hpRestored: 0,
        totalRestored: 0,
        summaryText: "+0 HP"
      };
    }

    const AM = globalThis.AltarionAutomationManager;
    const isAltarion = Boolean(AM?.isAltarion?.(actor));
    const wardState = isAltarion ? AM.getArcaneWardState?.(actor) : null;
    const curWard = wardState?.eligible && wardState?.active ? Number(wardState.current ?? 0) : 0;
    const maxWard = wardState?.eligible ? Number(wardState.max ?? 0) : 0;
    const curTemp = Math.max(0, Number(actor.system?.attributes?.hp?.temp ?? 0));
    const curHp = Math.max(0, Number(actor.system?.attributes?.hp?.value ?? 0));
    const maxHp = Number(
      actor.system?.attributes?.hp?.effectiveMax || actor.system?.attributes?.hp?.max || curHp + refund
    );

    let wardRestore = 0;
    let tempRestore = 0;
    let hpRestore = 0;
    let matchedSource = "none";
    let matchedLayers = null;

    if (onlyHp) {
      hpRestore = Math.min(Math.max(0, maxHp - curHp), refund);
    } else {
      const found = this.findBestDamageLayerEvent(actor, { damageMessage, damageLayers, amount: refund });
      matchedSource = found.source;
      matchedLayers = found.layers ? foundry.utils.deepClone(found.layers) : null;

        const remWard = Math.max(0, Number(matchedLayers?.remainingWardToUndo ?? 0));
        const remTemp = Math.max(0, Number(matchedLayers?.remainingTempToUndo ?? 0));
        const remHp = Math.max(0, Number(matchedLayers?.remainingHpToUndo ?? 0));
        const totalRem = remWard + remTemp + remHp;

        if (matchedLayers && totalRem === 0 && (matchedSource === "custom-msg" || matchedSource === "explicit")) {
          // This exact damage event was ALREADY 100% reversed — never fall through and double-heal Arcane Ward/HP!
          return {
            applied: false,
            alreadyUndone: true,
            wardRestored: 0,
            tempRestored: 0,
            hpRestored: 0,
            totalRestored: 0,
            summaryText: "+0 HP",
            layers: matchedLayers
          };
        }

        if (matchedLayers && totalRem > 0) {
        if (mode === "reaction-reduction" && refund < totalRem) {
          // Exact partial reduction: compute what damage `(totalRem - refund)` would still have absorbed
          // through Ward -> Temp HP -> HP, and refund the difference from each layer!
          const remainingIncoming = Math.max(0, totalRem - refund);
          const stillWard = Math.min(remWard, remainingIncoming);
          const afterWardRem = Math.max(0, remainingIncoming - stillWard);
          const stillTemp = Math.min(remTemp, afterWardRem);
          const afterTempRem = Math.max(0, afterWardRem - stillTemp);
          const stillHp = Math.min(remHp, afterTempRem);

          wardRestore = isAltarion ? Math.max(0, remWard - stillWard) : 0;
          tempRestore = Math.max(0, remTemp - stillTemp);
          hpRestore = Math.max(0, remHp - stillHp);
        } else {
          // Full Undo (or refund >= totalRem): restore Arcane Ward first (up to what Ward absorbed),
          // then overflow into Temp HP (up to what Temp HP absorbed), then overflow into HP!
          let left = refund;
          if (isAltarion && remWard > 0 && left > 0) {
            wardRestore = Math.min(left, remWard);
            left -= wardRestore;
          }
          if (remTemp > 0 && left > 0) {
            tempRestore = Math.min(left, remTemp);
            left -= tempRestore;
          }
          if (remHp > 0 && left > 0) {
            hpRestore = Math.min(left, remHp);
            left -= hpRestore;
          }
          if (left > 0) {
            hpRestore += left;
          }
        }

        // Update remaining counters in the live layer object
        const nextRemWard = Math.max(0, remWard - wardRestore);
        const nextRemTemp = Math.max(0, remTemp - tempRestore);
        const nextRemHp = Math.max(0, remHp - hpRestore);
        matchedLayers.remainingWardToUndo = nextRemWard;
        matchedLayers.remainingTempToUndo = nextRemTemp;
        matchedLayers.remainingHpToUndo = nextRemHp;

        // Also mutate in-memory history / explicit object so consecutive reversals don't double-refund
        if (found.layers) {
          found.layers.remainingWardToUndo = nextRemWard;
          found.layers.remainingTempToUndo = nextRemTemp;
          found.layers.remainingHpToUndo = nextRemHp;
        }
      } else {
        // Fallback when no layer snapshot exists (e.g. legacy chat card created before this update):
        // 1) Active Arcane Ward missing HP -> restore Ward up to maxWard
        // 2) Active Temp HP > 0 -> restore Temp HP
        // 3) Remaining -> restore regular HP
        let left = refund;
        if (isAltarion && wardState?.eligible && wardState?.active && curWard < maxWard && left > 0) {
          const wardRoom = Math.max(0, maxWard - curWard);
          wardRestore = Math.min(left, wardRoom);
          left -= wardRestore;
        }
        if (left > 0 && curTemp > 0) {
          tempRestore = left;
          left = 0;
        }
        if (left > 0) {
          hpRestore = left;
        }
      }
    }

    // Build atomic update payload
    const updateData = {};
    let actualWardRestored = 0;
    let actualTempRestored = 0;
    let actualHpRestored = 0;

    if (wardRestore > 0 && isAltarion && wardState?.eligible) {
      const nextWard = Math.clamp(curWard + wardRestore, 0, Math.max(maxWard, curWard + wardRestore));
      actualWardRestored = Math.max(0, nextWard - curWard);
      if (actualWardRestored > 0) {
        updateData["system.resources.tertiary.value"] = nextWard;
        if (!actor.getFlag(MODULE_ID, "arcaneWardActive")) {
          updateData[`flags.${MODULE_ID}.arcaneWardActive`] = true;
        }
      }
    }
    if (tempRestore > 0) {
      const nextTemp = curTemp + tempRestore;
      actualTempRestored = Math.max(0, nextTemp - curTemp);
      updateData["system.attributes.hp.temp"] = nextTemp;
    }
    if (hpRestore > 0) {
      const nextHp = Math.min(maxHp, curHp + hpRestore);
      actualHpRestored = Math.max(0, nextHp - curHp);
      if (actualHpRestored > 0) {
        updateData["system.attributes.hp.value"] = nextHp;
      }
    }

    if (Object.keys(updateData).length > 0) {
      await actor.update(updateData, {
        altarionBypassWard: true,
        coriaDamageReactionInternal: true,
        coriaDarkVitalityBypass: true,
        coriaLayeredUndo: true
      });
    }

    // Persist updated `damageLayers` back onto custom damage message ONLY when explicitly requested
    // (skipping `damageMessage.update()` during Undo clicks prevents Foundry from re-rendering the chat card DOM
    // and wiping out the just-disabled "Undone" button state!).
    if (
      persistMessageUpdate &&
      matchedSource === "custom-msg" &&
      matchedLayers &&
      damageMessage?.update &&
      (game.user?.isGM || damageMessage.isAuthor || damageMessage.canUserModify?.(game.user, "update"))
    ) {
      try {
        await damageMessage.update({
          [`flags.${MODULE_ID}.coriaCustomDamage.damageLayers`]: matchedLayers
        });
      } catch (_e) {}
    }

    const summaryText = this.formatRestoredLayersSummary({
      wardRestored: actualWardRestored,
      tempRestored: actualTempRestored,
      hpRestored: actualHpRestored
    });

    return {
      applied: actualWardRestored + actualTempRestored + actualHpRestored > 0,
      wardRestored: actualWardRestored,
      tempRestored: actualTempRestored,
      hpRestored: actualHpRestored,
      totalRestored: actualWardRestored + actualTempRestored + actualHpRestored,
      summaryText,
      layers: matchedLayers
    };
  }

  /**
   * Backward-compatible wrapper: refunds `amount` using the full layered reversal engine.
   */
  static async _refundAbsorbedDamageToActor(actor, amount, options = {}) {
    return this.revertActorDamageLayered(actor, amount, {
      mode: "reaction-reduction",
      ...options
    });
  }

  /**
   * Persist an in-place damage edit on a custom damage ChatMessage (`coriaCustomDamage`) and refresh its DOM.
   */
  static async _recordCustomDamageCardEdit(
    damageMessage,
    { prevTotalDamage, newTotalDamage, damageReduction, sourceLabel, stepDescription, updatedLayers = null } = {}
  ) {
    if (!damageMessage) return;
    const customDmg = foundry.utils.deepClone(damageMessage.flags?.[MODULE_ID]?.coriaCustomDamage || null);
    if (!customDmg) return;

    const origTotalDamage = Number(
      damageMessage.flags?.[MODULE_ID]?.damageModState?.origTotalDamage ?? customDmg.origDamage ?? prevTotalDamage
    );
    customDmg.currentDamage = Math.max(0, Number(newTotalDamage ?? 0));
    if (updatedLayers) {
      customDmg.damageLayers = foundry.utils.deepClone(updatedLayers);
    }

    let ledger = foundry.utils.deepClone(this.getDamageLedger(damageMessage));
    if (ledger) {
      ledger.currentTotalDamage = customDmg.currentDamage;
      this._damageLedgersByMsgId.set(damageMessage.id, ledger);
    }

    const prevDmgMod = foundry.utils.deepClone(damageMessage.flags?.[MODULE_ID]?.damageModState || null);
    const historyEntry = {
      sourceLabel,
      stepDescription,
      prevTotal: prevTotalDamage,
      newTotal: customDmg.currentDamage,
      damageReduction,
      timestamp: Date.now()
    };
    const damageModState = {
      origTotalDamage,
      currentTotalDamage: customDmg.currentDamage,
      history: [...(Array.isArray(prevDmgMod?.history) ? prevDmgMod.history : []), historyEntry]
    };

    try {
      await damageMessage.update({
        [`flags.${MODULE_ID}.coriaCustomDamage`]: customDmg,
        ...(ledger ? { [`flags.${MODULE_ID}.damageLedger`]: ledger } : {}),
        [`flags.${MODULE_ID}.damageModState`]: damageModState
      });
    } catch (err) {
      console.warn("[CoriaRollLedger] Could not update custom damage card:", err);
    }

    for (const el of document.querySelectorAll(`[data-message-id="${damageMessage.id}"]`)) {
      this.decorateModifiedDamageMessage(damageMessage, el);
      this.renderDamageReactionsBar(damageMessage, el, { forceRefresh: true });
    }
  }

  /**
   * Compute and apply `Altarion's Echoing Ward` (+rolledTempHp applied BEFORE triggering damage)
   * on an auto-applied custom damage card, respecting existing Arcane Ward and pre-damage Temp HP!
   * Returns `{ absorbedFromCustom, leftoverTempHp, hpRestored, wardRestored, prevTemp, finalTemp, nextDmg, updatedLayers }`.
   */
  static async _applyEchoingWardOnCustomDamage(target, damageMessage, customDmg, rolledTempHp) {
    const prevDmg = Math.max(0, Number(customDmg?.currentDamage || 0));
    const curTemp = Math.max(0, Number(target.system?.attributes?.hp?.temp ?? 0));
    const curHp = Math.max(0, Number(target.system?.attributes?.hp?.value ?? 0));
    const maxHp = Number(
      target.system?.attributes?.hp?.effectiveMax || target.system?.attributes?.hp?.max || curHp + prevDmg
    );

    const found = this.findBestDamageLayerEvent(target, { damageMessage, amount: prevDmg });
    const layers = found.layers ? foundry.utils.deepClone(found.layers) : null;

    let absorbedFromCustom = 0;
    let hpRestored = 0;
    let wardRestored = 0;
    let leftoverTempHp = rolledTempHp;
    let finalTemp = Math.max(curTemp, rolledTempHp);
    let nextDmg = prevDmg;

    if (layers && layers.remainingWardToUndo + layers.remainingTempToUndo + layers.remainingHpToUndo > 0) {
      // Arcane Ward always absorbs before Temporary HP in D&D 5e!
      // Any damage AFTER Arcane Ward (`postWardDmg`) is what Echoing Ward's Temporary HP absorbs.
      const remWard = Math.max(0, Number(layers.remainingWardToUndo || 0));
      const remTemp = Math.max(0, Number(layers.remainingTempToUndo || 0));
      const remHp = Math.max(0, Number(layers.remainingHpToUndo || 0));
      const postWardDmg = remTemp + remHp;

      if (postWardDmg > 0) {
        // Temp HP doesn't stack with pre-existing Temp HP (`tempBefore`): effective pre-hit Temp HP is max(tempBefore, rolledTempHp)
        const preHitTemp = Math.max(0, Number(layers.tempBefore ?? curTemp + remTemp));
        const effectiveTempPool = Math.max(preHitTemp, rolledTempHp);
        const newTempAbsorbed = Math.min(effectiveTempPool, postWardDmg);
        const newHpLost = Math.max(0, postWardDmg - newTempAbsorbed);
        leftoverTempHp = Math.max(0, effectiveTempPool - postWardDmg);

        hpRestored = Math.max(0, remHp - newHpLost);
        absorbedFromCustom = Math.min(postWardDmg, Math.max(0, rolledTempHp));
        nextDmg = Math.max(0, prevDmg - hpRestored);
        finalTemp = Math.max(curTemp, leftoverTempHp);

        layers.remainingHpToUndo = newHpLost;
        layers.remainingTempToUndo = newTempAbsorbed;
        layers.tempBefore = effectiveTempPool;
        layers.tempAfter = finalTemp;
        if (found.layers) {
          found.layers.remainingHpToUndo = newHpLost;
          found.layers.remainingTempToUndo = newTempAbsorbed;
          found.layers.tempBefore = effectiveTempPool;
          found.layers.tempAfter = finalTemp;
        }
      } else {
        // 100% of damage was already absorbed by Altarion's Arcane Ward -> full Echoing Ward Temp HP stays intact!
        absorbedFromCustom = 0;
        hpRestored = 0;
        leftoverTempHp = rolledTempHp;
        finalTemp = Math.max(curTemp, rolledTempHp);
        nextDmg = prevDmg;
      }
    } else {
      // Fallback when no layer snapshot exists
      absorbedFromCustom = Math.min(rolledTempHp, prevDmg);
      leftoverTempHp = Math.max(0, rolledTempHp - absorbedFromCustom);
      hpRestored = absorbedFromCustom;
      nextDmg = Math.max(0, prevDmg - absorbedFromCustom);
      finalTemp = Math.max(curTemp, leftoverTempHp);
    }

    if (target.isOwner) {
      const updateData = {};
      if (hpRestored > 0) {
        const nextHp = Math.min(maxHp, curHp + hpRestored);
        hpRestored = Math.max(0, nextHp - curHp);
        if (hpRestored > 0) updateData["system.attributes.hp.value"] = nextHp;
      }
      if (finalTemp !== curTemp) {
        updateData["system.attributes.hp.temp"] = finalTemp;
      }
      if (Object.keys(updateData).length > 0) {
        await target.update(updateData, {
          altarionBypassWard: true,
          coriaDamageReactionInternal: true,
          coriaDarkVitalityBypass: true,
          coriaLayeredUndo: true
        });
      }
    }

    return {
      absorbedFromCustom,
      leftoverTempHp,
      hpRestored,
      wardRestored,
      prevTemp: curTemp,
      finalTemp,
      nextDmg,
      updatedLayers: layers
    };
  }

  /**
   * Roll `1d8/slot + INT` Temporary Hit Points for `Altarion's Echoing Ward`, apply it directly as
   * Temporary Hit Points to `victim`, and post the Arcane-Armor-style chat card with Undo & Re-apply buttons.
   * If triggered from an auto-applied custom damage card (`coriaCustomDamage.autoApplied`), retroactively absorbs
   * post-Ward damage using layered HP/Temp HP rules, refunds HP, leaves any surplus Temp HP, and edits the card in-place!
   */
  static async rollAndApplyEchoingWardTempHp({ caster, victim, slotLevel = 1, damageMessageId = "" } = {}) {
    if (!caster) return;
    const now = Date.now();
    if (this._lastEchoingWardRollTime && now - this._lastEchoingWardRollTime < 2500) {
      return;
    }
    this._lastEchoingWardRollTime = now;

    const target = this._pendingEchoingWardVictim || victim || caster;
    this._pendingEchoingWardVictim = null;
    const effSlot = Math.max(1, Number(slotLevel || 1));
    const intMod = Number(caster.system?.abilities?.int?.mod ?? 3);
    const formula = `${effSlot}d8 + ${intMod}`;

    const tempRoll = await new Roll(formula).evaluate();
    try {
      if (game.dice3d) await game.dice3d.showForRoll(tempRoll, game.user, true);
    } catch (_e) {}

    const rolledTempHp = Math.max(1, Number(tempRoll.total ?? (1 + intMod)));
    const prevTemp = Number(target.system?.attributes?.hp?.temp ?? 0);

    const damageMessage = damageMessageId ? game.messages?.get(damageMessageId) : null;
    const customDmg = damageMessage?.flags?.[MODULE_ID]?.coriaCustomDamage || null;
    let absorbedFromCustom = 0;
    let hpRestored = 0;
    let wardRestored = 0;
    let leftoverTempHp = rolledTempHp;
    let finalTemp = Math.max(prevTemp, rolledTempHp);
    let wardOnlyNote = "";

    if (customDmg && customDmg.autoApplied && Number(customDmg.currentDamage || 0) > 0) {
      const prevDmg = Number(customDmg.currentDamage || 0);
      if (target.isOwner && (game.user?.isGM || damageMessage.isAuthor || damageMessage.canUserModify?.(game.user, "update"))) {
        const res = await this._applyEchoingWardOnCustomDamage(target, damageMessage, customDmg, rolledTempHp);
        absorbedFromCustom = res.absorbedFromCustom;
        hpRestored = res.hpRestored;
        wardRestored = res.wardRestored;
        leftoverTempHp = res.leftoverTempHp;
        finalTemp = res.finalTemp;

        if (absorbedFromCustom > 0 || hpRestored > 0) {
          await this._recordCustomDamageCardEdit(damageMessage, {
            prevTotalDamage: prevDmg,
            newTotalDamage: res.nextDmg,
            damageReduction: hpRestored > 0 ? hpRestored : absorbedFromCustom,
            sourceLabel: `Altarion's Echoing Ward (Lvl ${effSlot})`,
            stepDescription: `Echoing Ward (+${rolledTempHp} Temp HP) absorbed ${absorbedFromCustom} damage (${prevDmg} &rarr; ${res.nextDmg}${hpRestored > 0 ? `, refunded +${hpRestored} HP` : ""}${leftoverTempHp > 0 ? `, +${leftoverTempHp} Temp HP remaining` : ""})`,
            updatedLayers: res.updatedLayers
          });
        } else {
          wardOnlyNote = `<br>&bull; <em>Arcane Ward already absorbed the triggering hit, so all <strong>+${rolledTempHp} Temp HP</strong> remain intact on <strong>${foundry.utils.escapeHTML(target.name)}</strong>!</em>`;
        }
      } else if (game.users?.activeGM && game.socket) {
        game.socket.emit(`module.${MODULE_ID}`, {
          type: "coriaDamageReaction",
          params: {
            reactType: "echoing-ward-custom-edit",
            damageMessageId,
            casterId: caster.id,
            victimId: target.id,
            victimUuid: target.uuid || "",
            slotLevel: effSlot,
            rolledTempHp
          }
        });
      }
    } else {
      if (target.isOwner) {
        if (typeof target.applyTempHP === "function") {
          await target.applyTempHP(rolledTempHp);
        } else if (rolledTempHp > prevTemp) {
          await target.update(
            { "system.attributes.hp.temp": rolledTempHp },
            { altarionBypassWard: true, coriaDamageReactionInternal: true, coriaDarkVitalityBypass: true }
          );
        }
      } else if (game.users?.activeGM && game.socket) {
        game.socket.emit(`module.${MODULE_ID}`, {
          type: "coriaApplyTempHp",
          params: {
            targetActorId: target.id,
            targetUuid: target.uuid || "",
            amount: rolledTempHp
          }
        });
      }
    }

    const absorbedLine =
      absorbedFromCustom > 0 || hpRestored > 0
        ? `<br>&bull; <strong>Damage Absorbed:</strong> Absorbed <strong>${absorbedFromCustom}</strong> damage (${hpRestored > 0 ? `refunded <strong>+${hpRestored} HP</strong>` : `preserved Temp HP`}${leftoverTempHp > 0 ? `, <strong>+${leftoverTempHp} Temp HP</strong> remaining` : ""})!`
        : wardOnlyNote;

    const undoLabel =
      hpRestored > 0
        ? `Undo (-${hpRestored} HP, Temp &rarr; ${prevTemp})`
        : `Undo Temp HP (${prevTemp} Temp HP)`;

    const echoCardHtml = `
      <div class="altarion-aitusa-ward-chat-tag altarion-arcane-armor-chat-card">
        <div class="altarion-ward-header">
          <i class="fas fa-hand-sparkles"></i>
          <span>Altarion's Echoing Ward (Lvl ${effSlot}) — +${rolledTempHp} Temp HP!</span>
        </div>
        <div class="altarion-ward-body">
          <strong>${foundry.utils.escapeHTML(caster.name)}</strong> projected <strong>Altarion's Echoing Ward</strong> onto <strong>${foundry.utils.escapeHTML(target.name)}</strong>!<br>
          &bull; <strong>Temp HP Roll (${formula}):</strong> Rolled <strong>${rolledTempHp}</strong> &rarr; Applied <strong>+${leftoverTempHp} Temporary Hit Points</strong> to <strong>${foundry.utils.escapeHTML(target.name)}</strong>!${absorbedLine}
        </div>
        <div class="altarion-arcane-armor-btn-row">
          <button type="button" class="altarion-echoing-ward-undo-btn coria-min-card-btn-secondary"
                  data-victim-uuid="${target.uuid}"
                  data-victim-id="${target.id}"
                  data-prev-temp="${prevTemp}"
                  data-final-temp="${finalTemp}"
                  data-rolled-temp="${leftoverTempHp}"
                  data-hp-restored="${hpRestored}"
                  data-ward-restored="${wardRestored}">
            <i class="fas fa-undo"></i> ${undoLabel}
          </button>
          <button type="button" class="altarion-echoing-ward-reapply-btn coria-min-card-btn-primary"
                  data-victim-uuid="${target.uuid}"
                  data-victim-id="${target.id}"
                  data-prev-temp="${prevTemp}"
                  data-final-temp="${finalTemp}"
                  data-rolled-temp="${rolledTempHp}"
                  data-hp-restored="${hpRestored}"
                  data-ward-restored="${wardRestored}">
            <i class="fas fa-shield-heart"></i> Re-apply +${rolledTempHp} Temp HP
          </button>
        </div>
      </div>
    `;

    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: caster }),
      content: echoCardHtml,
      flags: {
        [MODULE_ID]: {
          isDamageReactionCard: true
        }
      }
    });
  }

  /**
   * Apply the pre-application damage edit and post the reaction chat card for `absorb-elements` or `project-ward`.
   * Assumes damage has not yet been applied to the victim: edits the original damage roll in-place so the
   * resulting damage is displayed and ready to be applied.
   */
  static async applyDamageReactionModification(params = {}) {
    const {
      reactType,
      damageMessageId,
      casterId,
      victimId,
      victimUuid = "",
      elementType = "fire",
      slotLevel = 1,
      rolledTempHp = 0,
      foolRoll = 0,
      _fromSocket = false
    } = params;

    const AM = globalThis.AltarionAutomationManager;
    const damageMessage = damageMessageId ? game.messages?.get(damageMessageId) : null;
    const caster = casterId ? game.actors?.get(casterId) : null;
    const victim =
      (await AM?.resolveActorFromUuidOrId?.(victimUuid, victimId)) ||
      (victimId && game.actors?.get(victimId)) ||
      caster;
    if (!damageMessage || !caster || !victim || !AM) return;

    // If a non-GM player doesn't have permission to update `damageMessage` or `victim`, delegate to active GM via socket
    const canModifyMsg = Boolean(
      game.user?.isGM || damageMessage.isAuthor || damageMessage.canUserModify?.(game.user, "update")
    );
    const canModifyVictim = Boolean(game.user?.isGM || victim.isOwner);
    if (!_fromSocket && (!canModifyMsg || !canModifyVictim) && game.users?.activeGM && game.socket) {
      game.socket.emit(`module.${MODULE_ID}`, {
        type: "coriaDamageReaction",
        params
      });
      return;
    }

    let ledger = foundry.utils.deepClone(this.getDamageLedger(damageMessage));
    if (!ledger) {
      ledger = await this.captureDamageRollSnapshot(damageMessage);
      ledger = foundry.utils.deepClone(ledger);
    }

    const customDmg = damageMessage.flags?.[MODULE_ID]?.coriaCustomDamage
      ? foundry.utils.deepClone(damageMessage.flags[MODULE_ID].coriaCustomDamage)
      : null;

    const dmgInfo = this.extractDamageRollInfo(damageMessage);
    const prevTotalDamage = Number(dmgInfo.currentTotalDamage ?? dmgInfo.origTotalDamage ?? 0);
    const origTotalDamage = Number(dmgInfo.origTotalDamage ?? prevTotalDamage);

    // Special GM socket path for Echoing Ward custom-card edit
    if (reactType === "echoing-ward-custom-edit" && customDmg && customDmg.autoApplied && prevTotalDamage > 0) {
      const tempVal = Math.max(1, Number(rolledTempHp || 1));
      const res = await this._applyEchoingWardOnCustomDamage(victim, damageMessage, customDmg, tempVal);
      if (res.absorbedFromCustom > 0 || res.hpRestored > 0) {
        await this._recordCustomDamageCardEdit(damageMessage, {
          prevTotalDamage,
          newTotalDamage: res.nextDmg,
          damageReduction: res.hpRestored > 0 ? res.hpRestored : res.absorbedFromCustom,
          sourceLabel: `Altarion's Echoing Ward (Lvl ${slotLevel})`,
          stepDescription: `Echoing Ward (+${tempVal} Temp HP) absorbed ${res.absorbedFromCustom} damage (${prevTotalDamage} &rarr; ${res.nextDmg}${res.hpRestored > 0 ? `, refunded +${res.hpRestored} HP` : ""}${res.leftoverTempHp > 0 ? `, +${res.leftoverTempHp} Temp HP remaining` : ""})`,
          updatedLayers: res.updatedLayers
        });
      }
      return;
    }

    let newTotalDamage = prevTotalDamage;
    let damageReduction = 0;
    let sourceLabel = "";
    let stepDescription = "";

    // ========================================================================
    // A. ABSORB ELEMENTS (Apply Resistance Status Effect & Post Card;
    //    On custom auto-applied elemental cards, also refund resisted half & edit card in-place!)
    // ========================================================================
    if (reactType === "absorb-elements") {
      const elemKey = String(elementType || dmgInfo.primaryElementalType || "fire").toLowerCase();
      const elemLabel = this.ELEMENTAL_LABELS[elemKey] || elemKey;

      const aeSpell = victim.items?.find(
        i => i.type === "spell" && i.name?.trim().toLowerCase() === "absorb elements"
      );

      const hadPermanentDrBefore = Array.from(victim._source?.system?.traits?.dr?.value || []).includes(elemKey);

      // 1. Apply Absorb Elements Status Effect (Resistance until end of next turn + +Xd6 on next attack hit)
      await AM.applyOrUpdateStatusEffect(victim, {
        statusId: "absorb-elements",
        name: `Absorb Elements (${elemLabel} Resistance & +${slotLevel}d6 Melee)`,
        img: aeSpell?.img || "icons/magic/defensive/armor-shield-barrier-steel.webp",
        description: `<p><strong>Absorb Elements (Slot Level ${slotLevel}):</strong> You have <strong>resistance to ${elemLabel} damage</strong> until the start/end of your next turn. Also, the first time you hit with a melee attack on your next turn, the target takes an extra <strong>${slotLevel}d6 ${elemLabel} damage</strong>, and the spell ends.</p>`,
        changes: [
          {
            key: "system.traits.dr.value",
            mode: CONST.ACTIVE_EFFECT_MODES.ADD,
            value: elemKey,
            priority: 20
          }
        ],
        durationRounds: 1,
        durationTurns: 1,
        expiresAtEndOfTurnOf: victim.id,
        extraFlags: {
          isAbsorbElementsEffect: true,
          elementType: elemKey,
          elementLabel: elemLabel,
          hadPermanentDrBefore,
          slotLevel,
          casterActorId: victim.id
        }
      });

      let customHalfNote = "";
      if (customDmg && customDmg.autoApplied && prevTotalDamage > 0) {
        const halved = Math.floor(prevTotalDamage / 2);
        const refund = Math.max(0, prevTotalDamage - halved);
        let refundSummary = `+${refund} HP`;
        let updatedLayers = null;
        if (refund > 0) {
          const revRes = await this.revertActorDamageLayered(victim, refund, {
            mode: "reaction-reduction",
            damageMessage
          });
          if (revRes?.summaryText) refundSummary = revRes.summaryText;
          updatedLayers = revRes?.layers || null;
        }
        await this._recordCustomDamageCardEdit(damageMessage, {
          prevTotalDamage,
          newTotalDamage: halved,
          damageReduction: refund,
          sourceLabel: `Absorb Elements (${elemLabel} — ${victim.name})`,
          stepDescription: `${elemLabel} Resistance halved damage (${prevTotalDamage} &rarr; ${halved}, refunded ${refundSummary})`,
          updatedLayers
        });
        customHalfNote = `<br>&bull; <strong>Damage Halved:</strong> Reduced ${elemLabel} damage from <strong>${prevTotalDamage} &rarr; ${halved}</strong> (refunded <strong>${refundSummary}</strong>).`;
      }

      // 2. Post Spirit-Guardians-style minimalist English chat card
      const cardHtml = `
        <div class="altarion-aitusa-ward-chat-tag altarion-arcane-armor-chat-card">
          <div class="altarion-ward-header">
            <i class="fas fa-shield-virus"></i>
            <span>Absorb Elements (Lvl ${slotLevel}) — ${elemLabel} Resistance!</span>
          </div>
          <div class="altarion-ward-body">
            <strong>${foundry.utils.escapeHTML(victim.name)}</strong> cast <strong>Absorb Elements</strong> as a Reaction against <strong>${elemLabel}</strong> damage!<br>
            &bull; <strong>Resistance Applied:</strong> <strong>${foundry.utils.escapeHTML(victim.name)}</strong> now has <strong>resistance to ${elemLabel} damage</strong> until the end of their next turn.${customHalfNote}<br>
            &bull; <strong>Elemental Strike Armed:</strong> Next attack hit deals an extra <strong>+${slotLevel}d6 ${elemLabel} damage</strong> (status effect ends after rolling damage).
          </div>
        </div>
      `;

      await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor: victim }),
        content: cardHtml,
        flags: {
          [MODULE_ID]: {
            isDamageReactionCard: true
          }
        }
      });
      return;
    }

    // ========================================================================
    // B. PROJECT WARD (Altarion's Arcane Ward absorbs damage for an ally <= 30 ft)
    // ========================================================================
    else if (reactType === "project-ward") {
      const wardState = AM.getArcaneWardState?.(caster);
      if (!wardState || !wardState.active || wardState.current <= 0) return;

      // Exact requested calculation:
      // 1) (PV resultante da Arcane Ward) = max(0, (PV anterior da Arcane Ward) - (Dano rolado))
      // 2) (Dano absorvido) = (PV anterior da Arcane Ward) - (PV resultante da Arcane Ward)
      // 3) (Dano resultante) = max(0, (Dano original) - (Dano absorvido))
      const prevWardHp = Number(wardState.current);
      const maxWardHp = Number(wardState.max || prevWardHp);
      const newWardHp = Math.max(0, prevWardHp - prevTotalDamage);
      const absorbed = Math.max(0, prevWardHp - newWardHp);
      damageReduction = absorbed;
      newTotalDamage = Math.max(0, prevTotalDamage - absorbed);

      sourceLabel = `Projected Ward (${caster.name} → ${victim.name})`;
      stepDescription = `Arcane Ward absorbed ${absorbed} damage (${prevTotalDamage} &rarr; ${newTotalDamage})`;

      // 1. Update Altarion's Arcane Ward HP to `newWardHp`
      await caster.update(
        {
          "system.resources.tertiary.value": newWardHp
        },
        { altarionBypassWard: true, coriaDamageReactionInternal: true }
      );

      // 1b. If this was a custom auto-applied damage card, retroactively refund `absorbed` using layered Ward/Temp/HP logic!
      let refundSummary = `+${absorbed} HP`;
      if (customDmg && customDmg.autoApplied && absorbed > 0) {
        const revRes = await this.revertActorDamageLayered(victim, absorbed, {
          mode: "reaction-reduction",
          damageMessage
        });
        if (revRes?.summaryText) refundSummary = revRes.summaryText;
        if (revRes?.layers) customDmg.damageLayers = foundry.utils.deepClone(revRes.layers);
      }

      // 2. Post Arcane-Ward-style chat card with visual ward meter
      const pct = Math.round((newWardHp / Math.max(1, maxWardHp)) * 100);
      const overflowNote =
        newTotalDamage === 0
          ? `<strong>0</strong> remaining damage — <strong>${foundry.utils.escapeHTML(victim.name)}</strong> takes no damage${
              customDmg?.autoApplied ? ` (refunded ${refundSummary})` : ""
            }!`
          : `<strong>${newTotalDamage}</strong> remaining damage${
              customDmg?.autoApplied ? ` (refunded ${refundSummary})` : ` to be applied`
            } to <strong>${foundry.utils.escapeHTML(victim.name)}</strong>.`;

      const wardCardHtml = `
        <div class="altarion-aitusa-ward-chat-tag altarion-arcane-ward-chat-card">
          <div class="altarion-ward-header">
            <i class="fas fa-shield-alt"></i>
            <span>Projected Ward — Absorbed ${absorbed} Damage for ${foundry.utils.escapeHTML(victim.name)}</span>
          </div>
          <div class="altarion-ward-body">
            <strong>${foundry.utils.escapeHTML(caster.name)}</strong> projected his <strong>Arcane Ward</strong> to shield <strong>${foundry.utils.escapeHTML(victim.name)}</strong>!<br>
            Incoming Damage: <strong>${prevTotalDamage}</strong> &bull; Absorbed by Ward: <strong>-${absorbed}</strong> (<strong>${prevWardHp} &rarr; ${newWardHp} / ${maxWardHp} HP</strong>)<br>
            ${overflowNote}${
              newWardHp === 0
                ? `<br><em>The Arcane Ward is now at 0 HP, but its magic remains until a Long Rest.</em>`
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
        speaker: ChatMessage.getSpeaker({ actor: caster }),
        content: wardCardHtml,
        flags: {
          [MODULE_ID]: {
            isArcaneWardCard: true,
            isDamageReactionCard: true
          }
        }
      });
    }

    // ========================================================================
    // C. CARD OF THE RESONANT ARCANA — THE FOOL (Flinn, 1d4 Reaction)
    //    1–2: Halve damage via roll-ledger + teleport up to 10 ft
    //    3–4: Reduce damage to 0 via roll-ledger + reflect Force damage (max 15)
    // ========================================================================
    else if (reactType === "the-fool") {
      const d4Val = Math.clamp(Number(foolRoll || 1), 1, 4);

      if (d4Val <= 2) {
        newTotalDamage = Math.floor(prevTotalDamage / 2);
        damageReduction = Math.max(0, prevTotalDamage - newTotalDamage);
        sourceLabel = `The Fool (1d4 = ${d4Val} — Halved)`;
        stepDescription = `The Fool warped probability (1d4 = ${d4Val}): halved damage (${prevTotalDamage} &rarr; ${newTotalDamage}) + Teleport 10 ft`;

        let refundSummary = `+${damageReduction} HP`;
        if (customDmg && customDmg.autoApplied && damageReduction > 0) {
          const revRes = await this.revertActorDamageLayered(victim, damageReduction, {
            mode: "reaction-reduction",
            damageMessage
          });
          if (revRes?.summaryText) refundSummary = revRes.summaryText;
          if (revRes?.layers) customDmg.damageLayers = foundry.utils.deepClone(revRes.layers);
        }

        const foolHalfHtml = `
          <div class="altarion-aitusa-ward-chat-tag altarion-arcane-armor-chat-card">
            <div class="altarion-ward-header">
              <i class="fas fa-hat-wizard"></i>
              <span>The Fool (1d4 = ${d4Val}) — Damage Halved &amp; Teleport 10 ft!</span>
            </div>
            <div class="altarion-ward-body">
              <strong>${foundry.utils.escapeHTML(victim.name)}</strong> expended <strong>Card of the Resonant Arcana (The Fool)</strong> (0/1 charge left, recovers on Long Rest) and rolled <strong>1d4 = ${d4Val} (1–2)</strong>!<br>
              &bull; <strong>Damage Halved:</strong> Incoming damage reduced from <strong>${prevTotalDamage} &rarr; ${newTotalDamage}</strong>${
                customDmg?.autoApplied ? ` (refunded <strong>${refundSummary}</strong>)` : ""
              }.<br>
              &bull; <strong>Probability Shift:</strong> <strong>${foundry.utils.escapeHTML(victim.name)}</strong> can immediately <strong>teleport up to 10 feet</strong> to an unoccupied space he can see!
            </div>
          </div>
        `;

        await ChatMessage.create({
          speaker: ChatMessage.getSpeaker({ actor: victim }),
          content: foolHalfHtml,
          flags: {
            [MODULE_ID]: {
              isDamageReactionCard: true,
              isResonantArcanaCard: true,
              chatChannel: "combat"
            }
          }
        });
      } else {
        // 3–4: Reduce damage to 0 + reflect Force damage (up to 15) to the damage source!
        newTotalDamage = 0;
        damageReduction = prevTotalDamage;
        const reflectedForce = Math.min(15, prevTotalDamage);
        sourceLabel = `The Fool (1d4 = ${d4Val} — Negated & Reflected)`;
        stepDescription = `The Fool warped probability (1d4 = ${d4Val}): negated all damage (${prevTotalDamage} &rarr; 0) & reflected ${reflectedForce} Force damage`;

        let refundSummary = `+${damageReduction} HP`;
        if (customDmg && customDmg.autoApplied && damageReduction > 0) {
          const revRes = await this.revertActorDamageLayered(victim, damageReduction, {
            mode: "reaction-reduction",
            damageMessage
          });
          if (revRes?.summaryText) refundSummary = revRes.summaryText;
          if (revRes?.layers) customDmg.damageLayers = foundry.utils.deepClone(revRes.layers);
        }

        const { attackerActor, attackerName, attackerUuid } =
          this.resolveDamageRollParticipants(damageMessage);

        let reflectAutoApplied = false;
        let reflectLayers = null;
        let preAttHp = Number(attackerActor?.system?.attributes?.hp?.value ?? 0);
        let preAttTemp = Number(attackerActor?.system?.attributes?.hp?.temp ?? 0);

        if (attackerActor && attackerActor.id !== victim.id && reflectedForce > 0) {
          const refRes = await AM.applyRetaliationDamageToTarget({
            attackerUuid: attackerUuid || attackerActor.uuid || "",
            attackerActorId: attackerActor.id,
            damage: reflectedForce,
            damageType: "force",
            armorLabel: "The Fool (Reflected Force)"
          });
          reflectAutoApplied = Boolean(refRes?.applied);
          reflectLayers = refRes?.damageLayers || null;
        }

        const reflectBtnRow =
          attackerActor && attackerActor.id !== victim.id && reflectedForce > 0
            ? `
              <div class="altarion-arcane-armor-btn-row">
                <button type="button" class="altarion-arcane-armor-undo-btn"
                        data-attacker-uuid="${attackerUuid || attackerActor.uuid || ""}"
                        data-attacker-id="${attackerActor.id}"
                        data-damage="${reflectedForce}"
                        data-armor-label="The Fool (Reflected Force)"
                        ${reflectAutoApplied ? "" : "disabled"}>
                  <i class="fas fa-undo"></i> Undo (+${reflectedForce} HP)
                </button>
                <button type="button" class="altarion-arcane-armor-apply-btn"
                        data-attacker-uuid="${attackerUuid || attackerActor.uuid || ""}"
                        data-attacker-id="${attackerActor.id}"
                        data-damage="${reflectedForce}"
                        data-damage-type="force"
                        data-armor-label="The Fool (Reflected Force)">
                  <i class="fas fa-bolt"></i> Re-apply (${reflectedForce} Force)
                </button>
              </div>
            `
            : "";

        const foolReflectHtml = `
          <div class="altarion-aitusa-ward-chat-tag altarion-arcane-armor-chat-card">
            <div class="altarion-ward-header">
              <i class="fas fa-hat-wizard"></i>
              <span>The Fool (1d4 = ${d4Val}) — Damage Negated &amp; ${reflectedForce} Force Reflected!</span>
            </div>
            <div class="altarion-ward-body">
              <strong>${foundry.utils.escapeHTML(victim.name)}</strong> expended <strong>Card of the Resonant Arcana (The Fool)</strong> (0/1 charge left, recovers on Long Rest) and rolled <strong>1d4 = ${d4Val} (3–4)</strong>!<br>
              &bull; <strong>Damage Negated:</strong> Incoming damage reduced from <strong>${prevTotalDamage} &rarr; 0</strong>${
                customDmg?.autoApplied ? ` (refunded <strong>${refundSummary}</strong>)` : ""
              } — <strong>${foundry.utils.escapeHTML(victim.name)}</strong> takes <strong>no damage</strong>!<br>
              &bull; <strong>Force Backlash (max 15):</strong> <strong>${foundry.utils.escapeHTML(attackerName || "The attacker")}</strong> takes <strong class="coria-custom-dmg-num">${reflectedForce}</strong> <strong>Force damage</strong>${
                reflectAutoApplied ? " (auto-applied!)" : ""
              }!
            </div>
            ${reflectBtnRow}
          </div>
        `;

        await ChatMessage.create({
          speaker: ChatMessage.getSpeaker({ actor: victim }),
          content: foolReflectHtml,
          flags: {
            [MODULE_ID]: {
              isDamageReactionCard: true,
              isResonantArcanaCard: true,
              chatChannel: "combat",
              ...(attackerActor && attackerActor.id !== victim.id && reflectedForce > 0
                ? {
                    coriaCustomDamage: {
                      cardKind: "the-fool-reflect",
                      sourceName: "The Fool (Reflected Force)",
                      attackerActorId: victim.id,
                      attackerUuid: victim.uuid || "",
                      attackerName: victim.name,
                      targetActorId: attackerActor.id,
                      targetUuid: attackerUuid || attackerActor.uuid || "",
                      targetName: attackerName || attackerActor.name,
                      damageType: "force",
                      damageTypeLabel: "Force",
                      origDamage: reflectedForce,
                      currentDamage: reflectedForce,
                      autoApplied: reflectAutoApplied,
                      preHp: preAttHp,
                      preTemp: preAttTemp,
                      damageLayers: reflectLayers
                    }
                  }
                : {})
            }
          }
        });
      }
    } else {
      return;
    }

    // Update the Original Damage Roll / Custom Damage ChatMessage in-place
    if (ledger) {
      ledger.currentTotalDamage = newTotalDamage;
      this._damageLedgersByMsgId.set(damageMessage.id, ledger);
    }
    if (customDmg) {
      customDmg.currentDamage = newTotalDamage;
    }

    const prevDmgMod = foundry.utils.deepClone(damageMessage.flags?.[MODULE_ID]?.damageModState || null);
    const historyEntry = {
      sourceLabel,
      stepDescription,
      prevTotal: prevTotalDamage,
      newTotal: newTotalDamage,
      damageReduction,
      timestamp: Date.now()
    };

    const damageModState = {
      origTotalDamage,
      currentTotalDamage: newTotalDamage,
      history: [...(Array.isArray(prevDmgMod?.history) ? prevDmgMod.history : []), historyEntry]
    };

    // Subtract `damageReduction` from the serialized DamageRoll terms AND total so Foundry dnd5e's
    // `aggregateDamageRolls`, `.dice-total`, and `<damage-application>` tray all see `newTotalDamage`!
    let remainingToSubtract = damageReduction;
    const updatedRolls = (damageMessage.rolls || []).map((r) => {
      const json = foundry.utils.deepClone(r.toJSON());
      const rTotal = Math.max(0, Number(json.total ?? 0));
      if (remainingToSubtract > 0 && rTotal > 0) {
        const deduct = Math.min(rTotal, remainingToSubtract);
        remainingToSubtract -= deduct;
        const nextRollTotal = Math.max(0, rTotal - deduct);
        if (deduct > 0 && Array.isArray(json.terms)) {
          const primaryFlavor =
            json.options?.type ||
            json.terms.find(t => t?.options?.flavor)?.options?.flavor ||
            "";
          json.terms.push(
            { class: "OperatorTerm", options: {}, evaluated: true, operator: "-" },
            {
              class: "NumericTerm",
              options: primaryFlavor ? { flavor: primaryFlavor } : {},
              evaluated: true,
              number: deduct
            }
          );
          json.formula = json.formula ? `${json.formula} - ${deduct}` : String(nextRollTotal);
        }
        json.total = nextRollTotal;
      }
      return json;
    });

    try {
      await damageMessage.update({
        ...(updatedRolls.length > 0 ? { rolls: updatedRolls } : {}),
        ...(customDmg ? { [`flags.${MODULE_ID}.coriaCustomDamage`]: customDmg } : {}),
        ...(ledger ? { [`flags.${MODULE_ID}.damageLedger`]: ledger } : {}),
        [`flags.${MODULE_ID}.damageModState`]: damageModState
      });
    } catch (err) {
      console.warn("[CoriaRollLedger] Could not update original damage ChatMessage:", err);
    }

    for (const el of document.querySelectorAll(`[data-message-id="${damageMessage.id}"]`)) {
      this.decorateModifiedDamageMessage(damageMessage, el);
      this.renderDamageReactionsBar(damageMessage, el, { forceRefresh: true });
    }
  }

  /**
   * Decorate a modified Damage Roll or Custom Damage ChatMessage in the DOM with its updated totals,
   * `<damage-application>` tray values, custom Undo/Apply button values, and `.coria-roll-mod-banner`.
   */
  static decorateModifiedDamageMessage(message, rootEl) {
    const modState = message?.flags?.[MODULE_ID]?.damageModState;
    if (!modState) return;

    const { origTotalDamage, currentTotalDamage, history = [] } = modState;
    const customDmg = message?.flags?.[MODULE_ID]?.coriaCustomDamage || null;

    // 1. Update `.dice-total` / `.subtotal` elements in standard dnd5e damage cards
    for (const totalEl of rootEl.querySelectorAll(".dice-total, .subtotal .total")) {
      const valSpan = totalEl.querySelector(".value, .total");
      if (valSpan) {
        valSpan.textContent = String(currentTotalDamage);
      } else if (totalEl.children.length === 0) {
        totalEl.textContent = String(currentTotalDamage);
      } else {
        for (const node of totalEl.childNodes) {
          if (node.nodeType === Node.TEXT_NODE && node.textContent.trim().length > 0) {
            node.textContent = String(currentTotalDamage);
            break;
          }
        }
      }
    }

    // 1b. Update custom damage card numbers & action buttons (`coriaCustomDamage`) in-place
    if (customDmg) {
      const dmgLabel = customDmg.damageTypeLabel || "Damage";
      for (const numEl of rootEl.querySelectorAll(".coria-plague-dmg-num, .coria-custom-dmg-num")) {
        numEl.textContent = String(currentTotalDamage);
      }
      for (const btn of rootEl.querySelectorAll(
        ".coria-summon-atk-undo-btn, .coria-summon-atk-reapply-btn, .altarion-arcane-armor-undo-btn, .altarion-arcane-armor-apply-btn, .coria-dv-undo-btn, .coria-dv-reapply-btn"
      )) {
        btn.setAttribute("data-damage", String(currentTotalDamage));
        if (btn.classList.contains("coria-summon-atk-undo-btn") || btn.classList.contains("altarion-arcane-armor-undo-btn") || btn.classList.contains("coria-dv-undo-btn")) {
          if (!btn.disabled) {
            btn.innerHTML = `<i class="fas fa-undo"></i> Undo (+${currentTotalDamage} HP)`;
          }
        } else {
          btn.innerHTML = `<i class="fas fa-bolt"></i> Re-apply (${currentTotalDamage} ${foundry.utils.escapeHTML(dmgLabel)})`;
        }
      }
      for (const moveBtn of rootEl.querySelectorAll(".coria-blade-move-apply-btn")) {
        moveBtn.setAttribute("data-amount", String(currentTotalDamage));
        moveBtn.innerHTML = `<i class="fas fa-bolt"></i> Apply ${currentTotalDamage} ${foundry.utils.escapeHTML(dmgLabel)} Damage to Selected Target`;
      }
    }

    // 2. Sync any mounted `<damage-application>` custom element inside the card so clicking Apply Damage uses `currentTotalDamage`
    for (const dmgApp of rootEl.querySelectorAll("damage-application")) {
      if (Array.isArray(dmgApp.damages) && dmgApp.damages.length > 0) {
        const curSum = dmgApp.damages.reduce((s, d) => s + Math.max(0, Number(d?.value || 0)), 0);
        if (curSum !== currentTotalDamage) {
          let diff = Math.max(0, curSum - currentTotalDamage);
          dmgApp.damages = dmgApp.damages.map(d => {
            const copy = { ...d };
            const val = Math.max(0, Number(copy.value || 0));
            if (diff > 0 && val > 0) {
              const take = Math.min(val, diff);
              copy.value = val - take;
              diff -= take;
            }
            return copy;
          });
          try {
            dmgApp.requestUpdate?.();
            dmgApp.buildTargetsList?.();
          } catch (_e) {}
        }
      }
    }

    // 3. Inject or refresh `.coria-roll-mod-banner`
    let banner = rootEl.querySelector(".coria-roll-mod-banner");
    if (!banner) {
      banner = document.createElement("div");
      banner.className = "coria-roll-mod-banner";
      const contentEl = rootEl.querySelector(".message-content") || rootEl;
      const reactBar = contentEl.querySelector(".coria-damage-reactions-bar, .coria-d20-reactions-bar");
      if (reactBar) {
        reactBar.insertAdjacentElement("beforebegin", banner);
      } else {
        contentEl.appendChild(banner);
      }
    }

    const stepsHtml = history
      .map(
        h =>
          `<div class="coria-mod-step-line">&bull; <strong class="coria-hl-info">${foundry.utils.escapeHTML(h.sourceLabel)}</strong>: ${h.stepDescription}</div>`
      )
      .join("");

    banner.style.cssText = `margin: 6px 0; padding: 7px 10px; border-radius: 6px; border: 1.5px solid #0284c7; border-left: 4px solid #0284c7; background: linear-gradient(135deg, rgba(12, 24, 44, 0.94), rgba(8, 15, 30, 0.96)); color: #f8fafc; font-size: 12px; box-shadow: 0 2px 6px rgba(0,0,0,0.45);`;
    banner.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:3px;border-bottom:1px solid rgba(255,255,255,0.18);padding-bottom:3px;">
        <span class="coria-hl-info"><i class="fas fa-shield-alt"></i> Modified Damage</span>
        <span class="coria-hl-success">Resulting Damage: ${currentTotalDamage}</span>
      </div>
      <div class="coria-mod-orig-line">
        Original Damage: <strong>${origTotalDamage}</strong> &rarr; Resulting Damage: <strong>${currentTotalDamage}</strong>
      </div>
      ${stepsHtml}
    `;
  }

  /**
   * Bind Undo & Re-apply buttons on `Altarion's Echoing Ward` chat cards.
   */
  static bindEchoingWardUndoReapplyButtons(message, rootEl) {
    const AM = globalThis.AltarionAutomationManager;
    if (!AM || !rootEl) return;

    for (const undoBtn of rootEl.querySelectorAll(".altarion-echoing-ward-undo-btn")) {
      if (undoBtn.dataset.bound) continue;
      undoBtn.dataset.bound = "true";
      undoBtn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const victimUuid = undoBtn.getAttribute("data-victim-uuid") || "";
        const victimId = undoBtn.getAttribute("data-victim-id") || "";
        const prevTemp = Math.max(0, Number(undoBtn.getAttribute("data-prev-temp") || 0));
        const hpRestored = Math.max(0, Number(undoBtn.getAttribute("data-hp-restored") || 0));
        const wardRestored = Math.max(0, Number(undoBtn.getAttribute("data-ward-restored") || 0));

        const victim = await AM.resolveActorFromUuidOrId(victimUuid, victimId);
        const altarionOwner = Boolean(AM.getAltarionActor?.()?.isOwner);
        if (!victim || (!game.user?.isGM && !victim.isOwner && !(altarionOwner && game.users?.activeGM))) {
          ui.notifications.warn("[Altarion's Echoing Ward] Apenas o Mestre ou dono da ficha pode desfazer.");
          return;
        }

        const updateData = {
          "system.attributes.hp.temp": prevTemp
        };
        if (hpRestored > 0) {
          const curHp = Math.max(0, Number(victim.system?.attributes?.hp?.value ?? 0));
          updateData["system.attributes.hp.value"] = Math.max(0, curHp - hpRestored);
        }
        if (wardRestored > 0 && AM.isAltarion?.(victim)) {
          const curWard = Math.max(0, Number(victim.system?.resources?.tertiary?.value ?? 0));
          updateData["system.resources.tertiary.value"] = Math.max(0, curWard - wardRestored);
        }

        await AM.relayRestoreActorVitals(victim, updateData, {
          altarionBypassWard: true,
          coriaDamageReactionInternal: true,
          coriaDarkVitalityBypass: true,
          coriaLayeredUndo: true
        });

        undoBtn.disabled = true;
        undoBtn.innerHTML = `<i class="fas fa-check"></i> Undone`;
        const row = undoBtn.closest(".altarion-arcane-armor-btn-row") || rootEl;
        const reapplyBtn = row.querySelector(".altarion-echoing-ward-reapply-btn");
        if (reapplyBtn) reapplyBtn.disabled = false;
        ui.notifications.info(
          `[Altarion's Echoing Ward] Restored ${victim.name}'s Temporary HP to ${prevTemp}${
            hpRestored > 0 ? ` and reversed +${hpRestored} HP` : ""
          }.`
        );
      });
    }

    for (const reapplyBtn of rootEl.querySelectorAll(".altarion-echoing-ward-reapply-btn")) {
      if (reapplyBtn.dataset.bound) continue;
      reapplyBtn.dataset.bound = "true";
      reapplyBtn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const victimUuid = reapplyBtn.getAttribute("data-victim-uuid") || "";
        const victimId = reapplyBtn.getAttribute("data-victim-id") || "";
        const prevTemp = Math.max(0, Number(reapplyBtn.getAttribute("data-prev-temp") || 0));
        const finalTempAttr = reapplyBtn.getAttribute("data-final-temp");
        const rolledTemp = Math.max(1, Number(reapplyBtn.getAttribute("data-rolled-temp") || 1));
        const hpRestored = Math.max(0, Number(reapplyBtn.getAttribute("data-hp-restored") || 0));
        const wardRestored = Math.max(0, Number(reapplyBtn.getAttribute("data-ward-restored") || 0));

        const victim = await AM.resolveActorFromUuidOrId(victimUuid, victimId);
        const altarionOwnerRe = Boolean(AM.getAltarionActor?.()?.isOwner);
        if (!victim || (!game.user?.isGM && !victim.isOwner && !(altarionOwnerRe && game.users?.activeGM))) {
          ui.notifications.warn("[Altarion's Echoing Ward] Apenas o Mestre ou dono da ficha pode reaplicar.");
          return;
        }

        if (hpRestored > 0 || wardRestored > 0) {
          const curHp = Math.max(0, Number(victim.system?.attributes?.hp?.value ?? 0));
          const maxHp = Number(
            victim.system?.attributes?.hp?.effectiveMax || victim.system?.attributes?.hp?.max || curHp + hpRestored
          );
          const targetTemp = finalTempAttr !== null ? Math.max(0, Number(finalTempAttr)) : rolledTemp;
          const updateData = {
            "system.attributes.hp.temp": Math.max(Number(victim.system?.attributes?.hp?.temp ?? 0), targetTemp)
          };
          if (hpRestored > 0) {
            updateData["system.attributes.hp.value"] = Math.min(maxHp, curHp + hpRestored);
          }
          if (wardRestored > 0 && AM.isAltarion?.(victim)) {
            const wardState = AM.getArcaneWardState?.(victim);
            const curWard = Number(wardState?.current ?? 0);
            const maxWard = Number(wardState?.max ?? curWard + wardRestored);
            updateData["system.resources.tertiary.value"] = Math.min(maxWard, curWard + wardRestored);
          }
          await AM.relayRestoreActorVitals(victim, updateData, {
            altarionBypassWard: true,
            coriaDamageReactionInternal: true,
            coriaDarkVitalityBypass: true,
            coriaLayeredUndo: true
          });
        } else {
          await AM.relayApplyTempHp(victim, rolledTemp);
        }

        const row = reapplyBtn.closest(".altarion-arcane-armor-btn-row") || rootEl;
        const undoBtn = row.querySelector(".altarion-echoing-ward-undo-btn");
        if (undoBtn) {
          undoBtn.disabled = false;
          undoBtn.innerHTML =
            hpRestored > 0
              ? `<i class="fas fa-undo"></i> Undo (-${hpRestored} HP, Temp &rarr; ${prevTemp})`
              : `<i class="fas fa-undo"></i> Undo Temp HP (${prevTemp} Temp HP)`;
        }
        ui.notifications.info(`[Altarion's Echoing Ward] Re-applied +${rolledTemp} Temporary HP to ${victim.name}.`);
      });
    }
  }
}
