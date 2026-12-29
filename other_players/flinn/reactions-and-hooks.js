/**
 * FlinnManager Domain Slice: FlinnReactionsAndHooksMixin
 */

import { OtherPlayersBase } from "../OtherPlayersBase.js";
import { AltarionAutomationManager } from "../../scripts/automations.js";
import { CoriaRollLedger } from "../../scripts/roll-ledger.js";
import { createV2Dialog } from "../../scripts/dialog-v2.js";
import { isIgnoredBackupActor, shouldThisClientRunAutoSync } from "../../scripts/sync-guard.js";

const MODULE_ID = "altarion-aitusa";

export class FlinnReactionsAndHooksMixin {
  /**
   * Open a dialog listing all creatures within 60 ft of `caster` on the canvas (showing each creature's
   * token/portrait icon and name, plus canvas hover highlight) so the caster of `Silvery Barbs` can
   * grant Advantage on the next ability check, attack roll, or saving throw within 1 minute.
   */
  static async openSilveryBarbsAdvantageTargetDialog(caster, spellImg = null) {
    if (!caster) return;
    const casterTok = AltarionAutomationManager.getActorCanvasToken(caster);
    const candidates = [];
    const seenIds = new Set();

    for (const tok of canvas?.tokens?.placeables || []) {
      const tokActor = tok?.actor;
      if (!tokActor) continue;
      const hp = Number(tokActor.system?.attributes?.hp?.value ?? 1);
      if (hp <= 0) continue;

      let dist = null;
      if (casterTok && tok.id !== casterTok.id) {
        dist = AltarionAutomationManager.getTokenDistanceFt(casterTok, tok);
        if (dist !== null && dist > 60) continue;
      } else if (casterTok && tok.id === casterTok.id) {
        dist = 0;
      }

      const key = tok.id || tokActor.id;
      if (seenIds.has(key)) continue;
      seenIds.add(key);

      candidates.push({
        tokenId: tok.id || "",
        actorId: tokActor.id,
        name: tok.name || tokActor.name,
        img: tok.document?.texture?.src || tokActor.img || "icons/svg/mystery-man.svg",
        dist
      });
    }

    if (candidates.length === 0) {
      candidates.push({
        tokenId: casterTok?.id || "",
        actorId: caster.id,
        name: caster.name,
        img: caster.img || "icons/svg/mystery-man.svg",
        dist: 0
      });
    }

    const rowsHtml = candidates
      .map(
        (c, idx) => `
          <label class="coria-creature-pick-row" data-token-id="${c.tokenId}" style="display:flex; align-items:center; gap:10px; padding:6px 10px; margin:4px 0; border-radius:6px; background:rgba(15,23,42,0.75); border:1px solid rgba(56,189,248,0.35); cursor:pointer;">
            <input type="radio" name="silvery-barbs-ally" value="${c.actorId}" data-token-id="${c.tokenId}" data-target-name="${c.name}" ${idx === 0 ? "checked" : ""} />
            <img src="${c.img}" style="width:32px; height:32px; border-radius:4px; object-fit:cover; border:1px solid #38bdf8; flex-shrink:0;" />
            <span style="flex:1; font-weight:700; color:#f1f5f9; text-align:left;">${c.name}</span>
            <span style="font-size:0.76rem; color:#94a3b8;">${c.dist !== null ? `${c.dist} ft` : "No Mapa"}</span>
          </label>
        `
      )
      .join("");

    createV2Dialog(
      {
        title: `Silvery Barbs — Conceder Vantagem (60 ft)`,
        content: `
          <div class="coria-arcane-box" style="text-align:left;">
            <h3 style="text-align:center;">Escolher Criatura para Receber Vantagem</h3>
            <p style="font-size:0.86rem; color:#cbd5e1; margin-bottom:8px;">
              Escolha uma criatura a até <strong>60 ft</strong> de <strong>${caster.name}</strong> para receber <strong>Vantagem</strong> no próximo teste de atributo, jogada de ataque ou salvaguarda que realizar em até <strong>1 minuto</strong>:
            </p>
            <div style="max-height:240px; overflow-y:auto; padding-right:4px;">
              ${rowsHtml}
            </div>
          </div>
        `,
        buttons: {
          confirm: {
            icon: '<i class="fas fa-feather-alt"></i>',
            label: "Conceder Vantagem (1 Minuto)",
            callback: async (html) => {
              const root = html instanceof HTMLElement ? html : html?.[0];
              const checked = root?.querySelector('input[name="silvery-barbs-ally"]:checked');
              if (!checked) return;
              const targetActorId = checked.value;
              const targetTokenId = checked.getAttribute("data-token-id") || "";
              const targetTok = targetTokenId ? canvas?.tokens?.get?.(targetTokenId) : null;
              const targetActor = targetTok?.actor || game.actors?.get(targetActorId);
              if (!targetActor) return;

              if (!targetActor.isOwner && !game.users?.activeGM) {
                ui.notifications?.warn?.(
                  `[Silvery Barbs] Não foi possível aplicar a Vantagem em ${targetActor.name} sem o Mestre conectado.`
                );
                return;
              }
              await AltarionAutomationManager.applyOrUpdateStatusEffect(targetActor, {
                statusId: "silvery-barbs-advantage",
                name: "Silvery Barbs (Advantage on Next Roll)",
                img: spellImg || "icons/magic/air/wind-stream-blue-gray.webp",
                description: `<p><strong>Silvery Barbs:</strong> You have <strong>Advantage</strong> on the next ability check, attack roll, or saving throw you make within 1 minute. A magia encerra este efeito assim que a rolagem é feita.</p>`,
                durationSeconds: 60,
                durationRounds: 10,
                extraFlags: {
                  isSilveryBarbsAdvantageEffect: true,
                  casterId: caster.id
                }
              }, { allowGmRelay: true });

              await AltarionAutomationManager.sendMinimalistFeatureCard(caster, {
                icon: "fa-feather-alt",
                title: `Silvery Barbs — Advantage Granted!`,
                bodyHtml: `
                  <strong>${foundry.utils.escapeHTML(caster.name)}</strong> redirected the silver threads of fate to bolster <strong>${foundry.utils.escapeHTML(targetActor.name)}</strong>!<br>
                  &bull; <strong>Effect:</strong> <strong>${foundry.utils.escapeHTML(targetActor.name)}</strong> has <strong>Advantage</strong> on the next ability check, attack roll, or saving throw made within 1 minute!
                `,
                flags: { isD20ReactionCard: true }
              });
            }
          },
          cancel: {
            icon: '<i class="fas fa-times"></i>',
            label: "Cancelar"
          }
        },
        default: "confirm",
        render: (html) => {
          const root = html instanceof HTMLElement ? html : html?.[0];
          if (!root) return;
          root.querySelector('button[data-button="confirm"]')?.classList.add("btn-arcane");
          AltarionAutomationManager.bindTokenHoverHighlightListeners(root, ".coria-creature-pick-row");
        }
      },
      { classes: ["coria-dialog"], width: 440 }
    ).render(true);
  }

  /**
   * Resolve target Actors and their ACs from an Attack Roll ChatMessage (or active canvas targets).
   */
  static resolveAttackRollTargets(message) {
    const results = [];
    const seenActorIds = new Set();

    const flagTargets = message?.flags?.dnd5e?.targets;
    if (Array.isArray(flagTargets) && flagTargets.length > 0) {
      for (const t of flagTargets) {
        let actor = null;
        let token = null;
        if (t?.uuid && typeof fromUuidSync === "function") {
          try {
            const doc = fromUuidSync(t.uuid);
            if (doc?.documentName === "Token") {
              token = doc.object || null;
              actor = doc.actor || null;
            } else if (doc?.documentName === "Actor") {
              actor = doc;
              token = AltarionAutomationManager.getActorCanvasToken(actor);
            }
          } catch (_) {
            // ignore
          }
        }
        if (!actor && t?.name) {
          const lower = String(t.name).trim().toLowerCase();
          actor = game.actors?.find(a => a.name?.trim().toLowerCase() === lower) || null;
          token = actor ? AltarionAutomationManager.getActorCanvasToken(actor) : null;
        }
        if (actor && !seenActorIds.has(actor.id)) {
          seenActorIds.add(actor.id);
          const ac = Number(actor.system?.attributes?.ac?.value ?? t?.ac ?? 10);
          results.push({ actor, token, ac, name: t?.name || actor.name });
        }
      }
    }

    if (results.length === 0) {
      for (const tok of Array.from(game.user?.targets || [])) {
        const actor = tok?.actor;
        if (actor && !seenActorIds.has(actor.id)) {
          seenActorIds.add(actor.id);
          const ac = Number(actor.system?.attributes?.ac?.value ?? 10);
          results.push({ actor, token: tok, ac, name: tok.name || actor.name });
        }
      }
    }

    return results;
  }

  /* -------------------------------------------- */
  /*  Runtime Hooks (Spells, Portent & Chat d20)  */
  /* -------------------------------------------- */

