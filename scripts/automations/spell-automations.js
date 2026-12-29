/**
 * AltarionAutomationManager Domain Slice: SpellAutomationsMixin
 * Attached directly onto AltarionAutomationManager via static mixin descriptors.
 */

import { DragonScalingManager } from "../dragon-scaling.js";
import { createV2Dialog } from "../dialog-v2.js";
import { isIgnoredBackupActor, shouldThisClientRunAutoSync } from "../sync-guard.js";

export class SpellAutomationsMixin {
  /* ============================================================================
   * BLUR, MIRROR IMAGE & HEROISM SPELL AUTOMATIONS
   * ============================================================================ */

  /**
   * Check whether an attacker ignores `Blur` (Blindsight or Truesight).
   * Reads `system.attributes.senses.ranges` safely without triggering dnd5e 5.3 deprecation shims.
   */
  static getActorBlurImmunityReason(attackerActor) {
    if (!attackerActor) return null;
    const senses = attackerActor.system?.attributes?.senses;
    const ranges = senses?.ranges || {};
    const truesight = Number(ranges.truesight ?? senses?._source?.ranges?.truesight ?? 0);
    if (truesight > 0) return `possui Visão Verdadeira (Truesight ${truesight} ft)`;
    const blindsight = Number(ranges.blindsight ?? senses?._source?.ranges?.blindsight ?? 0);
    if (blindsight > 0) return `possui Percepção às Cegas (Blindsight ${blindsight} ft)`;
    return null;
  }

  /**
   * Check whether an attacker is unaffected by `Mirror Image` (cannot see / Blinded, Blindsight, or Truesight).
   */
  static getActorMirrorImageImmunityReason(attackerActor) {
    if (!attackerActor) return null;
    const isBlinded =
      Boolean(attackerActor.statuses?.has?.("blinded")) ||
      Boolean(
        attackerActor.effects?.some(
          e =>
            !e.disabled &&
            (e.statuses?.has?.("blinded") ||
              ["blinded", "cego"].includes(String(e.name || "").trim().toLowerCase()))
        )
      );
    if (isBlinded) return "não pode ver (Blinded)";
    return this.getActorBlurImmunityReason(attackerActor);
  }

  static async cleanupSpellStatusByCaster(statusId, casterActorId, excludeActorIds = []) {
    if (!statusId || !casterActorId) return;
    const excludeSet = new Set(Array.isArray(excludeActorIds) ? excludeActorIds : []);
    const allActors = new Set(Array.from(game.actors || []));
    for (const tok of canvas?.tokens?.placeables || []) {
      if (tok?.actor) allActors.add(tok.actor);
    }
    let hasNonOwnedMatches = false;
    for (const act of allActors) {
      if (!act || excludeSet.has(act.id)) continue;
      const matchingIds = act.effects
        .filter(e => {
          const fl = e.flags?.["altarion-aitusa"] || {};
          const matchesStatus = e.statuses?.has?.(statusId) || fl.statusId === statusId;
          return matchesStatus && fl.casterActorId === casterActorId;
        })
        .map(e => e.id);
      if (matchingIds.length === 0) continue;
      if (act.isOwner) {
        await this.safeDeleteActorEffects(act, matchingIds);
      } else {
        hasNonOwnedMatches = true;
      }
    }
    if (hasNonOwnedMatches && !game.user?.isGM && game.socket && game.users?.activeGM) {
      game.socket.emit("module.altarion-aitusa", {
        type: "coriaCleanupSpellStatusByCaster",
        params: {
          statusId,
          casterActorId,
          excludeActorIds: Array.from(excludeSet)
        }
      });
    }
  }

  static async handleBlurSpellCast(actor, item, usageConfig) {
    if (!actor || !item) return;
    const isLinked = Boolean(this.isAltarion(actor) && usageConfig?.useLinkedCasting);
    const aitusa = isLinked ? this.getAitusaActor() : null;
    const recipients = isLinked ? [actor, aitusa].filter(Boolean) : [actor];

    for (const targetActor of recipients) {
      await this.applyOrUpdateStatusEffect(targetActor, {
        statusId: "blur",
        name: "Blur (Desvantagem em Ataques)",
        img: item.img || "icons/magic/air/air-smoke-casting.webp",
        description: `<p><strong>Blur (1 Minuto, Concentração):</strong> Seu corpo fica borrado, oscilando para todos que podem vê-lo. Qualquer criatura tem <strong>Desvantagem</strong> nas rolagens de ataque contra você (exceto atacantes imunes com <em>Blindsight</em> ou <em>Truesight</em>).</p>`,
        durationSeconds: 60,
        durationRounds: 10,
        extraFlags: {
          isBlurEffect: true,
          casterActorId: actor.id
        }
      });
    }

    await this.sendMinimalistFeatureCard(actor, {
      icon: "fa-eye-slash",
      title: `Blur Ativada${isLinked ? " (Linked Casting)" : ""}`,
      bodyHtml: `
        Status <strong>Blur</strong> aplicado em <strong>${foundry.utils.escapeHTML(recipients.map(r => r.name).join(" & "))}</strong> (1 minuto, Concentração).<br>
        &bull; Rolagens de ataque contra ${recipients.length > 1 ? "eles" : "o personagem"} serão feitas automaticamente com <strong class="coria-hl-info">Desvantagem</strong> (exceto atacantes com <em>Blindsight</em> ou <em>Truesight</em>).
      `,
      flags: {
        isBlurCard: true,
        chatChannel: "combat"
      }
    });
  }

  static getMirrorImageEffect(actor) {
    if (!actor?.effects) return null;
    return (
      actor.effects.find(e => {
        if (e.disabled) return false;
        const fl = e.flags?.["altarion-aitusa"] || {};
        if (fl.isMirrorImageEffect || e.statuses?.has?.("mirror-image") || fl.statusId === "mirror-image") {
          return true;
        }
        const n = String(e.name || "").trim().toLowerCase();
        return n === "mirror image" || n.startsWith("mirror image (");
      }) || null
    );
  }

  static _getMirrorImageCopiesCount(miEff) {
    if (!miEff) return 0;
    const flagVal = Number(miEff.flags?.["altarion-aitusa"]?.copies);
    if (Number.isFinite(flagVal) && flagVal >= 0) return Math.clamp(Math.floor(flagVal), 0, 3);
    const m = String(miEff.name || "").match(/(\d+)/);
    if (m) return Math.clamp(Number(m[1]), 0, 3);
    return 3;
  }

  static async handleMirrorImageSpellCast(actor, item, usageConfig) {
    if (!actor || !item) return;
    const isLinked = Boolean(this.isAltarion(actor) && usageConfig?.useLinkedCasting);
    const aitusa = isLinked ? this.getAitusaActor() : null;
    const recipients = isLinked ? [actor, aitusa].filter(Boolean) : [actor];

    const summaryLines = [];
    for (const targetActor of recipients) {
      const dexMod = Number(targetActor.system?.abilities?.dex?.mod ?? 0);
      const dupAc = 10 + dexMod;
      await this.applyOrUpdateStatusEffect(targetActor, {
        statusId: "mirror-image",
        name: "Mirror Image (3 Cópias)",
        img: item.img || "icons/magic/control/silhouette-hold-change-blue.webp",
        description: `<p><strong>Mirror Image (3 Cópias ativas):</strong> Quando uma criatura atacar você, rola-se automaticamente <strong>1d20</strong> para verificar se o ataque mira uma das cópias:</p><ul><li><strong>3 cópias:</strong> 6 ou mais redireciona para uma cópia</li><li><strong>2 cópias:</strong> 8 ou mais redireciona para uma cópia</li><li><strong>1 cópia:</strong> 11 ou mais redireciona para uma cópia</li></ul><p><strong>CA da Cópia:</strong> <strong>${dupAc}</strong> (10 + Mod. DES). Se o ataque acertar a cópia, ela é destruída e você não sofre dano nem efeitos. A magia termina quando todas as 3 cópias forem destruídas.</p>`,
        durationSeconds: 60,
        durationRounds: 10,
        extraFlags: {
          isMirrorImageEffect: true,
          copies: 3,
          casterActorId: actor.id
        }
      });
      summaryLines.push(`<strong>${foundry.utils.escapeHTML(targetActor.name)}</strong> (3 Cópias &bull; CA da Cópia: <strong>${dupAc}</strong>)`);
    }

    await this.sendMinimalistFeatureCard(actor, {
      icon: "fa-clone",
      title: `Mirror Image Ativada — 3 Cópias${isLinked ? " (Linked Casting)" : ""}`,
      bodyHtml: `
        ${summaryLines.join("<br>")}<br>
        &bull; <strong>Redirecionamento (1d20 automático ao sofrer ataque):</strong> 3 cópias = <strong>6+</strong> &bull; 2 cópias = <strong>8+</strong> &bull; 1 cópia = <strong>11+</strong>.
      `,
      flags: {
        isMirrorImageCard: true,
        chatChannel: "combat"
      }
    });
  }

