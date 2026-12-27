/**
 * CoriaRollLedger — Transactional Roll Outcome & Consequence Re-Evaluation Engine for FoundryVTT v13 (dnd5e 5.x)
 *
 * Ensures that whenever a roll or its outcome is modified by a reaction/feature:
 *   - Portent (Flinn)
 *   - Lucky Feat (Flinn)
 *   - Halfling Lucky (Flinn)
 *   - Paths of Destiny (Flinn)
 *   - Silvery Barbs (Flinn / Altarion / any caster)
 *   - Shield (Altarion / Aitusa / Flinn / Parva / any caster)
 *
 * 1. The ORIGINAL Roll ChatMessage (`originMsgId`) is edited in-place:
 *    - Its `D20Roll` active d20 face and total are updated in the database (`message.rolls`).
 *    - Its visual total, Critical/Fumble/Success/Failure/Hit/Miss styling, and target evaluation badge are updated.
 *    - A clear Modification History Banner is rendered inside the original roll card.
 *
 * 2. The Roll's Automated Consequences are transactionally reverted and recalculated using a per-message
 *    ledger (`message.flags["altarion-aitusa"].rollLedger`), working reliably even if multiple other rolls
 *    were made afterwards (e.g., modifying the 2nd of 3 consecutive saving throws while preserving the 1st and 3rd):
 *    - Arcane Plague:
 *      * Long Rest Constitution Save (EC & DC progression + Kyrion Wisdom save trigger)
 *      * Parva's "O Dízimo Arcano" Persuasion Check (Warlock Pact slot block vs CON save fallback)
 *      * Stage 6 Terminal Collapse CON Save (8d6 Force damage rollback / application)
 *      * Kyrion's Wisdom Save against ???? (1d4 hours control outcome card)
 *    - Flinn's Intuitive Arcanum (Accidental Casting) Arcana Check:
 *      * DC progression (+2 on success vs reset to 10 on failure), spell execution vs Wild Magic Surge
 *    - Spirit Guardians & Ancestral Marking Interactive Save Cards:
 *      * Exact target row matched by `(rollMessageId, cardMessageId, targetKey)`
 *      * Full <-> Half damage rollback & re-application; Ancestral Marking status apply <-> remove
 *    - Standard / Sheet Saving Throws:
 *      * Ancestral Ward, Ancestral Marking, Enchanter's Echo (Beguiling Step)
 *      * Concentration Saving Throws (auto-end concentration on new failure; auto-restore concentration & aura on new success)
 *      * Death Saving Throws (auto-adjust death save successes/failures & nat-20 1 HP heal)
 *    - Attack Rolls:
 *      * Hit <-> Miss re-evaluation (including Shield +5 AC against the triggering attack)
 *      * Automatic rollback / trigger of Ancestral Shielding (+Temp HP & AC buff restoration)
 *      * Automatic rollback / trigger of Arcane Armor / Shadow Armor / Armor of Agathys melee retaliation damage
 */

import { isIgnoredBackupActor } from "./sync-guard.js";

import { RollInterventionsMixin } from "./roll-ledger/roll-interventions.js";
import { DamageReactionsMixin } from "./roll-ledger/damage-reactions.js";
import { DamageLayersAndUndoMixin } from "./roll-ledger/damage-layers-and-undo.js";

const MODULE_ID = "altarion-aitusa";

function applyStaticMixins(targetClass, mixins) {
  for (const mixin of mixins) {
    const descriptors = Object.getOwnPropertyDescriptors(mixin);
    for (const [key, desc] of Object.entries(descriptors)) {
      if (key === "length" || key === "name" || key === "prototype") continue;
      if (Object.prototype.hasOwnProperty.call(targetClass, key)) {
        throw new Error(`[${targetClass.name}] Duplicate static mixin member detected: ${key}`);
      }
      Object.defineProperty(targetClass, key, desc);
    }
  }
}

export class CoriaRollLedger {
  static _initialized = false;
  static _interventionLock = Promise.resolve();

  static init() {
    if (this._initialized) return;
    this._initialized = true;
    globalThis.CoriaRollLedger = this;

    this._registerHooks();
    console.log("[Altarion & Aitusa] CoriaRollLedger initialized.");
  }

  /* -------------------------------------------- */
  /*  Core Hooks: Capture & Render Decoration     */
  /* -------------------------------------------- */