  static registerFlinnHooks() {
    if (this._hooksInitialized) return;
    this._hooksInitialized = true;

    // 0. Inject "Flinn's Portent Rolls" floating button when Foundry is ready & keep it updated
    Hooks.once("ready", async () => {
      const flinn = this.getFlinnActor();
      if (flinn && shouldThisClientRunAutoSync(flinn)) {
        const { wizardLevel, clericLevel } = this.getLevels(flinn);
        if (!Array.isArray(flinn.flags?.[MODULE_ID]?.portentDice) && wizardLevel >= 2) {
          await this.rollFlinnPortentsBlind(flinn);
        }
        // One-shot migration: switch Flinn's Cleric Spellcasting Ability to Intelligence & enforce strict Cleric-level Domain Spells (1/3/5/7/9)
        if (!flinn.getFlag(MODULE_ID, "flinnClericIntDomainV1")) {
          try {
            const clericCls = flinn.items.find(
              i => i.type === "class" && (i.system?.identifier?.toLowerCase() === "cleric" || i.name?.trim().toLowerCase() === "cleric")
            );
            if (clericCls) {
              await clericCls.update({
                "system.spellcasting.ability": "int",
                "system.spellcasting.preparation.formula": "max(1, @classes.cleric.levels + @abilities.int.mod)"
              });
            }
            await this.syncFlinnSpellsAndClericList(flinn, {
              wizardLevel: wizardLevel || this.PRIMARY_CLASS.defaultLevel,
              clericLevel: clericLevel || this.SECONDARY_CLASS.defaultLevel
            });
            await flinn.setFlag(MODULE_ID, "flinnClericIntDomainV1", true);
            OtherPlayersBase.refreshActor(flinn);
            if (flinn.sheet?.rendered) flinn.sheet.render(false);
          } catch (err) {
            console.warn("[Flinn] Non-fatal warning migrating Cleric INT & Domain Spells:", err);
          }
        }
      }
      this.refreshPortentFloatingButton();
    });

    Hooks.on("updateActor", (actor, changed) => {
      if (this.isFlinn(actor)) {
        this.refreshPortentFloatingButton();
        if (changed?.flags?.[MODULE_ID]?.portentDice && this._activePortentDialog?.rendered) {
          try {
            this._activePortentDialog.close();
          } catch (_) {
            // ignore
          }
        }
      }
    });

    Hooks.on("createActor", (actor) => {
      if (this.isFlinn(actor)) this.refreshPortentFloatingButton();
    });

    // 1. Tag any newly dragged/created spell on Flinn as Wizard by default if it lacks flinnSpellOrigin
    Hooks.on("createItem", async (item) => {
      const actor = item?.parent;
      if (!actor || !actor.isOwner || !this.isFlinn(actor) || OtherPlayersBase.isSyncing(actor.id)) return;
      if (item.type !== "spell") return;
      if (!item.flags?.[MODULE_ID]?.flinnSpellOrigin) {
        await item.update({
          "system.sourceItem": "class:wizard",
          [`flags.${MODULE_ID}.flinnSpellOrigin`]: "wizard"
        });
      }
    });

    // 2. Intercept unprepared leveled Wizard spell casts on Flinn -> Intuitive Arcanum (Accidental Casting)
    Hooks.on("dnd5e.preUseActivity", (activity, usageConfig, dialogConfig, messageConfig) => {
      const item = activity?.item;
      const actor = item?.actor;
      if (!item || !actor || !this.isFlinn(actor)) return;

      // Direct click on the "Intuitive Arcanum" feature item
      if (
        item.type === "feat" &&
        (item.flags?.[MODULE_ID]?.isIntuitiveArcanumFeature ||
          item.name?.trim().toLowerCase() === "intuitive arcanum")
      ) {
        this.openIntuitiveArcanumDialog(actor);
        return false;
      }

      // Direct click on "Portent" feature item -> open "Flinn's Portent Rolls"
      if (item.type === "feat" && item.name?.trim().toLowerCase().includes("portent")) {
        this.openPortentRollsDialog(actor, { mode: "view" });
        return false;
      }

      // Casting an unprepared leveled Wizard spell triggers Accidental Casting
      // (skip innate spells so the Innate Spellcasting vs Spell Slot dialog can handle them)
      if (item.type === "spell" && Number(item.system?.level || 0) >= 1) {
        const prepMode = String(item.system?.method || item.system?.preparation?.mode || "spell").toLowerCase();
        const isInnateSpell =
          prepMode === "innate" ||
          Boolean(globalThis.CoriaSheetEnhancer?.getInnateSpellInfo?.(actor, item)?.isInnate);
        const isPrepared = Number(item.system?.prepared || 0) >= 1;
        const origin =
          item.flags?.[MODULE_ID]?.flinnSpellOrigin ||
          (item.system?.sourceItem === "class:cleric" ? "cleric" : "wizard");

        if (
          !isInnateSpell &&
          !isPrepared &&
          origin === "wizard" &&
          !usageConfig?.intuitiveArcanumApproved &&
          !this._approvingIntuitiveArcanumCast
        ) {
          this.openIntuitiveArcanumDialog(actor, { spellItem: item, activity });
          return false;
        }
      }
    });

    // 3. When Flinn casts "Paths of Destiny" or uses "Channel Divinity: Harness Divine Power"
    Hooks.on("dnd5e.postUseActivity", async (activity) => {
      const item = activity?.item;
      const actor = item?.actor;
      if (!item || !actor || !actor.isOwner || !this.isFlinn(actor)) return;

      const nameLow = String(item.name || "").trim().toLowerCase();

      // 3a. Channel Divinity: Harness Divine Power (TCE) — Spell Slot Recovery Dialog
      const isHarnessDivinePower =
        Boolean(item.flags?.[MODULE_ID]?.isHarnessDivinePowerFeat) ||
        nameLow.includes("harness divine power");
      if (isHarnessDivinePower) {
        await this.openHarnessDivinePowerDialog(actor, item);
        return;
      }

      // 3b. Paths of Destiny — 1-minute status effect
      const isPaths =
        Boolean(item.flags?.[MODULE_ID]?.isPathsOfDestinySpell) ||
        nameLow === "paths of destiny";
      if (!isPaths) return;

      await AltarionAutomationManager.applyOrUpdateStatusEffect(actor, {
        statusId: "paths-of-destiny",
        name: "Paths of Destiny (60 ft Reaction d20 Twist)",
        img: "modules/altarion-aitusa/flinn_icons/paths-of-destiny.jpg",
        description: `<div class="rd__b  rd__b--2"><p><strong>Paths of Destiny (Concentration, up to 1 minute):</strong> As a reaction whenever a creature you can see within 60 feet of you makes an attack roll, an ability check, or a saving throw, you can force an additional <strong>d20</strong> to be rolled and choose whether the creature uses its original d20 roll or the new d20.</p></div>`,
        durationSeconds: 60,
        durationRounds: 10,
        extraFlags: {
          isPathsOfDestinyEffect: true,
          casterId: actor.id
        }
      });

      ui.notifications.info(
        `[Paths of Destiny] Active on ${actor.name} for 1 minute! Reaction buttons will appear on d20 rolls within 60 ft.`
      );
    });

    // 4. Unified Chat Hook for d20 Roll Reactions:
    //    - Paths of Destiny (Flinn & GM only)
    //    - Portent (Flinn & GM only)
    //    - Lucky Feat (Flinn & GM only)
    //    - Halfling Lucky (Flinn & GM only, when Flinn rolls natural 1)
    //    - Shield (Targeted player & GM only, when attack hits/exceeds AC & Shield is prepared + castable)
    //    - Silvery Barbs (Each eligible player within 60 ft & GM only, on ability check or successful attack/save)
    const onRenderChatMsg = (message, html) => {
      const rootEl = html instanceof HTMLElement ? html : html?.[0];
      if (!rootEl) return;

      // 4a. Choice buttons inside a Paths of Destiny or Lucky Feat Twist Card
      for (const choiceBtn of rootEl.querySelectorAll(".coria-paths-choice-btn")) {
        if (choiceBtn.dataset.boundListener) continue;
        choiceBtn.dataset.boundListener = "true";
        choiceBtn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          ev.stopPropagation();

          const flinn = this.getFlinnActor();
          if (!this.isUserFlinnController(flinn)) {
            ui.notifications.warn("Apenas o jogador de Flinn ou o Mestre pode escolher o dado.");
            return;
          }

          const cardSource = choiceBtn.getAttribute("data-card-source") || "Paths of Destiny";
          const chosenLabel = choiceBtn.getAttribute("data-choice-label") || "Novo d20";
          const chosenTotal = Number(choiceBtn.getAttribute("data-chosen-total") || 0);
          const chosenNat = Number(choiceBtn.getAttribute("data-chosen-nat") || 0);
          const targetName = choiceBtn.getAttribute("data-target-name") || "A criatura";
          const originMsgId = choiceBtn.getAttribute("data-origin-msg-id") || "";
          const cardMsgId = choiceBtn.getAttribute("data-card-msg-id") || "";
          const targetKey = choiceBtn.getAttribute("data-target-key") || "";
          const rollerActorId = choiceBtn.getAttribute("data-roller-actor-id") || "";

          const choiceChatChannel =
            globalThis.CoriaChatTabs?.getChannelForOriginRoll?.({
              originMsgId,
              cardMsgId,
              defaultChannel: "combat"
            }) || "combat";

          await AltarionAutomationManager.sendMinimalistFeatureCard(flinn, {
            icon: cardSource === "Lucky Feat" ? "fa-clover" : "fa-hourglass-end",
            title: `${cardSource} — Die Selected (${chosenTotal})!`,
            bodyHtml: `
              <strong>${foundry.utils.escapeHTML(flinn?.name || "Flinn")}</strong> selected <strong>${foundry.utils.escapeHTML(targetName)}</strong>'s roll outcome (<strong>${foundry.utils.escapeHTML(chosenLabel)}</strong>)!<br>
              &bull; <strong>Final Result (d20 = ${chosenNat}):</strong> <strong>${chosenTotal}</strong>
            `,
            flags: {
              isPathsOfDestinyCard: true,
              isD20ReactionCard: true,
              chatChannel: choiceChatChannel,
              originRollMessageId: originMsgId
            }
          });

          await CoriaRollLedger.applyRollIntervention({
            rollMessageId: originMsgId,
            cardMessageId: cardMsgId,
            targetKey,
            rollerActorId,
            newTotal: chosenTotal,
            newNat: chosenNat,
            sourceLabel: `${cardSource} (${chosenLabel})`
          });
        });
      }