  /**
   * Automatically resolve Mirror Image when an attack roll targets a defender with active illusory duplicates.
   */
  static async resolveMirrorImageOnIncomingAttack({
    defender,
    miEff,
    attackerActor = null,
    attackerName = "Atacante",
    total = 0,
    isCrit = false,
    isFumble = false
  }) {
    const copies = this._getMirrorImageCopiesCount(miEff);
    if (!defender || !miEff || copies <= 0) {
      return { redirected: false, destroyed: false, remainingCopies: 0 };
    }

    // Check attacker senses (Blinded / Blindsight / Truesight are unaffected by Mirror Image)
    const immuneReason = this.getActorMirrorImageImmunityReason(attackerActor);
    if (immuneReason) {
      await this.sendMinimalistFeatureCard(defender, {
        icon: "fa-eye",
        title: `Mirror Image — Ignorada por ${foundry.utils.escapeHTML(attackerName)}`,
        bodyHtml: `
          <strong>${foundry.utils.escapeHTML(attackerName)}</strong> ${foundry.utils.escapeHTML(immuneReason)}, portanto não é afetado por <strong>Mirror Image</strong>.<br>
          &bull; O ataque mira diretamente <strong>${foundry.utils.escapeHTML(defender.name)}</strong> (cópias mantidas em <strong>${copies}</strong>).
        `,
        flags: {
          isMirrorImageCard: true,
          chatChannel: "combat"
        }
      });
      return { redirected: false, destroyed: false, remainingCopies: copies, ignoredBySenses: true };
    }

    const threshold = copies >= 3 ? 6 : copies === 2 ? 8 : 11;
    const dexMod = Number(defender.system?.abilities?.dex?.mod ?? 0);
    const dupAc = 10 + dexMod;
    const dexModStr = dexMod >= 0 ? `+${dexMod}` : `${dexMod}`;

    const miRoll = await new Roll("1d20").evaluate();
    if (game.dice3d?.showForRoll) {
      try {
        await game.dice3d.showForRoll(miRoll, game.user, true);
      } catch (_e) {
        // ignore Dice So Nice errors
      }
    }

    const d20Val = Number(miRoll.total || 1);
    const redirected = d20Val >= threshold;

    // Case 1: Roll failed threshold -> Attack targets the REAL character
    if (!redirected) {
      await this.sendMinimalistFeatureCard(defender, {
        icon: "fa-clone",
        title: `Mirror Image — Alvo Real (${d20Val} vs ${threshold}+)`,
        bodyHtml: `
          <strong>${foundry.utils.escapeHTML(attackerName)}</strong> atacou <strong>${foundry.utils.escapeHTML(defender.name)}</strong> (${copies} cópia${copies === 1 ? "" : "s"} ativa${copies === 1 ? "" : "s"}).<br>
          &bull; <strong>Rolagem Mirror Image (1d20):</strong> <strong class="coria-hl-failure">${d20Val}</strong> (precisava de <strong>${threshold}+</strong>)<br>
          &bull; O ataque ignora as ilusões e mira diretamente <strong>${foundry.utils.escapeHTML(defender.name)}</strong>! (Cópias restantes: <strong>${copies}</strong>)
        `,
        flags: {
          isMirrorImageCard: true,
          chatChannel: "combat"
        }
      });
      return { redirected: false, destroyed: false, remainingCopies: copies, rollTotal: d20Val, threshold, dupAc };
    }

    // Case 2: Redirected to a Duplicate -> Compare attack roll against Duplicate AC (10 + DEX mod)
    const hitsDuplicate = isCrit || (!isFumble && total >= dupAc);

    if (hitsDuplicate) {
      const remainingCopies = Math.max(0, copies - 1);
      if (remainingCopies > 0) {
        const nextThreshold = remainingCopies >= 3 ? 6 : remainingCopies === 2 ? 8 : 11;
        const copyLabel = remainingCopies === 1 ? "1 Cópia" : `${remainingCopies} Cópias`;
        try {
          if (defender.isOwner) {
            await miEff.update({
              name: `Mirror Image (${copyLabel})`,
              description: `<p><strong>Mirror Image (${copyLabel} ativa${remainingCopies === 1 ? "" : "s"}):</strong> Quando uma criatura atacar você, rola-se automaticamente <strong>1d20</strong>. Com <strong>${copyLabel}</strong>, um resultado <strong>${nextThreshold}+</strong> redireciona o ataque para uma cópia (<strong>CA ${dupAc}</strong> = 10 ${dexModStr} DES). Se o ataque acertar a cópia, ela é destruída.</p>`,
              "flags.altarion-aitusa.copies": remainingCopies
            });
          } else {
            await this.applyOrUpdateStatusEffect(defender, {
              statusId: "mirror-image",
              name: `Mirror Image (${copyLabel})`,
              img: miEff.img,
              description: `<p><strong>Mirror Image (${copyLabel} ativa${remainingCopies === 1 ? "" : "s"}):</strong> Quando uma criatura atacar você, rola-se automaticamente <strong>1d20</strong>. Com <strong>${copyLabel}</strong>, um resultado <strong>${nextThreshold}+</strong> redireciona o ataque para uma cópia (<strong>CA ${dupAc}</strong> = 10 ${dexModStr} DES). Se o ataque acertar a cópia, ela é destruída.</p>`,
              durationSeconds: 60,
              durationRounds: 10,
              extraFlags: { ...(miEff.flags?.["altarion-aitusa"] || {}), isMirrorImageEffect: true, copies: remainingCopies }
            }, { allowGmRelay: true });
          }
        } catch (_e) {
          // ignore
        }

        await this.sendMinimalistFeatureCard(defender, {
          icon: "fa-clone",
          title: `Mirror Image — Cópia Destruída! (${remainingCopies} restante${remainingCopies === 1 ? "" : "s"})`,
          bodyHtml: `
            <strong>${foundry.utils.escapeHTML(attackerName)}</strong> atacou <strong>${foundry.utils.escapeHTML(defender.name)}</strong> (${copies} cópias ativas).<br>
            &bull; <strong>Rolagem Mirror Image (1d20):</strong> <strong class="coria-hl-success">${d20Val}</strong> (&ge; ${threshold} &rarr; redirecionado para uma cópia!)<br>
            &bull; <strong>Ataque vs CA da Cópia:</strong> <strong>${total}</strong>${isCrit ? " <em>(Crítico)</em>" : ""} vs <strong>CA ${dupAc}</strong> (10 ${dexModStr} DES) &rarr; <strong class="coria-hl-gold">Cópia Atingida e Destruída!</strong><br>
            &bull; <strong>${foundry.utils.escapeHTML(defender.name)}</strong> não sofre dano nem efeitos deste ataque! Status atualizado: <strong>${copyLabel}</strong> (próximo limiar: <strong>${nextThreshold}+</strong>).
          `,
          flags: {
            isMirrorImageCard: true,
            chatChannel: "combat"
          }
        });
      } else {
        await this.safeDeleteActorEffects(defender, [miEff.id], { allowGmRelay: true });

        await this.sendMinimalistFeatureCard(defender, {
          icon: "fa-clone",
          title: `Mirror Image — Última Cópia Destruída! (Magia Encerrada)`,
          bodyHtml: `
            <strong>${foundry.utils.escapeHTML(attackerName)}</strong> atacou <strong>${foundry.utils.escapeHTML(defender.name)}</strong> (1 cópia ativa).<br>
            &bull; <strong>Rolagem Mirror Image (1d20):</strong> <strong class="coria-hl-success">${d20Val}</strong> (&ge; ${threshold} &rarr; redirecionado para a última cópia!)<br>
            &bull; <strong>Ataque vs CA da Cópia:</strong> <strong>${total}</strong>${isCrit ? " <em>(Crítico)</em>" : ""} vs <strong>CA ${dupAc}</strong> (10 ${dexModStr} DES) &rarr; <strong class="coria-hl-gold">Última Cópia Destruída!</strong><br>
            &bull; <strong>${foundry.utils.escapeHTML(defender.name)}</strong> não sofre dano nem efeitos deste ataque! Todas as 3 cópias foram destruídas e o status <strong>Mirror Image</strong> foi removido.
          `,
          flags: {
            isMirrorImageCard: true,
            chatChannel: "combat"
          }
        });
      }

      return { redirected: true, destroyed: true, remainingCopies, rollTotal: d20Val, threshold, dupAc };
    }

    // Case 3: Redirected to a Duplicate, but attack MISSED the Duplicate's AC -> Duplicate survives!
    await this.sendMinimalistFeatureCard(defender, {
      icon: "fa-clone",
      title: `Mirror Image — Ataque Errou a Cópia! (${copies} intacta${copies === 1 ? "" : "s"})`,
      bodyHtml: `
        <strong>${foundry.utils.escapeHTML(attackerName)}</strong> atacou <strong>${foundry.utils.escapeHTML(defender.name)}</strong> (${copies} cópia${copies === 1 ? "" : "s"} ativa${copies === 1 ? "" : "s"}).<br>
        &bull; <strong>Rolagem Mirror Image (1d20):</strong> <strong class="coria-hl-success">${d20Val}</strong> (&ge; ${threshold} &rarr; redirecionado para uma cópia!)<br>
        &bull; <strong>Ataque vs CA da Cópia:</strong> <strong>${total}</strong>${isFumble ? " <em>(Falha Crítica)</em>" : ""} vs <strong>CA ${dupAc}</strong> (10 ${dexModStr} DES) &rarr; <strong class="coria-hl-info">Errou a Cópia!</strong><br>
        &bull; A cópia <strong>não</strong> é destruída (mantidas <strong>${copies}</strong> cópia${copies === 1 ? "" : "s"}) e <strong>${foundry.utils.escapeHTML(defender.name)}</strong> não é atingido!
      `,
      flags: {
        isMirrorImageCard: true,
        chatChannel: "combat"
      }
    });

    return { redirected: true, destroyed: false, remainingCopies: copies, rollTotal: d20Val, threshold, dupAc };
  }

  static getHeroismEffect(actor) {
    if (!actor?.effects) return null;
    return (
      actor.effects.find(e => {
        if (e.disabled) return false;
        const fl = e.flags?.["altarion-aitusa"] || {};
        if (fl.isHeroismEffect || e.statuses?.has?.("heroism") || fl.statusId === "heroism") {
          return true;
        }
        const n = String(e.name || "").trim().toLowerCase();
        return n === "heroism" || n.startsWith("heroism (");
      }) || null
    );
  }

  static async handleHeroismSpellCast(actor, item, usageConfig) {
    if (!actor || !item) return;
    const isLinked = Boolean(this.isAltarion(actor) && usageConfig?.useLinkedCasting);
    const aitusa = isLinked ? this.getAitusaActor() : null;
    const targetedActors = Array.from(game.user?.targets || [])
      .map(t => t?.actor)
      .filter(Boolean);

    let recipients = [];
    if (isLinked) {
      recipients = [actor, aitusa].filter(Boolean);
    } else if (targetedActors.length > 0) {
      recipients = targetedActors;
    } else {
      recipients = [actor];
    }

    // Deduplicate recipients by UUID
    const seenUuids = new Set();
    recipients = recipients.filter(r => {
      if (!r || seenUuids.has(r.uuid)) return false;
      seenUuids.add(r.uuid);
      return true;
    });

    const casterIntMod = Math.max(0, Number(actor.system?.abilities?.int?.mod ?? 0));

    for (const targetActor of recipients) {
      const heroismPayload = {
        targetActorId: targetActor.id,
        targetUuid: targetActor.uuid,
        casterActorId: actor.id,
        casterActorName: actor.name,
        casterIntMod,
        img: item.img || "icons/magic/holy/barrier-shield-winged-cross.webp"
      };
      if (targetActor.isOwner) {
        await this._applyHeroismBuffToTargetActor(targetActor, heroismPayload);
      } else if (game.socket && game.users?.activeGM) {
        game.socket.emit("module.altarion-aitusa", {
          type: "coriaApplyHeroismBuff",
          params: heroismPayload
        });
      }
    }

    try {
      const recipTokens = recipients
        .map(r => (r.token?.object && !r.token.object.destroyed ? r.token.object : this.getActorCanvasToken(r)))
        .filter(Boolean);
      if (recipTokens.length > 0) {
        globalThis.CoriaWorkshopVfx?.playForItem?.({ actor, item, targetTokens: recipTokens });
      }
    } catch (_vfxErr) {}

    await this.sendMinimalistFeatureCard(actor, {
      icon: "fa-shield-heart",
      title: `Heroism Ativada (+${casterIntMod} PV Temp./Turno)`,
      bodyHtml: `
        Status <strong>Heroism</strong> aplicado em <strong>${foundry.utils.escapeHTML(recipients.map(r => r.name).join(", "))}</strong> (1 minuto, Concentração).<br>
        &bull; Imune a <strong>Frightened</strong> e ganha automaticamente <strong class="coria-hl-success">+${casterIntMod} PV Temporários</strong> (Mod. Inteligência de ${foundry.utils.escapeHTML(actor.name)}) no início de cada turno.
      `,
      flags: {
        isHeroismCard: true,
        chatChannel: "combat"
      }
    });
  }

