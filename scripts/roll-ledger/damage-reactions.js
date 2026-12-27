/**
 * CoriaRollLedger Domain Slice: DamageReactionsMixin
 */

import { isIgnoredBackupActor } from "../sync-guard.js";

const MODULE_ID = "altarion-aitusa";

const ELEMENTAL_KEYWORD_REGEXES = Object.freeze({
  acid: /\b(?:acid|ácido|acido)\b/i,
  cold: /\b(?:cold|frio|gelo)\b/i,
  fire: /\b(?:fire|fogo|ígneo|igneo)\b/i,
  lightning: /\b(?:lightning|elétrico|eletrico|relâmpago|relampago)\b/i,
  thunder: /\b(?:thunder|trovão|trovao|trovejante)\b/i
});

const _capturingDamageLedgerIds = new Set();

export class DamageReactionsMixin {
  /* ========================================================================== */
  /*  9. DAMAGE ROLL LEDGER & 4 DAMAGE REACTIONS                                */
  /*     - Shadow Rebuke (Kyrion)                                               */
  /*     - Absorb Elements (Any Caster + Flinn Intuitive Arcanum)               */
  /*     - Project Ward / Projected Ward (Altarion Arcane Ward)                 */
  /*     - Altarion's Echoing Ward (Altarion 1d8/slot + INT Temp HP Shield)     */
  /* ========================================================================== */

  static ELEMENTAL_TYPES = ["acid", "cold", "fire", "lightning", "thunder"];

  static ELEMENTAL_LABELS = {
    acid: "Acid",
    cold: "Cold",
    fire: "Fire",
    lightning: "Lightning",
    thunder: "Thunder"
  };

  static _damageLedgersByMsgId = new Map();

  /**
   * Check whether a ChatMessage is a Damage Roll card OR a module custom damage card (`coriaCustomDamage`).
   */
  static isDamageRollMessage(message) {
    if (!message) return false;
    if (message.blind && !game.user?.isGM) return false;

    const modFlags = message.flags?.[MODULE_ID] || {};
    if (
      modFlags.isArcaneWardCard ||
      modFlags.isAncestralShieldingCard ||
      modFlags.isPathsOfDestinyCard ||
      modFlags.isD20ReactionCard ||
      modFlags.isDamageReactionCard ||
      modFlags.isPortentBlindRoll
    ) {
      return false;
    }

    // Module custom damage cards (Spirit Guardians, Tentacle of the Deeps, Spiritual Weapon,
    // Shadow Rebuke, Arcane/Dark Blade movement, Retaliatory Armor, Plague EC4/EC6, Dark Vitality)
    if (modFlags.coriaCustomDamage && Number(modFlags.coriaCustomDamage.origDamage || 0) > 0) {
      return true;
    }

    if (!message.rolls?.length) return false;

    if (
      modFlags.isArcaneArmorRetaliationCard ||
      modFlags.isSpiritGuardiansDamageCard ||
      modFlags.isShadowRebukeDamageCard
    ) {
      return false;
    }

    const dndFlags = message.flags?.dnd5e || {};
    const rawType = String(
      dndFlags.roll?.type || dndFlags.activity?.type || message.rolls[0]?.options?.type || ""
    ).toLowerCase();

    if (rawType === "healing" || rawType === "temphp") return false;
    if (
      rawType === "attack" ||
      rawType === "save" ||
      rawType === "savingthrow" ||
      rawType === "concentration" ||
      rawType === "death" ||
      rawType === "skill" ||
      rawType === "ability" ||
      rawType === "tool"
    ) {
      return false;
    }

    if (rawType === "damage") return true;

    const dmgTypesConfig = CONFIG?.DND5E?.damageTypes || {};
    for (const r of message.rolls) {
      if (r?.constructor?.name === "DamageRoll") {
        const optType = String(r.options?.type || "").toLowerCase();
        if (optType === "healing" || optType === "temphp") return false;
        return true;
      }
      const optType = String(r?.options?.type || "").toLowerCase();
      if (optType && optType in dmgTypesConfig) return true;
      if (Array.isArray(r?.options?.types) && r.options.types.some(t => String(t).toLowerCase() in dmgTypesConfig)) {
        return true;
      }
    }

    return false;
  }

