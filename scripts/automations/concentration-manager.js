/**
 * AltarionAutomationManager Domain Slice: ConcentrationManagerMixin
 * Attached directly onto AltarionAutomationManager via static mixin descriptors.
 */

import { CoriaAuraEngine } from "../aura-engine.js";
import { createV2Dialog } from "../dialog-v2.js";
import { CoriaRollLedger } from "../roll-ledger.js";

export class ConcentrationManagerMixin {
  /* -------------------------------------------- */
  /*  Concentration Check Popup (Replaces Chat)   */
  /* -------------------------------------------- */

  static _handledConcentrationPrompts = new Set();
  static _recentConcentrationByActor = new Map();
  static _openConcentrationDialogs = new Map();
  static _handledConcentrationBreaks = new Set();
  static _concentrationOpLocks = new Map();
  static _coriaConcPreCreateBound = false;

  static _rememberConcentrationPrompt(actorKey, dc = 10) {
    if (!actorKey) return;
    this._recentConcentrationByActor.set(actorKey, { ts: Date.now(), dc: Number(dc) || 10 });
  }

  static _wasConcentrationPromptedRecently(actorKey, windowMs = 2500) {
    if (!actorKey) return false;
    const rec = this._recentConcentrationByActor.get(actorKey);
    return Boolean(rec && Date.now() - rec.ts <= windowMs);
  }