      // Skip injecting reaction buttons on non-roll cards, blind rolls (for non-GM), or our own reaction cards
      if (message.blind && !game.user?.isGM) return;
      if (
        message.flags?.[MODULE_ID]?.isPathsOfDestinyCard ||
        message.flags?.[MODULE_ID]?.isD20ReactionCard ||
        message.flags?.[MODULE_ID]?.isPortentBlindRoll
      ) {
        return;
      }
      if (rootEl.querySelector(".coria-d20-reactions-bar")) return;
      // Skip expensive actor/distance scans for historical chat cards from earlier sessions (>20 min old)
      const msgTs = Number(message.timestamp || 0);
      if (msgTs > 0 && Date.now() - msgTs > 20 * 60 * 1000) return;

      const roll = message.rolls?.[0];
      if (!roll) return;
      const rawType = String(
        message.flags?.dnd5e?.roll?.type ||
          message.flags?.dnd5e?.activity?.type ||
          roll.options?.type ||
          ""
      ).toLowerCase();
      if (rawType === "damage" || rawType === "healing") return;

      const d20Term =
        roll.terms?.find(t => t?.faces === 20) ||
        roll.dice?.find(d => d?.faces === 20) ||
        null;
      if (!d20Term) return;

      const isAttackRoll = rawType === "attack";
      const isSavingThrow =
        rawType === "save" ||
        rawType === "savingthrow" ||
        rawType === "concentration" ||
        rawType === "death";
      const isAbilityCheck = !isAttackRoll && !isSavingThrow;

      const allD20Results = (d20Term.results || [])
        .filter(r => !r.discarded)
        .map(r => Number(r.result))
        .filter(n => Number.isFinite(n));
      const activeD20Result =
        d20Term.results?.find(r => r.active)?.result ??
        d20Term.results?.[0]?.result ??
        Number(d20Term.total || 10);
      const modState = message.flags?.[MODULE_ID]?.rollModState;
      const origNat = Number(modState?.currentNat ?? activeD20Result ?? 10);
      const origTotal = Number(modState?.currentTotal ?? roll.total ?? origNat);
      const flatBonus = Number(modState?.flatBonus ?? (origTotal - origNat));
      const bonusStr = flatBonus >= 0 ? `+ ${flatBonus}` : `- ${Math.abs(flatBonus)}`;

      const spkScene = message.speaker?.scene ? game.scenes?.get(message.speaker.scene) : canvas?.scene;
      const spkTokDoc =
        message.speaker?.token && spkScene ? spkScene.tokens?.get(message.speaker.token) : null;
      const speakerActor =
        spkTokDoc?.actor ||
        ChatMessage.getSpeakerActor?.(message.speaker) ||
        (message.speaker?.actor ? game.actors?.get(message.speaker.actor) : null);
      const rollerName = message.speaker?.alias || spkTokDoc?.name || speakerActor?.name || "Creature";
      const rollerTok =
        (message.speaker?.token && canvas?.tokens?.get?.(message.speaker.token)) ||
        (speakerActor ? AltarionAutomationManager.getActorCanvasToken(speakerActor) : null);

      const attackTargets = isAttackRoll ? this.resolveAttackRollTargets(message) : [];
      const flinn = this.getFlinnActor();
      const userControlsFlinn = this.isUserFlinnController(flinn);

      const buttonsHtmlList = [];

      // ----------------------------------------------------------------------
      // 1. FLINN-ONLY REACTIONS (Visible ONLY to Flinn's controller and GM)
      // ----------------------------------------------------------------------
      if (flinn && userControlsFlinn) {
        const flinnTok = AltarionAutomationManager.getActorCanvasToken(flinn);
        const distToFlinn =
          flinnTok && rollerTok && flinnTok.id !== rollerTok.id
            ? AltarionAutomationManager.getTokenDistanceFt(flinnTok, rollerTok)
            : 0;
        const within60FtOfFlinn = distToFlinn === null || distToFlinn <= 60;

        // 1A. Paths of Destiny (Active status + within 60 ft)
        if (AltarionAutomationManager.hasStatus(flinn, "paths-of-destiny") && within60FtOfFlinn) {
          buttonsHtmlList.push(`
            <button type="button" class="coria-d20-react-btn btn-arcane" data-react-type="paths-of-destiny" title="Paths of Destiny: Forçar +1d20 com Reação e escolher qual resultado será usado">
              <i class="fas fa-hourglass-half"></i> Paths of Destiny (+1d20)
            </button>
          `);
        }

        // 1B. Portent (Any d20 roll while Flinn has Portent dice available)
        const portentDice = this.getPortentDice(flinn);
        if (portentDice.length > 0) {
          buttonsHtmlList.push(`
            <button type="button" class="coria-d20-react-btn btn-arcane" data-react-type="portent" title="Portent: Substituir o d20 por um dos seus dados de Portent (${portentDice.length} disponível/is)">
              <i class="fas fa-eye"></i> Portent (${portentDice.length} dado${portentDice.length > 1 ? "s" : ""})
            </button>
          `);
        }

        // 1C. Halfling Lucky (Flinn's own roll when natural d20 === 1)
        if (speakerActor?.id === flinn.id && origNat === 1) {
          buttonsHtmlList.push(`
            <button type="button" class="coria-d20-react-btn btn-cleric-gold" data-react-type="halfling-lucky" title="Halfling Lucky: Rerolar o 1 natural no d20 mantendo os mesmos bônus">
              <i class="fas fa-dice-one"></i> Halfling Lucky (Rerolar 1 Natural)
            </button>
          `);
        }

        // 1D. Lucky Feat (Flinn's own attack/check/save OR attack roll targeting Flinn, while Luck Points > 0)
        const availLuck = this.getAvailableLuckPoints(flinn);
        const isFlinnRoller = speakerActor?.id === flinn.id;
        const isFlinnAttackTarget = isAttackRoll && attackTargets.some(t => t.actor?.id === flinn.id);
        if (availLuck > 0 && (isFlinnRoller || isFlinnAttackTarget)) {
          buttonsHtmlList.push(`
            <button type="button" class="coria-d20-react-btn btn-cleric-gold" data-react-type="lucky-feat" title="Lucky Feat: Gastar 1 Ponto de Sorte (${availLuck} restantes) para rolar +1d20 e escolher qualquer um dos dados rolados">
              <i class="fas fa-clover"></i> Lucky Feat (${availLuck}/3)
            </button>
          `);
        }
      }

      // ----------------------------------------------------------------------
      // 2. SHIELD SPELL (Targeted actor whose AC was hit/exceeded & has Shield ready)
      //    Visible ONLY to GM and the player who controls the targeted actor
      // ----------------------------------------------------------------------
      if (isAttackRoll && origNat !== 1) {
        for (const tgt of attackTargets) {
          const tgtActor = tgt.actor;
          if (!tgtActor || AltarionAutomationManager.isAitusa(tgtActor) || !this.isUserControllerOf(tgtActor)) continue;
          const ledgerDef = message.flags?.[MODULE_ID]?.rollLedger?.defenders?.find(
            d => d.defenderActorId === tgtActor.id
          );
          const effectiveAc = Number(ledgerDef?.currentAc ?? modState?.currentTarget ?? tgt.ac);
          const hitsTarget = origNat === 20 || origTotal >= effectiveAc;
          if (!hitsTarget) continue;

          const shieldInfo = this.getReadyReactionSpellInfo(tgtActor, "shield");
          if (!shieldInfo) continue;

          const shIaSuffix = shieldInfo.requiresIntuitiveArcanum ? " [Intuitive Arcanum]" : "";
          buttonsHtmlList.push(`
            <button type="button" class="coria-d20-react-btn btn-arcane"
                    data-react-type="shield"
                    data-caster-id="${tgtActor.id}"
                    data-target-ac="${effectiveAc}"
                    title="Conjurar Shield como Reação para ${tgtActor.name}${shIaSuffix} (+5 CA até o início do próximo turno)">
              <i class="fas fa-shield-alt"></i> Shield (+5 CA — ${tgtActor.name}${shIaSuffix})
            </button>
          `);
        }
      }