  /**
   * Extract total damage and damage-by-type breakdown from a Damage Roll ChatMessage.
   */
  static extractDamageRollInfo(message) {
    const modState = message?.flags?.[MODULE_ID]?.damageModState;
    const ledger = this.getDamageLedger(message);
    const customDmg = message?.flags?.[MODULE_ID]?.coriaCustomDamage;

    if (customDmg && Number(customDmg.origDamage || 0) > 0) {
      const origTotalDamage = Math.max(
        0,
        Number(modState?.origTotalDamage ?? customDmg.origDamage ?? 0)
      );
      const currentTotalDamage = Math.max(
        0,
        Number(modState?.currentTotalDamage ?? customDmg.currentDamage ?? origTotalDamage)
      );
      const dType = String(customDmg.damageType || "untyped").trim().toLowerCase();
      const byType = { [dType]: currentTotalDamage };
      const elementalTypes = this.ELEMENTAL_TYPES.filter(t => Number(byType[t] || 0) > 0);
      const primaryElementalType = elementalTypes[0] || null;
      return {
        origTotalDamage,
        currentTotalDamage,
        byType,
        elementalTypes,
        primaryElementalType,
        primaryElementalDamage: primaryElementalType ? currentTotalDamage : 0
      };
    }

    const rolls = message?.rolls || [];

    const byType = {};
    let rawTotal = 0;

    const addTypeDmg = (t, amt) => {
      const clean = String(t || "").trim().toLowerCase();
      if (!clean) return;
      byType[clean] = (byType[clean] || 0) + Math.max(0, Number(amt || 0));
    };

    for (const r of rolls) {
      const rTotal = Math.max(0, Number(r?.total ?? 0));
      rawTotal += rTotal;

      const rType =
        r?.options?.type ||
        (Array.isArray(r?.options?.types) && r.options.types.length > 0 ? r.options.types[0] : null);
      if (rType) {
        addTypeDmg(rType, rTotal);
      } else if (Array.isArray(r?.terms)) {
        let termTypedSum = 0;
        for (const term of r.terms) {
          const flav = String(term?.options?.flavor || "").trim().toLowerCase();
          if (flav && Number.isFinite(Number(term?.total))) {
            addTypeDmg(flav, Number(term.total));
            termTypedSum += Number(term.total);
          }
        }
        if (termTypedSum === 0 && rTotal > 0) {
          byType.untyped = (byType.untyped || 0) + rTotal;
        }
      }
    }

    // Also inspect associated item / activity and flavor text if no explicit damage type was tagged on the roll
    const assocItem = message?.getAssociatedItem?.();
    const dndFlags = message?.flags?.dnd5e || {};
    const actId = dndFlags.activity?.id;
    const activity =
      (actId && assocItem?.system?.activities?.get?.(actId)) ||
      assocItem?.system?.activities?.contents?.[0] ||
      null;

    if (activity?.damage?.parts?.length) {
      for (const part of activity.damage.parts) {
        const typesArr = Array.from(part?.types || []);
        for (const t of typesArr) {
          const clean = String(t || "").toLowerCase();
          if (clean && !(clean in byType)) {
            byType[clean] = rawTotal;
          }
        }
      }
    } else if (Array.isArray(assocItem?.system?.damage?.parts)) {
      for (const part of assocItem.system.damage.parts) {
        const t = String(part?.[1] || "").toLowerCase();
        if (t && !(t in byType)) {
          byType[t] = rawTotal;
        }
      }
    }

    const textToScan = `${message?.flavor || ""} ${message?.content || ""} ${assocItem?.name || ""}`.toLowerCase();
    for (const [elemKey, regex] of Object.entries(ELEMENTAL_KEYWORD_REGEXES)) {
      if (!(elemKey in byType) && regex.test(textToScan)) {
        byType[elemKey] = rawTotal;
      }
    }

    const elementalTypes = this.ELEMENTAL_TYPES.filter(t => Number(byType[t] || 0) > 0);
    let primaryElementalType = null;
    let primaryElementalDamage = 0;
    for (const t of elementalTypes) {
      const amt = Number(byType[t] || 0);
      if (amt > primaryElementalDamage) {
        primaryElementalType = t;
        primaryElementalDamage = amt;
      }
    }

    const origTotalDamage = Number(
      modState?.origTotalDamage ?? ledger?.origTotalDamage ?? rawTotal
    );
    const currentTotalDamage = Number(
      modState?.currentTotalDamage ?? ledger?.currentTotalDamage ?? rawTotal
    );

    return {
      origTotalDamage,
      currentTotalDamage,
      byType,
      elementalTypes,
      primaryElementalType,
      primaryElementalDamage: primaryElementalDamage || (primaryElementalType ? currentTotalDamage : 0)
    };
  }