  static async _applyHeroismBuffToTargetActor(
    targetActor,
    { casterActorId = "", casterActorName = "Conjurador", casterIntMod = 0, img = "icons/magic/holy/barrier-shield-winged-cross.webp" } = {}
  ) {
    if (!targetActor || !targetActor.isOwner) return;
    await this.applyOrUpdateStatusEffect(targetActor, {
      statusId: "heroism",
      name: `Heroism (+${casterIntMod} PV Temp./Turno)`,
      img: img || "icons/magic/holy/barrier-shield-winged-cross.webp",
      description: `<p><strong>Heroism (1 Minuto, Concentração):</strong> Conjurado por <strong>${foundry.utils.escapeHTML(casterActorName)}</strong>. A criatura é imune à condição <strong>Amedrontado (Frightened)</strong> e recebe automaticamente <strong>${casterIntMod} PV Temporários</strong> (Modificador de Inteligência do conjurador) no <strong>início de cada um dos seus turnos</strong> enquanto este status estiver ativo.</p>`,
      changes: [
        {
          key: "system.traits.ci.value",
          mode: CONST.ACTIVE_EFFECT_MODES.ADD,
          value: "frightened",
          priority: 20
        }
      ],
      durationSeconds: 60,
      durationRounds: 10,
      extraFlags: {
        isHeroismEffect: true,
        casterActorId,
        casterActorName,
        casterIntMod
      }
    });
  }

  static async triggerHeroismStartOfTurn(actor, heroismEff) {
    if (!actor || !heroismEff) return;
    const fl = heroismEff.flags?.["altarion-aitusa"] || {};
    const casterActor = fl.casterActorId ? game.actors?.get(fl.casterActorId) : null;
    const casterName = casterActor?.name || fl.casterActorName || actor.name;
    const intMod = Math.max(
      0,
      Number(
        casterActor?.system?.abilities?.int?.mod ??
          fl.casterIntMod ??
          actor.system?.abilities?.int?.mod ??
          0
      )
    );
    if (intMod <= 0) return;

    const preTemp = Math.max(0, Number(actor.system?.attributes?.hp?.temp ?? 0));
    if (typeof actor.applyTempHP === "function") {
      await actor.applyTempHP(intMod);
    } else if (intMod > preTemp) {
      await actor.update({ "system.attributes.hp.temp": intMod }, { altarionBypassWard: true });
    }
    const postTemp = Math.max(0, Number(actor.system?.attributes?.hp?.temp ?? Math.max(preTemp, intMod)));

    const stackedOrRaised = postTemp > preTemp;
    await this.sendMinimalistFeatureCard(actor, {
      icon: "fa-shield-heart",
      title: `Heroism — Início de Turno (${foundry.utils.escapeHTML(actor.name)})`,
      bodyHtml: stackedOrRaised
        ? `<strong>${foundry.utils.escapeHTML(actor.name)}</strong> recebeu <strong class="coria-hl-success">+${intMod} PV Temporários</strong> (Mod. Inteligência de ${foundry.utils.escapeHTML(casterName)}): <strong>${preTemp} &rarr; ${postTemp} PV Temp.</strong>`
        : `<strong>Heroism</strong> concederia <strong>+${intMod} PV Temporários</strong> (Mod. Inteligência de ${foundry.utils.escapeHTML(casterName)}), mas <strong>${foundry.utils.escapeHTML(actor.name)}</strong> já possui <strong>${postTemp} PV Temp.</strong> (mantido o maior valor).`,
      flags: {
        isHeroismCard: true,
        chatChannel: "combat"
      }
    });
  }

  /* -------------------------------------------------------------------------- */
  /*  LONGSTRIDER (Ritual Tag Across All Sheets + +10 ft Speed Status Effect)   */
  /* -------------------------------------------------------------------------- */

  static async ensureLongstriderSpellIsRitual(item) {
    if (!item || item.type !== "spell") return false;
    if (item.name?.trim().toLowerCase() !== "longstrider") return false;
    const parentActor = item.parent;
    if (parentActor?.documentName === "Actor") {
      if (isIgnoredBackupActor(parentActor)) return false;
      if (!parentActor.isOwner) return false;
    } else if (!item.isOwner) {
      return false;
    }
    const rawProps = item.system?.properties;
    const propsArr = Array.isArray(rawProps)
      ? rawProps.slice()
      : rawProps instanceof Set
        ? Array.from(rawProps)
        : rawProps && typeof rawProps[Symbol.iterator] === "function"
          ? Array.from(rawProps)
          : [];
    if (propsArr.includes("ritual")) return false;
    propsArr.push("ritual");
    try {
      await item.update({ "system.properties": Array.from(new Set(propsArr)) });
      return true;
    } catch (err) {
      console.warn(`[Altarion & Aitusa] Could not tag Longstrider as Ritual on ${parentActor?.name || item.name}:`, err);
      return false;
    }
  }

  static async ensureAllLongstriderSpellsAreRitual() {
    if (!shouldThisClientRunAutoSync()) return 0;
    let updatedCount = 0;
    for (const actor of game.actors || []) {
      if (!actor || !actor.isOwner || isIgnoredBackupActor(actor)) continue;
      for (const item of actor.items || []) {
        if (item.type === "spell" && item.name?.trim().toLowerCase() === "longstrider") {
          const changed = await this.ensureLongstriderSpellIsRitual(item);
          if (changed) updatedCount++;
        }
      }
    }
    for (const worldItem of game.items || []) {
      if (worldItem.type === "spell" && worldItem.name?.trim().toLowerCase() === "longstrider") {
        const changed = await this.ensureLongstriderSpellIsRitual(worldItem);
        if (changed) updatedCount++;
      }
    }
    if (updatedCount > 0) {
      console.log(`[Altarion & Aitusa] Tagged ${updatedCount} Longstrider spell instance(s) with Ritual.`);
    }
    return updatedCount;
  }

  static async handleLongstriderSpellCast(actor, item, usageConfig, results, activity) {
    if (!actor || !item) return;
    await this.ensureLongstriderSpellIsRitual(item);

    const msgFlagLvl = Number(results?.message?.flags?.["altarion-aitusa"]?.castSlotLevel ?? NaN);
    const slotLevel = Math.max(
      1,
      Number.isFinite(msgFlagLvl)
        ? msgFlagLvl
        : this.getEffectiveSpellSlotLevel(actor, item, usageConfig, results?.message, activity)
    );
    const maxTargets = Math.max(1, slotLevel);
    const isLinked = Boolean(this.isAltarion(actor) && usageConfig?.useLinkedCasting);
    const aitusa = isLinked ? this.getAitusaActor() : null;

    const targetedActors = [];
    for (const tok of game.user?.targets || []) {
      if (tok?.actor && !targetedActors.some(a => a.uuid === tok.actor.uuid)) {
        targetedActors.push(tok.actor);
      }
    }

    let recipients = [];
    if (isLinked) {
      recipients = [actor, aitusa].filter(Boolean);
    } else if (targetedActors.length > 0) {
      recipients = targetedActors.slice(0, maxTargets);
    } else {
      recipients = [actor];
    }

    // Deduplicate by UUID
    const seenUuids = new Set();
    recipients = recipients.filter(r => {
      if (!r || seenUuids.has(r.uuid)) return false;
      seenUuids.add(r.uuid);
      return true;
    });

    for (const targetActor of recipients) {
      const lsPayload = {
        targetActorId: targetActor.id,
        targetUuid: targetActor.uuid,
        casterActorId: actor.id,
        casterActorName: actor.name,
        slotLevel,
        img: item.img || "icons/skills/movement/feet-winged-boots-glowing-yellow.webp"
      };
      if (targetActor.isOwner) {
        await this._applyLongstriderBuffToTargetActor(targetActor, lsPayload);
      } else if (game.socket && game.users?.activeGM) {
        game.socket.emit("module.altarion-aitusa", {
          type: "coriaApplyLongstriderBuff",
          params: lsPayload
        });
      }
    }

    try {
      const recipTokens = recipients
        .map(r => (r.token?.object && !r.token.object.destroyed ? r.token.object : this.getActorCanvasToken(r)))
        .filter(Boolean);
      if (recipTokens.length > 0) {
        globalThis.CoriaWorkshopVfx?.playForItem?.({ actor, item, targetTokens: recipTokens });
      }
    } catch (_vfxErr) {}

    await this.sendMinimalistFeatureCard(actor, {
      icon: "fa-person-running",
      title: `Longstrider Ativada (+10 ft Deslocamento)`,
      bodyHtml: `
        Status <strong>Longstrider</strong> aplicado em <strong>${foundry.utils.escapeHTML(recipients.map(r => r.name).join(", "))}</strong> (1 hora, sem Concentração).<br>
        &bull; Deslocamento de caminhada aumentado automaticamente em <strong class="coria-hl-success">+10 ft</strong>.
      `,
      flags: {
        isLongstriderCard: true,
        chatChannel: "combat"
      }
    });
  }

  static async _applyLongstriderBuffToTargetActor(
    targetActor,
    {
      casterActorId = "",
      casterActorName = "Conjurador",
      slotLevel = 1,
      img = "icons/skills/movement/feet-winged-boots-glowing-yellow.webp"
    } = {}
  ) {
    if (!targetActor || !targetActor.isOwner) return;
    await this.applyOrUpdateStatusEffect(targetActor, {
      statusId: "longstrider",
      name: "Longstrider (+10 ft Speed)",
      img: img || "icons/skills/movement/feet-winged-boots-glowing-yellow.webp",
      description: `<p><strong>Longstrider (1 Hora):</strong> Conjurado por <strong>${foundry.utils.escapeHTML(casterActorName)}</strong>. O deslocamento (velocidade de caminhada) da criatura é aumentado automaticamente em <strong>+10 pés</strong>.</p>`,
      changes: [
        {
          key: "system.attributes.movement.walk",
          mode: CONST.ACTIVE_EFFECT_MODES.ADD,
          value: "10",
          priority: 20
        }
      ],
      durationSeconds: 3600,
      durationRounds: 600,
      extraFlags: {
        isLongstriderEffect: true,
        casterActorId,
        casterActorName,
        slotLevel
      }
    });
  }

  /* -------------------------------------------------------------------------- */
  /*  BLESS (Target Picker within 30 ft + Automatic +1d4 on Attacks & Saves)    */
  /* -------------------------------------------------------------------------- */