      // ----------------------------------------------------------------------
      // 3. SILVERY BARBS SPELL (Ability check, OR successful attack >= AC, OR successful save >= DC)
      //    Visible ONLY to GM and each player within 60 ft who has Silvery Barbs prepared & castable
      // ----------------------------------------------------------------------
      let qualifiesForSilveryBarbs = false;
      if (isAbilityCheck) {
        const checkDc = Number(
          message.flags?.[MODULE_ID]?.rollLedger?.dc ??
            roll.options?.target ??
            message.flags?.dnd5e?.roll?.target ??
            NaN
        );
        qualifiesForSilveryBarbs = Number.isFinite(checkDc) ? origTotal >= checkDc : true;
      } else if (isAttackRoll && origNat !== 1) {
        if (attackTargets.length > 0) {
          qualifiesForSilveryBarbs = attackTargets.some(t => {
            const ledgerDef = message.flags?.[MODULE_ID]?.rollLedger?.defenders?.find(
              d => d.defenderActorId === t.actor?.id
            );
            const effAc = Number(ledgerDef?.currentAc ?? modState?.currentTarget ?? t.ac);
            return origNat === 20 || origTotal >= effAc;
          });
        } else {
          const optTargetAc = Number(modState?.currentTarget ?? roll.options?.target ?? NaN);
          qualifiesForSilveryBarbs = Number.isFinite(optTargetAc)
            ? origNat === 20 || origTotal >= optTargetAc
            : origNat > 1;
        }
      } else if (isSavingThrow && origNat !== 1) {
        const saveDc = Number(
          modState?.currentTarget ??
            message.flags?.[MODULE_ID]?.rollLedger?.dc ??
            message.flags?.[MODULE_ID]?.linkedSaveCard?.saveDc ??
            roll.options?.target ??
            message.flags?.dnd5e?.roll?.target ??
            AltarionAutomationManager._pendingSaveContext?.dc ??
            NaN
        );
        const domHasSuccess = Boolean(rootEl.querySelector(".dice-total.success, .roll.success"));
        if (Number.isFinite(saveDc)) {
          qualifiesForSilveryBarbs = origNat === 20 || origTotal >= saveDc;
        } else if (domHasSuccess) {
          qualifiesForSilveryBarbs = true;
        } else {
          qualifiesForSilveryBarbs = true;
        }
      }

      if (qualifiesForSilveryBarbs) {
        for (const candidateActor of game.actors || []) {
          if (candidateActor.type !== "character") continue;
          if (isIgnoredBackupActor(candidateActor)) continue;
          if (AltarionAutomationManager.isAitusa(candidateActor)) continue;
          if (!this.isUserControllerOf(candidateActor)) continue;

          const sbInfo = this.getReadyReactionSpellInfo(candidateActor, "silvery barbs");
          if (!sbInfo) continue;

          const candTok = AltarionAutomationManager.getActorCanvasToken(candidateActor);
          if (candTok && rollerTok && candTok.id !== rollerTok.id) {
            const dist = AltarionAutomationManager.getTokenDistanceFt(candTok, rollerTok);
            if (dist !== null && dist > 60) continue;
          }

          const sbIaSuffix = sbInfo.requiresIntuitiveArcanum ? " [Intuitive Arcanum]" : "";
          buttonsHtmlList.push(`
            <button type="button" class="coria-d20-react-btn btn-pact"
                    data-react-type="silvery-barbs"
                    data-caster-id="${candidateActor.id}"
                    title="Cast Silvery Barbs (${candidateActor.name}${sbIaSuffix}): Force ${rollerName} to reroll the d20 and use the lower result">
              <i class="fas fa-feather-alt"></i> Silvery Barbs (${candidateActor.name}${sbIaSuffix})
            </button>
          `);
        }
      }

      // ----------------------------------------------------------------------
      // 4. LEGENDARY RESISTANCE (Monster / NPC failed saving throws)
      //    Visible to GM or controller of the monster when uses > 0
      // ----------------------------------------------------------------------
      const resolvedSaveDc = Number(
        modState?.currentTarget ??
          message.flags?.[MODULE_ID]?.rollLedger?.dc ??
          message.flags?.[MODULE_ID]?.linkedSaveCard?.saveDc ??
          roll.options?.target ??
          message.flags?.dnd5e?.roll?.target ??
          AltarionAutomationManager._pendingSaveContext?.dc ??
          NaN
      );
      const domSucceededSave = Boolean(rootEl.querySelector(".dice-total.success, .roll.success"));

      if (isSavingThrow && rawType !== "death" && speakerActor && this.isUserControllerOf(speakerActor)) {
        const legInfo = this.getLegendaryResistanceInfo(speakerActor);
        if (legInfo && !modState?.forceSuccess && modState?.isSuccess !== true) {
          const canUseLegRes = Number.isFinite(resolvedSaveDc)
            ? origNat === 1 || origTotal < resolvedSaveDc
            : !domSucceededSave;
          if (canUseLegRes) {
            buttonsHtmlList.push(`
              <button type="button" class="coria-d20-react-btn btn-cleric-gold"
                      data-react-type="legendary-resistance"
                      data-caster-id="${speakerActor.id}"
                      data-roller-uuid="${speakerActor.uuid || ""}"
                      title="Legendary Resistance (${rollerName}): Expend 1 use (${legInfo.usesLeft}/${legInfo.usesMax}) to turn this failed Saving Throw into an Automatic Success!">
                <i class="fas fa-crown"></i> Legendary Resistance (${legInfo.usesLeft}/${legInfo.usesMax})
              </button>
            `);
          }
        }
      }

      // ----------------------------------------------------------------------
      // 5. CARD OF THE RESONANT ARCANA — THE HIEROPHANT (Altarion & GM only)
      //    When a creature within 30 ft of Altarion FAILS a save against a spell
      // ----------------------------------------------------------------------
      if (isSavingThrow && globalThis.CoriaResonantArcana?.buildHierophantButtonHtml) {
        const hieroBtnHtml = globalThis.CoriaResonantArcana.buildHierophantButtonHtml({
          message,
          isSavingThrow,
          rawType,
          rollerActor: speakerActor,
          rollerTok,
          rollerName,
          origNat,
          origTotal,
          saveDc: resolvedSaveDc,
          domHasSuccess: domSucceededSave,
          modState
        });
        if (hieroBtnHtml) {
          buttonsHtmlList.push(hieroBtnHtml);
        }
      }

      if (buttonsHtmlList.length === 0) return;

      const bar = document.createElement("div");
      bar.className = "coria-d20-reactions-bar coria-paths-of-destiny-bar";
      bar.innerHTML = buttonsHtmlList.join("");

      const linkedSaveInfo = message.flags?.[MODULE_ID]?.linkedSaveCard || {};
      const originMsgId = message.id || "";
      const cardMsgId = linkedSaveInfo.cardMessageId || "";
      const targetKey = linkedSaveInfo.targetKey || "";
      const rollerActorId = speakerActor?.id || "";