  /**
   * Resolve the attacker and targeted/candidate victims for a Damage Roll ChatMessage.
   */
  static resolveDamageRollParticipants(message) {
    const AM = globalThis.AltarionAutomationManager;
    const dndFlags = message?.flags?.dnd5e || {};
    const ledger = this.getDamageLedger(message);
    const customDmg = message?.flags?.[MODULE_ID]?.coriaCustomDamage;

    const resolveSyncActor = (uuid, id) => {
      if (uuid && typeof fromUuidSync === "function") {
        try {
          const doc = fromUuidSync(uuid);
          if (doc?.documentName === "Token" && doc.actor) return doc.actor;
          if (doc?.documentName === "Actor") return doc;
          if (doc?.actor) return doc.actor;
        } catch (_e) {}
      }
      if (id) {
        const worldAct = game.actors?.get(id);
        if (worldAct) return worldAct;
        const tokMatch = canvas?.tokens?.placeables?.find(t => t.actor?.id === id || t.id === id);
        if (tokMatch?.actor) return tokMatch.actor;
      }
      return null;
    };

    // 1. Resolve Attacker
    const scene = message?.speaker?.scene ? game.scenes?.get(message.speaker.scene) : canvas?.scene;
    const attackerTokenDoc =
      message?.speaker?.token && scene ? scene.tokens?.get(message.speaker.token) : null;
    const customAttacker = customDmg
      ? resolveSyncActor(customDmg.attackerUuid, customDmg.attackerActorId)
      : null;
    const attackerActor =
      customAttacker ||
      attackerTokenDoc?.actor ||
      ChatMessage.getSpeakerActor?.(message?.speaker) ||
      (message?.speaker?.actor ? game.actors?.get(message.speaker.actor) : null);
    const attackerTok =
      (attackerActor && AM ? AM.getActorCanvasToken(attackerActor) : null) ||
      (message?.speaker?.token && canvas?.tokens?.get?.(message.speaker.token)) ||
      null;
    const attackerName =
      customDmg?.attackerName ||
      attackerTokenDoc?.name ||
      attackerTok?.name ||
      attackerActor?.name ||
      message?.speaker?.alias ||
      "Attacker";
    const attackerUuid =
      customDmg?.attackerUuid || attackerActor?.uuid || attackerTokenDoc?.uuid || "";

    // 2. Resolve Explicit Victim Actors (deduplicating synthetic token actors vs world base actors!)
    const explicitVictims = [];
    const addVictim = (act) => {
      if (!act || !act.id) return;
      const actIsTok = Boolean(act.isToken);
      const actUuid = String(act.uuid || "");
      for (let i = 0; i < explicitVictims.length; i++) {
        const v = explicitVictims[i];
        const vIsTok = Boolean(v.isToken);
        const vUuid = String(v.uuid || "");
        if (vUuid && actUuid && vUuid === actUuid) return;
        if (v.id === act.id) {
          // Two distinct unlinked tokens on canvas from the same prototype NPC -> keep both!
          if (vIsTok && actIsTok) continue;
          // Synthetic token actor already registered -> ignore duplicate world base actor!
          if (vIsTok && !actIsTok) return;
          // World base actor was registered first -> upgrade it in-place to the actual synthetic token actor!
          if (!vIsTok && actIsTok) {
            explicitVictims[i] = act;
            return;
          }
          // Both are world base actors with the same ID -> duplicate!
          return;
        }
      }
      explicitVictims.push(act);
    };

    let hasCustomExplicitVictims = false;
    if (customDmg) {
      const cTarget = resolveSyncActor(customDmg.targetUuid, customDmg.targetActorId);
      if (cTarget) {
        addVictim(cTarget);
        hasCustomExplicitVictims = true;
      }
      if (Array.isArray(customDmg.targets)) {
        for (const t of customDmg.targets) {
          const act = resolveSyncActor(t?.targetUuid, t?.targetActorId);
          if (act) {
            addVictim(act);
            hasCustomExplicitVictims = true;
          }
        }
      }
    }

    // Priority A: `dndFlags.targets` on the damage message itself (skip if `coriaCustomDamage` already defined explicit targets)
    if (!hasCustomExplicitVictims && Array.isArray(dndFlags.targets)) {
      for (const tEntry of dndFlags.targets) {
        let act = null;
        if (tEntry?.uuid && typeof fromUuidSync === "function") {
          try {
            const doc = fromUuidSync(tEntry.uuid);
            act = doc?.documentName === "Token" ? doc.actor : doc?.actor || doc;
          } catch (_e) {}
        }
        if (!act && tEntry?.name) {
          const low = tEntry.name.trim().toLowerCase();
          act = game.actors?.find(a => a.name?.trim().toLowerCase() === low) || null;
        }
        if (act) addVictim(act);
      }
    }

    // Priority B: Victims recorded in `damageLedger.targetActorUuids` / `targetActorIds` (skip if `coriaCustomDamage` already defined explicit targets)
    if (!hasCustomExplicitVictims) {
      if (Array.isArray(ledger?.targetActorUuids)) {
        for (const aUuid of ledger.targetActorUuids) {
          const act = resolveSyncActor(aUuid, "");
          if (act) addVictim(act);
        }
      }
      if (Array.isArray(ledger?.targetActorIds)) {
        for (const aId of ledger.targetActorIds) {
          const act = game.actors?.get(aId);
          if (act) addVictim(act);
        }
      }
    }

    // Priority C: Originating message or recent Attack/Save message from the same speaker within the last 60s
    if (explicitVictims.length === 0) {
      const origMsgId = dndFlags.originatingMessage;
      const origMsg = origMsgId ? game.messages?.get(origMsgId) : null;
      const allMsgs = origMsg ? null : (game.messages?.contents || Array.from(game.messages || []));
      const messagesToCheck = origMsg
        ? [origMsg]
        : allMsgs
            .slice(-12)
            .reverse()
            .filter(
              m =>
                m.id !== message.id &&
                (m.speaker?.token === message.speaker?.token || m.speaker?.actor === message.speaker?.actor) &&
                Math.abs(Number(message.timestamp || Date.now()) - Number(m.timestamp || 0)) < 60000
            );

      for (const m of messagesToCheck) {
        const mTargets = m?.flags?.dnd5e?.targets;
        if (Array.isArray(mTargets) && mTargets.length > 0) {
          for (const tEntry of mTargets) {
            let act = null;
            if (tEntry?.uuid && typeof fromUuidSync === "function") {
              try {
                const doc = fromUuidSync(tEntry.uuid);
                act = doc?.documentName === "Token" ? doc.actor : doc?.actor || doc;
              } catch (_e) {}
            }
            if (!act && tEntry?.name) {
              const low = tEntry.name.trim().toLowerCase();
              act = game.actors?.find(a => a.name?.trim().toLowerCase() === low) || null;
            }
            if (act) addVictim(act);
          }
          if (explicitVictims.length > 0) break;
        }
      }
    }

    // Priority D: Author's or current user's targeted tokens on canvas (if message is very recent)
    if (explicitVictims.length === 0 && Date.now() - Number(message?.timestamp || 0) < 120000) {
      const authorUser = message.author || (message.user ? game.users?.get(message.user) : null);
      for (const tok of authorUser?.targets || []) {
        if (tok?.actor) addVictim(tok.actor);
      }
    }

    // 3. Candidate Victims (if explicitVictims exist, use them; otherwise include friendly PCs/companions on canvas)
    const hasExplicitVictims = explicitVictims.length > 0;
    const candidateVictims = [...explicitVictims];
    if (!hasExplicitVictims) {
      for (const tok of canvas?.tokens?.placeables || []) {
        const act = tok?.actor;
        if (!act) continue;
        if (attackerActor && act.id === attackerActor.id && act.type !== "character") continue;
        if (act.type === "character" || AM?.isAitusa?.(act)) {
          if (!candidateVictims.some(v => v.id === act.id)) {
            candidateVictims.push(act);
          }
        }
      }
      if (candidateVictims.length === 0) {
        for (const act of game.actors || []) {
          if (act.type === "character" || AM?.isAitusa?.(act)) {
            if (!candidateVictims.some(v => v.id === act.id)) {
              candidateVictims.push(act);
            }
          }
        }
      }
    }

    return {
      attackerActor,
      attackerTok,
      attackerName,
      attackerUuid,
      explicitVictims,
      candidateVictims,
      hasExplicitVictims
    };
  }