  static registerConcentrationPopupWrapper() {
    const wrapConc = () => {
      const proto = CONFIG.Actor?.documentClass?.prototype || Actor?.implementation?.prototype;
      if (!proto || proto._coriaConcentrationWrapped) return;
      if (typeof proto.challengeConcentration !== "function") return;
      proto._coriaConcentrationWrapped = true;

      const origChallenge = proto.challengeConcentration;
      proto.challengeConcentration = async function ({ dc = 10, ability = null } = {}) {
        try {
          const concEffects = this.concentration?.effects;
          if (!concEffects || concEffects.size === 0) return null;
          const resolvedDc = Math.max(10, Math.floor(Number(dc) || 10));
          const resolvedAbility = ability || this.system?.attributes?.concentration?.ability || "con";
          const spellNames = Array.from(concEffects)
            .map(e => String(e?.name || "").replace(/^Concentrating:\s*/i, "").trim())
            .filter(Boolean);
          const payload = {
            promptId: foundry.utils.randomID(),
            actorUuid: this.uuid || "",
            actorId: this.id || "",
            actorName: this.token?.name || this.name || "Criatura",
            actorImg: this.token?.texture?.src || this.img || "icons/svg/mystery-man.svg",
            dc: resolvedDc,
            ability: resolvedAbility,
            spellNames
          };
          AltarionAutomationManager._rememberConcentrationPrompt(payload.actorUuid || payload.actorId, resolvedDc);
          if (game.socket) {
            game.socket.emit("module.altarion-aitusa", {
              type: "coriaPromptConcentrationCheck",
              params: payload
            });
          }
          await AltarionAutomationManager.handleConcentrationPromptPayload(payload);
          return null;
        } catch (err) {
          console.warn("[Altarion & Aitusa] challengeConcentration popup fallback:", err);
          return origChallenge.call(this, { dc, ability });
        }
      };
    };

    if (CONFIG.Actor?.documentClass) {
      wrapConc();
    } else {
      Hooks.once("setup", wrapConc);
    }

    if (!this._coriaConcPreCreateBound) {
      this._coriaConcPreCreateBound = true;
      Hooks.on("preCreateChatMessage", (message, data) => {
        try {
          const hasRolls =
            (Array.isArray(data?.rolls) && data.rolls.length > 0) ||
            (Array.isArray(message?.rolls) && message.rolls.length > 0);
          if (hasRolls) return;

          const content = String(data?.content || message?.content || "");
          if (!content) return;

          const hasConcBtn =
            /data-action=["']concentration["']/i.test(content) ||
            (/data-action=["']rollRequest["']/i.test(content) && /data-type=["']concentration["']/i.test(content));
          const isRequestCard =
            content.includes("roll-request") ||
            content.includes("roll-link-group") ||
            content.includes("dnd5e2 chat-card") ||
            data?.flags?.dnd5e?.messageType === "request" ||
            message?.flags?.dnd5e?.messageType === "request";
          if (!hasConcBtn || !isRequestCard) return;

          const actorUuid = data?.flags?.dnd5e?.actor || message?.flags?.dnd5e?.actor || "";
          const speakerActorId = data?.speaker?.actor || message?.speaker?.actor || "";
          const dcMatch = content.match(/data-dc=["'](\d+)["']/i) || content.match(/\b(?:DC|CD)\s*(\d+)/i);
          const dcVal = Math.max(10, Number(dcMatch?.[1] || 10));
          const key = actorUuid || speakerActorId;

          if (key && !this._wasConcentrationPromptedRecently(key, 2500)) {
            this._rememberConcentrationPrompt(key, dcVal);
            setTimeout(async () => {
              const actor =
                (await this.resolveActorFromUuidOrId(actorUuid, speakerActorId)) ||
                ChatMessage.getSpeakerActor?.(data?.speaker || message?.speaker) ||
                null;
              if (!actor) return;
              const spellNames = Array.from(actor.concentration?.effects || [])
                .map(e => String(e?.name || "").replace(/^Concentrating:\s*/i, "").trim())
                .filter(Boolean);
              const payload = {
                promptId: foundry.utils.randomID(),
                actorUuid: actor.uuid || "",
                actorId: actor.id || "",
                actorName: actor.token?.name || actor.name || "Criatura",
                actorImg: actor.token?.texture?.src || actor.img || "icons/svg/mystery-man.svg",
                dc: dcVal,
                ability: actor.system?.attributes?.concentration?.ability || "con",
                spellNames
              };
              if (game.socket) {
                game.socket.emit("module.altarion-aitusa", {
                  type: "coriaPromptConcentrationCheck",
                  params: payload
                });
              }
              await this.handleConcentrationPromptPayload(payload);
            }, 0);
          }
          return false;
        } catch (_e) {}
      });
    }
  }

  static async handleConcentrationPromptPayload(payload) {
    if (!payload) return;
    const promptId = String(payload.promptId || "");
    if (promptId) {
      if (this._handledConcentrationPrompts.has(promptId)) return;
      this._handledConcentrationPrompts.add(promptId);
      if (this._handledConcentrationPrompts.size > 60) {
        const first = this._handledConcentrationPrompts.values().next().value;
        this._handledConcentrationPrompts.delete(first);
      }
    }

    const actor = await this.resolveActorFromUuidOrId(payload.actorUuid, payload.actorId);
    if (!actor) return;

    const ownerLevel = CONST.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3;
    const onlinePlayerOwners = Array.from(game.users || []).filter(
      u => u?.active && !u.isGM && actor.testUserPermission?.(u, ownerLevel)
    );
    const shouldShowHere =
      onlinePlayerOwners.length > 0
        ? onlinePlayerOwners.some(u => u.id === game.user?.id)
        : Boolean(game.user?.isGM && game.users?.activeGM?.id === game.user.id);
    if (!shouldShowHere) return;

    const actorKey = actor.uuid || actor.id;
    let dc = Math.max(10, Math.floor(Number(payload.dc) || 10));
    const prevOpen = this._openConcentrationDialogs.get(actorKey);
    if (prevOpen) {
      if (Date.now() - prevOpen.openedAt < 900) {
        dc = Math.max(dc, Number(prevOpen.dc || 10));
      }
      try {
        prevOpen.dialog?.close?.();
      } catch (_e) {}
      this._openConcentrationDialogs.delete(actorKey);
    }

    const abilKey = String(payload.ability || actor.system?.attributes?.concentration?.ability || "con").toLowerCase();
    const abilLabel = CONFIG.DND5E?.abilities?.[abilKey]?.label || abilKey.toUpperCase();
    const saveMod = Number(
      actor.system?.attributes?.concentration?.save ??
        actor.system?.abilities?.[abilKey]?.save?.value ??
        actor.system?.abilities?.[abilKey]?.save ??
        actor.system?.abilities?.[abilKey]?.mod ??
        0
    );
    const saveStr = saveMod >= 0 ? `+${saveMod}` : String(saveMod);
    const spellNames =
      Array.isArray(payload.spellNames) && payload.spellNames.length > 0
        ? payload.spellNames
        : Array.from(actor.concentration?.effects || [])
            .map(e => String(e?.name || "").replace(/^Concentrating:\s*/i, "").trim())
            .filter(Boolean);
    const spellText = spellNames.length > 0 ? spellNames.join(", ") : "Magia ativa";
    const actorName = payload.actorName || actor.token?.name || actor.name || "Personagem";
    const actorImg = payload.actorImg || actor.token?.texture?.src || actor.img || "icons/svg/mystery-man.svg";

    const notes = [];
    if (actor.items?.some(i => i.name?.trim().toLowerCase().includes("war caster"))) {
      notes.push("✦ War Caster: Vantagem em testes de concentração por dano.");
    }
    const plagueEc = Number(globalThis.ArcanePlagueManager?.getPlagueState?.(actor)?.ec ?? 0);
    if (plagueEc >= 4) {
      notes.push(`⚠ Praga Arcana (EC ${plagueEc}): Desvantagem em testes de concentração.`);
    }
    const notesHtml = notes.length
      ? `<div class="coria-conc-notes">${notes.map(n => `<div>${foundry.utils.escapeHTML(n)}</div>`).join("")}</div>`
      : "";

    const dlg = createV2Dialog(
      {
        title: `Teste de Concentração — ${actorName}`,
        content: `
          <div class="coria-conc-body">
            <div class="coria-conc-header">
              <img class="coria-conc-avatar" src="${foundry.utils.escapeHTML(actorImg)}" alt="" />
              <div class="coria-conc-meta">
                <div class="coria-conc-name">${foundry.utils.escapeHTML(actorName)}</div>
                <div class="coria-conc-spell"><i class="fas fa-brain"></i> ${foundry.utils.escapeHTML(spellText)}</div>
                <div class="coria-conc-bonus">${foundry.utils.escapeHTML(abilLabel)}: <strong>${foundry.utils.escapeHTML(saveStr)}</strong></div>
              </div>
              <div class="coria-conc-dc-badge">
                <span>CD</span>
                <strong>${dc}</strong>
              </div>
            </div>
            <p class="coria-conc-prompt">
              Você sofreu dano enquanto mantinha concentração. Clique abaixo para realizar o teste de resistência.
            </p>
            ${notesHtml}
          </div>
        `,
        buttons: {
          roll: {
            icon: '<i class="fas fa-dice-d20"></i>',
            label: `Rolar Concentração (CD ${dc})`,
            callback: async () => {
              this._openConcentrationDialogs.delete(actorKey);
              const sceneId = actor.token?.parent?.id || canvas?.scene?.id || "";
              const preSnapshot = this.captureConcentrationSnapshot(actor, { sceneId });
              let rawRollResult = null;
              const { roll, rollMessage } = await CoriaRollLedger.runAndCaptureRollMessage(actor, async () => {
                if (typeof actor.rollConcentration === "function") {
                  rawRollResult = await actor.rollConcentration({ dc, target: dc, ability: abilKey });
                } else if (typeof actor.rollSavingThrow === "function") {
                  rawRollResult = await actor.rollSavingThrow({ ability: abilKey, target: dc, isConcentration: true });
                }
                return rawRollResult;
              });

              // If the user cancelled the roll configuration dialog, never break concentration or inspect older rolls
              if (!rawRollResult || (Array.isArray(rawRollResult) && rawRollResult.length === 0)) return;
              const resolvedRoll =
                (Array.isArray(rawRollResult) ? rawRollResult[0] : rawRollResult?.rolls?.[0] || rawRollResult) || roll;
              if (!resolvedRoll || !Number.isFinite(Number(resolvedRoll.total))) return;

              const stats = CoriaRollLedger.extractD20Stats(resolvedRoll);
              const effectiveDc = Math.max(
                10,
                Math.floor(Number(resolvedRoll?.options?.target ?? dc) || dc)
              );
              const liveSnapshot =
                actor.concentration?.effects?.size > 0
                  ? this.captureConcentrationSnapshot(actor, { sceneId })
                  : preSnapshot;

              if (rollMessage) {
                await CoriaRollLedger.registerConcentrationSaveLedger(rollMessage, actor, effectiveDc, liveSnapshot);
              }

              if (stats.total < effectiveDc) {
                // Wait briefly for Dice So Nice 3D animation before announcing the break (capped at 3.5s)
                if (rollMessage?.id && game.dice3d?.waitFor3DAnimationByMessageID) {
                  try {
                    await Promise.race([
                      game.dice3d.waitFor3DAnimationByMessageID(rollMessage.id),
                      new Promise(r => setTimeout(r, 3500))
                    ]);
                  } catch (_e) {}
                }
                const latestRollMsg = rollMessage?.id ? game.messages?.get(rollMessage.id) : rollMessage;
                if (latestRollMsg?.flags?.["altarion-aitusa"]?.rollLedger?.currentSuccess === true) {
                  return;
                }
                await this.requestBreakConcentrationFromFailedCheck({
                  actor,
                  sceneId,
                  dc: effectiveDc,
                  rollTotal: stats.total,
                  rollNat: stats.nat,
                  ability: abilKey,
                  rollMessageId: rollMessage?.id || "",
                  spellNames,
                  clientSnapshot: liveSnapshot
                });
              }
            }
          },
          drop: {
            icon: '<i class="fas fa-ban"></i>',
            label: "Encerrar",
            callback: async () => {
              this._openConcentrationDialogs.delete(actorKey);
              if (typeof actor.endConcentration === "function") {
                await actor.endConcentration();
                ui.notifications?.info?.(`[Concentração] ${actorName} encerrou a concentração em ${spellText}.`);
              }
            }
          },
          later: {
            icon: '<i class="fas fa-times"></i>',
            label: "Fechar",
            callback: () => {
              this._openConcentrationDialogs.delete(actorKey);
            }
          }
        },
        default: "roll",
        close: () => {
          const cur = this._openConcentrationDialogs.get(actorKey);
          if (cur?.dialog === dlg) this._openConcentrationDialogs.delete(actorKey);
        }
      },
      {
        classes: ["coria-dialog", "coria-concentration-dialog"],
        width: 500
      }
    );

    this._openConcentrationDialogs.set(actorKey, { dialog: dlg, dc, openedAt: Date.now() });
    dlg.render(true);
  }

  static _withConcentrationLock(actorKey, fn) {
    const key = String(actorKey || "global");
    const prev = this._concentrationOpLocks.get(key) || Promise.resolve();
    let result = null;
    const next = prev
      .catch(() => {})
      .then(async () => {
        result = await fn();
      });
    this._concentrationOpLocks.set(key, next);
    return next.then(() => result);
  }

  static _isActorConcentrationEffect(eff) {
    if (!eff || eff.disabled) return false;
    const concStatus = CONFIG.specialStatusEffects?.CONCENTRATING || "concentrating";
    if (eff.statuses?.has?.(concStatus) || eff.statuses?.has?.("concentrating")) return true;
    const nameLower = String(eff.name || "").trim().toLowerCase();
    return nameLower === "concentrating" || nameLower.startsWith("concentrating:");
  }

  static _collectConcentrationCandidateScenes(casterActor, sceneId = "") {
    const scenes = new Map();
    const add = sc => {
      if (sc?.id && !scenes.has(sc.id)) scenes.set(sc.id, sc);
    };
    if (sceneId) add(game.scenes?.get(sceneId));
    if (casterActor?.token?.parent) add(casterActor.token.parent);
    if (canvas?.scene) add(canvas.scene);
    if (game.scenes?.active) add(game.scenes.active);
    return Array.from(scenes.values());
  }

  static _collectConcentrationCandidateActors(casterActor, sceneId = "") {
    const actors = new Map(); // uuid -> { actor, tokenDoc }
    const add = (act, tokenDoc = null) => {
      if (!act) return;
      const key = act.uuid || act.id;
      if (!key) return;
      if (!actors.has(key)) {
        actors.set(key, { actor: act, tokenDoc });
      } else if (tokenDoc && !actors.get(key).tokenDoc) {
        actors.get(key).tokenDoc = tokenDoc;
      }
    };
    if (casterActor) add(casterActor, casterActor.token || null);
    for (const sc of this._collectConcentrationCandidateScenes(casterActor, sceneId)) {
      for (const tokDoc of sc.tokens || []) {
        if (tokDoc?.actor) add(tokDoc.actor, tokDoc);
      }
    }
    for (const act of game.actors || []) {
      add(act, null);
    }
    return Array.from(actors.values());
  }

  static _getSpellFamiliesForConcentrationName(spellName) {
    const norm = String(spellName || "")
      .trim()
      .toLowerCase()
      .replace(/’/g, "'");
    const families = new Set();
    if (!norm) return families;
    if (norm.includes("spirit guardians")) {
      families.add("spirit-guardians-caster");
      families.add("spirit-guardians-affected");
      families.add("spirit-guardians-immune");
    }
    if (norm.includes("spirit shroud")) families.add("spirit-shroud");
    if (norm.includes("paths of destiny")) families.add("paths-of-destiny");
    if (/\bblur\b/.test(norm)) families.add("blur");
    if (/\bheroism\b/.test(norm)) families.add("heroism");
    if (/\bbless\b/.test(norm)) families.add("bless");
    if (/\b(?:hex|bruxaria)\b/.test(norm)) families.add("hex");
    return families;
  }

  /**
   * Capture a complete, JSON-serializable snapshot of all active concentration effects on `actor`,
   * including native dnd5e dependents (ActiveEffects, Items, MeasuredTemplates, Regions, Tokens, etc.),
   * module-managed effects on all affected/immune targets (e.g. Bless, Hex, Heroism, Blur, Spirit Shroud,
   * Paths of Destiny, Spirit Guardians caster/affected/immune), legacy templates, and Workshop VFX loops.
   */
  static captureConcentrationSnapshot(actor, { sceneId = "", concEffects = null } = {}) {
    const resolvedSceneId = sceneId || actor?.token?.parent?.id || canvas?.scene?.id || game.scenes?.active?.id || "";
    const empty = {
      version: 2,
      actorId: actor?.id || "",
      actorUuid: actor?.uuid || "",
      actorName: actor?.token?.name || actor?.name || "Personagem",
      actorImg: actor?.token?.texture?.src || actor?.img || "icons/svg/mystery-man.svg",
      sceneId: resolvedSceneId,
      timestamp: Date.now(),
      spellNames: [],
      concEffects: [],
      relatedDocs: [],
      spiritGuardiansMeta: null,
      vfxLoops: [],
      displaySummary: { affectedNames: [], immuneNames: [], hiddenCount: 0, otherDocCount: 0 }
    };
    if (!actor) return empty;

    const rawConc = Array.isArray(concEffects)
      ? concEffects.filter(Boolean)
      : Array.from(actor.concentration?.effects || []);
    const activeConc = rawConc.length > 0
      ? rawConc
      : Array.from(actor.effects || []).filter(e => this._isActorConcentrationEffect(e));
    if (activeConc.length === 0) return empty;

    const casterActorId = actor.id || "";
    const casterActorUuid = actor.uuid || "";
    const concEffectUuids = new Set();
    const concEffectIds = new Set();
    const concItemUuids = new Set();
    const spellNames = [];
    const spellFamilies = new Set();
    const seenDocUuids = new Set();

    const capturedConc = [];
    for (const eff of activeConc) {
      if (!eff) continue;
      if (eff.uuid) {
        concEffectUuids.add(eff.uuid);
        seenDocUuids.add(eff.uuid);
      }
      if (eff.id) concEffectIds.add(eff.id);
      if (eff.origin) concItemUuids.add(eff.origin);
      const dndItem = eff.flags?.dnd5e?.item;
      if (dndItem?.uuid) concItemUuids.add(dndItem.uuid);
      if (dndItem?.id) {
        const ownedItem = actor.items?.get(dndItem.id);
        if (ownedItem?.uuid) concItemUuids.add(ownedItem.uuid);
      }
      const spellName = String(eff.name || "").replace(/^Concentrating:\s*/i, "").trim();
      if (spellName && !spellNames.includes(spellName)) spellNames.push(spellName);
      for (const fam of this._getSpellFamiliesForConcentrationName(spellName)) {
        spellFamilies.add(fam);
      }
      capturedConc.push({
        parentUuid: eff.parent?.uuid || casterActorUuid,
        parentActorId: eff.parent?.id || casterActorId,
        embeddedName: "ActiveEffect",
        docId: eff.id || "",
        uuid: eff.uuid || "",
        spellName,
        data: eff.toObject()
      });
    }

    const relatedDocs = [];
    const candidateScenes = this._collectConcentrationCandidateScenes(actor, resolvedSceneId);
    const candidateActors = this._collectConcentrationCandidateActors(actor, resolvedSceneId);
    const tokenDocByActorUuid = new Map();
    for (const entry of candidateActors) {
      if (entry.actor?.uuid && entry.tokenDoc) {
        tokenDocByActorUuid.set(entry.actor.uuid, entry.tokenDoc);
      }
    }

    const ALLOWED_EMBEDDED = new Set([
      "ActiveEffect",
      "Item",
      "MeasuredTemplate",
      "Region",
      "Token",
      "AmbientLight",
      "Drawing",
      "Tile"
    ]);

    const addRelatedDoc = (doc, sourceTag = "dependent") => {
      if (!doc || !doc.parent || !ALLOWED_EMBEDDED.has(doc.documentName)) return;
      const docKey = doc.uuid || `${doc.parent.uuid}.${doc.documentName}.${doc.id}`;
      if (seenDocUuids.has(docKey)) return;
      seenDocUuids.add(docKey);

      const parent = doc.parent;
      const fl = doc.flags?.["altarion-aitusa"] || {};
      const isImmune =
        doc.documentName === "ActiveEffect" &&
        (Boolean(fl.isSpiritGuardiansImmune) ||
          fl.statusId === "spirit-guardians-immune" ||
          Boolean(doc.statuses?.has?.("spirit-guardians-immune")));
      const isCasterAura =
        doc.documentName === "ActiveEffect" &&
        parent.uuid === casterActorUuid &&
        (Boolean(fl.isSpiritGuardiansCaster) ||
          fl.statusId === "spirit-guardians-caster" ||
          Boolean(fl.isSpiritShroudEffect) ||
          fl.statusId === "spirit-shroud" ||
          Boolean(fl.isPathsOfDestinyEffect) ||
          fl.statusId === "paths-of-destiny");

      let targetName = "";
      let hidden = false;
      if (parent.documentName === "Actor") {
        const tokDoc = parent.token || tokenDocByActorUuid.get(parent.uuid) || null;
        targetName = tokDoc?.name || parent.name || "Criatura";
        hidden = Boolean(tokDoc?.hidden);
      } else if (parent.documentName === "Item") {
        const ownerAct = parent.parent;
        const tokDoc = ownerAct?.token || (ownerAct?.uuid ? tokenDocByActorUuid.get(ownerAct.uuid) : null);
        targetName = tokDoc?.name || ownerAct?.name || parent.name || "Item";
        hidden = Boolean(tokDoc?.hidden);
      } else {
        targetName = doc.name || doc.documentName;
        hidden = Boolean(doc.hidden);
      }

      relatedDocs.push({
        parentUuid: parent.uuid,
        parentActorId: parent.documentName === "Actor" ? parent.id : parent.parent?.id || "",
        embeddedName: doc.documentName,
        docId: doc.id || "",
        uuid: doc.uuid || "",
        targetName,
        hidden,
        isImmune,
        isCasterAura,
        isSelf: parent.uuid === casterActorUuid,
        sourceTag,
        data: doc.toObject()
      });
    };

    // 1. Native dnd5e dependents (legacy flags.dnd5e.dependents + modern dnd5e.registry.dependents)
    const trackedParentUuids = new Set([...concEffectUuids]);
    for (const eff of activeConc) {
      let deps = [];
      try {
        deps = typeof eff.getDependents === "function" ? Array.from(eff.getDependents() || []) : [];
      } catch (_e) {
        deps = [];
      }
      for (const dep of deps) {
        if (!dep) continue;
        addRelatedDoc(dep, "dnd5e-dependent");
        if (dep.uuid) trackedParentUuids.add(dep.uuid);
        // One extra hop for rider dependents (e.g. enchanted item riders)
        try {
          if (typeof dep.getDependents === "function") {
            for (const sub of dep.getDependents() || []) {
              if (sub) addRelatedDoc(sub, "dnd5e-dependent");
            }
          }
        } catch (_e) {}
      }
    }

    // 2. Fallback scan of `flags.dnd5e.dependentOn` + module-managed & origin-linked ActiveEffects
    let spiritGuardiansMeta = null;
    const matchesDependentOn = doc => {
      const depOn = doc?.flags?.dnd5e?.dependentOn;
      if (!depOn) return false;
      return trackedParentUuids.has(depOn) || concEffectIds.has(depOn);
    };

    for (const { actor: candActor } of candidateActors) {
      if (!candActor) continue;
      for (const eff of candActor.effects || []) {
        if (!eff || eff.disabled || eff.transfer) continue;
        if (this._isActorConcentrationEffect(eff)) continue;

        const fl = eff.flags?.["altarion-aitusa"] || {};
        const effCasterId = fl.casterActorId || fl.casterId || fl.sourceActorId || "";
        const isCasterMatch = Boolean(effCasterId && (effCasterId === casterActorId || effCasterId === casterActorUuid));
        const isSelf = candActor.uuid === casterActorUuid;
        const isOriginMatch = Boolean(eff.origin && concItemUuids.has(eff.origin));

        let matched = false;
        let tag = "module-status";
        if (matchesDependentOn(eff)) {
          matched = true;
          tag = "dnd5e-dependent";
        } else {
          for (const fam of spellFamilies) {
            if (!this.doesEffectMatchStatusFamily(eff, fam)) continue;
            const isSgFam =
              fam === "spirit-guardians-caster" ||
              fam === "spirit-guardians-affected" ||
              fam === "spirit-guardians-immune";
            // For Spirit Guardians, match when casterId matches or is absent (mirrors cleanupSpiritGuardiansForCaster).
            // For other spells (e.g. Bless), require matching casterId, matching origin, or caster-self to avoid grabbing another caster's spell.
            if (isCasterMatch || (isSgFam && !effCasterId) || (!effCasterId && (isSelf || isOriginMatch))) {
              matched = true;
              tag = `family:${fam}`;
              break;
            }
          }
          if (!matched && isOriginMatch && (!effCasterId || isCasterMatch)) {
            matched = true;
            tag = "origin";
          }
        }

        if (matched) {
          addRelatedDoc(eff, tag);
          if (
            isSelf &&
            (fl.isSpiritGuardiansCaster ||
              fl.statusId === "spirit-guardians-caster" ||
              eff.statuses?.has?.("spirit-guardians-caster"))
          ) {
            spiritGuardiansMeta = {
              casterActorId,
              casterTokenId: fl.casterTokenId || actor.token?.id || null,
              sceneId: resolvedSceneId,
              slotLevel: Math.max(3, Number(fl.slotLevel || fl.potency || 3)),
              damageType: String(fl.damageType || "radiant"),
              damageTypeLabel: String(fl.damageTypeLabel || "Radiant"),
              spellDc: Number(fl.spellDc || 14),
              immuneTokenIds: Array.isArray(fl.immuneTokenIds) ? [...fl.immuneTokenIds] : [],
              immuneActorIds: Array.isArray(fl.immuneActorIds) ? [...fl.immuneActorIds] : [],
              templateId: fl.templateId || null,
              img: eff.img || "icons/magic/light/projectiles-salvo-blue.webp"
            };
          }
        }
      }

      // Check summoned Items (e.g. Shadow Blade / Flame Blade) and item-embedded dependents on candidate actors
      for (const item of candActor.items || []) {
        if (!item) continue;
        if (matchesDependentOn(item)) {
          addRelatedDoc(item, "dnd5e-dependent");
        }
        for (const ieff of item.effects || []) {
          if (ieff && !ieff.disabled && matchesDependentOn(ieff)) {
            addRelatedDoc(ieff, "dnd5e-dependent");
          }
        }
      }
    }

    // 3. Scene-level dependents (MeasuredTemplates, Regions, Tokens, AmbientLights, Drawings, Tiles) + legacy SG templates
    const hasSg = spellFamilies.has("spirit-guardians-caster");
    const sceneCollections = ["templates", "regions", "tokens", "lights", "drawings", "tiles"];
    for (const sc of candidateScenes) {
      for (const colName of sceneCollections) {
        for (const doc of sc[colName] || []) {
          if (!doc) continue;
          if (matchesDependentOn(doc)) {
            addRelatedDoc(doc, "dnd5e-dependent");
            continue;
          }
          if (
            colName === "templates" &&
            hasSg &&
            ((spiritGuardiansMeta?.templateId && doc.id === spiritGuardiansMeta.templateId) ||
              doc.flags?.["altarion-aitusa"]?.spiritGuardiansCasterId === casterActorId)
          ) {
            addRelatedDoc(doc, "sg-template");
          }
        }
      }
    }

    // 4. Capture active Workshop VFX loops / custom auras for the broken spell(s)
    let vfxLoops = [];
    try {
      if (typeof globalThis.CoriaWorkshopVfx?.captureActiveLoopsForActor === "function") {
        vfxLoops = globalThis.CoriaWorkshopVfx.captureActiveLoopsForActor(casterActorId, spellNames) || [];
      }
    } catch (_e) {
      vfxLoops = [];
    }

    // 5. Build spoiler-safe display summary (never leak hidden NPC token names into public chat!)
    const affectedNames = [];
    const immuneNames = [];
    const hiddenTargets = new Set();
    let otherDocCount = 0;
    for (const rd of relatedDocs) {
      if (rd.embeddedName === "ActiveEffect") {
        if (rd.isCasterAura) continue;
        if (rd.hidden) {
          hiddenTargets.add(`${rd.parentUuid}:${rd.isImmune ? "imm" : "aff"}`);
          continue;
        }
        if (rd.isImmune) {
          if (rd.targetName && !immuneNames.includes(rd.targetName)) immuneNames.push(rd.targetName);
        } else if (rd.targetName && !affectedNames.includes(rd.targetName)) {
          affectedNames.push(rd.targetName);
        }
      } else if (!rd.hidden) {
        otherDocCount++;
      }
    }

    return {
      version: 2,
      actorId: casterActorId,
      actorUuid: casterActorUuid,
      actorName: actor.token?.name || actor.name || "Personagem",
      actorImg: actor.token?.texture?.src || actor.img || "icons/svg/mystery-man.svg",
      sceneId: resolvedSceneId,
      timestamp: Date.now(),
      spellNames,
      concEffects: capturedConc,
      relatedDocs,
      spiritGuardiansMeta,
      vfxLoops,
      displaySummary: {
        affectedNames,
        immuneNames,
        hiddenCount: hiddenTargets.size,
        otherDocCount
      }
    };
  }

  static mergeConcentrationSnapshots(primary, fallback) {
    if (!primary || !Array.isArray(primary.concEffects) || primary.concEffects.length === 0) {
      return fallback ? foundry.utils.deepClone(fallback) : null;
    }
    const merged = foundry.utils.deepClone(primary);
    const fbLoops = Array.isArray(fallback?.vfxLoops) ? fallback.vfxLoops : [];
    if (fbLoops.length > 0) {
      const existing = Array.isArray(merged.vfxLoops) ? merged.vfxLoops : [];
      const seenKeys = new Set(existing.map(l => l?.loopGroupKey || `${l?.actorId}:${l?.itemSlug}:${l?.targetTokenId}`));
      for (const loop of fbLoops) {
        const k = loop?.loopGroupKey || `${loop?.actorId}:${loop?.itemSlug}:${loop?.targetTokenId}`;
        if (!seenKeys.has(k)) {
          seenKeys.add(k);
          existing.push(foundry.utils.deepClone(loop));
        }
      }
      merged.vfxLoops = existing;
    }
    return merged;
  }

  static buildConcentrationBrokenCardHtml(cardState = {}) {
    const actorName = foundry.utils.escapeHTML(cardState.actorName || "Personagem");
    const actorImg = foundry.utils.escapeHTML(cardState.actorImg || "icons/svg/mystery-man.svg");
    const spellNames = Array.isArray(cardState.spellNames) ? cardState.spellNames : [];
    const spellText = foundry.utils.escapeHTML(spellNames.length > 0 ? spellNames.join(", ") : "Magia ativa");
    const dc = Number(cardState.dc || 10);
    const rollTotal = cardState.rollTotal !== undefined && cardState.rollTotal !== null ? Number(cardState.rollTotal) : null;
    const rollNat = cardState.rollNat !== undefined && cardState.rollNat !== null ? Number(cardState.rollNat) : null;
    const isRestored = Boolean(cardState.restored);
    const restoredBy = foundry.utils.escapeHTML(cardState.restoredBy || "");
    const sourceLabel = foundry.utils.escapeHTML(cardState.sourceLabel || "");
    const summary = cardState.displaySummary || {};
    const affectedNames = Array.isArray(summary.affectedNames) ? summary.affectedNames : [];
    const immuneNames = Array.isArray(summary.immuneNames) ? summary.immuneNames : [];
    const hiddenCount = Number(summary.hiddenCount || 0);
    const otherDocCount = Number(summary.otherDocCount || 0);
    const skippedNoPerm = Number(cardState.skippedNoPerm || 0);

    const rollBadge =
      rollTotal !== null && Number.isFinite(rollTotal)
        ? `<span class="coria-conc-broken-roll">${rollTotal} vs CD ${dc}${rollNat !== null && Number.isFinite(rollNat) ? ` <small>(d20: ${rollNat})</small>` : ""}</span>`
        : `<span class="coria-conc-broken-roll">CD ${dc}</span>`;

    const summaryLines = [];
    if (affectedNames.length > 0 || hiddenCount > 0) {
      const parts = affectedNames.map(n => `<span class="coria-conc-pill">${foundry.utils.escapeHTML(n)}</span>`);
      if (hiddenCount > 0) {
        parts.push(`<span class="coria-conc-pill is-muted">+${hiddenCount} oculto${hiddenCount > 1 ? "s" : ""}</span>`);
      }
      summaryLines.push(
        `<div class="coria-conc-broken-group"><span class="coria-conc-broken-lbl">${isRestored ? "Alvos restaurados:" : "Alvos encerrados:"}</span> ${parts.join("")}</div>`
      );
    }
    if (immuneNames.length > 0) {
      const parts = immuneNames.map(n => `<span class="coria-conc-pill is-immune"><i class="fas fa-shield-halved"></i> ${foundry.utils.escapeHTML(n)}</span>`);
      summaryLines.push(
        `<div class="coria-conc-broken-group"><span class="coria-conc-broken-lbl">Imunes:</span> ${parts.join("")}</div>`
      );
    }
    if (otherDocCount > 0) {
      summaryLines.push(
        `<div class="coria-conc-broken-note"><i class="fas fa-shapes"></i> ${otherDocCount} elemento${otherDocCount > 1 ? "s" : ""} vinculado${otherDocCount > 1 ? "s" : ""} ${isRestored ? "restaurado" : "removido"}${otherDocCount > 1 ? "s" : ""} (área/item/invocação).</div>`
      );
    }
    if (sourceLabel) {
      summaryLines.push(
        `<div class="coria-conc-broken-note"><i class="fas fa-sparkles"></i> Alterado por: <strong>${sourceLabel}</strong></div>`
      );
    }
    if (isRestored && skippedNoPerm > 0) {
      summaryLines.push(
        `<div class="coria-conc-broken-note is-warn"><i class="fas fa-triangle-exclamation"></i> ${skippedNoPerm} efeito${skippedNoPerm > 1 ? "s" : ""} sem permissão (Mestre offline).</div>`
      );
    }

    const headerIcon = isRestored ? "fa-rotate-left" : "fa-bolt";
    const headerTitle = isRestored ? "Concentração Restaurada" : "Concentração Quebrada";
    const statusText = isRestored
      ? `<strong>${actorName}</strong> voltou a concentrar em <strong>${spellText}</strong>${restoredBy ? ` <em>(desfeito por ${restoredBy})</em>` : ""}.`
      : `<strong>${actorName}</strong> falhou no teste de concentração e perdeu <strong>${spellText}</strong>.`;

    const btnHtml = isRestored
      ? `<button type="button" class="coria-min-card-btn-secondary coria-conc-undo-btn is-done" disabled>
           <i class="fas fa-check"></i> Concentração Restaurada
         </button>`
      : `<button type="button" class="coria-min-card-btn-secondary coria-conc-undo-btn">
           <i class="fas fa-undo"></i> Undo (Restaurar Concentração)
         </button>`;

    return `
      <div class="altarion-aitusa-ward-chat-tag altarion-arcane-armor-chat-card coria-conc-broken-card ${isRestored ? "is-restored" : ""}">
        <div class="altarion-ward-header">
          <span><i class="fas ${headerIcon}"></i> ${headerTitle}</span>
          ${rollBadge}
        </div>
        <div class="altarion-ward-body">
          <div class="coria-conc-broken-top">
            <img class="coria-conc-broken-avatar" src="${actorImg}" alt="" />
            <div class="coria-conc-broken-text">${statusText}</div>
          </div>
          ${summaryLines.length ? `<div class="coria-conc-broken-details">${summaryLines.join("")}</div>` : ""}
        </div>
        <div class="altarion-arcane-armor-btn-row">
          ${btnHtml}
        </div>
      </div>
    `;
  }

  static async requestBreakConcentrationFromFailedCheck({
    actor,
    actorUuid = "",
    actorId = "",
    sceneId = "",
    dc = 10,
    rollTotal = null,
    rollNat = null,
    ability = "con",
    rollMessageId = "",
    spellNames = [],
    sourceLabel = "",
    clientSnapshot = null
  } = {}) {
    const resolvedUuid = actor?.uuid || actorUuid || "";
    const resolvedId = actor?.id || actorId || "";
    if (!resolvedUuid && !resolvedId) return null;
    const resolvedSceneId = sceneId || actor?.token?.parent?.id || canvas?.scene?.id || "";
    const breakId = rollMessageId
      ? `${rollMessageId}:${sourceLabel || "initial"}`
      : foundry.utils.randomID();

    const params = {
      breakId,
      actorUuid: resolvedUuid,
      actorId: resolvedId,
      sceneId: resolvedSceneId,
      dc: Math.max(10, Math.floor(Number(dc) || 10)),
      rollTotal,
      rollNat,
      ability,
      rollMessageId,
      spellNames: Array.isArray(spellNames) ? spellNames : [],
      sourceLabel,
      clientSnapshot
    };

    if (!game.user?.isGM && game.users?.activeGM && game.socket) {
      game.socket.emit("module.altarion-aitusa", {
        type: "coriaBreakConcentration",
        params
      });
      return null;
    }

    return this.executeBreakConcentration(params);
  }

  static async executeBreakConcentration(params = {}) {
    const breakId = String(params.breakId || "");
    if (breakId) {
      if (this._handledConcentrationBreaks.has(breakId)) return null;
      this._handledConcentrationBreaks.add(breakId);
      if (this._handledConcentrationBreaks.size > 80) {
        const first = this._handledConcentrationBreaks.values().next().value;
        this._handledConcentrationBreaks.delete(first);
      }
    }

    const actor = await this.resolveActorFromUuidOrId(params.actorUuid, params.actorId);
    if (!actor || !actor.isOwner) return null;

    const actorKey = actor.uuid || actor.id;
    return this._withConcentrationLock(actorKey, async () => {
      const rollMsg = params.rollMessageId ? game.messages?.get(params.rollMessageId) : null;
      if (rollMsg?.flags?.["altarion-aitusa"]?.rollLedger?.currentSuccess === true) {
        return null;
      }

      const sceneId = params.sceneId || actor.token?.parent?.id || canvas?.scene?.id || "";
      const liveSnapshot = this.captureConcentrationSnapshot(actor, { sceneId });
      const snapshot = this.mergeConcentrationSnapshots(liveSnapshot, params.clientSnapshot);
      if (!snapshot || !Array.isArray(snapshot.concEffects) || snapshot.concEffects.length === 0) {
        return null;
      }

      // Sync the authoritative GM snapshot onto the roll ledger so Portent/Lucky/Paths of Destiny also restore all targets
      if (rollMsg?.isOwner && rollMsg.flags?.["altarion-aitusa"]?.rollLedger) {
        try {
          await rollMsg.update({
            "flags.altarion-aitusa.rollLedger.concSnapshot": snapshot
          });
        } catch (_e) {}
      }

      const concIdsBefore = new Set(snapshot.concEffects.map(c => c.docId).filter(Boolean));
      const hadActiveOnActor = Array.from(concIdsBefore).some(id => actor.effects?.has?.(id));

      // End concentration via native dnd5e API (fires hooks & deletes native dependents when GM is active)
      if (hadActiveOnActor && typeof actor.endConcentration === "function") {
        try {
          await actor.endConcentration();
        } catch (err) {
          console.warn("[Altarion & Aitusa] endConcentration error:", err);
        }
      }

      // Remove any remaining manual/non-dnd5e concentration marker effects if still present
      const leftoverConcIds = Array.from(concIdsBefore).filter(id => {
        const eff = actor.effects?.get?.(id);
        if (!eff) return false;
        // If no GM is online and dnd5e _preDelete intentionally blocked deletion due to dependents, respect that
        const deps = typeof eff.getDependents === "function" ? eff.getDependents() : [];
        if (deps.length > 0 && !game.users?.activeGM) return false;
        return true;
      });
      if (leftoverConcIds.length > 0) {
        await this.safeDeleteActorEffects(actor, leftoverConcIds);
      }

      // If every concentration effect is still on the actor (e.g. blocked by dnd5e when GM is offline), abort without posting a false card
      if (hadActiveOnActor && Array.from(concIdsBefore).every(id => actor.effects?.has?.(id))) {
        return null;
      }

      // Wait briefly for dnd5e's un-awaited `_onDelete` dependents deletion and our async `deleteActiveEffect` cleanups
      await new Promise(r => setTimeout(r, 140));

      // Delete any straggling snapshotted related documents we own (e.g. when GM is viewing a different scene or on origin-linked effects)
      for (const rd of snapshot.relatedDocs || []) {
        if (!rd?.parentUuid || !rd?.embeddedName || !rd?.docId) continue;
        try {
          const isSynthetic = rd.parentUuid.includes(".Token.");
          let parent = (await fromUuid(rd.parentUuid)) || null;
          if (!parent && !isSynthetic && rd.parentActorId && (rd.embeddedName === "ActiveEffect" || rd.embeddedName === "Item")) {
            parent = game.actors?.get(rd.parentActorId) || null;
          }
          if (!parent || !parent.isOwner) continue;
          const col = parent.getEmbeddedCollection?.(rd.embeddedName);
          if (!col?.has?.(rd.docId)) continue;
          if (rd.embeddedName === "ActiveEffect" && parent.documentName === "Actor") {
            await this.safeDeleteActorEffects(parent, [rd.docId], { skipSpiritGuardiansCleanup: true });
          } else {
            await parent.deleteEmbeddedDocuments(rd.embeddedName, [rd.docId]);
          }
        } catch (err) {
          const msg = String(err?.message || err || "");
          if (!msg.includes("does not exist")) {
            console.warn("[Altarion & Aitusa] Error cleaning up concentration straggler:", err);
          }
        }
      }

      // Ensure Workshop VFX loops and auras are cleanly stopped across all clients
      const spellNames = snapshot.spellNames?.length ? snapshot.spellNames : params.spellNames || [];
      for (const sp of spellNames) {
        const effLabel = `Concentrating: ${sp}`;
        try {
          globalThis.CoriaWorkshopVfx?.stopLoopsForActorEffect?.(actor.id, effLabel, "", { isCasterWide: true });
          if (game.socket) {
            game.socket.emit("module.altarion-aitusa", {
              type: "coriaStopWorkshopVfx",
              params: { actorId: actor.id, effectName: effLabel, tokenId: "", isCasterWide: true }
            });
          }
        } catch (_e) {}
      }
      try {
        CoriaAuraEngine.syncAllSceneAuras();
      } catch (_e) {}

      const cardState = {
        actorId: snapshot.actorId,
        actorUuid: snapshot.actorUuid,
        actorName: snapshot.actorName,
        actorImg: snapshot.actorImg,
        sceneId: snapshot.sceneId,
        spellNames,
        dc: params.dc,
        rollTotal: params.rollTotal,
        rollNat: params.rollNat,
        ability: params.ability || "con",
        rollMessageId: params.rollMessageId || "",
        sourceLabel: params.sourceLabel || "",
        displaySummary: snapshot.displaySummary,
        restored: false,
        restoredBy: "",
        restoredByUserId: "",
        skippedNoPerm: 0,
        snapshot
      };

      const createdMsg = await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor, token: actor.token || undefined }),
        content: this.buildConcentrationBrokenCardHtml(cardState),
        flags: {
          "altarion-aitusa": {
            isConcentrationBrokenCard: true,
            chatChannel: "combat",
            concentrationBrokenCard: cardState
          }
        }
      });

      if (createdMsg?.id && rollMsg?.isOwner && rollMsg.flags?.["altarion-aitusa"]?.rollLedger) {
        try {
          await rollMsg.update({
            "flags.altarion-aitusa.rollLedger.brokenCardMsgId": createdMsg.id
          });
        } catch (_e) {}
      }

      return createdMsg;
    });
  }

  static async _restoreEmbeddedDocEntry(entry, uuidRemap) {
    if (!entry?.parentUuid || !entry?.embeddedName || !entry?.data) {
      return { restored: false, skipped: "invalid", newUuid: "" };
    }
    const isSynthetic = String(entry.parentUuid).includes(".Token.");
    let parent = null;
    try {
      parent = (await fromUuid(entry.parentUuid)) || null;
    } catch (_e) {
      parent = null;
    }
    if (!parent && !isSynthetic && entry.parentActorId && (entry.embeddedName === "ActiveEffect" || entry.embeddedName === "Item")) {
      parent = game.actors?.get(entry.parentActorId) || null;
    }
    if (!parent) return { restored: false, skipped: "missing-parent", newUuid: "" };
    if (!parent.isOwner) return { restored: false, skipped: "no-perm", newUuid: "" };

    const doCreate = async () => {
      const col = parent.getEmbeddedCollection?.(entry.embeddedName);
      if (entry.docId && col?.has?.(entry.docId)) {
        return { restored: false, skipped: "exists", newUuid: entry.uuid || "" };
      }

      const cleanData = foundry.utils.deepClone(entry.data);
      const fl = cleanData.flags?.["altarion-aitusa"] || {};
      if (entry.embeddedName === "ActiveEffect") {
        // Avoid duplicating an already-recreated custom spell status from the same caster
        const statusId = fl.statusId || "";
        const effCasterId = fl.casterActorId || fl.casterId || "";
        if (statusId && col) {
          const dup = Array.from(col).find(e => {
            if (e.disabled) return false;
            const efl = e.flags?.["altarion-aitusa"] || {};
            const sameStatus = efl.statusId === statusId || e.statuses?.has?.(statusId);
            if (!sameStatus) return false;
            const eCaster = efl.casterActorId || efl.casterId || "";
            return !effCasterId || !eCaster || eCaster === effCasterId;
          });
          if (dup) return { restored: false, skipped: "exists", newUuid: dup.uuid || "" };
        }
      }

      // Rewrite flags.dnd5e.dependentOn if the parent concentration effect could not keep its original _id
      const depOn = cleanData.flags?.dnd5e?.dependentOn;
      if (depOn && uuidRemap?.has?.(depOn)) {
        foundry.utils.setProperty(cleanData, "flags.dnd5e.dependentOn", uuidRemap.get(depOn));
      }
      // Rewrite legacy flags.dnd5e.dependents entries if any
      const legacyDeps = cleanData.flags?.dnd5e?.dependents;
      if (Array.isArray(legacyDeps) && uuidRemap?.size > 0) {
        cleanData.flags.dnd5e.dependents = legacyDeps.map(d =>
          d?.uuid && uuidRemap.has(d.uuid) ? { ...d, uuid: uuidRemap.get(d.uuid) } : d
        );
      }

      const desiredId = cleanData._id || entry.docId || "";
      let created = null;
      if (desiredId) {
        cleanData._id = desiredId;
        try {
          const arr = await parent.createEmbeddedDocuments(entry.embeddedName, [cleanData], { keepId: true });
          created = arr?.[0] || null;
        } catch (_keepErr) {
          delete cleanData._id;
        }
      }
      if (!created) {
        delete cleanData._id;
        const arr = await parent.createEmbeddedDocuments(entry.embeddedName, [cleanData]);
        created = arr?.[0] || null;
      }
      if (created && entry.uuid && created.uuid && entry.uuid !== created.uuid && uuidRemap) {
        uuidRemap.set(entry.uuid, created.uuid);
      }
      return { restored: Boolean(created), skipped: created ? "" : "failed", newUuid: created?.uuid || "" };
    };

    if (entry.embeddedName === "ActiveEffect" && parent.documentName === "Actor") {
      return this._withActorEffectLock(parent, doCreate);
    }
    return doCreate();
  }

  /**
   * Idempotently restore a concentration snapshot (supports both v2 full snapshots and legacy v1
   * `{ concEffects, dependentEffects }` snapshots from older roll-ledger messages).
   */
  static async restoreConcentrationSnapshot(snapshot, { fallbackActor = null } = {}) {
    const stats = { restoredCount: 0, skippedNoPerm: 0, skippedExists: 0 };
    if (!snapshot) return stats;

    // Legacy v1 roll-ledger snapshot support
    if (!snapshot.version && (Array.isArray(snapshot.concEffects) || Array.isArray(snapshot.dependentEffects))) {
      const actor = fallbackActor || (await this.resolveActorFromUuidOrId(snapshot.actorUuid, snapshot.actorId));
      if (!actor || !actor.isOwner) {
        stats.skippedNoPerm++;
        return stats;
      }
      for (const effData of [...(snapshot.concEffects || []), ...(snapshot.dependentEffects || [])]) {
        if (!effData) continue;
        const cleanData = foundry.utils.deepClone(effData);
        const already = actor.effects.some(e => e.id === cleanData._id || e.name === cleanData.name);
        if (already) {
          stats.skippedExists++;
          continue;
        }
        delete cleanData._id;
        await actor.createEmbeddedDocuments("ActiveEffect", [cleanData]);
        stats.restoredCount++;
      }
      try {
        CoriaAuraEngine.syncAllSceneAuras();
      } catch (_e) {}
      return stats;
    }

    const uuidRemap = new Map();
    const recordRes = r => {
      if (r.restored) stats.restoredCount++;
      else if (r.skipped === "no-perm") stats.skippedNoPerm++;
      else if (r.skipped === "exists") stats.skippedExists++;
    };

    // Phase 1: Restore the caster's Concentration ActiveEffect(s) first (preserving exact _id/UUID via keepId)
    for (const cEntry of snapshot.concEffects || []) {
      recordRes(await this._restoreEmbeddedDocEntry(cEntry, uuidRemap));
    }

    // Phase 2: Restore Spirit Guardians - Immune effects BEFORE the caster aura so immune allies are never marked affected
    const allRelated = Array.isArray(snapshot.relatedDocs) ? snapshot.relatedDocs : [];
    const immuneEntries = allRelated.filter(rd => rd.isImmune);
    const nonImmuneEntries = allRelated.filter(rd => !rd.isImmune);
    for (const rd of immuneEntries) {
      recordRes(await this._restoreEmbeddedDocEntry(rd, uuidRemap));
    }

    // Fallback: ensure every immuneTokenId recorded on spirit-guardians-caster has its Immune status restored
    const sgMeta = snapshot.spiritGuardiansMeta;
    if (sgMeta && Array.isArray(sgMeta.immuneTokenIds) && sgMeta.immuneTokenIds.length > 0) {
      const sc = (sgMeta.sceneId ? game.scenes?.get(sgMeta.sceneId) : null) || canvas?.scene || game.scenes?.active;
      for (const tokId of sgMeta.immuneTokenIds) {
        const tokDoc = sc?.tokens?.get(tokId);
        const tActor = tokDoc?.actor;
        if (!tActor) continue;
        if (!tActor.isOwner) {
          if (!this.hasStatus(tActor, "spirit-guardians-immune")) stats.skippedNoPerm++;
          continue;
        }
        const alreadyImmune = tActor.effects.some(e => {
          const fl = e.flags?.["altarion-aitusa"] || {};
          return (
            (fl.isSpiritGuardiansImmune || fl.statusId === "spirit-guardians-immune" || e.statuses?.has?.("spirit-guardians-immune")) &&
            (!fl.casterActorId || fl.casterActorId === sgMeta.casterActorId)
          );
        });
        if (!alreadyImmune) {
          await this.applyOrUpdateStatusEffect(tActor, {
            statusId: "spirit-guardians-immune",
            name: "Spirit Guardians - Immune",
            img: sgMeta.img || "icons/magic/light/projectiles-salvo-blue.webp",
            description: `<p>Designated by <strong>${foundry.utils.escapeHTML(snapshot.actorName || "Caster")}</strong> to be unaffected by <strong>Spirit Guardians</strong>.</p>`,
            durationSeconds: 600,
            durationRounds: 100,
            extraFlags: {
              isSpiritGuardiansImmune: true,
              casterActorId: sgMeta.casterActorId,
              tokenId: tokId
            }
          });
          stats.restoredCount++;
        }
      }
    }

    // Phase 3: Restore all remaining related docs (caster auras, target effects, summoned items, templates, regions, tokens)
    // Put caster auras before target effects and ActiveEffects after parent Items/Tokens
    const orderWeight = rd => {
      if (rd.embeddedName === "Token" || rd.embeddedName === "Item") return 0;
      if (rd.isCasterAura) return 1;
      if (rd.embeddedName === "ActiveEffect") return 2;
      return 3;
    };
    const orderedRest = [...nonImmuneEntries].sort((a, b) => orderWeight(a) - orderWeight(b));
    for (const rd of orderedRest) {
      recordRes(await this._restoreEmbeddedDocEntry(rd, uuidRemap));
    }

    // Phase 4: Re-sync auras, Spirit Guardians area state (NEVER re-triggering entry damage!), and Workshop VFX loops
    try {
      CoriaAuraEngine.syncAllSceneAuras();
    } catch (_e) {}

    if (sgMeta && canvas?.ready && (!sgMeta.sceneId || canvas.scene?.id === sgMeta.sceneId)) {
      try {
        await this.evaluateSpiritGuardiansAuraForScene({ triggerEntryDamage: false });
      } catch (_e) {}
    }

    if (Array.isArray(snapshot.vfxLoops) && snapshot.vfxLoops.length > 0) {
      const loopsCopy = foundry.utils.deepClone(snapshot.vfxLoops);
      setTimeout(() => {
        try {
          globalThis.CoriaWorkshopVfx?.restoreCapturedLoops?.(loopsCopy);
        } catch (_e) {}
      }, 220);
    }

    return stats;
  }

  static async restoreConcentrationFromCardMessage(
    message,
    { requestedBy = "", requestedByUserId = "", skipIfAlreadyRestored = true } = {}
  ) {
    if (!message) return null;
    const initialState = message.flags?.["altarion-aitusa"]?.concentrationBrokenCard;
    if (!initialState) return null;
    if (skipIfAlreadyRestored && initialState.restored) return null;

    const actorKey = initialState.actorUuid || initialState.actorId || message.id;
    return this._withConcentrationLock(actorKey, async () => {
      const freshMsg = game.messages?.get(message.id) || message;
      const cardState = foundry.utils.deepClone(freshMsg.flags?.["altarion-aitusa"]?.concentrationBrokenCard || null);
      if (!cardState) return null;
      if (skipIfAlreadyRestored && cardState.restored) return null;

      const casterActor = await this.resolveActorFromUuidOrId(cardState.actorUuid, cardState.actorId);
      const res = await this.restoreConcentrationSnapshot(cardState.snapshot, { fallbackActor: casterActor });

      cardState.restored = true;
      cardState.restoredAt = Date.now();
      cardState.restoredBy = requestedBy || game.user?.name || "";
      cardState.restoredByUserId = requestedByUserId || game.user?.id || "";
      cardState.skippedNoPerm = Number(res.skippedNoPerm || 0);

      if (freshMsg.isOwner && typeof freshMsg.update === "function") {
        await freshMsg.update({
          content: this.buildConcentrationBrokenCardHtml(cardState),
          "flags.altarion-aitusa.concentrationBrokenCard": cardState
        });
      }

      const spellLabel = Array.isArray(cardState.spellNames) && cardState.spellNames.length
        ? cardState.spellNames.join(", ")
        : "magia";
      if (res.skippedNoPerm > 0) {
        ui.notifications?.warn?.(
          `[Concentração] ${cardState.actorName} voltou a concentrar em ${spellLabel}, mas ${res.skippedNoPerm} efeito(s) em outros alvos não puderam ser restaurados sem o Mestre online.`
        );
      } else {
        ui.notifications?.info?.(
          `[Concentração] ${cardState.actorName} voltou a concentrar em ${spellLabel}!`
        );
      }
      return res;
    });
  }

}