  static _registerHooks() {
    // 1. Snapshot active Concentration effects right before a Concentration Saving Throw is rolled
    Hooks.on("dnd5e.preRollSavingThrowV2", (config) => {
      try {
        const actor = config?.subject;
        if (!actor) return;
        const isConc = Boolean(config?.isConcentration || config?.options?.isConcentration);
        if (!isConc) return;
        this._snapshotActorConcentration(actor);
      } catch (_e) {
        // ignore
      }
    });

    Hooks.on("dnd5e.preRollConcentrationV2", (config) => {
      try {
        const actor = config?.subject;
        if (!actor) return;
        this._snapshotActorConcentration(actor);
      } catch (_e) {
        // ignore
      }
    });

    // 2. Decorate any modified roll/damage message in chat & inject damage reaction buttons
    Hooks.on("renderChatMessageHTML", (message, html) => {
      try {
        const rootEl = html instanceof HTMLElement ? html : html?.[0];
        if (!rootEl || !message) return;
        this.decorateModifiedRollMessage(message, rootEl, { refreshReactionBar: false });
        this.decorateModifiedDamageMessage(message, rootEl);
        this.renderDamageReactionsBar(message, rootEl);
        this.bindEchoingWardUndoReapplyButtons(message, rootEl);
      } catch (err) {
        console.warn("[CoriaRollLedger] Error decorating modified roll message:", err);
      }
    });

    Hooks.on("updateChatMessage", (message) => {
      try {
        if (!message) return;
        const hasRollMod = Boolean(message.flags?.[MODULE_ID]?.rollModState);
        const hasDmgMod = Boolean(
          message.flags?.[MODULE_ID]?.damageModState ||
            message.flags?.[MODULE_ID]?.damageLedger ||
            message.flags?.[MODULE_ID]?.coriaCustomDamage
        );
        if (!hasRollMod && !hasDmgMod) return;
        for (const el of document.querySelectorAll(`[data-message-id="${message.id}"]`)) {
          if (hasRollMod) {
            this.decorateModifiedRollMessage(message, el, { refreshReactionBar: true });
          }
          if (hasDmgMod) {
            this.decorateModifiedDamageMessage(message, el);
            this.renderDamageReactionsBar(message, el, { forceRefresh: true });
          }
        }
      } catch (err) {
        console.warn("[CoriaRollLedger] Error updating modified roll message DOM:", err);
      }
    });

    // 3. Snapshot initial damage info whenever a Damage Roll ChatMessage is created
    Hooks.on("createChatMessage", async (message) => {
      try {
        if (!message || !this.isDamageRollMessage(message)) return;
        await this.captureDamageRollSnapshot(message);
      } catch (err) {
        console.warn("[CoriaRollLedger] Error capturing damage roll snapshot:", err);
      }
    });

    const registerSocket = () => {
      if (!game.socket) return;
      game.socket.on(`module.${MODULE_ID}`, async (payload) => {
        try {
          if (payload?.type === "coriaRollIntervention") {
            if (!game.user?.isGM || game.users?.activeGM?.id !== game.user.id) return;
            await this.applyRollIntervention({ ...(payload.params || {}), _fromSocket: true });
          } else if (payload?.type === "coriaDamageReaction") {
            if (!game.user?.isGM || game.users?.activeGM?.id !== game.user.id) return;
            await this.applyDamageReactionModification({ ...(payload.params || {}), _fromSocket: true });
          }
        } catch (err) {
          console.warn("[CoriaRollLedger] Error handling socket roll/damage intervention:", err);
        }
      });
    };
    if (game?.ready) registerSocket();
    else Hooks.once("ready", registerSocket);
  }

  static _concSnapshotsByActor = new Map();