  static getDamageLedger(message) {
    if (!message) return null;
    return (
      message.flags?.[MODULE_ID]?.damageLedger ||
      this._damageLedgersByMsgId.get(message.id) ||
      null
    );
  }

  /**
   * Snapshot pre-damage HP / Temp HP / Arcane Ward HP when a Damage Roll ChatMessage is created.
   */
  static async captureDamageRollSnapshot(message) {
    if (!message || !this.isDamageRollMessage(message)) return null;
    const existing = message.flags?.[MODULE_ID]?.damageLedger || this._damageLedgersByMsgId.get(message.id);
    if (existing) {
      this._damageLedgersByMsgId.set(message.id, existing);
      return existing;
    }
    if (message.id && _capturingDamageLedgerIds.has(message.id)) {
      return this._damageLedgersByMsgId.get(message.id) || null;
    }
    if (message.id) _capturingDamageLedgerIds.add(message.id);

    try {
      const dmgInfo = this.extractDamageRollInfo(message);
      const {
        attackerActor,
        attackerName,
        attackerUuid,
        explicitVictims,
        candidateVictims
      } = this.resolveDamageRollParticipants(message);

      const actorsState = {};
      const toSnapshot = new Map();
      for (const v of [...explicitVictims, ...candidateVictims]) {
        if (v?.id) toSnapshot.set(v.id, v);
      }
      for (const tok of canvas?.tokens?.placeables || []) {
        if (tok?.actor?.id) toSnapshot.set(tok.actor.id, tok.actor);
      }
      for (const act of game.actors || []) {
        if (act?.type === "character" && !isIgnoredBackupActor(act)) toSnapshot.set(act.id, act);
      }

      for (const [id, act] of toSnapshot.entries()) {
        actorsState[id] = {
          actorId: act.id,
          actorUuid: act.uuid,
          actorName: act.name,
          preHp: Number(act.system?.attributes?.hp?.value ?? 0),
          preTemp: Number(act.system?.attributes?.hp?.temp ?? 0),
          preWard: Number(act.system?.resources?.tertiary?.value ?? 0),
          damageApplied: false,
          appliedDamageTotal: 0
        };
      }

      const ledger = {
        messageId: message.id,
        timestamp: Date.now(),
        origTotalDamage: dmgInfo.origTotalDamage,
        currentTotalDamage: dmgInfo.currentTotalDamage,
        byType: dmgInfo.byType,
        primaryElementalType: dmgInfo.primaryElementalType,
        primaryElementalDamage: dmgInfo.primaryElementalDamage,
        attackerUuid,
        attackerActorId: attackerActor?.id || "",
        attackerName,
        targetActorIds: explicitVictims.map(v => v.id),
        actorsState,
        usedReactions: {}
      };

      this._damageLedgersByMsgId.set(message.id, ledger);

      if (game.user?.isGM || message.isAuthor) {
        try {
          await message.update({
            [`flags.${MODULE_ID}.damageLedger`]: ledger
          });
        } catch (_e) {
          // ignore
        }
      }

      return ledger;
    } finally {
      if (message.id) _capturingDamageLedgerIds.delete(message.id);
    }
  }