  static async handleBlessSpellCast(actor, item, usageConfig, results, activity) {
    if (!actor || !item) return;

    const msgFlagLvl = Number(results?.message?.flags?.["altarion-aitusa"]?.castSlotLevel ?? NaN);
    const slotLevel = Math.max(
      1,
      Number.isFinite(msgFlagLvl)
        ? msgFlagLvl
        : this.getEffectiveSpellSlotLevel(actor, item, usageConfig, results?.message, activity)
    );
    const maxTargets = 2 + slotLevel; // 1st = 3, 2nd = 4, 3rd = 5, etc.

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
      candidates.sort((a, b) => {
        if (a.isFriendly !== b.isFriendly) return a.isFriendly ? -1 : 1;
        return a.dist - b.dist;
      });

      const defaultSelectedIds = [];
      for (const c of candidates) {
        if (preTargetedTokenIds.has(c.tokenId) && defaultSelectedIds.length < maxTargets) {
          defaultSelectedIds.push(c.tokenId);
        }
      }
      if (defaultSelectedIds.length === 0) {
        for (const c of candidates) {
          if (c.isFriendly && defaultSelectedIds.length < maxTargets) {
            defaultSelectedIds.push(c.tokenId);
          }
        }
      }
      if (defaultSelectedIds.length === 0 && casterTok) {
        defaultSelectedIds.push(casterTok.id);
      }

      const rowsHtml = candidates
        .map(c => {
          const checked = defaultSelectedIds.includes(c.tokenId) ? "checked" : "";
          const badge = c.isFriendly
            ? `<span style="font-size:10px;padding:1px 6px;border-radius:4px;background:rgba(34,197,94,0.2);color:#86efac;">Aliado</span>`
            : `<span style="font-size:10px;padding:1px 6px;border-radius:4px;background:rgba(239,68,68,0.2);color:#fca5a5;">Criatura</span>`;
          return `
            <label class="coria-creature-pick-row" data-token-id="${c.tokenId}" style="display:flex;align-items:center;gap:10px;padding:6px 10px;border-radius:6px;border:1px solid rgba(250,204,21,0.38);background:rgba(15,23,42,0.8);cursor:pointer;margin-bottom:5px;">
              <input type="checkbox" name="blessTargetToken" value="${c.tokenId}" ${checked} />
              <img src="${c.img}" style="width:28px;height:28px;border-radius:4px;object-fit:cover;border:1px solid rgba(250,204,21,0.4);" />
              <span style="flex:1;font-weight:700;color:#f8fafc;">${foundry.utils.escapeHTML(c.name)}</span>
              ${badge}
              <span style="font-size:11px;color:#cbd5e1;">${c.dist === 0 && c.actor.id === actor.id ? "Você" : `${c.dist} ft`}</span>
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
            title: `Bless (Nível ${slotLevel}) — Selecione até ${maxTargets} Alvos (30 ft)`,
            content: `
              <div style="padding: 6px 2px;">
                <p style="margin: 0 0 6px; font-size: 12px;">
                  Escolha <strong>até ${maxTargets} criaturas em até 30 pés</strong> para receberem o status <strong>Bless (+1d4 em Ataques e Testes de Resistência)</strong> por 1 minuto (Concentração). Passe o mouse para destacar no mapa:
                </p>
                <div style="margin-bottom: 6px; font-size: 11.5px; color: #fde047; font-weight: 700;">
                  Selecionados: <span class="coria-bless-count">${defaultSelectedIds.length}</span> / ${maxTargets}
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
              const countEl = root.querySelector(".coria-bless-count");
              const checkboxes = Array.from(root.querySelectorAll('input[name="blessTargetToken"]'));
              for (const cb of checkboxes) {
                cb.addEventListener("change", () => {
                  const checkedBoxes = checkboxes.filter(el => el.checked);
                  if (checkedBoxes.length > maxTargets) {
                    cb.checked = false;
                    ui.notifications.warn(`[Bless] Você pode selecionar no máximo ${maxTargets} criaturas com este círculo.`);
                    return;
                  }
                  if (countEl) countEl.textContent = String(checkedBoxes.length);
                });
              }
            },
            buttons: {
              confirm: {
                icon: '<i class="fas fa-sun"></i>',
                label: "Aplicar Bless (+1d4)",
                callback: html => {
                  const root = html instanceof HTMLElement ? html : html?.[0];
                  const checked = Array.from(root?.querySelectorAll('input[name="blessTargetToken"]:checked') || [])
                    .map(el => el.value)
                    .slice(0, maxTargets);
                  finish(checked);
                }
              }
            },
            default: "confirm",
            close: () => finish(defaultSelectedIds)
          },
          { width: 450 }
        ).render(true);
      });

      for (const tokId of selectedTokenIds) {
        const cand = candidates.find(c => c.tokenId === tokId);
        if (cand?.actor && !recipients.some(r => r.uuid === cand.actor.uuid)) {
          recipients.push(cand.actor);
        }
      }
    }

    if (recipients.length === 0) {
      const targetedActors = [];
      for (const tok of game.user?.targets || []) {
        if (tok?.actor && !targetedActors.some(a => a.uuid === tok.actor.uuid)) {
          targetedActors.push(tok.actor);
        }
      }
      recipients = targetedActors.slice(0, maxTargets);
      if (recipients.length === 0) {
        recipients = [actor];
      }
    }

    // Remove previous Bless cast by this same caster from targets no longer selected
    await this.cleanupSpellStatusByCaster(
      "bless",
      actor.id,
      recipients.map(r => r.id)
    );

    for (const targetActor of recipients) {
      const blessPayload = {
        targetActorId: targetActor.id,
        targetUuid: targetActor.uuid,
        casterActorId: actor.id,
        casterActorName: actor.name,
        slotLevel,
        img: item.img || "icons/magic/holy/angel-winged-humanoid-blue.webp"
      };
      if (targetActor.isOwner) {
        await this._applyBlessBuffToTargetActor(targetActor, blessPayload);
      } else if (game.socket && game.users?.activeGM) {
        game.socket.emit("module.altarion-aitusa", {
          type: "coriaApplyBlessBuff",
          params: blessPayload
        });
      }
    }

    try {
      const recipTokens = recipients
        .map(r => (r.token?.object && !r.token.object.destroyed ? r.token.object : this.getActorCanvasToken(r)))
        .filter(Boolean);
      if (recipTokens.length > 0) {
        globalThis.CoriaWorkshopVfx?.playForItem?.({ actor, item, targetTokens: recipTokens });
      }
    } catch (_vfxErr) {}

    await this.sendMinimalistFeatureCard(actor, {
      icon: "fa-sun",
      title: `Bless Ativada (+1d4 Ataques & Saves — Nível ${slotLevel})`,
      bodyHtml: `
        Status <strong>Bless</strong> aplicado em <strong>${foundry.utils.escapeHTML(recipients.map(r => r.name).join(", "))}</strong> (1 minuto, Concentração).<br>
        &bull; <strong class="coria-hl-gold">+1d4</strong> adicionado automaticamente a todas as <strong>Rolagens de Ataque</strong> (armas, magias e invocações) e <strong>Testes de Resistência</strong>.
      `,
      flags: {
        isBlessCard: true,
        chatChannel: "combat"
      }
    });
  }

  static async _applyBlessBuffToTargetActor(
    targetActor,
    {
      casterActorId = "",
      casterActorName = "Conjurador",
      slotLevel = 1,
      img = "icons/magic/holy/angel-winged-humanoid-blue.webp"
    } = {}
  ) {
    if (!targetActor || !targetActor.isOwner) return;
    await this.applyOrUpdateStatusEffect(targetActor, {
      statusId: "bless",
      name: "Bless (+1d4 Atk & Saves)",
      img: img || "icons/magic/holy/angel-winged-humanoid-blue.webp",
      description: `<p><strong>Bless (1 Minuto, Concentração):</strong> Conjurado por <strong>${foundry.utils.escapeHTML(casterActorName)}</strong>. Sempre que você fizer uma <strong>rolagem de ataque</strong> ou um <strong>teste de resistência</strong>, adiciona automaticamente <strong>+1d4</strong> ao resultado.</p>`,
      changes: [
        {
          key: "system.bonuses.mwak.attack",
          mode: CONST.ACTIVE_EFFECT_MODES.ADD,
          value: "+1d4",
          priority: 20
        },
        {
          key: "system.bonuses.rwak.attack",
          mode: CONST.ACTIVE_EFFECT_MODES.ADD,
          value: "+1d4",
          priority: 20
        },
        {
          key: "system.bonuses.msak.attack",
          mode: CONST.ACTIVE_EFFECT_MODES.ADD,
          value: "+1d4",
          priority: 20
        },
        {
          key: "system.bonuses.rsak.attack",
          mode: CONST.ACTIVE_EFFECT_MODES.ADD,
          value: "+1d4",
          priority: 20
        },
        {
          key: "system.bonuses.abilities.save",
          mode: CONST.ACTIVE_EFFECT_MODES.ADD,
          value: "+1d4",
          priority: 20
        }
      ],
      durationSeconds: 60,
      durationRounds: 10,
      extraFlags: {
        isBlessEffect: true,
        casterActorId,
        casterActorName,
        slotLevel
      }
    });
  }

  /* -------------------------------------------------------------------------- */
  /*  HEXBLADE'S CURSE (Kyrion — Target Status, Crit 19–20 & Auto +PB Damage)   */
  /* -------------------------------------------------------------------------- */

  static hasHexbladesCurseOnTarget(targetActor, attackerActor = null) {
    if (!targetActor?.effects) return false;
    return Boolean(
      targetActor.effects.some(e => {
        if (e.disabled) return false;
        const fl = e.flags?.["altarion-aitusa"] || {};
        const n = String(e.name || "").trim().toLowerCase().replace(/’/g, "'");
        const isCurse =
          Boolean(fl.isHexbladesCurseEffect) ||
          Boolean(e.statuses?.has?.("hexblades-curse")) ||
          fl.statusId === "hexblades-curse" ||
          n === "hexblade's curse" ||
          n === "hexblades curse" ||
          n.startsWith("hexblade's curse (");
        if (!isCurse) return false;
        if (attackerActor && fl.casterActorId) {
          return fl.casterActorId === attackerActor.id;
        }
        return true;
      })
    );
  }

  static async handleHexbladesCurseActivation(actor, item) {
    if (!actor || !item) return;

    const profBonus = Math.max(2, Number(actor.system?.attributes?.prof ?? 2));
    const casterTok = this.getActorCanvasToken(actor);

    // 1. Check currently targeted non-self token first (instant apply, zero extra clicks!)
    const preTargets = Array.from(game.user?.targets || []).filter(t => t?.actor && t.actor.id !== actor.id);
    let targetActor = preTargets[0]?.actor || null;
    let targetToken = preTargets[0] || null;

    // 2. If no enemy/other creature is currently targeted, open a 30 ft Target Picker dialog
    if (!targetActor && canvas?.ready && canvas?.tokens?.placeables?.length) {
      const candidates = [];
      for (const tok of canvas.tokens.placeables) {
        if (!tok?.actor || tok.document?.hidden || tok.actor.id === actor.id) continue;
        const dist = casterTok ? this.getTokenDistanceFt(casterTok, tok) : 0;
        if (dist !== null && dist <= 30) {
          candidates.push({
            tokenId: tok.id,
            actor: tok.actor,
            name: tok.name || tok.actor.name,
            img: tok.document?.texture?.src || tok.actor.img || "icons/svg/mystery-man.svg",
            dist: dist ?? 0,
            isHostile: Number(tok.document?.disposition ?? 0) === -1 || !tok.actor.hasPlayerOwner
          });
        }
      }

      if (candidates.length > 0) {
        candidates.sort((a, b) => {
          if (a.isHostile !== b.isHostile) return a.isHostile ? -1 : 1;
          return a.dist - b.dist;
        });

        const defaultId = candidates[0].tokenId;
        const rowsHtml = candidates
          .map(c => {
            const checked = c.tokenId === defaultId ? "checked" : "";
            const badge = c.isHostile
              ? `<span style="font-size:10px;padding:1px 6px;border-radius:4px;background:rgba(239,68,68,0.22);color:#fca5a5;">Alvo</span>`
              : `<span style="font-size:10px;padding:1px 6px;border-radius:4px;background:rgba(148,163,184,0.22);color:#cbd5e1;">Aliado</span>`;
            return `
              <label class="coria-creature-pick-row" data-token-id="${c.tokenId}" style="display:flex;align-items:center;gap:10px;padding:6px 10px;border-radius:6px;border:1px solid rgba(192,132,252,0.4);background:rgba(15,23,42,0.82);cursor:pointer;margin-bottom:5px;">
                <input type="radio" name="hexCurseTargetToken" value="${c.tokenId}" ${checked} />
                <img src="${c.img}" style="width:28px;height:28px;border-radius:4px;object-fit:cover;border:1px solid rgba(192,132,252,0.45);" />
                <span style="flex:1;font-weight:700;color:#f8fafc;">${foundry.utils.escapeHTML(c.name)}</span>
                ${badge}
                <span style="font-size:11px;color:#cbd5e1;">${c.dist} ft</span>
              </label>
            `;
          })
          .join("");

        const chosenTokenId = await new Promise(resolve => {
          let settled = false;
          const finish = id => {
            if (settled) return;
            settled = true;
            this.clearAllTokenHoverRings();
            resolve(id);
          };
          createV2Dialog(
            {
              title: `Hexblade's Curse — Escolha o Alvo (até 30 ft)`,
              content: `
                <div style="padding: 6px 2px;">
                  <p style="margin: 0 0 8px; font-size: 12px;">
                    Escolha <strong>1 criatura em até 30 pés</strong> para amaldiçoar com <strong>Hexblade's Curse</strong> (1 minuto):<br>
                    &bull; Crítico expandido para <strong>19–20</strong> nas rolagens de ataque de ${foundry.utils.escapeHTML(actor.name)}.<br>
                    &bull; Caixa de dano bônus <strong>+${profBonus} (PB)</strong> habilitada automaticamente nas rolagens de dano.
                  </p>
                  <div style="max-height: 280px; overflow-y: auto; padding-right: 4px;">
                    ${rowsHtml}
                  </div>
                </div>
              `,
              render: html => {
                const root = html instanceof HTMLElement ? html : html?.[0];
                if (!root) return;
                this.bindTokenHoverHighlightListeners(root, ".coria-creature-pick-row");
              },
              buttons: {
                confirm: {
                  icon: '<i class="fas fa-skull"></i>',
                  label: "Aplicar Hexblade's Curse",
                  callback: html => {
                    const root = html instanceof HTMLElement ? html : html?.[0];
                    const chosen = root?.querySelector('input[name="hexCurseTargetToken"]:checked')?.value || "";
                    finish(chosen);
                  }
                },
                cancel: {
                  icon: '<i class="fas fa-times"></i>',
                  label: "Cancelar",
                  callback: () => finish("")
                }
              },
              default: "confirm",
              close: () => finish("")
            },
            { width: 440 }
          ).render(true);
        });

        const pickedCand = candidates.find(c => c.tokenId === chosenTokenId);
        targetActor = pickedCand?.actor || null;
        targetToken = pickedCand ? canvas?.tokens?.get(pickedCand.tokenId) || this.getActorCanvasToken(targetActor) : targetToken;
      }
    }

    if (!targetActor) {
      ui.notifications?.warn?.("[Hexblade's Curse] Nenhum alvo selecionado em até 30 pés.");
      return;
    }

    // Clear any previous Hexblade's Curse from this caster on other actors
    await this.cleanupSpellStatusByCaster("hexblades-curse", actor.id, [targetActor.id]);

    const cursePayload = {
      targetActorId: targetActor.id,
      targetUuid: targetActor.uuid,
      casterActorId: actor.id,
      casterActorName: actor.name,
      profBonus,
      img: item.img || "icons/magic/unholy/strike-body-explode-disintegrate.webp"
    };

    if (targetActor.isOwner) {
      await this._applyHexbladesCurseToTargetActor(targetActor, cursePayload);
    } else if (game.socket && game.users?.activeGM) {
      game.socket.emit("module.altarion-aitusa", {
        type: "coriaApplyHexbladeCurse",
        params: cursePayload
      });
    } else {
      ui.notifications?.warn?.(
        `[Hexblade's Curse] Nenhum GM ativo conectado para aplicar o status em ${targetActor.name}.`
      );
    }

    // Play configured Workshop VFX on the resolved target token (supports followTarget + loop!)
    try {
      const vfxTargetTok = targetToken || this.getActorCanvasToken(targetActor);
      globalThis.CoriaWorkshopVfx?.playForItem?.({
        actor,
        item,
        targetTokens: vfxTargetTok ? [vfxTargetTok] : []
      });
    } catch (_vfxErr) {}

    await this.sendMinimalistFeatureCard(actor, {
      icon: "fa-skull",
      title: `Hexblade's Curse Aplicada — ${foundry.utils.escapeHTML(targetActor.name)}`,
      bodyHtml: `
        Status <strong>Hexblade's Curse</strong> aplicado em <strong>${foundry.utils.escapeHTML(targetActor.name)}</strong> (1 minuto).<br>
        &bull; Ataques de <strong>${foundry.utils.escapeHTML(actor.name)}</strong> contra este alvo causam <strong class="coria-hl-gold">Acerto Crítico em 19–20</strong>.<br>
        &bull; Rolagens de dano contra este alvo habilitam automaticamente o bônus de <strong class="coria-hl-success">+${profBonus} (PB)</strong>.
      `,
      flags: {
        isHexbladesCurseCard: true,
        chatChannel: "combat"
      }
    });
  }

  static async _applyHexbladesCurseToTargetActor(
    targetActor,
    {
      casterActorId = "",
      casterActorName = "Kyrion",
      profBonus = 2,
      img = "icons/magic/unholy/strike-body-explode-disintegrate.webp"
    } = {}
  ) {
    if (!targetActor || !targetActor.isOwner) return;
    await this.applyOrUpdateStatusEffect(targetActor, {
      statusId: "hexblades-curse",
      name: `Hexblade's Curse (${casterActorName})`,
      img: img || "icons/magic/unholy/strike-body-explode-disintegrate.webp",
      description: `<p><strong>Hexblade's Curse (1 Minuto):</strong> Amaldiçoado por <strong>${foundry.utils.escapeHTML(casterActorName)}</strong>. Ataques feitos por ${foundry.utils.escapeHTML(casterActorName)} contra esta criatura obtêm <strong>Acerto Crítico em 19 ou 20</strong> no d20, e todas as rolagens de dano contra ela recebem automaticamente <strong>+${profBonus}</strong> (Bônus de Proficiência).</p>`,
      changes: [],
      durationSeconds: 60,
      durationRounds: 10,
      extraFlags: {
        isHexbladesCurseEffect: true,
        casterActorId,
        casterActorName,
        profBonus
      }
    });
  }

  /* -------------------------------------------------------------------------- */
  /*  HEX (Warlock Spell — No Cast Damage Dialog, Target Status, +1d6 Necrotic) */
  /* -------------------------------------------------------------------------- */

  static isHexSpell(item) {
    if (!item || item.type !== "spell") return false;
    if (item.flags?.["altarion-aitusa"]?.isHexSpell) return true;
    const n = String(item.name || "")
      .trim()
      .toLowerCase()
      .replace(/’/g, "'");
    return n === "hex" || n === "bruxaria";
  }

  static hasHexOnTarget(targetActor, casterActor = null) {
    if (!targetActor) return false;
    return Boolean(
      targetActor.effects?.some(e => {
        if (e.disabled) return false;
        const fl = e.flags?.["altarion-aitusa"] || {};
        const effName = String(e.name || "").trim().toLowerCase();
        const isHexEff =
          Boolean(fl.isHexEffect) ||
          Boolean(e.statuses?.has?.("hex")) ||
          fl.statusId === "hex" ||
          effName === "hex" ||
          effName === "bruxaria" ||
          effName.startsWith("hex (");
        if (!isHexEff) return false;
        if (casterActor && fl.casterActorId) {
          return fl.casterActorId === casterActor.id;
        }
        return true;
      })
    );
  }

  static getTargetedHexActorsForCaster(casterActor) {
    if (!casterActor) return [];
    const matched = [];
    const seen = new Set();

    for (const tok of Array.from(game.user?.targets || [])) {
      const a = tok?.actor;
      if (!a || a.id === casterActor.id || seen.has(a.uuid || a.id)) continue;
      if (this.hasHexOnTarget(a, casterActor)) {
        seen.add(a.uuid || a.id);
        matched.push(a);
      }
    }

    // Fallback: if user didn't keep target selected, check targets captured in their recent attack roll
    if (matched.length === 0) {
      const lastAtk = globalThis.CoriaSmartDamageDialog?.getRecentAttackForActor?.(casterActor.id);
      if (lastAtk && Array.isArray(lastAtk.targetUuids)) {
        for (const uuid of lastAtk.targetUuids) {
          const doc = typeof fromUuidSync === "function" ? fromUuidSync(uuid) : null;
          const a = doc?.actor || (doc?.documentName === "Actor" ? doc : null);
          if (!a || a.id === casterActor.id || seen.has(a.uuid || a.id)) continue;
          if (this.hasHexOnTarget(a, casterActor)) {
            seen.add(a.uuid || a.id);
            matched.push(a);
          }
        }
      }
    }
    return matched;
  }

  static _lastHexCastTs = new Map();

  static async handleHexSpellCast(actor, item, usageConfig = null, results = null, activity = null) {
    if (!actor || !item) return;

    const now = Date.now();
    const prevTs = this._lastHexCastTs.get(actor.id) || 0;
    if (now - prevTs < 650) return;
    this._lastHexCastTs.set(actor.id, now);

    const slotLevel = Math.max(
      1,
      Number(this.getEffectiveSpellSlotLevel?.(actor, item, usageConfig, results, activity) || item.system?.level || 1)
    );
    const durationSeconds = slotLevel >= 5 ? 86400 : slotLevel >= 3 ? 28800 : 3600;
    const durationLabel = slotLevel >= 5 ? "24 horas" : slotLevel >= 3 ? "8 horas" : "1 hora";
    const casterTok = this.getActorCanvasToken(actor);

    // 1. Check currently targeted non-self token first (instant apply!)
    const preTargets = Array.from(game.user?.targets || []).filter(t => t?.actor && t.actor.id !== actor.id);
    let targetActor = preTargets[0]?.actor || null;
    let targetToken = preTargets[0] || null;

    // 2. If no target was selected beforehand, open a compact 90 ft Target Picker dialog
    if (!targetActor && canvas?.ready && canvas?.tokens?.placeables?.length) {
      const candidates = [];
      for (const tok of canvas.tokens.placeables) {
        if (!tok?.actor || tok.document?.hidden || tok.actor.id === actor.id) continue;
        const dist = casterTok ? this.getTokenDistanceFt(casterTok, tok) : 0;
        if (dist !== null && dist <= 90) {
          candidates.push({
            tokenId: tok.id,
            actor: tok.actor,
            name: tok.name || tok.actor.name,
            img: tok.document?.texture?.src || tok.actor.img || "icons/svg/mystery-man.svg",
            dist: dist ?? 0,
            isHostile: Number(tok.document?.disposition ?? 0) === -1 || !tok.actor.hasPlayerOwner
          });
        }
      }

      if (candidates.length > 0) {
        candidates.sort((a, b) => {
          if (a.isHostile !== b.isHostile) return a.isHostile ? -1 : 1;
          return a.dist - b.dist;
        });

        const defaultId = candidates[0].tokenId;
        const rowsHtml = candidates
          .map(c => {
            const checked = c.tokenId === defaultId ? "checked" : "";
            const badge = c.isHostile
              ? `<span style="font-size:10px;padding:1px 6px;border-radius:4px;background:rgba(239,68,68,0.22);color:#fca5a5;">Alvo</span>`
              : `<span style="font-size:10px;padding:1px 6px;border-radius:4px;background:rgba(148,163,184,0.22);color:#cbd5e1;">Aliado</span>`;
            return `
              <label class="coria-creature-pick-row" data-token-id="${c.tokenId}" style="display:flex;align-items:center;gap:10px;padding:6px 10px;border-radius:6px;border:1px solid rgba(192,132,252,0.4);background:rgba(15,23,42,0.82);cursor:pointer;margin-bottom:5px;">
                <input type="radio" name="coriaHexTargetToken" value="${c.tokenId}" ${checked} />
                <img src="${c.img}" style="width:28px;height:28px;border-radius:4px;object-fit:cover;border:1px solid rgba(192,132,252,0.45);" />
                <span style="flex:1;font-weight:700;color:#f8fafc;">${foundry.utils.escapeHTML(c.name)}</span>
                ${badge}
                <span style="font-size:11px;color:#cbd5e1;">${c.dist} ft</span>
              </label>
            `;
          })
          .join("");

        const chosenTokenId = await new Promise(resolve => {
          let settled = false;
          const finish = id => {
            if (settled) return;
            settled = true;
            this.clearAllTokenHoverRings();
            resolve(id);
          };
          createV2Dialog(
            {
              title: `Hex — Escolha o Alvo (até 90 ft)`,
              content: `
                <div style="padding: 6px 2px;">
                  <p style="margin: 0 0 8px; font-size: 12px;">
                    Escolha <strong>1 criatura em até 90 pés</strong> para amaldiçoar com <strong>Hex</strong> (${durationLabel}, Concentração):<br>
                    &bull; Todo dano causado por <strong>${foundry.utils.escapeHTML(actor.name)}</strong> contra este alvo adiciona automaticamente <strong>+1d6 Necrótico</strong> (dobrado em críticos).
                  </p>
                  <div style="max-height: 280px; overflow-y: auto; padding-right: 4px;">
                    ${rowsHtml}
                  </div>
                </div>
              `,
              render: html => {
                const root = html instanceof HTMLElement ? html : html?.[0];
                if (!root) return;
                this.bindTokenHoverHighlightListeners(root, ".coria-creature-pick-row");
              },
              buttons: {
                confirm: {
                  icon: '<i class="fas fa-skull"></i>',
                  label: "Aplicar Hex",
                  callback: html => {
                    const root = html instanceof HTMLElement ? html : html?.[0];
                    const chosen = root?.querySelector('input[name="coriaHexTargetToken"]:checked')?.value || "";
                    finish(chosen);
                  }
                },
                cancel: {
                  icon: '<i class="fas fa-times"></i>',
                  label: "Cancelar",
                  callback: () => finish("")
                }
              },
              default: "confirm",
              close: () => finish("")
            },
            { width: 440 }
          ).render(true);
        });

        const pickedCand = candidates.find(c => c.tokenId === chosenTokenId);
        targetActor = pickedCand?.actor || null;
        targetToken = pickedCand ? canvas?.tokens?.get(pickedCand.tokenId) || this.getActorCanvasToken(targetActor) : targetToken;
      }
    }

    if (!targetActor) {
      ui.notifications?.warn?.("[Hex] Nenhum alvo selecionado em até 90 pés.");
      return;
    }

    // Clear any previous Hex from this caster on other actors
    await this.cleanupSpellStatusByCaster("hex", actor.id, [targetActor.id]);

    const hexPayload = {
      targetActorId: targetActor.id,
      targetUuid: targetActor.uuid,
      casterActorId: actor.id,
      casterActorName: actor.name,
      durationSeconds,
      durationLabel,
      slotLevel,
      img: item.img || "icons/magic/control/voodoo-doll-pain-damage-red.webp"
    };

    if (targetActor.isOwner) {
      await this._applyHexToTargetActor(targetActor, hexPayload);
    } else if (game.socket && game.users?.activeGM) {
      game.socket.emit("module.altarion-aitusa", {
        type: "coriaApplyHexStatus",
        params: hexPayload
      });
    } else {
      ui.notifications?.warn?.(
        `[Hex] Nenhum GM ativo conectado para aplicar o status em ${targetActor.name}.`
      );
    }

    // Play configured Workshop VFX on the resolved Hex target token (supports followTarget + loop!)
    try {
      const vfxTargetTok = targetToken || this.getActorCanvasToken(targetActor);
      globalThis.CoriaWorkshopVfx?.playForItem?.({
        actor,
        item,
        targetTokens: vfxTargetTok ? [vfxTargetTok] : []
      });
    } catch (_vfxErr) {}

    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `
        <div class="coria-min-card is-purple">
          <div class="coria-min-card-title">
            <i class="fas fa-skull"></i>
            <span>Hex — ${foundry.utils.escapeHTML(targetActor.name)}</span>
          </div>
          <div class="coria-min-card-body">
            <strong>${foundry.utils.escapeHTML(actor.name)}</strong> amaldiçoou <strong>${foundry.utils.escapeHTML(targetActor.name)}</strong> (${durationLabel}, Concentração).<br>
            Todo dano causado por ${foundry.utils.escapeHTML(actor.name)} contra este alvo recebe automaticamente <strong>+1d6 Necrótico</strong>.
          </div>
        </div>
      `
    });
  }

  static async _applyHexToTargetActor(
    targetActor,
    {
      casterActorId = "",
      casterActorName = "Warlock",
      durationSeconds = 3600,
      durationLabel = "1 hora",
      slotLevel = 1,
      img = "icons/magic/control/voodoo-doll-pain-damage-red.webp"
    } = {}
  ) {
    if (!targetActor || !targetActor.isOwner) return;
    await this.applyOrUpdateStatusEffect(targetActor, {
      statusId: "hex",
      name: `Hex (${casterActorName})`,
      img: img || "icons/magic/control/voodoo-doll-pain-damage-red.webp",
      description: `<p><strong>Hex (${durationLabel}, Círculo ${slotLevel}):</strong> Amaldiçoado por <strong>${foundry.utils.escapeHTML(casterActorName)}</strong>. Sempre que ${foundry.utils.escapeHTML(casterActorName)} causar dano a esta criatura, <strong>+1d6 de dano Necrótico</strong> é adicionado automaticamente à fórmula de dano.</p>`,
      changes: [],
      durationSeconds,
      extraFlags: {
        isHexEffect: true,
        casterActorId,
        casterActorName,
        slotLevel
      }
    });
  }

  /* -------------------------------------------------------------------------- */
  /*  ANCESTRAL WARD (Altarion — Auto Temp HP Without Roll Dialog, Zero Dupes)  */
  /* -------------------------------------------------------------------------- */

  static _lastAncestralWardTs = new Map();

  static async handleAncestralWardActivation(actor, item) {
    if (!actor || !actor.isOwner) return;

    // Debounce to guarantee a single execution even if multiple Foundry hooks touch this activation
    const now = Date.now();
    const prevTs = this._lastAncestralWardTs.get(actor.id) || 0;
    if (now - prevTs < 650) return;
    this._lastAncestralWardTs.set(actor.id, now);

    const aitusa = this.getAitusaActor();
    const dragonLvl =
      aitusa?.items?.find(i => i.type === "class")?.system?.levels ||
      this.getRiderLevel(actor) ||
      4;
    const sizeData = DragonScalingManager.getSizeData(dragonLvl);
    const wardDice = sizeData?.wardDice || "3d6";
    const intMod = Number(actor.system?.abilities?.int?.mod ?? 3);
    const intBonus = Math.max(1, Math.ceil(intMod / 2));
    const formula = `${wardDice} + ${intBonus}`;

    const tempRoll = await new Roll(formula).evaluate();
    if (game.dice3d?.showForRoll) {
      try {
        await game.dice3d.showForRoll(tempRoll, game.user, true);
      } catch (_e) {
        // ignore
      }
    }
    const rolledTempHp = Math.max(1, Number(tempRoll.total || 0));
    const diceResults = (tempRoll.dice || [])
      .flatMap(d => (d.results || []).filter(r => r.active).map(r => r.result))
      .join(" + ");

    // 1. Apply Temp HP FIRST (automatically respects Abjuration Bulwark stacking via applyTempHP wrapper)
    const preTemp = Math.max(0, Number(actor.system?.attributes?.hp?.temp ?? 0));
    if (typeof actor.applyTempHP === "function") {
      await actor.applyTempHP(rolledTempHp);
    } else if (rolledTempHp > preTemp) {
      await actor.update(
        { "system.attributes.hp.temp": rolledTempHp },
        { altarionBypassWard: true, coriaDamageReactionInternal: true }
      );
    }
    const postTemp = Math.max(0, Number(actor.system?.attributes?.hp?.temp ?? Math.max(preTemp, rolledTempHp)));

    // 2. Apply strictly ONE deduplicated Ancestral Ward status effect under serialized actor lock
    await this.applyOrUpdateStatusEffect(actor, {
      statusId: "ancestral-ward",
      name: "Ancestral Ward",
      img: item?.img || "modules/altarion-aitusa/dr_icons/ancestral-ward.jpg",
      description:
        "<p>While you have temporary hit points from <strong>Ancestral Ward</strong>, hitting a creature with your <strong>Ancestral Weapon</strong> forces them to make a Wisdom saving throw against your spell save DC or have disadvantage on all attack rolls made against any creature other than you or your dragon until the end of your next turn. Ends early if you drop to 0 temporary hit points.</p>",
      changes: [],
      durationSeconds: 600,
      durationRounds: 100,
      extraFlags: {
        isAncestralWardEffect: true,
        rolledTempHp,
        wardFormula: formula
      }
    });

    // 3. Silently upgrade legacy heal activity on existing sheets to utility so no future roll prompt ever appears
    try {
      if (item && item.isOwner && item.system?.activities) {
        const acts =
          typeof item.system.activities.entries === "function"
            ? Array.from(item.system.activities.entries())
            : Object.entries(item.system.activities);
        const legacyHealIds = acts
          .filter(([, act]) => act?.type === "heal")
          .map(([actId]) => actId);
        if (legacyHealIds.length > 0) {
          const upgradePayload = {
            "system.activities.altarionWard0001": {
              _id: "altarionWard0001",
              type: "utility",
              name: `Activate Ancestral Ward (${wardDice} + ceil(INT/2) Temp HP)`,
              activation: { type: "action", value: 1, condition: "", override: false },
              consumption: { targets: [], scaling: { allowed: false, max: "" }, spellSlot: false },
              description: {
                chatFlavor: `Automatically rolls and applies ${wardDice} + ceil(INT/2) Temporary Hit Points and activates the Ancestral Ward status effect (10 minutes).`
              },
              duration: { value: "10", units: "minute", concentration: false, special: "", override: false },
              effects: [],
              range: { value: null, units: "self", special: "", override: false },
              target: {
                template: { contiguous: false, units: "ft", type: "" },
                affects: { choice: false, count: "", type: "self" },
                prompt: false,
                override: false
              },
              uses: { spent: 0, recovery: [], max: "" },
              roll: { prompt: false, visible: false, name: "", formula: "" }
            }
          };
          for (const oldId of legacyHealIds) {
            if (oldId !== "altarionWard0001") {
              upgradePayload[`system.activities.-=${oldId}`] = null;
            }
          }
          if (item.isOwner) await item.update(upgradePayload);
        }
      }
    } catch (_e) {
      // ignore non-critical legacy activity upgrade error
    }

    const tempLine =
      postTemp > preTemp
        ? `<strong class="coria-hl-success">+${rolledTempHp} PV Temporários</strong> aplicados automaticamente (<strong>${preTemp} &rarr; ${postTemp} PV Temp.</strong>).`
        : `Rolado <strong>${rolledTempHp} PV Temporários</strong> — mantido o valor atual maior de <strong>${postTemp} PV Temp.</strong>`;

    await this.sendMinimalistFeatureCard(actor, {
      icon: "fa-shield-alt",
      title: `Ancestral Ward Ativada (${rolledTempHp} PV Temp.)`,
      bodyHtml: `
        <strong>Rolagem (${formula}):</strong> [${diceResults}] + ${intBonus} = <strong class="coria-hl-gold">${rolledTempHp}</strong><br>
        &bull; ${tempLine}<br>
        &bull; Status <strong>Ancestral Ward</strong> ativo por 10 minutos (encerra ao chegar a 0 PV Temp.).
      `,
      flags: {
        isAncestralWardCard: true,
        chatChannel: "combat"
      }
    });
  }

  /* -------------------------------------------------------------------------- */
  /*  DRACONIC FOCUS CASTING-TIME FILTER & ALTARION <-> AITUSA SPELL SLOT SYNC  */
  /* -------------------------------------------------------------------------- */

  static _syncingSpellSlots = false;

  /**
   * Returns true ONLY if the spell has a casting time of Action or Bonus Action
   * (Draconic Focus allows Aitusa to channel Altarion's Ancestral/Wizard Action or Bonus Action spells as her Action).
   */
  static isSpellEligibleForDraconicFocus(item) {
    if (!item || item.type !== "spell") return false;
    const topType = String(item.system?.activation?.type || "").trim().toLowerCase();
    if (topType) {
      return topType === "action" || topType === "bonus";
    }
    const acts = item.system?.activities;
    if (acts) {
      const list = typeof acts.values === "function" ? Array.from(acts.values()) : Object.values(acts);
      for (const act of list) {
        const aType = String(act?.activation?.type || "").trim().toLowerCase();
        if (aType) return aType === "action" || aType === "bonus";
      }
    }
    return false;
  }

  /**
   * Mirror available & spent spell slots (`spell1..spell9`) from `sourceActor` onto `targetActor`
   * so Altarion and Aitusa ALWAYS share the exact same available and expended spell slots.
   */
  static async syncAltarionAitusaSpellSlots(sourceActor, targetActor) {
    if (!sourceActor || !targetActor || sourceActor.id === targetActor.id) return false;
    if (this._syncingSpellSlots) return false;
    const srcSpells = sourceActor.system?.spells;
    const tgtSpells = targetActor.system?.spells;
    if (!srcSpells || !tgtSpells) return false;

    const updates = {};
    for (let lvl = 1; lvl <= 9; lvl++) {
      const key = `spell${lvl}`;
      const srcSlot = srcSpells[key];
      const tgtSlot = tgtSpells[key];
      if (!srcSlot || !tgtSlot) continue;
      const srcMax = Number(srcSlot.max || 0);
      const srcVal = Math.max(0, Number(srcSlot.value ?? 0));
      const tgtVal = Math.max(0, Number(tgtSlot.value ?? 0));
      if (srcMax > 0 || tgtVal !== srcVal) {
        if (tgtVal !== srcVal) {
          updates[`system.spells.${key}.value`] = srcVal;
        }
      }
      const srcOverride = srcSlot.override ?? null;
      const tgtOverride = tgtSlot.override ?? null;
      if (srcOverride !== tgtOverride) {
        updates[`system.spells.${key}.override`] = srcOverride;
      }
    }

    if (foundry.utils.isEmpty(updates)) return false;

    this._syncingSpellSlots = true;
    try {
      if (targetActor.isOwner) {
        await targetActor.update(updates, { altarionSlotSync: true });
      } else if (game.socket && game.users?.activeGM) {
        game.socket.emit("module.altarion-aitusa", {
          type: "coriaSyncSpellSlots",
          params: {
            targetActorId: targetActor.id,
            targetUuid: targetActor.uuid,
            updates
          }
        });
      }
      return true;
    } catch (err) {
      console.warn("[Altarion & Aitusa] Error syncing spell slots between Altarion and Aitusa:", err);
      return false;
    } finally {
      this._syncingSpellSlots = false;
    }
  }

  /* -------------------------------------------------------------------------- */
  /*  ARCANE BLADE — AUTOMATIC STATUS EFFECT, MOVEMENT TRIGGER & UNDO/RE-APPLY  */
  /* -------------------------------------------------------------------------- */

  static _arcaneBladeHitDebounce = new Map();
  static _arcaneBladeTriggeredEffects = new Set();

  /**
   * Called whenever Altarion hits a target with Arcane Blade OR Kyrion hits a target with Dark Blade
   * (via weapon damage roll checkbox OR direct spell cast).
   * - Applies the Sheathed status effect until the start of the caster's next turn.
   * - Plays the bespoke HD Hit VFX (Workshop config or bundled HD preset).
   * - Posts a concise combat card confirming which target(s) are sheathed in unstable energy.
   */
  static async handleArcaneBladeHitTrigger(
    casterActor,
    { moveDice = null, damageType = "force", bladeName = "Arcane Blade", targetTokens = null } = {}
  ) {
    if (!casterActor) return;
    const isDarkBlade =
      String(bladeName || "").toLowerCase().includes("dark") ||
      String(damageType || "").toLowerCase() === "necrotic";
    const resolvedDmgType = isDarkBlade ? "necrotic" : (damageType || "force");
    const dmgLabel = isDarkBlade ? "Necrotic" : "Force";
    const resolvedBladeName = bladeName || (isDarkBlade ? "Dark Blade" : "Arcane Blade");
    const bladeImg = isDarkBlade
      ? "modules/altarion-aitusa/kyrion_icons/dark-blade.jpg"
      : "modules/altarion-aitusa/dr_icons/arcane-blade.jpg";
    const energyPhrase = isDarkBlade ? "chamas sombrias instáveis" : "energia arcana instável";
    const cardIcon = isDarkBlade ? "fa-skull" : "fa-bolt";

    const now = Date.now();
    const debounceKey = `${casterActor.id}:${isDarkBlade ? "dark-blade" : "arcane-blade"}`;
    const prevTs = this._arcaneBladeHitDebounce.get(debounceKey) || 0;
    if (now - prevTs < 500) return;
    this._arcaneBladeHitDebounce.set(debounceKey, now);

    const charLvl = Math.max(1, Number(casterActor.system?.details?.level ?? 4));
    const resolvedMoveDice = Math.max(1, Number(moveDice || (Math.floor((charLvl + 1) / 6) + 1)));

    const candidateTokens = Array.isArray(targetTokens) && targetTokens.length > 0
      ? targetTokens
      : Array.from(game.user?.targets || []).filter(t => t?.actor && t.actor.id !== casterActor.id);

    const appliedNames = [];
    const targetPoints = [];

    for (const tok of candidateTokens) {
      const targetActor = tok?.actor;
      if (!targetActor || targetActor.id === casterActor.id) continue;

      const payload = {
        targetActorId: targetActor.id,
        targetUuid: targetActor.uuid,
        casterActorId: casterActor.id,
        casterUuid: casterActor.uuid,
        casterName: casterActor.name,
        moveDice: resolvedMoveDice,
        damageType: resolvedDmgType,
        bladeName: resolvedBladeName,
        img: bladeImg
      };

      if (targetActor.isOwner) {
        await this._applyArcaneBladeSheathedToTargetActor(targetActor, payload);
      } else if (game.socket && game.users?.activeGM) {
        game.socket.emit("module.altarion-aitusa", {
          type: "coriaApplyArcaneBladeStatus",
          params: payload
        });
      }

      appliedNames.push(tok.name || targetActor.name);
      if (tok.center) {
        targetPoints.push({ x: tok.center.x, y: tok.center.y, token: tok });
      }
    }

    // Play the bespoke HD Blade Hit VFX (respects Workshop edits or bundled HD default)!
    try {
      const lowerKey = resolvedBladeName.toLowerCase();
      const bladeItem =
        casterActor.items?.find(i => String(i.name || "").trim().toLowerCase() === lowerKey) || {
          name: resolvedBladeName,
          id: isDarkBlade ? "dark-blade" : "arcane-blade"
        };
      globalThis.CoriaWorkshopVfx?.broadcastAndPlayArcaneBladeHit?.(casterActor, bladeItem, {
        targetPoints: targetPoints.length > 0 ? targetPoints : null,
        bladeName: resolvedBladeName,
        isDarkBlade
      });
    } catch (_vfxErr) {}

    if (appliedNames.length > 0) {
      await this.sendMinimalistFeatureCard(casterActor, {
        icon: cardIcon,
        title: `${resolvedBladeName} — Status Ativo (${resolvedMoveDice}d8 ${dmgLabel})`,
        bodyHtml: `
          <strong>${foundry.utils.escapeHTML(appliedNames.join(", "))}</strong> foi envolvido em ${energyPhrase} por <strong>${foundry.utils.escapeHTML(casterActor.name)}</strong>!<br>
          &bull; <strong>Duração:</strong> Até o início do próximo turno de <strong>${foundry.utils.escapeHTML(casterActor.name)}</strong>.<br>
          &bull; <strong>Gatilho Automático:</strong> Se o alvo se mover 5 ft ou mais enquanto o status estiver ativo, <strong>${resolvedMoveDice}d8 ${dmgLabel}</strong> será rolado e aplicado automaticamente (com card de <em>Undo</em> e <em>Re-apply</em>).
        `,
        flags: {
          isArcaneBladeSheathedCard: true,
          chatChannel: "combat"
        }
      });
    } else {
      await this.sendMinimalistFeatureCard(casterActor, {
        icon: cardIcon,
        title: `${resolvedBladeName} — Sem Alvo Marcado (${resolvedMoveDice}d8 ${dmgLabel})`,
        bodyHtml: `
          Nenhum token estava marcado como <strong>Target</strong> ao rolar o dano de <strong>${foundry.utils.escapeHTML(resolvedBladeName)}</strong>.<br>
          &bull; Marque o inimigo como Target na próxima vez para aplicar o status automático, ou use o botão abaixo se precisar rolar manualmente:
        `,
        buttonsHtml: `
          <button type="button" class="coria-blade-move-roll-btn coria-min-card-btn-primary"
                  data-formula="${resolvedMoveDice}d8"
                  data-dmg-type="${resolvedDmgType}"
                  data-blade-name="${foundry.utils.escapeHTML(resolvedBladeName)}"
                  data-actor-id="${casterActor.id}"
                  style="width:100%;">
            <i class="fas fa-dice-d20"></i> Roll Movement Damage (${resolvedMoveDice}d8 ${dmgLabel})
          </button>
        `,
        flags: {
          isArcaneBladeSheathedCard: true,
          chatChannel: "combat"
        }
      });
    }
  }

  static async _applyArcaneBladeSheathedToTargetActor(
    targetActor,
    {
      casterActorId = "",
      casterUuid = "",
      casterName = "Altarion",
      moveDice = 1,
      damageType = "force",
      bladeName = "Arcane Blade",
      img = ""
    } = {}
  ) {
    if (!targetActor || !targetActor.isOwner) return null;
    const isDarkBlade =
      String(bladeName || "").toLowerCase().includes("dark") ||
      String(damageType || "").toLowerCase() === "necrotic";
    const dmgLabel = isDarkBlade ? "Necrotic" : "Force";
    const statusId = isDarkBlade ? "dark-blade-sheathed" : "arcane-blade-sheathed";
    const resolvedImg =
      img ||
      (isDarkBlade
        ? "modules/altarion-aitusa/kyrion_icons/dark-blade.jpg"
        : "modules/altarion-aitusa/dr_icons/arcane-blade.jpg");
    const energyPhrase = isDarkBlade ? "chamas sombrias instáveis" : "energia arcana instável";

    return await this.applyOrUpdateStatusEffect(targetActor, {
      statusId,
      name: `${bladeName} (${moveDice}d8 ${dmgLabel})`,
      img: resolvedImg,
      description: `<p><strong>${foundry.utils.escapeHTML(bladeName)}:</strong> Envolvido em ${energyPhrase} até o início do próximo turno de <strong>${foundry.utils.escapeHTML(casterName)}</strong>. Se mover 5 ft ou mais enquanto este efeito estiver ativo, sofre automaticamente <strong>${moveDice}d8 ${dmgLabel}</strong> e o efeito se encerra.</p>`,
      changes: [],
      durationRounds: 1,
      durationTurns: 1,
      expiresAtStartOfTurnOf: casterActorId || null,
      extraFlags: {
        isArcaneBladeSheathed: true,
        isDarkBladeSheathed: isDarkBlade,
        casterActorId,
        casterUuid,
        casterName,
        moveDice: Math.max(1, Number(moveDice || 1)),
        damageType: isDarkBlade ? "necrotic" : damageType,
        bladeName
      }
    });
  }

  /**
   * Called from `updateToken` and `moveToken` when a token moves on the canvas.
   * If the moved token has `arcane-blade-sheathed` or `dark-blade-sheathed` and moved >= ~5 ft
   * (and was not teleported), automatically removes the status, rolls & applies Force/Necrotic damage,
   * fires the Movement Explosion HD VFX, and posts a chat card with Undo & Re-apply buttons!
   */
  static async handleArcaneBladeTokenMove(tokenDoc, { prevX = null, prevY = null, destX = null, destY = null, options = null } = {}) {
    if (!tokenDoc?.actor || !canvas?.ready || !canvas?.scene) return;

    const targetActor = tokenDoc.actor;
    const matchingEffects = (targetActor.effects || []).filter(
      e =>
        !e.disabled &&
        (e.flags?.["altarion-aitusa"]?.isArcaneBladeSheathed ||
          e.flags?.["altarion-aitusa"]?.statusId === "arcane-blade-sheathed" ||
          e.flags?.["altarion-aitusa"]?.statusId === "dark-blade-sheathed")
    );
    if (!matchingEffects.length) return;

    // Foundry v13-safe teleport detection without accessing deprecated `DatabaseUpdateOperation#teleport` getter!
    const isTeleport = Boolean(
      options?.action === "teleport" ||
        options?.isTeleport === true ||
        (options?.movement && Object.values(options.movement).some(m => m?.action === "teleport")) ||
        options?.passed?.waypoints?.some?.(w => w?.action === "teleport")
    );
    if (isTeleport) return;

    const gridSize = Number(canvas.scene?.grid?.size || 100);
    const rx = Number.isFinite(destX) ? destX : Number(tokenDoc._source?.x ?? tokenDoc.x ?? 0);
    const ry = Number.isFinite(destY) ? destY : Number(tokenDoc._source?.y ?? tokenDoc.y ?? 0);
    if (Number.isFinite(prevX) && Number.isFinite(prevY)) {
      const movedPx = Math.hypot(rx - prevX, ry - prevY);
      if (movedPx < gridSize * 0.45) return;
    }

    const tokW = Number(tokenDoc.width || 1) * gridSize;
    const tokH = Number(tokenDoc.height || 1) * gridSize;
    const destCenter = { x: rx + tokW / 2, y: ry + tokH / 2 };

    for (const eff of matchingEffects) {
      // Atomic per-effect deduplication so updateToken + moveToken never trigger twice
      if (this._arcaneBladeTriggeredEffects.has(eff.id)) continue;
      this._arcaneBladeTriggeredEffects.add(eff.id);
      setTimeout(() => this._arcaneBladeTriggeredEffects.delete(eff.id), 4500);

      if (!targetActor.isOwner && !game.user?.isGM) {
        if (game.socket && game.users?.activeGM) {
          game.socket.emit("module.altarion-aitusa", {
            type: "coriaTriggerArcaneBladeMove",
            params: {
              targetActorId: targetActor.id,
              targetUuid: targetActor.uuid,
              effectId: eff.id,
              destCenter
            }
          });
        }
        continue;
      }

      await this._executeArcaneBladeMovementDetonation(targetActor, eff, { tokenDoc, destCenter });
    }
  }

  static async _executeArcaneBladeMovementDetonation(targetActor, effect, { tokenDoc = null, destCenter = null } = {}) {
    if (!targetActor || !effect) return;
    const flags = effect.flags?.["altarion-aitusa"] || {};
    const moveDice = Math.max(1, Number(flags.moveDice || 1));
    const damageType = String(flags.damageType || "force").toLowerCase();
    const isDarkBlade =
      Boolean(flags.isDarkBladeSheathed) ||
      String(flags.bladeName || "").toLowerCase().includes("dark") ||
      damageType === "necrotic";
    const dmgLabel = isDarkBlade ? "Necrotic" : "Force";
    const bladeName = String(flags.bladeName || (isDarkBlade ? "Dark Blade" : "Arcane Blade"));
    const casterName = String(flags.casterName || (isDarkBlade ? "Kyrion" : "Altarion"));
    const energyPhrase = isDarkBlade ? "pelas chamas sombrias" : "pela energia arcana";
    const casterActor =
      (flags.casterActorId && game.actors?.get(flags.casterActorId)) ||
      (flags.casterUuid ? await fromUuid(flags.casterUuid).catch(() => null) : null) ||
      null;

    // 1. Remove the status effect immediately so the spell ends upon detonation
    try {
      await this.safeDeleteActorEffects(targetActor, [effect.id], { allowGmRelay: true });
    } catch (_e) {}

    // 2. Roll movement damage automatically (+ Dice So Nice 3D roll)
    const formula = `${moveDice}d8`;
    const moveRoll = await new Roll(formula).evaluate();
    if (game.dice3d?.showForRoll) {
      try {
        await game.dice3d.showForRoll(moveRoll, game.user, true);
      } catch (_e) {}
    }
    const rolledAmt = Math.max(1, Number(moveRoll.total || 1));

    // 3. Fire the bespoke HD Movement Explosion VFX at the token's destination!
    try {
      const resolvedDest =
        destCenter ||
        tokenDoc?.object?.center ||
        this.getActorCanvasToken(targetActor)?.center ||
        null;
      if (resolvedDest) {
        globalThis.CoriaWorkshopVfx?.broadcastAndPlayArcaneBladeMovement?.(casterActor, resolvedDest, {
          bladeName,
          isDarkBlade
        });
      }
    } catch (_vfxErr) {}

    // 4. Auto-apply damage to the moved creature & capture damage layers for exact Undo/Re-apply!
    const applyRes = await this.applyRetaliationDamageToTarget({
      attackerUuid: targetActor.uuid,
      attackerActorId: targetActor.id,
      damage: rolledAmt,
      damageType: isDarkBlade ? "necrotic" : damageType,
      armorLabel: `${bladeName} (Movimento)`
    });

    const autoApplied = Boolean(applyRes?.applied);
    const targetDisplayName = tokenDoc?.name || targetActor.name || "Criatura";

    // 5. Post combat chat card with working Undo (+X HP) and Re-apply buttons!
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: casterActor || targetActor }),
      content: `
        <div class="altarion-aitusa-ward-chat-tag altarion-arcane-armor-chat-card">
          <div class="altarion-ward-header">
            <i class="fas fa-explosion"></i>
            <span>${foundry.utils.escapeHTML(bladeName)} — Dano de Movimentação (${rolledAmt} ${dmgLabel})</span>
          </div>
          <div class="altarion-ward-body">
            <strong>${foundry.utils.escapeHTML(targetDisplayName)}</strong> se moveu enquanto envolvido ${energyPhrase} de <strong>${foundry.utils.escapeHTML(casterName)}</strong>!<br>
            &bull; <strong>Rolagem (${formula} ${dmgLabel}):</strong> <strong class="coria-hl-failure"><span class="coria-custom-dmg-num">${rolledAmt}</span> ${dmgLabel}</strong> ${autoApplied ? "aplicado automaticamente!" : "(pendente de aplicação)"}<br>
            &bull; O status <strong>${foundry.utils.escapeHTML(bladeName)}</strong> foi encerrado.
          </div>
          <div class="altarion-arcane-armor-btn-row">
            <button type="button" class="altarion-arcane-armor-undo-btn"
                    data-attacker-uuid="${targetActor.uuid}"
                    data-attacker-id="${targetActor.id}"
                    data-damage="${rolledAmt}"
                    data-armor-label="${foundry.utils.escapeHTML(bladeName)}"
                    ${autoApplied ? "" : "disabled"}>
              <i class="fas fa-undo"></i> Undo (+${rolledAmt} HP)
            </button>
            <button type="button" class="altarion-arcane-armor-apply-btn"
                    data-attacker-uuid="${targetActor.uuid}"
                    data-attacker-id="${targetActor.id}"
                    data-damage="${rolledAmt}"
                    data-damage-type="${isDarkBlade ? "necrotic" : damageType}"
                    data-armor-label="${foundry.utils.escapeHTML(bladeName)}">
              <i class="fas fa-burst"></i> Re-apply ${rolledAmt} ${dmgLabel}
            </button>
          </div>
        </div>
      `,
      flags: {
        "altarion-aitusa": {
          isArcaneBladeMovementCard: true,
          chatChannel: "combat",
          damageLayers: applyRes?.damageLayers || null,
          coriaCustomDamage: {
            cardKind: "blade-movement",
            sourceName: `${bladeName} (Movement Damage)`,
            attackerActorId: casterActor?.id || flags.casterActorId || "",
            attackerUuid: casterActor?.uuid || flags.casterUuid || "",
            attackerName: casterName,
            targetActorId: targetActor.id,
            targetUuid: targetActor.uuid,
            targetName: targetDisplayName,
            damageType,
            damageTypeLabel: dmgLabel,
            origDamage: rolledAmt,
            currentDamage: rolledAmt,
            autoApplied
          }
        }
      }
    });
  }
}