  static _snapshotActorConcentration(actor) {
    if (!actor) return;
    const AM = globalThis.AltarionAutomationManager;
    if (typeof AM?.captureConcentrationSnapshot === "function") {
      const fullSnap = AM.captureConcentrationSnapshot(actor);
      if (fullSnap && Array.isArray(fullSnap.concEffects) && fullSnap.concEffects.length > 0) {
        this._concSnapshotsByActor.set(actor.uuid || actor.id, fullSnap);
        return;
      }
    }
    const concEffects = [];
    const dependentEffects = [];
    for (const eff of actor.effects || []) {
      if (eff.disabled) continue;
      const nameLower = String(eff.name || "").trim().toLowerCase();
      const isConc = nameLower.startsWith("concentrating") || eff.statuses?.has?.("concentrating");
      if (isConc) {
        concEffects.push(eff.toObject());
      } else if (
        eff.flags?.[MODULE_ID]?.isSpiritGuardiansCaster ||
        eff.flags?.[MODULE_ID]?.isSpiritShroudEffect ||
        eff.flags?.[MODULE_ID]?.isPathsOfDestinyEffect ||
        eff.statuses?.has?.("spirit-guardians-caster") ||
        eff.statuses?.has?.("spirit-shroud") ||
        eff.statuses?.has?.("paths-of-destiny")
      ) {
        dependentEffects.push(eff.toObject());
      }
    }
    if (concEffects.length > 0 || dependentEffects.length > 0) {
      this._concSnapshotsByActor.set(actor.uuid || actor.id, {
        concEffects,
        dependentEffects,
        timestamp: Date.now()
      });
    }
  }

  /* -------------------------------------------- */
  /*  Helper: Capture Next Roll ChatMessage       */
  /* -------------------------------------------- */

  static _capturingActorIds = new Set();

  /**
   * Execute an async roll function `rollFn()` while capturing the `ChatMessage` created for `actor`.
   * Returns `{ roll, rollMessage }`.
   */
  static async runAndCaptureRollMessage(actor, rollFn) {
    let capturedMsg = null;
    const hookId = Hooks.on("createChatMessage", (msg) => {
      try {
        if (!msg?.rolls?.length) return;
        const spkActorId = msg.speaker?.actor;
        if (!actor || spkActorId === actor.id || msg.author?.id === game.user?.id) {
          capturedMsg = msg;
        }
      } catch (_e) {
        // ignore
      }
    });

    if (actor?.id) this._capturingActorIds.add(actor.id);
    let rollResult = null;
    try {
      rollResult = await rollFn();
    } finally {
      if (actor?.id) this._capturingActorIds.delete(actor.id);
      Hooks.off("createChatMessage", hookId);
    }

    let roll = Array.isArray(rollResult) ? rollResult[0] : rollResult?.rolls?.[0] || rollResult;
    if (!capturedMsg && rollResult?.message) {
      capturedMsg = rollResult.message;
    }
    if (!capturedMsg && actor) {
      // Fallback: check the very last message in game.messages if created within the last 3s
      const rawMsgs = game.messages?.contents || Array.from(game.messages || []);
      const lastMsg = rawMsgs.slice(-4).reverse().find(
        m => m?.rolls?.length && m.speaker?.actor === actor.id && Date.now() - Number(m.timestamp || 0) < 3000
      );
      if (lastMsg) capturedMsg = lastMsg;
    }
    if ((!roll || typeof roll.total !== "number") && capturedMsg?.rolls?.length) {
      roll = capturedMsg.rolls[0];
    }

    return { roll, rollMessage: capturedMsg };
  }

  /**
   * Extract `{ nat, total, flatBonus }` from a `Roll` or `ChatMessage`.
   */
  static extractD20Stats(rollOrMsg) {
    const roll = rollOrMsg?.rolls ? rollOrMsg.rolls[0] : rollOrMsg;
    if (!roll) return { nat: 10, total: 10, flatBonus: 0 };
    const d20Term =
      roll.terms?.find(t => t?.faces === 20) ||
      roll.dice?.find(d => d?.faces === 20) ||
      null;
    const nat = Number(
      d20Term?.results?.find(r => r.active)?.result ??
        d20Term?.results?.[0]?.result ??
        d20Term?.total ??
        10
    );
    const total = Number(roll.total ?? nat);
    const flatBonus = total - nat;
    return { nat, total, flatBonus };
  }

  /* -------------------------------------------- */
  /*  Master Entry Point: Apply Roll Intervention */
  /* -------------------------------------------- */

  /**
   * Apply a roll modification or AC intervention (`Portent`, `Lucky Feat`, `Halfling Lucky`,
   * `Paths of Destiny`, `Silvery Barbs`, or `Shield`) to an original roll message (`rollMessageId`)
   * and/or interactive save card (`cardMessageId`, `targetKey`).
   *
   * Serialized via `_interventionLock` so rapid clicks never race.
   */
  static async applyRollIntervention(params = {}) {
    const next = this._interventionLock
      .catch(() => {})
      .then(() => this._applyRollInterventionImpl(params));
    this._interventionLock = next;
    return next;
  }