  /**
   * Called from `Hooks.on("preUpdateActor")` / `updateActor` whenever an actor loses HP, Temp HP, or Arcane Ward HP.
   * Associates that damage (and its exact Ward / Temp HP / HP breakdown!) with the most recent Damage Roll ChatMessage
   * (within 2 minutes) and records it in `_actorDamageLayerHistory` for accurate layered Undo & Reaction reversals!
   */
  static recordActorDamageTakenFromRecentRoll(
    actor,
    { preHp, preTemp, preWard, postHp, postTemp, postWard, wardMax, wardActive, totalLost }
  ) {
    if (!actor || totalLost <= 0) return;

    const curHp = Number(postHp ?? actor.system?.attributes?.hp?.value ?? 0);
    const curTemp = Number(postTemp ?? actor.system?.attributes?.hp?.temp ?? 0);
    const curWard = Number(postWard ?? actor.system?.resources?.tertiary?.value ?? 0);
    const beforeLayers = {
      hp: Number(preHp ?? curHp),
      temp: Number(preTemp ?? curTemp),
      ward: Number(preWard ?? curWard),
      wardMax: Number(wardMax ?? actor.system?.resources?.tertiary?.max ?? 0),
      wardActive: Boolean(
        wardActive ?? (Number(preWard ?? 0) > 0 || actor.getFlag?.(MODULE_ID, "arcaneWardActive"))
      )
    };
    const afterLayers = {
      hp: curHp,
      temp: curTemp,
      ward: curWard,
      wardMax: beforeLayers.wardMax,
      wardActive: beforeLayers.wardActive
    };
    const damageLayers = this.computeDamageLayersDiff(beforeLayers, afterLayers, totalLost);

    const allMsgs = game.messages?.contents || Array.from(game.messages || []);
    const recentMsgs = allMsgs.slice(-10).reverse();
    const dmgMsg = recentMsgs.find(
      m =>
        this.isDamageRollMessage(m) &&
        Date.now() - Number(m.timestamp || 0) < 120000
    );

    this.pushActorDamageLayerEvent(actor, damageLayers, dmgMsg?.id || "");
    if (!dmgMsg) return;

    let ledger = foundry.utils.deepClone(this.getDamageLedger(dmgMsg));
    if (!ledger) return;

    ledger.actorsState ??= {};
    const stateKey = actor.isToken && actor.uuid ? actor.uuid : actor.id;
    const prevEntry = ledger.actorsState[stateKey] || ledger.actorsState[actor.id];
    if (!prevEntry || !prevEntry.damageApplied) {
      const entryObj = {
        actorId: actor.id,
        actorUuid: actor.uuid,
        actorName: actor.name,
        preHp: beforeLayers.hp,
        preTemp: beforeLayers.temp,
        preWard: beforeLayers.ward,
        damageApplied: true,
        appliedDamageTotal: totalLost,
        damageLayers
      };
      ledger.actorsState[stateKey] = entryObj;
      if (actor.uuid && stateKey !== actor.uuid) ledger.actorsState[actor.uuid] = entryObj;
    }

    ledger.targetActorUuids ??= [];
    if (actor.uuid && !ledger.targetActorUuids.includes(actor.uuid)) {
      ledger.targetActorUuids.push(actor.uuid);
    }
    ledger.targetActorIds ??= [];
    if (!ledger.targetActorIds.includes(actor.id)) {
      ledger.targetActorIds.push(actor.id);
    }

    this._damageLedgersByMsgId.set(dmgMsg.id, ledger);

    if (game.user?.isGM || dmgMsg.isAuthor) {
      setTimeout(async () => {
        try {
          await dmgMsg.update({ [`flags.${MODULE_ID}.damageLedger`]: ledger });
        } catch (_e) {}
      }, 60);
    } else {
      for (const el of document.querySelectorAll(`[data-message-id="${dmgMsg.id}"]`)) {
        this.renderDamageReactionsBar(dmgMsg, el, { forceRefresh: true });
      }
    }
  }