      for (const btn of bar.querySelectorAll(".coria-d20-react-btn")) {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          ev.stopPropagation();

          const reactType = btn.getAttribute("data-react-type");

          await this.executeD20ReactionButton({
            reactType,
            casterId: btn.getAttribute("data-caster-id") || "",
            rollerUuid: btn.getAttribute("data-roller-uuid") || speakerActor?.uuid || "",
            targetAcAttr: btn.getAttribute("data-target-ac"),
            spellSchool: btn.getAttribute("data-spell-school") || "",
            spellName: btn.getAttribute("data-spell-name") || "",
            spellSource: btn.getAttribute("data-spell-source") || "",
            saveDcAttr: btn.getAttribute("data-save-dc") || "",
            flinn,
            speakerActor,
            rollerName,
            rollerActorId,
            origNat,
            origTotal,
            flatBonus,
            bonusStr,
            allD20Results,
            originMsgId,
            cardMsgId,
            targetKey
          });
        });
      }

      if (typeof CoriaRollLedger?.placeReactionBarBelowRollResult === "function") {
        CoriaRollLedger.placeReactionBarBelowRollResult(rootEl, bar);
      } else {
        const contentContainer = rootEl.querySelector(".message-content") || rootEl;
        contentContainer.appendChild(bar);
      }
    };

    this.onRenderChatMsg = onRenderChatMsg;
    Hooks.on("renderChatMessageHTML", onRenderChatMsg);
  }

  /**
   * Build HTML for reaction buttons (Paths of Destiny, Portent, Silvery Barbs) for a Saving Throw row
   * inside Spirit Guardians or Ancestral Marking interactive cards.
   */
  static buildSavingThrowReactionButtonsHtml({
    rollerActor = null,
    rollerTok = null,
    rollerName = "Criatura",
    origNat = 10,
    origTotal = 10,
    saveDc = 14,
    cardMessageId = "",
    targetKey = "",
    originMsgId = "",
    isSpellCard = false,
    spellCardName = "Spell",
    spellCardSchool = "",
    spellCardSourceName = ""
  } = {}) {
    const flinn = this.getFlinnActor();
    const userControlsFlinn = this.isUserFlinnController(flinn);
    const buttons = [];

    const flatBonus = origTotal - origNat;
    const dataAttrs = `
      data-roller-actor-id="${rollerActor?.id || ""}"
      data-roller-uuid="${rollerActor?.uuid || ""}"
      data-roller-name="${foundry.utils.escapeHTML(rollerName)}"
      data-orig-nat="${origNat}"
      data-orig-total="${origTotal}"
      data-flat-bonus="${flatBonus}"
      data-card-msg-id="${cardMessageId}"
      data-target-key="${targetKey}"
      data-origin-msg-id="${originMsgId}"
    `;

    if (flinn && userControlsFlinn) {
      const flinnTok = AltarionAutomationManager.getActorCanvasToken(flinn);
      const rTok = rollerTok || (rollerActor ? AltarionAutomationManager.getActorCanvasToken(rollerActor) : null);
      const distToFlinn =
        flinnTok && rTok && flinnTok.id !== rTok.id
          ? AltarionAutomationManager.getTokenDistanceFt(flinnTok, rTok)
          : 0;
      const within60FtOfFlinn = distToFlinn === null || distToFlinn <= 60;

      if (AltarionAutomationManager.hasStatus(flinn, "paths-of-destiny") && within60FtOfFlinn) {
        buttons.push(`
          <button type="button" class="coria-d20-react-btn coria-inline-save-react-btn btn-arcane"
                  data-react-type="paths-of-destiny" ${dataAttrs}
                  title="Paths of Destiny: Forçar +1d20 com Reação e escolher qual resultado será usado">
            <i class="fas fa-hourglass-half"></i> Paths of Destiny
          </button>
        `);
      }

      const portentDice = this.getPortentDice(flinn);
      if (portentDice.length > 0) {
        buttons.push(`
          <button type="button" class="coria-d20-react-btn coria-inline-save-react-btn btn-arcane"
                  data-react-type="portent" ${dataAttrs}
                  title="Portent: Substituir o d20 por um dos seus dados de Portent (${portentDice.length} disponível/is)">
            <i class="fas fa-eye"></i> Portent (${portentDice.length})
          </button>
        `);
      }
    }

    // Silvery Barbs: Eligible when saving throw succeeded (origTotal >= saveDc and origNat !== 1)
    if (origNat !== 1 && (origNat === 20 || origTotal >= saveDc)) {
      const rTok = rollerTok || (rollerActor ? AltarionAutomationManager.getActorCanvasToken(rollerActor) : null);
      for (const candidateActor of game.actors || []) {
        if (candidateActor.type !== "character") continue;
        if (isIgnoredBackupActor(candidateActor)) continue;
        if (AltarionAutomationManager.isAitusa(candidateActor)) continue;
        if (!this.isUserControllerOf(candidateActor)) continue;
        const sbInfo = this.getReadyReactionSpellInfo(candidateActor, "silvery barbs");
        if (!sbInfo) continue;

        const candTok = AltarionAutomationManager.getActorCanvasToken(candidateActor);
        if (candTok && rTok && candTok.id !== rTok.id) {
          const dist = AltarionAutomationManager.getTokenDistanceFt(candTok, rTok);
          if (dist !== null && dist > 60) continue;
        }

        const sbIaSuffix = sbInfo.requiresIntuitiveArcanum ? " [Intuitive Arcanum]" : "";
        buttons.push(`
          <button type="button" class="coria-d20-react-btn coria-inline-save-react-btn btn-pact"
                  data-react-type="silvery-barbs"
                  data-caster-id="${candidateActor.id}" ${dataAttrs}
                  title="Cast Silvery Barbs (${candidateActor.name}${sbIaSuffix}): Force ${foundry.utils.escapeHTML(rollerName)} to reroll the d20 and use the lower result">
            <i class="fas fa-feather-alt"></i> Silvery Barbs (${candidateActor.name}${sbIaSuffix})
          </button>
        `);
      }
    }

    // Legendary Resistance: Eligible when saving throw failed (origTotal < saveDc or origNat === 1)
    if (origNat === 1 || origTotal < saveDc) {
      if (rollerActor && this.isUserControllerOf(rollerActor)) {
        const legInfo = this.getLegendaryResistanceInfo(rollerActor);
        if (legInfo) {
          buttons.push(`
            <button type="button" class="coria-d20-react-btn coria-inline-save-react-btn btn-cleric-gold"
                    data-react-type="legendary-resistance"
                    data-caster-id="${rollerActor.id}" ${dataAttrs}
                    title="Legendary Resistance (${foundry.utils.escapeHTML(rollerName)}): Expend 1 use (${legInfo.usesLeft}/${legInfo.usesMax}) to turn this failed Saving Throw into an Automatic Success!">
              <i class="fas fa-crown"></i> Legendary Resistance (${legInfo.usesLeft}/${legInfo.usesMax})
            </button>
          `);
        }
      }

      // The Hierophant (Altarion): Eligible on failed spell saves within 30 ft
      if (isSpellCard && globalThis.CoriaResonantArcana?.buildHierophantButtonHtml) {
        const hieroInline = globalThis.CoriaResonantArcana.buildHierophantButtonHtml({
          isSavingThrow: true,
          rawType: "save",
          rollerActor,
          rollerTok,
          rollerName,
          origNat,
          origTotal,
          saveDc,
          inlineCardSpellInfo: {
            isSpell: true,
            school: spellCardSchool,
            spellName: spellCardName,
            sourceName: spellCardSourceName || "the spellcaster"
          },
          inlineDataAttrs: dataAttrs
        });
        if (hieroInline) buttons.push(hieroInline);
      }
    }

    if (buttons.length === 0) return "";
    return `<div class="coria-d20-reactions-bar coria-paths-of-destiny-bar" style="margin-top: 6px;">${buttons.join("")}</div>`;
  }

  /**
   * Bind click listeners to `.coria-inline-save-react-btn` inside a Spirit Guardians or Ancestral Marking chat card.
   */
  static bindInlineSavingThrowReactionButtons(rootEl, fallbackCardMessageId = "") {
    if (!rootEl) return;
    const flinn = this.getFlinnActor();
    for (const btn of rootEl.querySelectorAll(".coria-inline-save-react-btn")) {
      if (btn.dataset.boundInlineReact) continue;
      btn.dataset.boundInlineReact = "true";
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        ev.stopPropagation();

        const reactType = btn.getAttribute("data-react-type") || "";
        const casterId = btn.getAttribute("data-caster-id") || "";
        const rollerActorId = btn.getAttribute("data-roller-actor-id") || "";
        const rollerUuid = btn.getAttribute("data-roller-uuid") || "";
        const speakerActor =
          (rollerUuid && typeof fromUuidSync === "function" ? fromUuidSync(rollerUuid)?.actor || fromUuidSync(rollerUuid) : null) ||
          (rollerActorId ? game.actors?.get(rollerActorId) : null);
        const rollerName = btn.getAttribute("data-roller-name") || speakerActor?.name || "Creature";
        const origNat = Number(btn.getAttribute("data-orig-nat") || 10);
        const origTotal = Number(btn.getAttribute("data-orig-total") || 10);
        const flatBonus = Number(btn.getAttribute("data-flat-bonus") ?? (origTotal - origNat));
        const bonusStr = flatBonus >= 0 ? `+ ${flatBonus}` : `- ${Math.abs(flatBonus)}`;
        const cardMsgId = btn.getAttribute("data-card-msg-id") || fallbackCardMessageId || "";
        const targetKey = btn.getAttribute("data-target-key") || "";
        const originMsgId = btn.getAttribute("data-origin-msg-id") || "";

        await this.executeD20ReactionButton({
          reactType,
          casterId,
          rollerUuid,
          targetAcAttr: null,
          spellSchool: btn.getAttribute("data-spell-school") || "",
          spellName: btn.getAttribute("data-spell-name") || "",
          spellSource: btn.getAttribute("data-spell-source") || "",
          saveDcAttr: btn.getAttribute("data-save-dc") || "",
          flinn,
          speakerActor,
          rollerName,
          rollerActorId,
          origNat,
          origTotal,
          flatBonus,
          bonusStr,
          allD20Results: [origNat],
          originMsgId,
          cardMsgId,
          targetKey
        });
      });
    }
  }

  /**
   * Shared executor for d20 reaction buttons (Paths of Destiny, Portent, Halfling Lucky, Lucky Feat, Shield, Silvery Barbs, Legendary Resistance).
   * Automatically notifies `AltarionAutomationManager.onSavingThrowTotalModified` when a Saving Throw's total is modified.
   */
  static async executeD20ReactionButton({
    reactType,
    casterId = "",
    rollerUuid = "",
    targetAcAttr = null,
    spellSchool = "",
    spellName = "",
    spellSource = "",
    saveDcAttr = "",
    flinn = null,
    speakerActor = null,
    rollerName = "Creature",
    rollerActorId = "",
    origNat = 10,
    origTotal = 10,
    flatBonus = 0,
    bonusStr = "+ 0",
    allD20Results = [],
    originMsgId = "",
    cardMsgId = "",
    targetKey = ""
  } = {}) {
    flinn = flinn || this.getFlinnActor();
    const resolvedRollerActorId = rollerActorId || speakerActor?.id || "";
    const reactionChatChannel =
      globalThis.CoriaChatTabs?.getChannelForOriginRoll?.({
        originMsgId,
        cardMsgId,
        defaultChannel: "combat"
      }) || "combat";

    // --- 0. CARD OF THE RESONANT ARCANA: THE HIEROPHANT (Altarion) ---
    if (reactType === "the-hierophant") {
      await globalThis.CoriaResonantArcana?.executeHierophantReaction?.({
        casterId,
        speakerActor,
        rollerUuid,
        rollerActorId: resolvedRollerActorId,
        rollerName,
        origNat,
        origTotal,
        flatBonus,
        bonusStr,
        originMsgId,
        cardMsgId,
        targetKey,
        spellSchool,
        spellName,
        spellSource,
        saveDcAttr
      });
      return;
    }

    // --- A. PATHS OF DESTINY ---
    if (reactType === "paths-of-destiny") {
      if (!flinn || !this.isUserFlinnController(flinn)) return;
      const extraD20 = await new Roll("1d20").evaluate();
      if (game.dice3d) {
        try {
          await game.dice3d.showForRoll(extraD20, game.user, true);
        } catch (_) {}
      }
      const newNat = Number(extraD20.total || 10);
      const newTotal = newNat + flatBonus;

      await AltarionAutomationManager.sendMinimalistFeatureCard(flinn, {
        icon: "fa-hourglass-half",
        title: "Paths of Destiny — Twist Fate!",
        bodyHtml: `
          <strong>${foundry.utils.escapeHTML(flinn.name)}</strong> used his <strong>Reaction</strong> to open diverging paths of fate on <strong>${foundry.utils.escapeHTML(rollerName)}</strong>'s roll!<br>
          &bull; <strong>Original Roll (d20 = ${origNat}):</strong> ${origNat} ${bonusStr} = <strong>${origTotal}</strong><br>
          &bull; <strong>Forced d20 (d20 = ${newNat}):</strong> ${newNat} ${bonusStr} = <strong>${newTotal}</strong><br>
          <em>Choose which result <strong>${foundry.utils.escapeHTML(rollerName)}</strong> must use:</em>
        `,
        buttonsHtml: `
          <button type="button" class="coria-paths-choice-btn coria-min-card-btn-secondary"
                  data-card-source="Paths of Destiny"
                  data-choice-label="Original Roll"
                  data-chosen-total="${origTotal}"
                  data-chosen-nat="${origNat}"
                  data-target-name="${foundry.utils.escapeHTML(rollerName)}"
                  data-origin-msg-id="${originMsgId}"
                  data-card-msg-id="${cardMsgId}"
                  data-target-key="${targetKey}"
                  data-roller-actor-id="${resolvedRollerActorId}"
                  style="flex: 1 1 45%;">
            <i class="fas fa-undo"></i> Keep Original (${origTotal})
          </button>
          <button type="button" class="coria-paths-choice-btn coria-min-card-btn-primary"
                  data-card-source="Paths of Destiny"
                  data-choice-label="Forced d20"
                  data-chosen-total="${newTotal}"
                  data-chosen-nat="${newNat}"
                  data-target-name="${foundry.utils.escapeHTML(rollerName)}"
                  data-origin-msg-id="${originMsgId}"
                  data-card-msg-id="${cardMsgId}"
                  data-target-key="${targetKey}"
                  data-roller-actor-id="${resolvedRollerActorId}"
                  style="flex: 1 1 45%;">
            <i class="fas fa-dice-d20"></i> Use Forced d20 (${newTotal})
          </button>
        `,
        flags: {
          isPathsOfDestinyCard: true,
          isD20ReactionCard: true,
          chatChannel: reactionChatChannel,
          originRollMessageId: originMsgId
        }
      });
      return;
    }

    // --- B. PORTENT ---
    if (reactType === "portent") {
      if (!flinn || !this.isUserFlinnController(flinn)) return;
      await this.openPortentRollsDialog(flinn, {
        mode: "use-on-roll",
        promptText: `Clique em um dos dados de Portent abaixo para escolhê-lo e substituir o d20 da rolagem de ${rollerName}:`,
        onSelectDie: async (chosenDie) => {
          const portentNat = Number(chosenDie.value || 10);
          const portentTotal = portentNat + flatBonus;
          const colorName =
            chosenDie.color === "green"
              ? "Green (Highest)"
              : chosenDie.color === "red"
                ? "Red (Lowest)"
                : "Yellow (Middle/Tied)";

          await AltarionAutomationManager.sendMinimalistFeatureCard(flinn, {
            icon: "fa-eye",
            title: `Portent — Foreseen Roll Imposed (${portentTotal})!`,
            bodyHtml: `
              <strong>${foundry.utils.escapeHTML(flinn.name)}</strong> replaced <strong>${foundry.utils.escapeHTML(rollerName)}</strong>'s roll with a <strong>Portent Die [${colorName}]</strong>!<br>
              &bull; <strong>Original Roll (d20 = ${origNat}):</strong> ${origNat} ${bonusStr} = <strong>${origTotal}</strong><br>
              &bull; <strong>Portent Roll (d20 = ${portentNat}):</strong> ${portentNat} ${bonusStr} = <strong>${portentTotal}</strong>
            `,
            flags: {
              isD20ReactionCard: true,
              chatChannel: reactionChatChannel,
              originRollMessageId: originMsgId
            }
          });

          await CoriaRollLedger.applyRollIntervention({
            rollMessageId: originMsgId,
            cardMessageId: cardMsgId,
            targetKey,
            rollerActorId: resolvedRollerActorId,
            newTotal: portentTotal,
            newNat: portentNat,
            sourceLabel: `Portent (${portentNat})`
          });
        }
      });
      return;
    }

    // --- C. HALFLING LUCKY ---
    if (reactType === "halfling-lucky") {
      if (!flinn || !this.isUserFlinnController(flinn)) return;
      const rerollD20 = await new Roll("1d20").evaluate();
      if (game.dice3d) {
        try {
          await game.dice3d.showForRoll(rerollD20, game.user, true);
        } catch (_) {}
      }
      const newNat = Number(rerollD20.total || 10);
      const newTotal = newNat + flatBonus;

      await AltarionAutomationManager.sendMinimalistFeatureCard(flinn, {
        icon: "fa-dice-d20",
        title: `Halfling Lucky — Natural 1 Rerolled (${newTotal})!`,
        bodyHtml: `
          <strong>${foundry.utils.escapeHTML(flinn.name)}</strong> rolled a <strong>Natural 1</strong> and activated <strong>Halfling Lucky</strong> to reroll the die!<br>
          &bull; <strong>Original Roll (d20 = 1):</strong> 1 ${bonusStr} = <strong>${origTotal}</strong><br>
          &bull; <strong>New Roll (d20 = ${newNat}):</strong> ${newNat} ${bonusStr} = <strong>${newTotal}</strong>
        `,
        flags: {
          isD20ReactionCard: true,
          chatChannel: reactionChatChannel,
          originRollMessageId: originMsgId
        }
      });

      await CoriaRollLedger.applyRollIntervention({
        rollMessageId: originMsgId,
        cardMessageId: cardMsgId,
        targetKey,
        rollerActorId: resolvedRollerActorId,
        newTotal,
        newNat,
        sourceLabel: "Halfling Lucky"
      });
      return;
    }

    // --- D. LUCKY FEAT ---
    if (reactType === "lucky-feat") {
      if (!flinn || !this.isUserFlinnController(flinn)) return;
      const luckyItem = this.getFlinnLuckyFeatItem(flinn);
      const avail = this.getAvailableLuckPoints(flinn);
      if (!luckyItem || avail <= 0) {
        ui.notifications.warn("Flinn has no Luck Points (Lucky Feat) remaining!");
        return;
      }

      const curSpent = Number(luckyItem.system?.uses?.spent || 0);
      await luckyItem.update({ "system.uses.spent": curSpent + 1 });

      const extraD20 = await new Roll("1d20").evaluate();
      if (game.dice3d) {
        try {
          await game.dice3d.showForRoll(extraD20, game.user, true);
        } catch (_) {}
      }
      const luckyNat = Number(extraD20.total || 10);

      const baseDiceNats = allD20Results.length > 0 ? allD20Results : [origNat];
      const candidateDice = [
        ...baseDiceNats.map((nat, i) => ({
          label:
            baseDiceNats.length > 1
              ? `Original Die #${i + 1}`
              : "Original Die",
          nat,
          total: nat + flatBonus,
          isLucky: false
        })),
        {
          label: "Lucky Die",
          nat: luckyNat,
          total: luckyNat + flatBonus,
          isLucky: true
        }
      ];

      const statsHtml = candidateDice
        .map(
          c =>
            `&bull; <strong>${c.label} (d20 = ${c.nat}):</strong> ${c.nat} ${bonusStr} = <strong>${c.total}</strong>`
        )
        .join("<br>");

      const choiceBtnsHtml = candidateDice
        .map(
          c => `
          <button type="button" class="coria-paths-choice-btn ${c.isLucky ? "coria-min-card-btn-primary" : "coria-min-card-btn-secondary"}"
                  data-card-source="Lucky Feat"
                  data-choice-label="${c.label}"
                  data-chosen-total="${c.total}"
                  data-chosen-nat="${c.nat}"
                  data-target-name="${foundry.utils.escapeHTML(rollerName)}"
                  data-origin-msg-id="${originMsgId}"
                  data-card-msg-id="${cardMsgId}"
                  data-target-key="${targetKey}"
                  data-roller-actor-id="${resolvedRollerActorId}"
                  style="flex: 1 1 45%;">
            <i class="fas ${c.isLucky ? "fa-clover" : "fa-dice-d20"}"></i> Use ${c.label} (${c.total})
          </button>
        `
        )
        .join("");

      await AltarionAutomationManager.sendMinimalistFeatureCard(flinn, {
        icon: "fa-clover",
        title: `Lucky Feat — Luck Point Expended (${avail - 1}/3 Left)!`,
        bodyHtml: `
          <strong>${foundry.utils.escapeHTML(flinn.name)}</strong> spent <strong>1 Luck Point</strong> (${avail - 1}/3 remaining) on <strong>${foundry.utils.escapeHTML(rollerName)}</strong>'s roll and rolled an additional d20!<br>
          ${statsHtml}<br>
          <em>Choose which of the <strong>${candidateDice.length} dice</strong> will be used:</em>
        `,
        buttonsHtml: choiceBtnsHtml,
        flags: {
          isPathsOfDestinyCard: true,
          isD20ReactionCard: true,
          chatChannel: reactionChatChannel,
          originRollMessageId: originMsgId
        }
      });
      return;
    }

    // --- E. SHIELD SPELL ---
    if (reactType === "shield") {
      const caster = game.actors?.get(casterId);
      if (!caster || !this.isUserControllerOf(caster)) return;

      const shieldInfo = this.getReadyReactionSpellInfo(caster, "shield");
      if (!shieldInfo) {
        ui.notifications.warn(`${caster.name} has no available spell slots to cast Shield!`);
        return;
      }

      const originMsg = originMsgId ? game.messages?.get(originMsgId) : null;
      const ledgerDef = originMsg?.flags?.[MODULE_ID]?.rollLedger?.defenders?.find(
        d => d.defenderActorId === caster.id
      );
      const oldAc = Number(
        ledgerDef?.baseAc ?? targetAcAttr ?? caster.system?.attributes?.ac?.value ?? 10
      );

      const reactionContext = {
        kind: "d20-reaction",
        reactType: "shield",
        casterId: caster.id,
        oldAc,
        rollerName,
        origNat,
        origTotal,
        originMsgId,
        cardMsgId,
        targetKey,
        resolvedRollerActorId,
        spellImg: shieldInfo.spellItem?.img || ""
      };

      const castRes = await this.castReactionSpellWithFoundryDialog(caster, shieldInfo, {
        returnDetails: true,
        reactionContext
      });
      if (!castRes?.completed) return;
      if (castRes.viaIntuitiveArcanum) return;

      await this.applyShieldReactionEffect(caster, reactionContext);
      return;
    }

    // --- F. SILVERY BARBS SPELL ---
    if (reactType === "silvery-barbs") {
      const caster = game.actors?.get(casterId);
      if (!caster || !this.isUserControllerOf(caster)) return;

      const sbInfo = this.getReadyReactionSpellInfo(caster, "silvery barbs");
      if (!sbInfo) {
        ui.notifications.warn(`${caster.name} has no available spell slots to cast Silvery Barbs!`);
        return;
      }

      const reactionContext = {
        kind: "d20-reaction",
        reactType: "silvery-barbs",
        casterId: caster.id,
        rollerName,
        origNat,
        origTotal,
        flatBonus,
        bonusStr,
        originMsgId,
        cardMsgId,
        targetKey,
        resolvedRollerActorId,
        spellImg: sbInfo.spellItem?.img || ""
      };

      const castRes = await this.castReactionSpellWithFoundryDialog(caster, sbInfo, {
        returnDetails: true,
        reactionContext
      });
      if (!castRes?.completed) return;
      if (castRes.viaIntuitiveArcanum) return;

      await this.applySilveryBarbsReactionEffect(caster, reactionContext);
      return;
    }

    // --- G. LEGENDARY RESISTANCE (Monster / NPC) ---
    if (reactType === "legendary-resistance") {
      const targetActor =
        speakerActor ||
        (await AltarionAutomationManager.resolveActorFromUuidOrId(rollerUuid, resolvedRollerActorId || casterId));
      if (!targetActor || !this.isUserControllerOf(targetActor)) return;

      const legInfo = this.getLegendaryResistanceInfo(targetActor);
      if (!legInfo) {
        ui.notifications.warn(`${targetActor.name} has no Legendary Resistance uses remaining!`);
        return;
      }

      if (!targetActor.isOwner) {
        ui.notifications.warn("Apenas o Mestre ou o dono da criatura pode gastar Resistência Lendária.");
        return;
      }

      this._usingLegendaryResistanceReactionBtn = true;
      try {
        if (legInfo.item && legInfo.hasItemUses) {
          const curSpent = Number(legInfo.item.system?.uses?.spent || 0);
          await legInfo.item.update({ "system.uses.spent": curSpent + 1 });
        }
        if (legInfo.hasLegResResource) {
          const curVal = Number(targetActor.system?.resources?.legres?.value ?? legInfo.usesLeft);
          await targetActor.update({
            "system.resources.legres.value": Math.max(0, curVal - 1)
          });
        }
      } finally {
        this._usingLegendaryResistanceReactionBtn = false;
      }

      const remainingUses = Math.max(0, legInfo.usesLeft - 1);

      await AltarionAutomationManager.sendMinimalistFeatureCard(targetActor, {
        icon: "fa-crown",
        title: `Legendary Resistance — Automatic Save Success!`,
        bodyHtml: `
          <strong>${foundry.utils.escapeHTML(rollerName)}</strong> expended <strong>1 use of Legendary Resistance</strong> (<strong>${remainingUses}/${legInfo.usesMax}</strong> remaining) to turn a failed saving throw into an <strong>Automatic Success</strong>!<br>
          &bull; <strong>Original Roll (d20 = ${origNat}):</strong> Total <strong>${origTotal}</strong> &rarr; <strong class="coria-hl-success">AUTOMATIC SUCCESS!</strong>
        `,
        flags: { isD20ReactionCard: true }
      });

      await CoriaRollLedger.applyRollIntervention({
        rollMessageId: originMsgId,
        cardMessageId: cardMsgId,
        targetKey,
        rollerActorId: resolvedRollerActorId || targetActor.id,
        forceSuccess: true,
        sourceLabel: "Legendary Resistance"
      });
      return;
    }
  }

  static async applyShieldReactionEffect(caster, ctx = {}) {
    if (!caster) return;
    const {
      oldAc = Number(caster.system?.attributes?.ac?.value ?? 10),
      rollerName = "Attacker",
      origNat = 10,
      origTotal = 10,
      originMsgId = "",
      cardMsgId = "",
      targetKey = "",
      resolvedRollerActorId = "",
      spellImg = ""
    } = ctx;

    await AltarionAutomationManager.applyOrUpdateStatusEffect(caster, {
      statusId: "shield-spell-ac",
      name: "Shield (+5 AC)",
      img: spellImg || "icons/magic/defensive/shield-barrier-glowing-triangle-blue.webp",
      description: `<p><strong>Shield:</strong> Until the start of your next turn, you have a <strong>+5 bonus to AC</strong>, including against the triggering attack, and you take no damage from <em>Magic Missile</em>.</p>`,
      changes: [
        {
          key: "system.attributes.ac.bonus",
          mode: CONST.ACTIVE_EFFECT_MODES.ADD,
          value: "+5",
          priority: 20
        }
      ],
      durationRounds: 1,
      durationSeconds: 6,
      expiresAtStartOfTurnOf: caster.id,
      extraFlags: { isShieldSpellEffect: true }
    });

    const newAc = oldAc + 5;
    const blockedAttack = origNat !== 20 && origTotal < newAc;

    await AltarionAutomationManager.sendMinimalistFeatureCard(caster, {
      icon: "fa-shield-alt",
      title: `Shield — Arcane Barrier (+5 AC → ${newAc} AC)!`,
      bodyHtml: `
        <strong>${foundry.utils.escapeHTML(caster.name)}</strong> cast <strong>Shield</strong> as a Reaction against <strong>${foundry.utils.escapeHTML(rollerName)}</strong>'s attack (Attack Roll: <strong>${origTotal}</strong>)!<br>
        &bull; <strong>Armor Class:</strong> <strong>${oldAc}</strong> &rarr; <strong>${newAc} AC</strong> <em>(+5 AC until start of next turn)</em><br>
        &bull; <strong>Outcome:</strong> <strong class="${blockedAttack ? "coria-hl-success" : "coria-hl-failure"}">${
          blockedAttack
            ? `The attack (${origTotal}) was BLOCKED by Shield!`
            : `${foundry.utils.escapeHTML(caster.name)}'s AC increased to ${newAc} until the start of their next turn!`
        }</strong>
      `,
      flags: { isD20ReactionCard: true }
    });

    await CoriaRollLedger.applyRollIntervention({
      rollMessageId: originMsgId,
      cardMessageId: cardMsgId,
      targetKey,
      rollerActorId: resolvedRollerActorId,
      shieldAcBonus: 5,
      shieldDefenderId: caster.id,
      shieldDefenderName: caster.name,
      sourceLabel: `Shield (+5 AC — ${caster.name})`
    });
  }

  static async applySilveryBarbsReactionEffect(caster, ctx = {}) {
    if (!caster) return;
    const {
      rollerName = "Creature",
      origNat = 10,
      origTotal = 10,
      flatBonus = 0,
      bonusStr = "+ 0",
      originMsgId = "",
      cardMsgId = "",
      targetKey = "",
      resolvedRollerActorId = "",
      spellImg = ""
    } = ctx;

    const rerollD20 = await new Roll("1d20").evaluate();
    if (game.dice3d) {
      try {
        await game.dice3d.showForRoll(rerollD20, game.user, true);
      } catch (_) {}
    }
    const newNat = Number(rerollD20.total || 10);
    const newTotal = newNat + flatBonus;
    const finalTotal = Math.min(origTotal, newTotal);
    const finalNat = finalTotal === newTotal ? newNat : origNat;

    const sbChatChannel =
      globalThis.CoriaChatTabs?.getChannelForOriginRoll?.({
        originMsgId,
        cardMsgId,
        defaultChannel: "combat"
      }) || "combat";

    await AltarionAutomationManager.sendMinimalistFeatureCard(caster, {
      icon: "fa-feather-alt",
      title: `Silvery Barbs — Silver Distraction (${finalTotal})!`,
      bodyHtml: `
        <strong>${foundry.utils.escapeHTML(caster.name)}</strong> cast <strong>Silvery Barbs</strong> as a Reaction, forcing <strong>${foundry.utils.escapeHTML(rollerName)}</strong> to reroll the d20 and use the <strong>lower result</strong>!<br>
        &bull; <strong>Original Roll (d20 = ${origNat}):</strong> ${origNat} ${bonusStr} = <strong>${origTotal}</strong><br>
        &bull; <strong>New Roll (d20 = ${newNat}):</strong> ${newNat} ${bonusStr} = <strong>${newTotal}</strong><br>
        &bull; <strong>Lowest Result Applied (d20 = ${finalNat}):</strong> <strong>${finalTotal}</strong>
      `,
      flags: {
        isD20ReactionCard: true,
        chatChannel: sbChatChannel,
        originRollMessageId: originMsgId
      }
    });

    await CoriaRollLedger.applyRollIntervention({
      rollMessageId: originMsgId,
      cardMessageId: cardMsgId,
      targetKey,
      rollerActorId: resolvedRollerActorId,
      newTotal: finalTotal,
      newNat: finalNat,
      sourceLabel: `Silvery Barbs (${caster.name})`
    });

    await this.openSilveryBarbsAdvantageTargetDialog(caster, spellImg || null);
  }

  /**
   * Called automatically by `CoriaRollLedger.evaluateIntuitiveArcanumLedger` when an Intuitive Arcanum
   * check triggered from a reaction button (`Shield`, `Silvery Barbs`, or `Absorb Elements`) succeeds
   * (either on the initial Arcana check OR after being turned into a success via Portent / Lucky / Paths of Destiny!).
   */
  static async executeDeferredIntuitiveReaction(actor, reactionContext, slotLevel = 1) {
    if (!actor || !reactionContext) return;
    if (reactionContext.kind === "d20-reaction") {
      if (reactionContext.reactType === "shield") {
        await this.applyShieldReactionEffect(actor, reactionContext);
      } else if (reactionContext.reactType === "silvery-barbs") {
        await this.applySilveryBarbsReactionEffect(actor, reactionContext);
      }
    } else if (reactionContext.kind === "damage-reaction") {
      if (reactionContext.reactType === "absorb-elements") {
        await CoriaRollLedger.applyDamageReactionModification({
          reactType: "absorb-elements",
          damageMessageId: reactionContext.damageMessageId,
          casterId: reactionContext.casterId || actor.id,
          victimId: reactionContext.victimId || actor.id,
          elementType: reactionContext.elementType || "fire",
          slotLevel: Math.max(1, Number(slotLevel || 1))
        });
      }
    }
  }

  /**
   * Helper: Get Flinn's current Wizard level and Cleric level
   */
  static getLevels(actor) {
    let wizardLevel = 0;
    let clericLevel = 0;
    for (const item of actor?.items || []) {
      if (item.type !== "class") continue;
      const ident = (item.system?.identifier || "").toLowerCase();
      const name = (item.name || "").toLowerCase();
      const lvl = Number(item.system?.levels || 0);
      if (ident === "wizard" || name === "wizard") {
        wizardLevel += lvl;
      } else if (ident === "cleric" || name === "cleric") {
        clericLevel += lvl;
      }
    }
    return { wizardLevel, clericLevel };
  }

  /**
   * Flinn's effective caster level = Wizard Level + floor(Cleric Level / 2)
   */
  static getEffectiveCasterLevel(actor) {
    const { wizardLevel, clericLevel } = this.getLevels(actor);
    return Math.max(0, wizardLevel + Math.floor(clericLevel / 2));
  }

  /**
   * Maximum spell slot level available to Flinn (`1..9`) based on effectiveCasterLevel.
   */
  static getMaxSpellSlotLevel(actor) {
    const effectiveCasterLevel = this.getEffectiveCasterLevel(actor);
    if (effectiveCasterLevel <= 0) return 0;
    return Math.min(9, Math.ceil(effectiveCasterLevel / 2));
  }

  /**
   * Get Flinn's current Intuitive Arcanum DC (default 10; +2 on each success; resets to 10 on failure).
   */
  static getIntuitiveArcanumDC(actor) {
    const raw = Number(actor?.flags?.[MODULE_ID]?.intuitiveArcanumDC ?? 10);
    return Number.isFinite(raw) && raw >= 10 ? Math.floor(raw) : 10;
  }

  static async setIntuitiveArcanumDC(actor, newDc) {
    if (!actor) return;
    const clamped = Math.max(10, Math.floor(Number(newDc) || 10));
    await actor.update({ [`flags.${MODULE_ID}.intuitiveArcanumDC`]: clamped });
    if (actor.sheet?.rendered) actor.sheet.render(false);
  }

  /**
   * Enforce Flinn's custom spellcasting progression during dnd5e slot preparation hooks:
   * - Leveled slots (`spell` / `leveled` / `slot`) equal `wizardLevel + Math.floor(clericLevel / 2)`
   * - Pact Magic slots (`pact`) are disabled (`0`).
   */
  static onPrepareSpellSlots(spells, actor, progression) {
    if (!actor || !progression) return;
    const effectiveCasterLevel = this.getEffectiveCasterLevel(actor);

    if (effectiveCasterLevel > 0) {
      if ("spell" in progression || typeof progression.spell === "number") {
        progression.spell = effectiveCasterLevel;
      }
      if ("leveled" in progression || typeof progression.leveled === "number") {
        progression.leveled = effectiveCasterLevel;
      }
      if ("slot" in progression || typeof progression.slot === "number") {
        progression.slot = effectiveCasterLevel;
      }
    }
    progression.pact = 0;
  }

  /**
   * Ensure Flinn's Leveled Spell Slots (`Wizard + floor(Cleric / 2)`) are exact after prepareDerivedData,
   * and Pact Magic slots are zeroed.
   */
  static onPostPrepareDerivedData(charData, actor) {
    const effectiveCasterLevel = this.getEffectiveCasterLevel(actor);
    if (!charData.spells) return;

    const spellModel = CONFIG.DND5E?.spellcasting?.spell;
    if (effectiveCasterLevel > 0 && spellModel?.prepareSlots) {
      spellModel.prepareSlots(charData.spells, actor, {
        spell: effectiveCasterLevel,
        leveled: effectiveCasterLevel
      });
    }

    if (charData.spells.pact) {
      charData.spells.pact.max = 0;
      charData.spells.pact.value = 0;
      charData.spells.pact.level = 0;
    }
  }
}