  static async _safeUpdateMessage(msg, updateData) {
    if (!msg || !updateData) return null;
    const AM = globalThis.AltarionAutomationManager;
    if (typeof AM?.safeUpdateChatMessage === "function") {
      return AM.safeUpdateChatMessage(msg, updateData);
    }
    if (!game.user?.isGM && !msg.isOwner && !msg.isAuthor && !msg.canUserModify?.(game.user, "update")) {
      return null;
    }
    try {
      return await msg.update(updateData);
    } catch (err) {
      console.warn("[CoriaRollLedger] Could not update ChatMessage:", err);
      return null;
    }
  }

  static async _applyRollInterventionImpl(params = {}) {
    const {
      rollMessageId = "",
      cardMessageId = "",
      targetKey = "",
      rollerActorId = "",
      newTotal = null,
      newNat = null,
      shieldAcBonus = null,
      shieldDefenderId = "",
      shieldDefenderName = "",
      forceSuccess = false,
      sourceLabel = "Reaction",
      _fromSocket = false
    } = params;

    let rollMessage = rollMessageId ? game.messages?.get(rollMessageId) : null;

    // If invoked from an inline button on an interactive save card that knows `cardMessageId` + `targetKey`
    // but `rollMessageId` wasn't passed on the DOM attribute, check the card's target entry for `rollMessageId`
    if (!rollMessage && cardMessageId && targetKey) {
      const cardMsg = game.messages?.get(cardMessageId);
      const savedRollMsgId = cardMsg?.flags?.[MODULE_ID]?.interactiveSaveCard?.targets?.[targetKey]?.rollMessageId;
      if (savedRollMsgId) {
        rollMessage = game.messages?.get(savedRollMsgId) || null;
      }
    }

    const linkedCardInfo = rollMessage?.flags?.[MODULE_ID]?.linkedSaveCard || {};
    const resolvedCardMsgId = cardMessageId || linkedCardInfo.cardMessageId || "";
    const resolvedTargetKey = targetKey || linkedCardInfo.targetKey || "";

    // If a non-GM player triggered an intervention on a roll message, linked card, or actor they don't own, delegate to active GM via socket
    if (!_fromSocket && !game.user?.isGM && game.users?.activeGM && game.socket) {
      const canModifyRollMsg = !rollMessage || Boolean(rollMessage.canUserModify?.(game.user, "update") || rollMessage.isAuthor || rollMessage.isOwner);
      const ledger = rollMessage?.flags?.[MODULE_ID]?.rollLedger;
      const ledgerActor = ledger?.actorUuid
        ? (fromUuidSync?.(ledger.actorUuid) || null)
        : ledger?.actorId
          ? game.actors?.get(ledger.actorId)
          : null;
      const canModifyLedgerActor = !ledgerActor || Boolean(ledgerActor.isOwner);
      const cardMsg = resolvedCardMsgId ? game.messages?.get(resolvedCardMsgId) : null;
      const canModifyCardMsg = !cardMsg || Boolean(cardMsg.canUserModify?.(game.user, "update") || cardMsg.isAuthor || cardMsg.isOwner);
      const cardTarget = cardMsg && resolvedTargetKey ? cardMsg.flags?.[MODULE_ID]?.interactiveSaveCard?.targets?.[resolvedTargetKey] : null;
      const cardTargetActor = cardTarget?.targetUuid
        ? (fromUuidSync?.(cardTarget.targetUuid) || null)
        : cardTarget?.targetActorId
          ? game.actors?.get(cardTarget.targetActorId)
          : null;
      const canModifyCardTarget = !cardTargetActor || Boolean(cardTargetActor.isOwner);
      const defenders = Array.isArray(ledger?.defenders) ? ledger.defenders : [];
      const canModifyAllDefenders = defenders.every(d => {
        const da = d?.defenderUuid ? (fromUuidSync?.(d.defenderUuid) || null) : d?.defenderActorId ? game.actors?.get(d.defenderActorId) : null;
        return !da || Boolean(da.isOwner);
      });
      const isConc = ledger?.kind === "concentration-save";
      if (!canModifyRollMsg || !canModifyLedgerActor || !canModifyCardMsg || !canModifyCardTarget || !canModifyAllDefenders || isConc) {
        game.socket.emit(`module.${MODULE_ID}`, {
          type: "coriaRollIntervention",
          params
        });
        return;
      }
    }

    // 1. Update the Original Roll ChatMessage in-place (if found)
    let updatedLedger = null;
    if (rollMessage) {
      updatedLedger = await this._editOriginalRollChatMessage(rollMessage, {
        newTotal,
        newNat,
        shieldAcBonus,
        shieldDefenderId,
        shieldDefenderName,
        forceSuccess,
        sourceLabel
      });
    }

    const effectiveTotal = Number.isFinite(Number(newTotal))
      ? Number(newTotal)
      : Number(updatedLedger?.currentTotal ?? rollMessage?.rolls?.[0]?.total ?? NaN);
    const effectiveNat = Number.isFinite(Number(newNat))
      ? Number(newNat)
      : Number(updatedLedger?.currentNat ?? NaN);

    // 2. If this roll is linked to an interactive save card (`Spirit Guardians` or `Ancestral Marking`),
    //    or if `cardMessageId` was explicitly provided, update that specific target row & its damage/status!

    if (
      (resolvedCardMsgId || rollMessageId) &&
      (Number.isFinite(effectiveTotal) || forceSuccess) &&
      typeof globalThis.AltarionAutomationManager?.onSavingThrowTotalModified === "function"
    ) {
      await globalThis.AltarionAutomationManager.onSavingThrowTotalModified({
        rollMessageId: rollMessage?.id || rollMessageId,
        cardMessageId: resolvedCardMsgId,
        targetKey: resolvedTargetKey,
        rollerActorId,
        newTotal: effectiveTotal,
        newNat: effectiveNat,
        forceSuccess,
        sourceLabel
      });
    }

    // 3. Re-evaluate the per-message `rollLedger` stored on `rollMessage` (Plague, Intuitive Arcanum,
    //    Standard Saves, Concentration Saves, Death Saves, and Attack Rolls!)
    if (rollMessage) {
      await this._reEvaluateMessageLedger(rollMessage, {
        newTotal: effectiveTotal,
        newNat: effectiveNat,
        shieldAcBonus,
        shieldDefenderId,
        shieldDefenderName,
        forceSuccess,
        sourceLabel
      });
    }
  }