  /**
   * Render the Damage Reaction Buttons Bar (`.coria-damage-reactions-bar`) on a Damage Roll ChatMessage:
   * - Shadow Rebuke (Kyrion & GM only, when Kyrion takes damage from creature within 60 ft)
   * - Absorb Elements (Victim & GM only, on Acid/Cold/Fire/Lightning/Thunder damage, including Flinn Intuitive Arcanum)
   * - Project Ward (Altarion & GM only, when creature != Altarion within 30 ft takes damage & Arcane Ward > 0 HP)
   * - Altarion's Echoing Ward (Altarion & GM only, when Altarion or creature within 30 ft takes damage)
   */
  static renderDamageReactionsBar(message, rootEl, { forceRefresh = false } = {}) {
    if (!message || !rootEl || !this.isDamageRollMessage(message)) return;
    // Only auto-capture missing damageLedger for recent live rolls (<5 min) to avoid login DB write storms on historical chat!
    const msgAgeMs = Date.now() - Number(message.timestamp || 0);
    if (
      msgAgeMs < 5 * 60 * 1000 &&
      !this._damageLedgersByMsgId.has(message.id) &&
      !message.flags?.[MODULE_ID]?.damageLedger &&
      !_capturingDamageLedgerIds.has(message.id)
    ) {
      this.captureDamageRollSnapshot(message);
    }

    if (forceRefresh) {
      for (const oldBar of rootEl.querySelectorAll(".coria-damage-reactions-bar")) {
        oldBar.remove();
      }
    } else if (rootEl.querySelector(".coria-damage-reactions-bar")) {
      return;
    }

    const FM = globalThis.FlinnManager;
    const AM = globalThis.AltarionAutomationManager;
    if (!FM || !AM) return;

    const dmgInfo = this.extractDamageRollInfo(message);
    if (dmgInfo.origTotalDamage <= 0 && dmgInfo.currentTotalDamage <= 0) return;

    const {
      attackerActor,
      attackerTok,
      attackerName,
      attackerUuid,
      candidateVictims
    } = this.resolveDamageRollParticipants(message);

    const buttonsHtmlList = [];
    const emittedBtnKeys = new Set();
    const pushBtnUnique = (key, htmlStr) => {
      if (emittedBtnKeys.has(key)) return;
      emittedBtnKeys.add(key);
      buttonsHtmlList.push(htmlStr);
    };

    // ------------------------------------------------------------------------
    // 1. SHADOW REBUKE (Kyrion only: damaged by creature within 60 ft & has slots)
    // ------------------------------------------------------------------------
    const kyrion =
      AM.getKyrionActor?.() ||
      game.actors?.find(a => !isIgnoredBackupActor(a) && (a.name?.trim().toLowerCase() === "kyrion" || a.name?.trim().toLowerCase().startsWith("kyrion ")));
    if (kyrion && FM.isUserControllerOf(kyrion)) {
      const kyrionIsVictim = candidateVictims.some(v => v.id === kyrion.id);
      if (kyrionIsVictim && (!attackerActor || attackerActor.id !== kyrion.id)) {
        const kyrionTok = AM.getActorCanvasToken(kyrion);
        const distToKyrion =
          kyrionTok && attackerTok && kyrionTok.id !== attackerTok.id
            ? AM.getTokenDistanceFt(kyrionTok, attackerTok)
            : 0;
        const within60Ft = distToKyrion === null || distToKyrion <= 60;
        const rebukeInfo = FM.getReadyReactionSpellInfo(kyrion, "shadow rebuke");

        if (within60Ft && rebukeInfo) {
          pushBtnUnique(
            `shadow-rebuke:${kyrion.id}:${kyrion.id}`,
            `
            <button type="button" class="coria-dmg-react-btn btn-shadow"
                    data-dmg-react="shadow-rebuke"
                    data-caster-id="${kyrion.id}"
                    data-victim-id="${kyrion.id}"
                    title="Conjurar Shadow Rebuke (${kyrion.name}): Retaliar ${foundry.utils.escapeHTML(attackerName)} com sombras abissais (Salvaguarda de Destreza)">
              <i class="fas fa-fire-alt"></i> Shadow Rebuke (${kyrion.name})
            </button>
          `
          );
        }
      }
    }

    // ------------------------------------------------------------------------
    // 2. ABSORB ELEMENTS (Acid, Cold, Fire, Lightning, or Thunder damage)
    //    Includes Flinn's Intuitive Arcanum if unprepared in his Wizard spellbook!
    // ------------------------------------------------------------------------
    const elemType = dmgInfo.primaryElementalType;
    if (elemType) {
      const elemLabel = this.ELEMENTAL_LABELS[elemType] || elemType;
      for (const victim of candidateVictims) {
        if (!victim || AM.isAitusa?.(victim) || !FM.isUserControllerOf(victim)) continue;
        const aeInfo = FM.getReadyReactionSpellInfo(victim, "absorb elements");
        if (!aeInfo) continue;

        const vKey = victim.isToken ? victim.uuid || victim.id : victim.id;
        const iaSuffix = aeInfo.requiresIntuitiveArcanum ? " [Intuitive Arcanum]" : "";
        pushBtnUnique(
          `absorb-elements:${victim.id}:${vKey}:${elemType}`,
          `
          <button type="button" class="coria-dmg-react-btn btn-arcane"
                  data-dmg-react="absorb-elements"
                  data-caster-id="${victim.id}"
                  data-victim-id="${victim.id}"
                  data-victim-uuid="${victim.uuid || ""}"
                  data-element-type="${elemType}"
                  title="Conjurar Absorb Elements (${victim.name}${iaSuffix}): Resistência a ${elemLabel} até o final do próximo turno, reduzindo o dano pela metade e adicionando +1d6/nível ${elemLabel} no próximo ataque">
            <i class="fas fa-shield-virus"></i> Absorb Elements (${elemLabel} — ${victim.name}${iaSuffix})
          </button>
        `
        );
      }
    }

    // ------------------------------------------------------------------------
    // 3. PROJECT WARD & 4. ALTARION'S ECHOING WARD (Altarion & GM only)
    // ------------------------------------------------------------------------
    const altarion = AM.getAltarionActor?.();
    if (altarion && FM.isUserControllerOf(altarion)) {
      const altarionTok = AM.getActorCanvasToken(altarion);
      const wardState = AM.getArcaneWardState?.(altarion);
      const hasProjectedWardFeat = Boolean(
        altarion.items?.some(i => {
          if (i.type !== "feat") return false;
          const n = String(i.name || "").trim().toLowerCase();
          return n === "projected ward" || n === "project ward";
        })
      );
      const wardActiveAndPositive = Boolean(
        hasProjectedWardFeat && wardState && wardState.eligible && wardState.active && wardState.current > 0
      );
      const echoingInfo = FM.getReadyReactionSpellInfo(altarion, "altarion's echoing ward");

      for (const victim of candidateVictims) {
        if (!victim) continue;
        const victimTok = AM.getActorCanvasToken(victim);
        const distToAltarion =
          victim.id === altarion.id
            ? 0
            : altarionTok && victimTok
              ? AM.getTokenDistanceFt(altarionTok, victimTok)
              : 0;
        const within30Ft = distToAltarion === null || distToAltarion <= 30;
        if (!within30Ft) continue;

        const vKey = victim.isToken ? victim.uuid || victim.id : victim.id;

        // 3. Project Ward: only for creatures OTHER than Altarion within 30 ft when Arcane Ward > 0 HP
        if (victim.id !== altarion.id && wardActiveAndPositive && dmgInfo.currentTotalDamage > 0) {
          pushBtnUnique(
            `project-ward:${altarion.id}:${vKey}`,
            `
            <button type="button" class="coria-dmg-react-btn btn-arcane"
                    data-dmg-react="project-ward"
                    data-caster-id="${altarion.id}"
                    data-victim-id="${victim.id}"
                    data-victim-uuid="${victim.uuid || ""}"
                    title="Project Ward (${altarion.name} → ${victim.name}): Absorver até ${wardState.current} de dano com a Arcane Ward do Altarion">
              <i class="fas fa-shield-alt"></i> Project Ward (${victim.name} — Ward ${wardState.current} PV)
            </button>
          `
          );
        }

        // 4. Altarion's Echoing Ward: for Altarion or any creature within 30 ft
        if (echoingInfo) {
          pushBtnUnique(
            `echoing-ward:${altarion.id}:${vKey}`,
            `
            <button type="button" class="coria-dmg-react-btn btn-cleric-gold"
                    data-dmg-react="echoing-ward"
                    data-caster-id="${altarion.id}"
                    data-victim-id="${victim.id}"
                    data-victim-uuid="${victim.uuid || ""}"
                    title="Conjurar Altarion's Echoing Ward em ${victim.name}: Rolar 1d8/nível + INT de PV Temporários para absorver o dano">
              <i class="fas fa-hand-sparkles"></i> Altarion's Echoing Ward (${victim.name})
            </button>
          `
          );
        }
      }
    }

    // ------------------------------------------------------------------------
    // 5. CARD OF THE RESONANT ARCANA — THE FOOL (Flinn & GM only, when Flinn takes damage)
    // ------------------------------------------------------------------------
    const flinn = FM.getFlinnActor?.();
    if (flinn && globalThis.CoriaResonantArcana?.buildTheFoolButtonHtml) {
      const foolBtnHtml = globalThis.CoriaResonantArcana.buildTheFoolButtonHtml({
        flinn,
        candidateVictims,
        dmgInfo
      });
      if (foolBtnHtml) {
        pushBtnUnique(`the-fool:${flinn.id}`, foolBtnHtml);
      }
    }

    if (buttonsHtmlList.length === 0) return;

    const bar = document.createElement("div");
    bar.className = "coria-damage-reactions-bar coria-d20-reactions-bar coria-paths-of-destiny-bar";
    bar.innerHTML = buttonsHtmlList.join("");

    for (const btn of bar.querySelectorAll(".coria-dmg-react-btn")) {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        await this.executeDamageReactionButton({
          reactType: btn.getAttribute("data-dmg-react") || "",
          damageMessageId: message.id,
          casterId: btn.getAttribute("data-caster-id") || "",
          victimId: btn.getAttribute("data-victim-id") || "",
          victimUuid: btn.getAttribute("data-victim-uuid") || "",
          elementType: btn.getAttribute("data-element-type") || ""
        });
      });
    }

    this.placeReactionBarBelowRollResult(rootEl, bar);
  }

  /**
   * Ensure `.coria-damage-reactions-bar` and `.coria-d20-reactions-bar` always render BELOW the `.dice-roll`
   * result box, without causing redundant multi-pass DOM reflows when already settled in position.
   */
  static placeReactionBarBelowRollResult(rootEl, bar) {
    if (!rootEl || !bar) return;
    const place = () => {
      if (!rootEl.isConnected && !bar.parentElement) return false;
      const contentContainer = rootEl.querySelector(".message-content") || rootEl;
      const diceRolls = contentContainer.querySelectorAll(".dice-roll, .dnd5e2.roll-card, .roll-card");
      const banner = contentContainer.querySelector(".coria-roll-mod-banner");
      if (diceRolls.length > 0) {
        const lastRoll = diceRolls[diceRolls.length - 1];
        if (banner) {
          if (lastRoll.nextElementSibling !== banner) lastRoll.insertAdjacentElement("afterend", banner);
          if (banner.nextElementSibling !== bar) banner.insertAdjacentElement("afterend", bar);
        } else if (lastRoll.nextElementSibling !== bar) {
          lastRoll.insertAdjacentElement("afterend", bar);
        }
        return true;
      }
      if (banner && banner.parentElement !== contentContainer) contentContainer.appendChild(banner);
      if (bar.parentElement !== contentContainer || contentContainer.lastElementChild !== bar) {
        contentContainer.appendChild(bar);
      }
      return false;
    };
    const foundRollBox = place();
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => {
        const settled = place();
        if (!foundRollBox && !settled) {
          setTimeout(place, 80);
        }
      });
    }
  }

  /**
   * Handle a click on one of the 4 Damage Reaction buttons (`shadow-rebuke`, `absorb-elements`, `project-ward`, `echoing-ward`).
   */
  static async executeDamageReactionButton({
    reactType,
    damageMessageId,
    casterId,
    victimId,
    victimUuid = "",
    elementType = ""
  } = {}) {
    const FM = globalThis.FlinnManager;
    const AM = globalThis.AltarionAutomationManager;
    if (!FM || !AM) return;

    const damageMessage = damageMessageId ? game.messages?.get(damageMessageId) : null;
    if (!damageMessage) return;

    const caster = casterId ? game.actors?.get(casterId) : null;
    const victim =
      (await AM.resolveActorFromUuidOrId?.(victimUuid, victimId)) ||
      (victimId && game.actors?.get(victimId)) ||
      caster;
    if (!caster || !FM.isUserControllerOf(caster)) return;

    const { attackerActor, attackerName, attackerUuid } =
      this.resolveDamageRollParticipants(damageMessage);

    // --- 0. CARD OF THE RESONANT ARCANA: THE FOOL (Flinn) ---
    if (reactType === "the-fool") {
      await globalThis.CoriaResonantArcana?.executeTheFoolReaction?.({
        flinn: caster,
        damageMessageId
      });
      return;
    }

    // --- 1. SHADOW REBUKE (Kyrion) ---
    if (reactType === "shadow-rebuke") {
      const rebukeInfo = FM.getReadyReactionSpellInfo(caster, "shadow rebuke");
      if (!rebukeInfo) {
        ui.notifications.warn(`${caster.name} não possui espaços de magia disponíveis para conjurar Shadow Rebuke!`);
        return;
      }

      const castRes = await FM.castReactionSpellWithFoundryDialog(caster, rebukeInfo, {
        returnDetails: true
      });
      if (!castRes?.completed) return;

      const slotLevel = Math.max(1, Number(castRes.slotLevel || rebukeInfo.slotLevel || 1));
      await AM.postShadowRebukeInteractiveSaveCard({
        kyrion: caster,
        attackerActor,
        attackerUuid,
        attackerName,
        slotLevel
      });
      return;
    }

    // --- 2. ABSORB ELEMENTS ---
    if (reactType === "absorb-elements") {
      const aeInfo = FM.getReadyReactionSpellInfo(caster, "absorb elements");
      if (!aeInfo) {
        ui.notifications.warn(`${caster.name} não possui espaços de magia disponíveis para conjurar Absorb Elements!`);
        return;
      }

      const reactionContext = {
        kind: "damage-reaction",
        reactType: "absorb-elements",
        damageMessageId,
        casterId: caster.id,
        victimId: victim.id,
        victimUuid: victim.uuid || victimUuid || "",
        elementType: elementType || "fire"
      };

      const castRes = await FM.castReactionSpellWithFoundryDialog(caster, aeInfo, {
        returnDetails: true,
        reactionContext
      });
      if (!castRes?.completed) return;
      // If cast via Intuitive Arcanum, `evaluateIntuitiveArcanumLedger` already called `executeDeferredIntuitiveReaction`!
      if (castRes.viaIntuitiveArcanum) return;

      const slotLevel = Math.max(1, Number(castRes.slotLevel || aeInfo.slotLevel || 1));
      await this.applyDamageReactionModification({
        reactType: "absorb-elements",
        damageMessageId,
        casterId: caster.id,
        victimId: victim.id,
        victimUuid: victim.uuid || victimUuid || "",
        elementType: elementType || "fire",
        slotLevel
      });
      return;
    }

    // --- 3. PROJECT WARD (Altarion's Arcane Ward — requires Projected Ward feature at Wizard Lvl 6) ---
    if (reactType === "project-ward") {
      const hasProjectedWardFeat = Boolean(
        caster?.items?.some(i => {
          if (i.type !== "feat") return false;
          const n = String(i.name || "").trim().toLowerCase();
          return n === "projected ward" || n === "project ward";
        })
      );
      if (!hasProjectedWardFeat) {
        ui.notifications.warn("Altarion ainda não possui a habilidade Projected Ward (Wizard Nível 6)!");
        return;
      }
      const wardState = AM.getArcaneWardState?.(caster);
      if (!wardState || !wardState.eligible || !wardState.active || wardState.current <= 0) {
        ui.notifications.warn("A Arcane Ward do Altarion não está ativa ou está com 0 PV!");
        return;
      }

      await this.applyDamageReactionModification({
        reactType: "project-ward",
        damageMessageId,
        casterId: caster.id,
        victimId: victim.id,
        victimUuid: victim.uuid || victimUuid || ""
      });
      return;
    }

    // --- 4. ALTARION'S ECHOING WARD ---
    if (reactType === "echoing-ward") {
      const echoingInfo = FM.getReadyReactionSpellInfo(caster, "altarion's echoing ward");
      if (!echoingInfo) {
        ui.notifications.warn(`${caster.name} não possui espaços de magia disponíveis para conjurar Altarion's Echoing Ward!`);
        return;
      }

      this._castingEchoingWardReaction = true;
      this._pendingEchoingWardVictim = victim;
      let castRes = null;
      try {
        castRes = await FM.castReactionSpellWithFoundryDialog(caster, echoingInfo, {
          returnDetails: true
        });
      } finally {
        this._castingEchoingWardReaction = false;
      }
      if (!castRes?.completed) {
        this._pendingEchoingWardVictim = null;
        return;
      }

      const slotLevel = Math.max(1, Number(castRes.slotLevel || echoingInfo.slotLevel || 1));
      await this.rollAndApplyEchoingWardTempHp({
        caster,
        victim,
        slotLevel,
        damageMessageId
      });
      return;
    }
  }

  static _castingEchoingWardReaction = false;
  static _pendingEchoingWardVictim = null;
  static _lastEchoingWardRollTime = 0;
}