  /* -------------------------------------------- */
  /*  In-Place Original Roll ChatMessage Editor   */
  /* -------------------------------------------- */

  static async _editOriginalRollChatMessage(
    rollMessage,
    {
      newTotal = null,
      newNat = null,
      shieldAcBonus = null,
      shieldDefenderId = "",
      shieldDefenderName = "",
      forceSuccess = false,
      sourceLabel = "Reaction"
    } = {}
  ) {
    if (!rollMessage?.rolls?.length) return null;

    const prevMod = foundry.utils.deepClone(rollMessage.flags?.[MODULE_ID]?.rollModState || null);
    const baseStats = this.extractD20Stats(rollMessage);

    const origNat = Number(prevMod?.origNat ?? baseStats.nat);
    const origTotal = Number(prevMod?.origTotal ?? baseStats.total);
    const flatBonus = Number(prevMod?.flatBonus ?? (origTotal - origNat));

    const prevNat = Number(prevMod?.currentNat ?? baseStats.nat);
    const prevTotal = Number(prevMod?.currentTotal ?? baseStats.total);

    const hasNewD20 = Number.isFinite(Number(newNat)) || Number.isFinite(Number(newTotal));
    const updatedNat = Number.isFinite(Number(newNat))
      ? Number(newNat)
      : Number.isFinite(Number(newTotal))
        ? Number(newTotal) - flatBonus
        : prevNat;
    const updatedTotal = Number.isFinite(Number(newTotal))
      ? Number(newTotal)
      : Number.isFinite(Number(newNat))
        ? Number(newNat) + flatBonus
        : prevTotal;

    const rollData = foundry.utils.deepClone(rollMessage.rolls[0].toJSON());
    const rawType = String(
      rollMessage.flags?.dnd5e?.roll?.type ||
        rollMessage.flags?.dnd5e?.activity?.type ||
        rollData.options?.type ||
        ""
    ).toLowerCase();

    const isAttackRoll = rawType === "attack";
    const isSavingThrow =
      rawType === "save" || rawType === "savingthrow" || rawType === "concentration" || rawType === "death";
    const isAbilityCheck = !isAttackRoll && !isSavingThrow;

    // Update serialized D20Roll terms & total if the d20 roll itself was modified
    if (hasNewD20) {
      const d20Term = (rollData.terms || []).find(t => t?.faces === 20 || t?.class === "Die");
      if (d20Term && Array.isArray(d20Term.results)) {
        for (const r of d20Term.results) {
          r.active = false;
          r.discarded = true;
        }
        d20Term.results.push({
          result: updatedNat,
          active: true
        });
      }
      rollData.total = updatedTotal;
    }

    // Determine target DC or AC threshold
    const ledger = foundry.utils.deepClone(rollMessage.flags?.[MODULE_ID]?.rollLedger || null);
    let targetThreshold = Number(
      prevMod?.targetThreshold ??
        rollData.options?.target ??
        rollMessage.flags?.dnd5e?.roll?.target ??
        rollMessage.flags?.[MODULE_ID]?.linkedSaveCard?.saveDc ??
        ledger?.dc ??
        NaN
    );

    if (isAttackRoll && !Number.isFinite(targetThreshold)) {
      if (ledger?.defenders?.length) {
        const def =
          (shieldDefenderId && ledger.defenders.find(d => d.defenderActorId === shieldDefenderId)) ||
          ledger.defenders[0];
        targetThreshold = Number(def?.currentAc ?? def?.baseAc ?? NaN);
      } else if (rollMessage.flags?.dnd5e?.targets?.[0]?.ac !== undefined) {
        targetThreshold = Number(rollMessage.flags.dnd5e.targets[0].ac);
      }
    }

    if (Number.isFinite(Number(shieldAcBonus)) && Number(shieldAcBonus) > 0) {
      const matchedDef =
        ledger?.defenders?.find(d => !shieldDefenderId || d.defenderActorId === shieldDefenderId) || null;
      if (matchedDef && Number.isFinite(Number(matchedDef.baseAc))) {
        targetThreshold = Number(matchedDef.baseAc) + Number(shieldAcBonus);
      } else if (Number.isFinite(targetThreshold)) {
        targetThreshold += Number(shieldAcBonus);
      } else if (shieldDefenderId) {
        const defActor = game.actors?.get(shieldDefenderId);
        const curAc = Number(defActor?.system?.attributes?.ac?.value ?? NaN);
        if (Number.isFinite(curAc)) targetThreshold = curAc;
      }
      rollData.options ??= {};
      if (Number.isFinite(targetThreshold)) {
        rollData.options.target = targetThreshold;
      }
    }

    let isSuccess = null;
    if (forceSuccess) {
      isSuccess = true;
    } else if (isAttackRoll) {
      if (updatedNat === 20) isSuccess = true;
      else if (updatedNat === 1) isSuccess = false;
      else if (Number.isFinite(targetThreshold)) isSuccess = updatedTotal >= targetThreshold;
    } else if (rawType === "death") {
      isSuccess = updatedNat === 20 || (updatedNat !== 1 && updatedTotal >= 10);
    } else if (Number.isFinite(targetThreshold)) {
      isSuccess = updatedTotal >= targetThreshold;
    }

    const historyEntry = {
      sourceLabel,
      prevNat,
      prevTotal,
      newNat: updatedNat,
      newTotal: updatedTotal,
      targetThreshold: Number.isFinite(targetThreshold) ? targetThreshold : null,
      shieldAcBonus: Number.isFinite(Number(shieldAcBonus)) ? Number(shieldAcBonus) : null,
      shieldDefenderName: shieldDefenderName || "",
      forceSuccess: Boolean(forceSuccess),
      isSuccess,
      timestamp: Date.now()
    };

    const modState = {
      origNat,
      origTotal,
      flatBonus,
      currentNat: updatedNat,
      currentTotal: updatedTotal,
      currentTarget: Number.isFinite(targetThreshold) ? targetThreshold : null,
      targetThreshold: Number.isFinite(targetThreshold) ? targetThreshold : null,
      forceSuccess: Boolean(forceSuccess || prevMod?.forceSuccess),
      isSuccess,
      isAttackRoll,
      isSavingThrow,
      isAbilityCheck,
      rawType,
      lastSourceLabel: sourceLabel,
      history: [...(Array.isArray(prevMod?.history) ? prevMod.history : []), historyEntry]
    };

    await this._safeUpdateMessage(rollMessage, {
      rolls: [rollData],
      [`flags.${MODULE_ID}.rollModState`]: modState
    });

    try {
      for (const el of document.querySelectorAll(`[data-message-id="${rollMessage.id}"]`)) {
        this.decorateModifiedRollMessage(rollMessage, el, { refreshReactionBar: true });
      }
    } catch (_e) {
      // ignore
    }

    return modState;
  }

  /**
   * Decorate a rendered ChatMessage DOM element when `flags["altarion-aitusa"].rollModState` is present:
   * - Updates `.dice-total` text and `.success` / `.failure` / `.critical` / `.fumble` classes.
   * - Updates `dnd5e` attack target hit/miss rows (`.evaluation .target`).
   * - Appends a sleek visual Modification History Banner showing original vs modified roll & new outcome.
   */
  static decorateModifiedRollMessage(message, rootEl, { refreshReactionBar = false } = {}) {
    const modState = message.flags?.[MODULE_ID]?.rollModState;
    if (!modState) return;

    const {
      origNat,
      origTotal,
      currentNat,
      currentTotal,
      targetThreshold,
      isSuccess,
      isAttackRoll,
      history = []
    } = modState;

    // 1. Update `.dice-total` element(s) in the roll card
    for (const totalEl of rootEl.querySelectorAll(".dice-total")) {
      totalEl.textContent = String(currentTotal);
      totalEl.classList.toggle("critical", currentNat === 20);
      totalEl.classList.toggle("fumble", currentNat === 1);
      if (isSuccess !== null && isSuccess !== undefined) {
        totalEl.classList.toggle("success", Boolean(isSuccess));
        totalEl.classList.toggle("failure", !isSuccess);
      }
    }

    // 2. Update dnd5e v5.x attack target evaluation row(s) if present
    for (const targetRow of rootEl.querySelectorAll(".evaluation .target, ul.targets li.target")) {
      if (isSuccess !== null && isSuccess !== undefined) {
        targetRow.classList.toggle("hit", Boolean(isSuccess));
        targetRow.classList.toggle("miss", !isSuccess);
        targetRow.classList.toggle("success", Boolean(isSuccess));
        targetRow.classList.toggle("failure", !isSuccess);
      }
      if (Number.isFinite(Number(targetThreshold))) {
        const acEl = targetRow.querySelector(".ac span, .ac");
        if (acEl && acEl.childNodes.length === 1 && acEl.childNodes[0].nodeType === Node.TEXT_NODE) {
          acEl.textContent = String(targetThreshold);
        }
      }
    }

    // 3. Inject or refresh `.coria-roll-mod-banner`
    let banner = rootEl.querySelector(".coria-roll-mod-banner");
    if (!banner) {
      banner = document.createElement("div");
      banner.className = "coria-roll-mod-banner";
      const contentEl = rootEl.querySelector(".message-content") || rootEl;
      const reactBar = contentEl.querySelector(".coria-d20-reactions-bar");
      if (reactBar) {
        reactBar.insertAdjacentElement("beforebegin", banner);
      } else {
        contentEl.appendChild(banner);
      }
    }

    const outcomeWord =
      isSuccess === null || isSuccess === undefined
        ? `Total ${currentTotal}`
        : isAttackRoll
          ? isSuccess
            ? currentNat === 20
              ? "CRITICAL HIT!"
              : "HIT!"
            : currentNat === 1
              ? "CRITICAL MISS!"
              : "MISS!"
          : isSuccess
            ? "SUCCESS!"
            : "FAILURE!";

    const borderCol =
      isSuccess === true ? "#16a34a" : isSuccess === false ? "#dc2626" : "#0284c7";
    const bgCol =
      isSuccess === true
        ? "linear-gradient(135deg, rgba(16, 48, 30, 0.94), rgba(10, 28, 19, 0.96))"
        : isSuccess === false
          ? "linear-gradient(135deg, rgba(58, 16, 20, 0.94), rgba(34, 9, 13, 0.96))"
          : "linear-gradient(135deg, rgba(12, 24, 44, 0.94), rgba(8, 15, 30, 0.96))";
    const outcomeClass =
      isSuccess === true ? "coria-hl-success" : isSuccess === false ? "coria-hl-failure" : "coria-hl-info";

    const stepsHtml = history
      .map(h => {
        if (h.forceSuccess) {
          return `<div class="coria-mod-step-line">&bull; <strong class="coria-hl-gold">${foundry.utils.escapeHTML(h.sourceLabel)}</strong>: <strong class="coria-hl-success">Automatic Save Success!</strong> (Roll: <strong>${h.prevTotal}</strong>)</div>`;
        }
        if (h.shieldAcBonus) {
          return `<div class="coria-mod-step-line">&bull; <strong class="coria-hl-info">${foundry.utils.escapeHTML(h.sourceLabel)}</strong>: AC ${
            h.targetThreshold ? `${h.targetThreshold - h.shieldAcBonus} &rarr; <strong>${h.targetThreshold}</strong>` : "+5 AC"
          }</div>`;
        }
        return `<div class="coria-mod-step-line">&bull; <strong class="coria-hl-info">${foundry.utils.escapeHTML(h.sourceLabel)}</strong>: d20 (${h.prevNat} &rarr; <strong>${h.newNat}</strong>) | Total: ${h.prevTotal} &rarr; <strong>${h.newTotal}</strong></div>`;
      })
      .join("");

    const vsText = !isAttackRoll && Number.isFinite(Number(targetThreshold))
      ? ` vs DC ${targetThreshold}`
      : "";

    banner.style.cssText = `margin: 6px 0; padding: 7px 10px; border-radius: 6px; border: 1.5px solid ${borderCol}; border-left: 4px solid ${borderCol}; background: ${bgCol}; color: #f8fafc; font-size: 12px; box-shadow: 0 2px 6px rgba(0,0,0,0.45);`;
    banner.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:3px;border-bottom:1px solid rgba(255,255,255,0.18);padding-bottom:3px;">
        <span class="coria-hl-info"><i class="fas fa-bolt"></i> Modified Roll</span>
        <span class="${outcomeClass}">${outcomeWord}${vsText}</span>
      </div>
      <div class="coria-mod-orig-line">
        Original: d20 = <strong>${origNat}</strong> &rarr; Total <strong>${origTotal}</strong>
      </div>
      ${stepsHtml}
    `;

    // 4. Refresh the d20 reaction buttons bar so closures and eligibility (Shield / Silvery Barbs / Halfling Lucky) match the modified state
    if (refreshReactionBar && typeof globalThis.FlinnManager?.onRenderChatMsg === "function") {
      for (const oldBar of rootEl.querySelectorAll(".coria-d20-reactions-bar")) {
        oldBar.remove();
      }
      globalThis.FlinnManager.onRenderChatMsg(message, rootEl);
    }
  }

  /* -------------------------------------------- */
  /*  Ledger Dispatcher & Consequence Handlers    */
  /* -------------------------------------------- */

  static async _reEvaluateMessageLedger(
    rollMessage,
    { newTotal, newNat, shieldAcBonus, shieldDefenderId, forceSuccess = false, sourceLabel } = {}
  ) {
    const ledger = foundry.utils.deepClone(rollMessage.flags?.[MODULE_ID]?.rollLedger || null);
    if (!ledger || !ledger.kind) return;

    switch (ledger.kind) {
      case "plague-con-save":
        await this.evaluatePlagueConSaveLedger(rollMessage, ledger, { newTotal, newNat, forceSuccess, sourceLabel });
        break;
      case "plague-parva-tithe":
        await this.evaluateParvaTitheLedger(rollMessage, ledger, { newTotal, newNat, sourceLabel });
        break;
      case "plague-stage6-save":
        await this.evaluatePlagueStage6Ledger(rollMessage, ledger, { newTotal, newNat, forceSuccess, sourceLabel });
        break;
      case "plague-kyrion-wis-save":
        await this.evaluateKyrionWisSaveLedger(rollMessage, ledger, { newTotal, newNat, forceSuccess, sourceLabel });
        break;
      case "flinn-intuitive-arcanum":
        await this.evaluateIntuitiveArcanumLedger(rollMessage, ledger, { newTotal, newNat, sourceLabel });
        break;
      case "standard-save":
        await this.evaluateStandardSaveLedger(rollMessage, ledger, { newTotal, newNat, forceSuccess, sourceLabel });
        break;
      case "concentration-save":
        await this.evaluateConcentrationSaveLedger(rollMessage, ledger, { newTotal, newNat, forceSuccess, sourceLabel });
        break;
      case "death-save":
        await this.evaluateDeathSaveLedger(rollMessage, ledger, { newTotal, newNat, sourceLabel });
        break;
      case "attack-roll":
        await this.evaluateAttackRollLedger(rollMessage, ledger, {
          newTotal,
          newNat,
          shieldAcBonus,
          shieldDefenderId,
          sourceLabel
        });
        break;
      default:
        break;
    }
  }
}

applyStaticMixins(CoriaRollLedger, [
  RollInterventionsMixin,
  DamageReactionsMixin,
  DamageLayersAndUndoMixin
]);
