/**
 * CoriaRollLedger Domain Slice: RollInterventionsMixin
 */

const MODULE_ID = "altarion-aitusa";

export class RollInterventionsMixin {
  /* -------------------------------------------- */
  /*  1. Arcane Plague: Long Rest CON Save        */
  /* -------------------------------------------- */

  static async registerAndEvaluatePlagueConSave({ rollMessage, roll, actor, beforeState }) {
    const stats = this.extractD20Stats(roll || rollMessage);
    const ledger = {
      kind: "plague-con-save",
      actorId: actor.id,
      actorUuid: actor.uuid,
      dc: Number(beforeState.dc || 10),
      beforeState: {
        ec: Number(beforeState.ec || 0),
        dc: Number(beforeState.dc || 10),
        role: beforeState.role || ""
      },
      origNat: stats.nat,
      origTotal: stats.total,
      currentNat: stats.nat,
      currentTotal: stats.total,
      outcomeCardMsgId: ""
    };

    await this.evaluatePlagueConSaveLedger(rollMessage, ledger, {
      newTotal: stats.total,
      newNat: stats.nat,
      sourceLabel: ""
    });
  }

  static async evaluatePlagueConSaveLedger(
    rollMessage,
    ledger,
    { newTotal, newNat, forceSuccess = false, sourceLabel = "" } = {}
  ) {
    const PM = globalThis.ArcanePlagueManager;
    if (!PM) return;
    const actor =
      (ledger.actorId && game.actors?.get(ledger.actorId)) ||
      (ledger.actorUuid && typeof fromUuidSync === "function" ? fromUuidSync(ledger.actorUuid) : null);
    if (!actor) return;

    const total = Number.isFinite(Number(newTotal)) ? Number(newTotal) : Number(ledger.currentTotal ?? 10);
    const nat = Number.isFinite(Number(newNat)) ? Number(newNat) : Number(ledger.currentNat ?? 10);
    const dc = Number(ledger.dc || ledger.beforeState?.dc || 10);
    const baseEc = Number(ledger.beforeState?.ec ?? 0);
    const baseDc = Number(ledger.beforeState?.dc ?? 10);
    const role = ledger.beforeState?.role || PM.getPlagueRole(actor);

    const isSuccess = Boolean(forceSuccess) || total >= dc;
    ledger.currentTotal = total;
    ledger.currentNat = nat;
    ledger.currentSuccess = isSuccess;

    const modTag = sourceLabel
      ? `<p style="color:#38bdf8;font-size:0.84rem;margin-bottom:6px;"><i class="fas fa-bolt"></i> <strong>Resultado Modificado por ${foundry.utils.escapeHTML(sourceLabel)}:</strong> Total <strong>${total}</strong> (d20 = ${nat}) vs CD <strong>${dc}</strong></p>`
      : "";

    let cardPayload = null;
    const isParva = role === "parva";
    const wasSuccessBefore = ledger._prevSuccess;
    ledger._prevSuccess = isSuccess;

    if (isSuccess) {
      const targetEc = baseEc;
      const targetDc = baseDc + 1;
      await PM.updatePlagueState(actor, { ec: targetEc, dc: targetDc });

      // If a Parva Arcane Tithe dialog was open from a prior failure before a reroll turned it into Success, close it
      if (isParva) {
        const openTitheDlg = PM._activeParvaTitheDialogs?.get?.(actor.id);
        if (openTitheDlg) {
          try {
            openTitheDlg.close();
          } catch (_e) {}
          PM._activeParvaTitheDialogs.delete(actor.id);
        }
      }

      cardPayload = {
        theme: "success",
        icon: "fa-shield-alt",
        title: sourceLabel ? `Resistiu à Praga! (${sourceLabel})` : "Resistiu à Praga!",
        bodyHtml: `
          ${modTag}
          <p>A infecção foi contida e suprimida temporariamente no corpo de <strong>${actor.name}</strong> (Total <strong>${total}</strong> vs CD <strong>${dc}</strong>).</p>
          <hr style="border-color: rgba(255,255,255,0.1); margin: 10px 0;">
          <p>Estágio mantido em <strong>EC ${targetEc}</strong>. A Dificuldade subiu para <strong>CD ${targetDc}</strong>.</p>
        `,
        footerHtml: "",
        flags: { isKyrionPlagueFailureCard: false, isParvaPlagueFailureCard: false }
      };
    } else {
      const targetEc = Math.min(6, baseEc + 1);
      const targetDc = 10 + targetEc;
      await PM.updatePlagueState(actor, { ec: targetEc, dc: targetDc });

      const isKyrion = role === "kyrion";
      const kyrionWisBtnHtml = isKyrion
        ? `
          <hr style="border-color: rgba(153,51,255,0.35); margin: 12px 0;">
          <p style="color: #e9d5ff; font-size: 0.9rem; margin-bottom: 8px;">
            A praga consome a energia de <strong>????</strong>, tornando-o agressivo! <strong>${actor.name}</strong> deve fazer imediatamente um Teste de Resistência de Sabedoria (<strong>CD ${baseDc}</strong>) para impedir que <strong>????</strong> assuma o controle de seu corpo por 1d4 horas!
          </p>
          <button type="button" class="coria-kyrion-wis-save-btn btn-shadow" data-actor-id="${actor.id}" data-dc="${baseDc}">
            <i class="fas fa-dice-d20"></i> Rolar Teste de Sabedoria (CD ${baseDc})
          </button>
        `
        : "";

      const parvaPactVal = Number(actor.system?.spells?.pact?.value ?? actor.system?.spells?.pact?.max ?? 0);
      const parvaTitheBtnHtml = isParva
        ? `
          <hr style="border-color: rgba(168,85,247,0.35); margin: 12px 0;">
          <p style="color: #f5d0fe; font-size: 0.88rem; margin-bottom: 8px;">
            <strong>O Dízimo Arcano:</strong> Parva pode tentar barganhar com seu Patrono (<strong>Persuasão CD ${baseDc}</strong>) para sacrificar <strong>1 Espaço de Magia de Warlock</strong> e remover este aumento de EC${parvaPactVal <= 0 ? " (sem slots de Warlock disponíveis)" : ""}.
          </p>
          <button type="button" class="coria-parva-tithe-btn btn-pact"
                  data-actor-id="${actor.id}"
                  data-prev-ec="${baseEc}"
                  data-prev-dc="${baseDc}"
                  data-failed-ec="${targetEc}"
                  data-failed-dc="${targetDc}"
                  ${parvaPactVal <= 0 ? "disabled" : ""}>
            <i class="fas fa-hand-holding-magic"></i> Invocar O Dízimo Arcano (Persuasão CD ${baseDc})
          </button>
        `
        : "";

      cardPayload = {
        theme: "failure",
        icon: "fa-skull",
        title: sourceLabel ? `A PRAGA AVANÇOU! (${sourceLabel})` : "A PRAGA AVANÇOU!",
        bodyHtml: `
          ${modTag}
          <p style="font-style: italic; color: #ffcccc;">"A infecção se alastrou implacavelmente."</p>
          <div class="coria-plague-val" style="margin: 12px auto; width: fit-content; border-color: #ff3333;">
            <span>Estágio Atingido</span>EC ${targetEc}
          </div>
          <p style="font-size: 0.82rem; color: #aaa;">(Nova Dificuldade Base: CD ${targetDc})</p>
          ${kyrionWisBtnHtml}
          ${parvaTitheBtnHtml}
        `,
        footerHtml: PM.STAGE_DATA?.[targetEc]?.summary || "",
        flags: isKyrion
          ? {
              isKyrionPlagueFailureCard: true,
              kyrionActorId: actor.id,
              kyrionWisDc: baseDc
            }
          : isParva
            ? {
                isParvaPlagueFailureCard: true,
                parvaActorId: actor.id,
                parvaPrevEc: baseEc,
                parvaPrevDc: baseDc,
                parvaFailedEc: targetEc,
                parvaFailedDc: targetDc
              }
            : {}
      };

      // Parva: Open "O Dízimo Arcano" choice dialog automatically upon failing the CON save!
      if (isParva && wasSuccessBefore !== false && (actor.isOwner || game.user?.isGM)) {
        setTimeout(() => {
          PM.openParvaArcaneTitheDialog(actor, {
            prevEc: baseEc,
            prevDc: baseDc,
            failedEc: targetEc,
            failedDc: targetDc,
            conRollMsgId: rollMessage?.id || ""
          });
        }, 120);
      }
    }

    const existingCard = ledger.outcomeCardMsgId ? game.messages?.get(ledger.outcomeCardMsgId) : null;
    if (existingCard) {
      await PM.updateCoriaChatCard(existingCard, cardPayload);
    } else {
      const created = await PM.sendCoriaChatCard(actor, cardPayload);
      if (created?.id) ledger.outcomeCardMsgId = created.id;
    }

    if (rollMessage) {
      await this._safeUpdateMessage(rollMessage, { [`flags.${MODULE_ID}.rollLedger`]: ledger });
    }
  }

  /* -------------------------------------------- */
  /*  2. Arcane Plague: Parva's Arcane Tithe      */
  /* -------------------------------------------- */

  static async registerAndEvaluateParvaTithe({ rollMessage, roll, actor, beforeState }) {
    const stats = this.extractD20Stats(roll || rollMessage);
    const prevEc = Number(beforeState.prevEc ?? beforeState.ec ?? 0);
    const prevDc = Number(beforeState.prevDc ?? beforeState.dc ?? 10);
    const failedEc = Number(beforeState.failedEc ?? Math.min(6, prevEc + 1));
    const failedDc = Number(beforeState.failedDc ?? 10 + failedEc);
    const ledger = {
      kind: "plague-parva-tithe",
      actorId: actor.id,
      actorUuid: actor.uuid,
      dc: prevDc,
      beforeState: {
        ec: prevEc,
        prevEc,
        prevDc,
        failedEc,
        failedDc,
        dc: prevDc,
        prevBlocked: Number(beforeState.prevBlocked || 0),
        prevPactVal: Number(beforeState.prevPactVal || 0),
        fromFailedConSave: Boolean(beforeState.fromFailedConSave ?? true)
      },
      origNat: stats.nat,
      origTotal: stats.total,
      currentNat: stats.nat,
      currentTotal: stats.total,
      outcomeCardMsgId: ""
    };

    await this.evaluateParvaTitheLedger(rollMessage, ledger, {
      newTotal: stats.total,
      newNat: stats.nat,
      sourceLabel: ""
    });
  }

  static async evaluateParvaTitheLedger(rollMessage, ledger, { newTotal, newNat, sourceLabel = "" } = {}) {
    const PM = globalThis.ArcanePlagueManager;
    if (!PM) return;
    const actor = ledger.actorId ? game.actors?.get(ledger.actorId) : null;
    if (!actor) return;

    const total = Number.isFinite(Number(newTotal)) ? Number(newTotal) : Number(ledger.currentTotal ?? 10);
    const nat = Number.isFinite(Number(newNat)) ? Number(newNat) : Number(ledger.currentNat ?? 10);
    const bs = ledger.beforeState || {};
    const dc = Number(ledger.dc || bs.prevDc || bs.dc || 10);
    const prevEc = Number(bs.prevEc ?? bs.ec ?? 0);
    const prevDc = Number(bs.prevDc ?? dc);
    const failedEc = Number(bs.failedEc ?? Math.min(6, prevEc + 1));
    const failedDc = Number(bs.failedDc ?? 10 + failedEc);
    const prevBlocked = Number(bs.prevBlocked || 0);
    const prevPactVal = Number(bs.prevPactVal ?? 1);

    const isSuccess = total >= dc;
    ledger.currentTotal = total;
    ledger.currentNat = nat;
    ledger.currentSuccess = isSuccess;

    const modTag = sourceLabel
      ? `<p style="color:#38bdf8;font-size:0.84rem;margin-bottom:6px;"><i class="fas fa-bolt"></i> <strong>Resultado Modificado por ${foundry.utils.escapeHTML(sourceLabel)}:</strong> Total <strong>${total}</strong> (d20 = ${nat}) vs CD <strong>${dc}</strong></p>`
      : "";

    let cardPayload = null;
    if (isSuccess) {
      const newBlocked = prevBlocked + 1;
      const newPactVal = Math.max(0, prevPactVal - 1);
      // Sacrifice 1 Warlock Pact slot AND remove the +1 EC gained from the failed CON save!
      await actor.update(
        {
          [`flags.${MODULE_ID}.plague.ec`]: prevEc,
          [`flags.${MODULE_ID}.plague.dc`]: prevDc,
          [`flags.${MODULE_ID}.plague.parvaBlockedPactSlots`]: newBlocked,
          "system.spells.pact.value": newPactVal
        },
        { altarionPlagueInternal: true }
      );
      if (actor.sheet?.rendered) actor.sheet.render(false);

      cardPayload = {
        theme: "success",
        icon: "fa-check-circle",
        title: sourceLabel ? `Dízimo Aceito pelo Patrono! (${sourceLabel})` : "Dízimo Aceito pelo Patrono!",
        bodyHtml: `
          ${modTag}
          <p>Com persuasão total de <strong>${total}</strong> (CD ${dc}), o Patrono de <strong>${actor.name}</strong> absorveu a energia corrompida!</p>
          <hr style="border-color: rgba(100,255,100,0.2); margin: 10px 0;">
          <p><strong>1 Espaço de Magia de Warlock</strong> foi sacrificado (bloqueado por todo o dia seguinte) e o aumento de corrupção foi <strong>removido</strong> — o Estágio permanece em <strong>EC ${prevEc}</strong> (CD ${prevDc}).</p>
        `
      };
    } else {
      // Patron refuses the corrupted energy: restore Pact slot & keep the corruption advance (EC = failedEc)
      await actor.update(
        {
          [`flags.${MODULE_ID}.plague.ec`]: failedEc,
          [`flags.${MODULE_ID}.plague.dc`]: failedDc,
          [`flags.${MODULE_ID}.plague.parvaBlockedPactSlots`]: prevBlocked,
          "system.spells.pact.value": prevPactVal
        },
        { altarionPlagueInternal: true }
      );
      if (actor.sheet?.rendered) actor.sheet.render(false);

      cardPayload = {
        theme: "failure",
        icon: "fa-times-circle",
        title: sourceLabel ? `Canalização Instável Falhou! (${sourceLabel})` : "Canalização Instável Falhou!",
        bodyHtml: `
          ${modTag}
          <p>O Patrono recusou a energia corrompida (Persuasão <strong>${total}</strong> vs CD <strong>${dc}</strong>).</p>
          <p>O espaço de magia de Warlock <strong>não foi consumido</strong> e a corrupção aumenta normalmente para <strong>EC ${failedEc}</strong> (Nova CD Base: <strong>CD ${failedDc}</strong>).</p>
        `,
        footerHtml: PM.STAGE_DATA?.[failedEc]?.summary || ""
      };
    }

    const existingCard = ledger.outcomeCardMsgId ? game.messages?.get(ledger.outcomeCardMsgId) : null;
    if (existingCard) {
      await PM.updateCoriaChatCard(existingCard, cardPayload);
    } else {
      const created = await PM.sendCoriaChatCard(actor, cardPayload);
      if (created?.id) ledger.outcomeCardMsgId = created.id;
    }

    if (rollMessage) {
      await this._safeUpdateMessage(rollMessage, { [`flags.${MODULE_ID}.rollLedger`]: ledger });
    }
  }

  /* -------------------------------------------- */
  /*  3. Arcane Plague: Stage 6 Terminal Save     */
  /* -------------------------------------------- */

  static async registerAndEvaluatePlagueStage6Save({ rollMessage, roll, actor }) {
    const stats = this.extractD20Stats(roll || rollMessage);
    const ledger = {
      kind: "plague-stage6-save",
      actorId: actor.id,
      actorUuid: actor.uuid,
      dc: 15,
      beforeState: {
        prevHp: Number(actor.system?.attributes?.hp?.value ?? 0),
        prevTemp: Number(actor.system?.attributes?.hp?.temp ?? 0)
      },
      origNat: stats.nat,
      origTotal: stats.total,
      currentNat: stats.nat,
      currentTotal: stats.total,
      rolledDamage: 0,
      damageApplied: 0,
      outcomeCardMsgId: ""
    };

    await this.evaluatePlagueStage6Ledger(rollMessage, ledger, {
      newTotal: stats.total,
      newNat: stats.nat,
      sourceLabel: ""
    });
  }

  static async evaluatePlagueStage6Ledger(
    rollMessage,
    ledger,
    { newTotal, newNat, forceSuccess = false, sourceLabel = "" } = {}
  ) {
    const PM = globalThis.ArcanePlagueManager;
    if (!PM) return;
    const actor = ledger.actorId ? game.actors?.get(ledger.actorId) : null;
    if (!actor) return;

    const total = Number.isFinite(Number(newTotal)) ? Number(newTotal) : Number(ledger.currentTotal ?? 10);
    const nat = Number.isFinite(Number(newNat)) ? Number(newNat) : Number(ledger.currentNat ?? 10);
    const dc = 15;
    const isSuccess = Boolean(forceSuccess) || total >= dc;

    const modTag = sourceLabel
      ? `<p style="color:#38bdf8;font-size:0.84rem;margin-bottom:6px;"><i class="fas fa-bolt"></i> <strong>Resultado Modificado por ${foundry.utils.escapeHTML(sourceLabel)}:</strong> Total <strong>${total}</strong> (d20 = ${nat}) vs CD 15</p>`
      : "";

    let cardPayload = null;
    if (isSuccess) {
      // If 8d6 damage had been applied on an earlier Failure state, restore the actor's pre-save Arcane Ward, TempHP & HP!
      if (Number(ledger.damageApplied || 0) > 0) {
        if (ledger.damageLayers) {
          await this.revertActorDamageLayered(actor, Number(ledger.damageApplied || 0), {
            mode: "undo",
            damageLayers: ledger.damageLayers
          });
        } else if (ledger.beforeState) {
          const restoreData = {
            "system.attributes.hp.value": Number(ledger.beforeState.prevHp ?? actor.system?.attributes?.hp?.value ?? 0),
            "system.attributes.hp.temp": Number(ledger.beforeState.prevTemp ?? actor.system?.attributes?.hp?.temp ?? 0)
          };
          if (ledger.beforeState.prevWard !== undefined && globalThis.AltarionAutomationManager?.isAltarion?.(actor)) {
            restoreData["system.resources.tertiary.value"] = Number(ledger.beforeState.prevWard);
          }
          await actor.update(restoreData, {
            altarionBypassWard: true,
            wardingBondTransfer: true,
            altarionTetherTransfer: true,
            coriaDamageReactionInternal: true,
            coriaDarkVitalityBypass: true,
            coriaLayeredUndo: true
          });
        }
        ledger.damageApplied = 0;
        ledger.damageLayers = null;
      }

      cardPayload = {
        theme: "success",
        icon: "fa-heartbeat",
        title: sourceLabel ? `Sobreviveu ao Colapso Terminal! (${sourceLabel})` : "Sobreviveu ao Colapso Terminal!",
        bodyHtml: `
          ${modTag}
          <p><strong>${actor.name}</strong> suportou a agonia cristalina do EC 6 (Total <strong>${total}</strong> vs CD 15), evitando os 8d6 de dano de Força.</p>
        `,
        footerHtml: "",
        flags: {
          coriaCustomDamage: null
        }
      };
    } else {
      let dmgAmount = Number(ledger.rolledDamage || 0);
      if (dmgAmount <= 0) {
        const dmgRoll = await new Roll("8d6").evaluate();
        if (game.dice3d) {
          try {
            await game.dice3d.showForRoll(dmgRoll, game.user, true);
          } catch (_e) {}
        }
        dmgAmount = Math.max(1, Number(dmgRoll.total || 8));
        ledger.rolledDamage = dmgAmount;
      }

      if (Number(ledger.damageApplied || 0) <= 0) {
        const beforeLayers = this.captureActorVitalLayers(actor);
        ledger.beforeState = {
          prevHp: beforeLayers.hp,
          prevTemp: beforeLayers.temp,
          prevWard: beforeLayers.ward
        };
        await PM.applyDirectForceDamage(actor, dmgAmount);
        const afterLayers = this.captureActorVitalLayers(actor);
        ledger.damageLayers = this.computeDamageLayersDiff(beforeLayers, afterLayers, dmgAmount);
        this.pushActorDamageLayerEvent(actor, ledger.damageLayers, ledger.outcomeCardMsgId || "");
        ledger.damageApplied = dmgAmount;
      }

      cardPayload = {
        theme: "failure",
        icon: "fa-skull-crossbones",
        title: sourceLabel ? `Ruptura Cristalina (EC 6)! (${sourceLabel})` : "Ruptura Cristalina (EC 6)!",
        bodyHtml: `
          ${modTag}
          <p><strong>${actor.name}</strong> falhou no teste de Constituição CD 15 (Total <strong>${total}</strong>) e sofre uma ruptura interna devastadora!</p>
          <div class="coria-plague-val" style="margin: 12px auto; width: fit-content; border-color: #ff3333;">
            <span>Dano de Força (8d6)</span><em class="coria-plague-dmg-num" style="font-style:normal;">${dmgAmount}</em>
          </div>
        `,
        footerHtml: PM.STAGE_DATA?.[6]?.summary || "",
        flags: {
          coriaCustomDamage: {
            cardKind: "plague-ec6",
            sourceName: "Ruptura Cristalina (EC 6)",
            attackerActorId: actor.id,
            attackerUuid: actor.uuid,
            attackerName: actor.name,
            targetActorId: actor.id,
            targetUuid: actor.uuid,
            targetName: actor.name,
            damageType: "force",
            damageTypeLabel: "Force",
            origDamage: dmgAmount,
            currentDamage: dmgAmount,
            autoApplied: true,
            preHp: Number(ledger.beforeState?.prevHp ?? actor.system?.attributes?.hp?.value ?? 0),
            preTemp: Number(ledger.beforeState?.prevTemp ?? actor.system?.attributes?.hp?.temp ?? 0),
            preWard: Number(ledger.beforeState?.prevWard ?? 0),
            damageLayers: ledger.damageLayers ? foundry.utils.deepClone(ledger.damageLayers) : null
          }
        }
      };
    }

    ledger.currentTotal = total;
    ledger.currentNat = nat;
    ledger.currentSuccess = isSuccess;

    const existingCard = ledger.outcomeCardMsgId ? game.messages?.get(ledger.outcomeCardMsgId) : null;
    if (existingCard) {
      await PM.updateCoriaChatCard(existingCard, cardPayload);
    } else {
      const created = await PM.sendCoriaChatCard(actor, cardPayload);
      if (created?.id) ledger.outcomeCardMsgId = created.id;
    }

    if (rollMessage) {
      await this._safeUpdateMessage(rollMessage, { [`flags.${MODULE_ID}.rollLedger`]: ledger });
    }
  }

  /* -------------------------------------------- */
  /*  4. Arcane Plague: Kyrion Wisdom Save        */
  /* -------------------------------------------- */

  static async registerAndEvaluateKyrionWisSave({ rollMessage, roll, actor, dc }) {
    const stats = this.extractD20Stats(roll || rollMessage);
    const ledger = {
      kind: "plague-kyrion-wis-save",
      actorId: actor.id,
      actorUuid: actor.uuid,
      dc: Number(dc || 10),
      origNat: stats.nat,
      origTotal: stats.total,
      currentNat: stats.nat,
      currentTotal: stats.total,
      hoursRolled: 0,
      outcomeCardMsgId: ""
    };

    await this.evaluateKyrionWisSaveLedger(rollMessage, ledger, {
      newTotal: stats.total,
      newNat: stats.nat,
      sourceLabel: ""
    });
  }

  static async evaluateKyrionWisSaveLedger(
    rollMessage,
    ledger,
    { newTotal, newNat, forceSuccess = false, sourceLabel = "" } = {}
  ) {
    const PM = globalThis.ArcanePlagueManager;
    if (!PM) return;
    const actor = ledger.actorId ? game.actors?.get(ledger.actorId) : null;
    if (!actor) return;

    const total = Number.isFinite(Number(newTotal)) ? Number(newTotal) : Number(ledger.currentTotal ?? 10);
    const nat = Number.isFinite(Number(newNat)) ? Number(newNat) : Number(ledger.currentNat ?? 10);
    const dc = Number(ledger.dc || 10);
    const isSuccess = Boolean(forceSuccess) || total >= dc;

    const modTag = sourceLabel
      ? `<p style="color:#38bdf8;font-size:0.84rem;margin-bottom:6px;"><i class="fas fa-bolt"></i> <strong>Resultado Modificado por ${foundry.utils.escapeHTML(sourceLabel)}:</strong> Total <strong>${total}</strong> (d20 = ${nat}) vs CD <strong>${dc}</strong></p>`
      : "";

    let cardPayload = null;
    if (isSuccess) {
      cardPayload = {
        theme: "success",
        icon: "fa-brain",
        title: sourceLabel ? `Kyrion Conteve ????! (${sourceLabel})` : "Kyrion Conteve ????!",
        bodyHtml: `
          ${modTag}
          <p>Com Sabedoria total de <strong>${total}</strong> (CD <strong>${dc}</strong>), <strong>${actor.name}</strong> reprimiu a fúria faminta de <strong>????</strong> e manteve o controle de seu próprio corpo!</p>
        `
      };
    } else {
      let hours = Number(ledger.hoursRolled || 0);
      if (hours <= 0) {
        const hoursRoll = await new Roll("1d4").evaluate();
        if (game.dice3d) {
          try {
            await game.dice3d.showForRoll(hoursRoll, game.user, true);
          } catch (_e) {}
        }
        hours = Math.max(1, Number(hoursRoll.total || 1));
        ledger.hoursRolled = hours;
      }

      cardPayload = {
        theme: "shadow",
        icon: "fa-user-secret",
        title: sourceLabel ? `???? Assumiu o Controle! (${sourceLabel})` : "???? Assumiu o Controle!",
        bodyHtml: `
          ${modTag}
          <p><strong>${actor.name}</strong> falhou no Teste de Resistência de Sabedoria (Total <strong>${total}</strong> vs CD <strong>${dc}</strong>)!</p>
          <div class="coria-plague-val" style="margin: 12px auto; width: fit-content; border-color: #9933ff;">
            <span>Duração (1d4 Horas)</span>${hours}h
          </div>
          <p style="color:#e9d5ff;"><strong>????</strong> passa a controlar o corpo de <strong>${actor.name}</strong> por <strong>${hours} hora(s)</strong> ou até que ele fique inconsciente!</p>
        `
      };
    }

    ledger.currentTotal = total;
    ledger.currentNat = nat;
    ledger.currentSuccess = isSuccess;

    const existingCard = ledger.outcomeCardMsgId ? game.messages?.get(ledger.outcomeCardMsgId) : null;
    if (existingCard) {
      await PM.updateCoriaChatCard(existingCard, cardPayload);
    } else {
      const created = await PM.sendCoriaChatCard(actor, cardPayload);
      if (created?.id) ledger.outcomeCardMsgId = created.id;
    }

    if (rollMessage) {
      await this._safeUpdateMessage(rollMessage, { [`flags.${MODULE_ID}.rollLedger`]: ledger });
    }
  }

  /* -------------------------------------------- */
  /*  5. Flinn: Intuitive Arcanum Arcana Check    */
  /* -------------------------------------------- */

  static async registerAndEvaluateIntuitiveArcanum({
    rollMessage,
    roll,
    actor,
    currentDC,
    slotLvl,
    slotKey,
    prevSlotVal,
    targetSpell,
    targetActivity,
    reactionContext = null
  }) {
    const stats = this.extractD20Stats(roll || rollMessage);
    const ledger = {
      kind: "flinn-intuitive-arcanum",
      actorId: actor.id,
      actorUuid: actor.uuid,
      dc: Number(currentDC || 10),
      beforeState: {
        dc: Number(currentDC || 10),
        slotLvl: Number(slotLvl || 1),
        slotKey: slotKey || `spell${slotLvl || 1}`,
        prevSlotVal: Number(prevSlotVal || 1),
        spellItemId: targetSpell?.id || "",
        spellName: targetSpell?.name || `Magia de ${slotLvl || 1}º Círculo`,
        activityId: targetActivity?.id || ""
      },
      reactionContext: reactionContext || null,
      reactionExecuted: false,
      origNat: stats.nat,
      origTotal: stats.total,
      currentNat: stats.nat,
      currentTotal: stats.total,
      spellCastExecuted: false,
      surgeInfo: null,
      outcomeCardMsgId: ""
    };

    await this.evaluateIntuitiveArcanumLedger(rollMessage, ledger, {
      newTotal: stats.total,
      newNat: stats.nat,
      sourceLabel: ""
    });
    return Boolean(ledger.currentSuccess);
  }

  static async evaluateIntuitiveArcanumLedger(rollMessage, ledger, { newTotal, newNat, sourceLabel = "" } = {}) {
    const FM = globalThis.FlinnManager;
    const PM = globalThis.ArcanePlagueManager;
    if (!FM || !PM) return;
    const actor = ledger.actorId ? game.actors?.get(ledger.actorId) : null;
    if (!actor) return;

    const total = Number.isFinite(Number(newTotal)) ? Number(newTotal) : Number(ledger.currentTotal ?? 10);
    const nat = Number.isFinite(Number(newNat)) ? Number(newNat) : Number(ledger.currentNat ?? 10);
    const baseDc = Number(ledger.beforeState?.dc ?? ledger.dc ?? 10);
    const { slotLvl = 1, slotKey = "spell1", prevSlotVal = 1, spellItemId = "", spellName = "Magia", activityId = "" } =
      ledger.beforeState || {};

    const isSuccess = total >= baseDc;
    ledger.currentTotal = total;
    ledger.currentNat = nat;
    ledger.currentSuccess = isSuccess;

    const targetSpell = spellItemId ? actor.items?.get(spellItemId) : null;
    const targetActivity =
      (activityId && targetSpell?.system?.activities?.get?.(activityId)) ||
      (targetSpell?.system?.activities ? Array.from(targetSpell.system.activities.values())[0] : null);

    const modTag = sourceLabel
      ? `<p style="color:#38bdf8;font-size:0.84rem;margin-bottom:6px;"><i class="fas fa-bolt"></i> <strong>Resultado Modificado por ${foundry.utils.escapeHTML(sourceLabel)}:</strong> Total <strong>${total}</strong> (d20 = ${nat}) vs CD <strong>${baseDc}</strong></p>`
      : "";

    let cardPayload = null;
    let shouldExecuteSpellNow = false;
    let shouldExecuteReactionNow = false;

    if (isSuccess) {
      const newDC = baseDc + 2;
      await FM.setIntuitiveArcanumDC(actor, newDC);

      cardPayload = {
        theme: "success",
        icon: "fa-magic",
        title: sourceLabel
          ? `Sucesso Arcano! (Intuitive Arcanum — ${sourceLabel})`
          : "Sucesso Arcano! (Intuitive Arcanum)",
        bodyHtml: `
          ${modTag}
          <p><strong>${actor.name}</strong> reuniu os fios da Trama no último instante (Arcanismo <strong>${total}</strong> vs CD <strong>${baseDc}</strong>)!</p>
          <p>Conjurou <strong>${targetSpell ? targetSpell.name : spellName}</strong> utilizando um espaço de <strong>${slotLvl}º Círculo</strong>.</p>
          <hr style="border-color: rgba(255,255,255,0.1); margin: 10px 0;">
          <p>A dificuldade do <em>Intuitive Arcanum</em> subiu para <strong>CD ${newDC}</strong>.</p>
        `
      };

      if (!ledger.spellCastExecuted) {
        ledger.spellCastExecuted = true;
        shouldExecuteSpellNow = true;
      }
      if (ledger.reactionContext && !ledger.reactionExecuted) {
        ledger.reactionExecuted = true;
        shouldExecuteReactionNow = true;
      }
    } else {
      await actor.update({
        [`system.spells.${slotKey}.value`]: Math.max(0, prevSlotVal - 1),
        [`flags.${MODULE_ID}.intuitiveArcanumDC`]: 10
      });
      if (actor.sheet?.rendered) actor.sheet.render(false);

      if (!ledger.surgeInfo) {
        ledger.surgeInfo = await FM.rollWildMagicSurge(actor);
      }
      const surgeInfo = ledger.surgeInfo;

      cardPayload = {
        theme: "failure",
        icon: "fa-bomb",
        title: sourceLabel
          ? `Falha Catastrófica! (Surto de Magia Selvagem — ${sourceLabel})`
          : "Falha Catastrófica! (Surto de Magia Selvagem)",
        bodyHtml: `
          ${modTag}
          <p style="font-style: italic; color: #ffcccc;">"A magia escapa por entre seus dedos e explode em caos!"</p>
          <p>Arcanismo <strong>${total}</strong> vs CD <strong>${baseDc}</strong> — <strong>${actor.name}</strong> falha ao conjurar <strong>${targetSpell ? targetSpell.name : spellName}</strong> e perde o espaço de <strong>${slotLvl}º Círculo</strong>!</p>
          <div class="coria-plague-val" style="margin: 10px auto; width: fit-content; border-color: #ff3333;">
            <span>Wild Magic Surge (1d100)</span>${surgeInfo.rollTotal}
          </div>
          <p style="color: #fecaca; font-size: 0.9rem; background: rgba(60, 0, 0, 0.45); border: 1px solid rgba(255, 80, 80, 0.4); border-radius: 6px; padding: 8px;">
            <strong>Efeito (Centrado em ${actor.name}):</strong> ${surgeInfo.text}
          </p>
          <hr style="border-color: rgba(255,100,100,0.2); margin: 10px 0;">
          <p style="font-size: 0.85em; color: #ccc;">A dificuldade do <em>Intuitive Arcanum</em> resetou para <strong>CD 10</strong>.</p>
        `
      };
    }

    const existingCard = ledger.outcomeCardMsgId ? game.messages?.get(ledger.outcomeCardMsgId) : null;
    if (existingCard) {
      await PM.updateCoriaChatCard(existingCard, cardPayload);
    } else {
      const created = await PM.sendCoriaChatCard(actor, cardPayload);
      if (created?.id) ledger.outcomeCardMsgId = created.id;
    }

    if (rollMessage) {
      await this._safeUpdateMessage(rollMessage, { [`flags.${MODULE_ID}.rollLedger`]: ledger });
    }

    if (shouldExecuteSpellNow) {
      // Restore pre-check slot value first so exactly 1 slot is consumed (even if converting Failure -> Success!)
      await actor.update({ [`system.spells.${slotKey}.value`]: prevSlotVal });
      FM._approvingIntuitiveArcanumCast = true;
      try {
        if (targetActivity && typeof targetActivity.use === "function") {
          await targetActivity.use(
            {
              intuitiveArcanumApproved: true,
              spell: { slot: slotKey },
              consume: { spellSlot: true }
            },
            { configure: false }
          );
        } else if (targetSpell && typeof targetSpell.use === "function") {
          await targetSpell.use(
            {
              intuitiveArcanumApproved: true,
              spell: { slot: slotKey },
              consume: { spellSlot: true }
            },
            { configure: false }
          );
        }
      } catch (err) {
        console.warn("[Intuitive Arcanum] Error executing spell activity:", err);
      } finally {
        FM._approvingIntuitiveArcanumCast = false;
      }

      // Ensure the selected spell slot was actually decremented by 1
      const afterSlotVal = Number(actor.system?.spells?.[slotKey]?.value ?? prevSlotVal);
      if (afterSlotVal >= prevSlotVal) {
        await actor.update({
          [`system.spells.${slotKey}.value`]: Math.max(0, prevSlotVal - 1)
        });
      }
      if (actor.sheet?.rendered) actor.sheet.render(false);
    }

    if (shouldExecuteReactionNow && typeof FM.executeDeferredIntuitiveReaction === "function") {
      await FM.executeDeferredIntuitiveReaction(actor, ledger.reactionContext, slotLvl);
    }
  }

  /* -------------------------------------------- */
  /*  6. Standard / Feature Saving Throws         */
  /* -------------------------------------------- */

  static async registerAndEvaluateStandardSave({
    rollMessage,
    actor,
    actorUuid,
    saveType,
    dc,
    sourceActorId,
    img,
    hadStatusBeforeRoll = false
  }) {
    const stats = this.extractD20Stats(rollMessage);
    const ledger = {
      kind: "standard-save",
      saveType, // "ancestral-ward" | "ancestral-marking" | "ancestral-marking-repeat" | "enchanter-echo"
      actorId: actor.id,
      actorUuid: actorUuid || actor.uuid,
      dc: Number(dc || 14),
      sourceActorId: sourceActorId || "",
      img: img || "",
      hadStatusBeforeRoll: Boolean(hadStatusBeforeRoll),
      origNat: stats.nat,
      origTotal: stats.total,
      currentNat: stats.nat,
      currentTotal: stats.total
    };

    await this.evaluateStandardSaveLedger(rollMessage, ledger, {
      newTotal: stats.total,
      newNat: stats.nat,
      sourceLabel: ""
    });
  }

  static async evaluateStandardSaveLedger(
    rollMessage,
    ledger,
    { newTotal, newNat, forceSuccess = false, sourceLabel = "" } = {}
  ) {
    const AM = globalThis.AltarionAutomationManager;
    if (!AM) return;
    const actor = await AM.resolveActorFromUuidOrId(ledger.actorUuid, ledger.actorId);
    if (!actor || !actor.isOwner) return;

    const total = Number.isFinite(Number(newTotal)) ? Number(newTotal) : Number(ledger.currentTotal ?? 10);
    const nat = Number.isFinite(Number(newNat)) ? Number(newNat) : Number(ledger.currentNat ?? 10);
    const dc = Number(ledger.dc || 14);
    const isSuccess = Boolean(forceSuccess) || total >= dc;

    ledger.currentTotal = total;
    ledger.currentNat = nat;
    ledger.currentSuccess = isSuccess;

    const tag = sourceLabel ? ` [${sourceLabel}]` : "";

    if (ledger.saveType === "ancestral-ward") {
      if (!isSuccess) {
        await AM.applyOrUpdateStatusEffect(actor, {
          statusId: "ancestral-ward-marked",
          name: "Ancestral Ward: Disadvantage vs Others",
          img: ledger.img || "modules/altarion-aitusa/dr_icons/ancestral-ward.jpg",
          description: `<p>Failed Wisdom Save against <strong>Ancestral Ward</strong>: This creature has <strong>disadvantage</strong> on all attack rolls made against any creature other than Altarion or Aitusa until the end of Altarion's next turn.</p>`,
          durationRounds: 1,
          durationTurns: 1,
          expiresAtEndOfTurnOf: ledger.sourceActorId
        });
        ui.notifications.info(
          `[Ancestral Ward${tag}] ${actor.name} failed the Wisdom Save (${total} vs DC ${dc}) — Disadvantage vs Others applied!`
        );
      } else if (!ledger.hadStatusBeforeRoll) {
        await AM.removeStatusEffect(actor, "ancestral-ward-marked");
        if (sourceLabel) {
          ui.notifications.info(
            `[Ancestral Ward${tag}] ${actor.name} now succeeded on the Wisdom Save (${total} vs DC ${dc}) — Disadvantage vs Others removed!`
          );
        }
      }
    } else if (ledger.saveType === "ancestral-marking" || ledger.saveType === "ancestral-marking-repeat") {
      if (!isSuccess) {
        await AM.applyOrUpdateStatusEffect(actor, {
          statusId: "ancestral-marking",
          name: "Ancestral Marking: Disadvantage vs Others",
          img: ledger.img || "modules/altarion-aitusa/dr_icons/ancestral-marking.jpg",
          description: `<p>Failed Wisdom Save against <strong>Ancestral Marking</strong>: For 1 minute, this creature has <strong>disadvantage</strong> on all attack rolls made against any creature other than Altarion or Aitusa. Repeats the Wisdom Save at the end of each of its turns, ending the effect on a success.</p>`,
          durationSeconds: 60,
          durationRounds: 10
        });
        ui.notifications.info(
          `[Ancestral Marking${tag}] ${actor.name} failed the Wisdom Save (${total} vs DC ${dc}) — Marked for 1 minute!`
        );
      } else {
        await AM.removeStatusEffect(actor, "ancestral-marking");
        ui.notifications.info(
          `[Ancestral Marking${tag}] ${actor.name} succeeded on the Wisdom Save (${total} vs DC ${dc}) and is no longer marked!`
        );
      }
    } else if (ledger.saveType === "enchanter-echo") {
      if (!isSuccess) {
        await AM.applyOrUpdateStatusEffect(actor, {
          statusId: "charmed",
          name: "Charmed (Beguiling Step)",
          img: ledger.img || "modules/altarion-aitusa/dr_icons/ancestral-marking.jpg",
          description: `<p>Failed Wisdom Save against <strong>Enchanter's Echo (Beguiling Step)</strong>: Charmed by Altarion until the start of Altarion's next turn.</p>`,
          durationRounds: 1,
          expiresAtStartOfTurnOf: ledger.sourceActorId
        });
        ui.notifications.info(
          `[Enchanter's Echo${tag}] ${actor.name} failed the Wisdom Save (${total} vs DC ${dc}) and is Charmed!`
        );
      } else if (!ledger.hadStatusBeforeRoll) {
        await AM.removeStatusEffect(actor, "charmed");
        if (sourceLabel) {
          ui.notifications.info(
            `[Enchanter's Echo${tag}] ${actor.name} now succeeded on the Wisdom Save (${total} vs DC ${dc}) — Charmed removed!`
          );
        }
      }
    }

    if (rollMessage) {
      await this._safeUpdateMessage(rollMessage, { [`flags.${MODULE_ID}.rollLedger`]: ledger });
    }
  }

  /* -------------------------------------------- */
  /*  7. Concentration & Death Saving Throws      */
  /* -------------------------------------------- */

  static async registerConcentrationSaveLedger(rollMessage, actor, dc, snapshotOverride = null) {
    if (!rollMessage || !actor) return;
    const stats = this.extractD20Stats(rollMessage);
    const snapKey = actor.uuid || actor.id;
    let snap =
      snapshotOverride && Array.isArray(snapshotOverride.concEffects) && snapshotOverride.concEffects.length > 0
        ? snapshotOverride
        : this._concSnapshotsByActor.get(snapKey);
    if (!snap || Date.now() - (snap.timestamp || 0) > 30000) {
      this._snapshotActorConcentration(actor);
      snap = this._concSnapshotsByActor.get(snapKey);
    }

    const ledger = {
      kind: "concentration-save",
      actorId: actor.id,
      actorUuid: actor.uuid,
      dc: Number(dc || 10),
      origNat: stats.nat,
      origTotal: stats.total,
      currentNat: stats.nat,
      currentTotal: stats.total,
      currentSuccess: stats.total >= Number(dc || 10),
      concSnapshot: snap || null,
      brokenCardMsgId: rollMessage.flags?.[MODULE_ID]?.rollLedger?.brokenCardMsgId || ""
    };

    if (rollMessage) {
      await this._safeUpdateMessage(rollMessage, { [`flags.${MODULE_ID}.rollLedger`]: ledger });
    }
  }

  static async evaluateConcentrationSaveLedger(
    rollMessage,
    ledger,
    { newTotal, newNat, forceSuccess = false, sourceLabel = "" } = {}
  ) {
    const AM = globalThis.AltarionAutomationManager;
    if (!AM) return;
    const actor = await AM.resolveActorFromUuidOrId(ledger.actorUuid, ledger.actorId);
    if (!actor || !actor.isOwner) return;

    const total = Number.isFinite(Number(newTotal)) ? Number(newTotal) : Number(ledger.currentTotal ?? 10);
    const nat = Number.isFinite(Number(newNat)) ? Number(newNat) : Number(ledger.currentNat ?? 10);
    const dc = Number(ledger.dc || 10);
    const wasSuccess = Boolean(ledger.currentSuccess);
    const nowSuccess = Boolean(forceSuccess) || total >= dc;

    ledger.currentTotal = total;
    ledger.currentNat = nat;
    ledger.currentSuccess = nowSuccess;

    // Persist updated `currentSuccess` first so break/restore helpers see the authoritative outcome
    if (rollMessage) {
      await this._safeUpdateMessage(rollMessage, { [`flags.${MODULE_ID}.rollLedger`]: ledger });
    }

    if (wasSuccess && !nowSuccess) {
      // Concentration save turned from Success -> Failure: break concentration with full snapshot & Undo card!
      const createdCard = await AM.requestBreakConcentrationFromFailedCheck({
        actor,
        dc,
        rollTotal: total,
        rollNat: nat,
        rollMessageId: rollMessage?.id || "",
        sourceLabel: sourceLabel || "Intervenção",
        clientSnapshot: ledger.concSnapshot || null
      });
      if (createdCard?.id) {
        ledger.brokenCardMsgId = createdCard.id;
        if (rollMessage) {
          await this._safeUpdateMessage(rollMessage, { [`flags.${MODULE_ID}.rollLedger.brokenCardMsgId`]: createdCard.id });
        }
      }
      ui.notifications.warn(
        `[Concentration — ${sourceLabel}] ${actor.name} failed the Concentration save (${total} vs DC ${dc}) and lost concentration!`
      );
    } else if (!wasSuccess && nowSuccess && ledger.concSnapshot) {
      // Concentration save turned from Failure -> Success: restore full concentration snapshot & update any Undo card!
      const brokenMsg = ledger.brokenCardMsgId ? game.messages?.get(ledger.brokenCardMsgId) : null;
      const brokenCard = brokenMsg?.flags?.[MODULE_ID]?.concentrationBrokenCard;
      if (brokenMsg && brokenCard && !brokenCard.restored) {
        if (!game.user?.isGM && game.users?.activeGM && game.socket) {
          game.socket.emit(`module.${MODULE_ID}`, {
            type: "coriaRestoreConcentration",
            params: {
              messageId: brokenMsg.id,
              requestedBy: sourceLabel || game.user?.name || "Reação",
              requestedByUserId: game.user?.id || ""
            }
          });
        } else {
          await AM.restoreConcentrationFromCardMessage(brokenMsg, {
            requestedBy: sourceLabel || game.user?.name || "Reação",
            requestedByUserId: game.user?.id || "",
            skipIfAlreadyRestored: true
          });
        }
      } else {
        await AM.restoreConcentrationSnapshot(ledger.concSnapshot, { fallbackActor: actor });
      }
      ui.notifications.info(
        `[Concentration — ${sourceLabel}] ${actor.name} succeeded on the Concentration save (${total} vs DC ${dc}) — Concentration restored!`
      );
    }
  }

  static async registerDeathSaveLedger(rollMessage, actor) {
    if (!rollMessage || !actor) return;
    const stats = this.extractD20Stats(rollMessage);
    const delta = this._computeDeathSaveDelta(stats.nat, stats.total);

    const ledger = {
      kind: "death-save",
      actorId: actor.id,
      actorUuid: actor.uuid,
      dc: 10,
      origNat: stats.nat,
      origTotal: stats.total,
      currentNat: stats.nat,
      currentTotal: stats.total,
      appliedDelta: delta
    };

    if (rollMessage) {
      await this._safeUpdateMessage(rollMessage, { [`flags.${MODULE_ID}.rollLedger`]: ledger });
    }
  }

  static _computeDeathSaveDelta(nat, total) {
    if (nat === 20) return { successes: 0, failures: 0, heal1Hp: true };
    if (nat === 1) return { successes: 0, failures: 2, heal1Hp: false };
    if (total >= 10) return { successes: 1, failures: 0, heal1Hp: false };
    return { successes: 0, failures: 1, heal1Hp: false };
  }

  static async evaluateDeathSaveLedger(rollMessage, ledger, { newTotal, newNat, sourceLabel = "" } = {}) {
    const AM = globalThis.AltarionAutomationManager;
    if (!AM) return;
    const actor = await AM.resolveActorFromUuidOrId(ledger.actorUuid, ledger.actorId);
    if (!actor || !actor.isOwner) return;

    const total = Number.isFinite(Number(newTotal)) ? Number(newTotal) : Number(ledger.currentTotal ?? 10);
    const nat = Number.isFinite(Number(newNat)) ? Number(newNat) : Number(ledger.currentNat ?? 10);

    const prevDelta = ledger.appliedDelta || this._computeDeathSaveDelta(ledger.currentNat, ledger.currentTotal);
    const nextDelta = this._computeDeathSaveDelta(nat, total);

    const curSucc = Number(actor.system?.attributes?.death?.success ?? 0);
    const curFail = Number(actor.system?.attributes?.death?.failure ?? 0);
    const curHp = Number(actor.system?.attributes?.hp?.value ?? 0);

    const nextSucc = Math.clamp(curSucc - Number(prevDelta.successes || 0) + Number(nextDelta.successes || 0), 0, 3);
    const nextFail = Math.clamp(curFail - Number(prevDelta.failures || 0) + Number(nextDelta.failures || 0), 0, 3);
    let nextHp = curHp;
    if (prevDelta.heal1Hp && !nextDelta.heal1Hp && curHp === 1) {
      nextHp = 0;
    } else if (!prevDelta.heal1Hp && nextDelta.heal1Hp && curHp === 0) {
      nextHp = 1;
    }

    await actor.update(
      {
        "system.attributes.death.success": nextSucc,
        "system.attributes.death.failure": nextFail,
        "system.attributes.hp.value": nextHp
      },
      { altarionBypassWard: true }
    );

    ledger.currentNat = nat;
    ledger.currentTotal = total;
    ledger.appliedDelta = nextDelta;

    ui.notifications.info(
      `[Death Save — ${sourceLabel}] Updated ${actor.name}'s Death Saves (Successes: ${nextSucc}/3, Failures: ${nextFail}/3${
        nextDelta.heal1Hp ? ", Regained 1 HP!" : ""
      }).`
    );

    if (rollMessage) {
      await this._safeUpdateMessage(rollMessage, { [`flags.${MODULE_ID}.rollLedger`]: ledger });
    }
  }

  /* -------------------------------------------- */
  /*  8. Attack Rolls (Shield, Silvery Barbs, etc)*/
  /* -------------------------------------------- */

  static async evaluateAttackRollLedger(
    rollMessage,
    ledger,
    { newTotal, newNat, shieldAcBonus, shieldDefenderId, sourceLabel = "Reaction" } = {}
  ) {
    const AM = globalThis.AltarionAutomationManager;
    if (!AM || !Array.isArray(ledger.defenders)) return;

    const total = Number.isFinite(Number(newTotal)) ? Number(newTotal) : Number(ledger.currentTotal ?? 10);
    const nat = Number.isFinite(Number(newNat)) ? Number(newNat) : Number(ledger.currentNat ?? 10);
    const isCrit = nat === 20;
    const isFumble = nat === 1;

    ledger.currentTotal = total;
    ledger.currentNat = nat;

    for (const defEntry of ledger.defenders) {
      const defender = await AM.resolveActorFromUuidOrId(defEntry.defenderUuid, defEntry.defenderActorId);
      if (!defender) continue;

      if (
        Number.isFinite(Number(shieldAcBonus)) &&
        Number(shieldAcBonus) > 0 &&
        (!shieldDefenderId || defEntry.defenderActorId === shieldDefenderId)
      ) {
        defEntry.currentAc = Number(defEntry.baseAc || 10) + Number(shieldAcBonus);
      } else {
        // Also sync currentAc if Shield status effect is currently active on defender
        const liveAc = Number(defender.system?.attributes?.ac?.value ?? defEntry.currentAc ?? defEntry.baseAc ?? 10);
        if (liveAc > Number(defEntry.currentAc || 0)) {
          defEntry.currentAc = liveAc;
        }
      }

      const targetAc = Number(defEntry.currentAc ?? defEntry.baseAc ?? 10);
      const wasHit = Boolean(defEntry.wasHit);
      const nowHit = isCrit || (!isFumble && total >= targetAc);

      // --- Transition A: HIT -> MISS (Undo On-Hit Automations!) ---
      if (wasHit && !nowHit) {
        // A1. Undo Ancestral Shielding if it triggered on this attack
        const sh = defEntry.ancestralShielding;
        if (sh?.triggered && defender.isOwner) {
          const prevTemp = Math.max(0, Number(sh.prevTempHp || 0));
          const acBonus = Math.max(1, Number(sh.acBonus || 2));
          const intMod = Number(sh.intMod || 3);
          const riderLevel = Number(sh.riderLevel || 4);
          const altarion = (sh.casterActorId && game.actors?.get(sh.casterActorId)) || AM.getAltarionActor();

          await defender.update({ "system.attributes.hp.temp": prevTemp }, { altarionBypassWard: true });
          await AM.applyOrUpdateStatusEffect(defender, {
            statusId: "ancestral-shielding",
            name: `Ancestral Shielding (+${acBonus} AC)`,
            img: "modules/altarion-aitusa/dr_icons/ancestral-shielding.jpg",
            description: `<p>Granted by <strong>Ancestral Shielding</strong>: You gain a <strong>+${acBonus} bonus to AC</strong> until the end of ${altarion?.name || "Altarion"}'s next turn. If an attack hits you before then, you gain temporary hit points equal to <strong>${riderLevel >= 18 ? "6d6" : riderLevel >= 14 ? "5d6" : riderLevel >= 10 ? "4d6" : riderLevel >= 6 ? "3d6" : "2d6"} + ${acBonus}</strong>, and this bonus to AC ends.</p>`,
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
            expiresAtEndOfTurnOf: altarion?.id || defender.id,
            extraFlags: {
              isAncestralShieldingEffect: true,
              casterActorId: altarion?.id || defender.id,
              acBonus,
              intMod,
              riderLevel
            }
          });
          sh.triggered = false;

          const shCard = sh.cardMsgId ? game.messages?.get(sh.cardMsgId) : null;
          if (shCard?.update) {
            await shCard.update({
              content: `
                <div class="altarion-aitusa-ward-chat-tag altarion-arcane-armor-chat-card">
                  <div class="altarion-ward-header">
                    <i class="fas fa-undo"></i>
                    <span>Ancestral Shielding — Reverted (${foundry.utils.escapeHTML(sourceLabel)})</span>
                  </div>
                  <div class="altarion-ward-body">
                    <strong>${foundry.utils.escapeHTML(ledger.attackerName || "Attacker")}</strong>'s attack became a <strong class="coria-hl-failure">MISS</strong> (Attack ${total}) after <strong>${foundry.utils.escapeHTML(sourceLabel)}</strong>!<br>
                    &bull; <strong>Temporary HP Reverted</strong> (${prevTemp} Temp HP) and <strong>Ancestral Shielding (+${acBonus} AC)</strong> restored on <strong>${foundry.utils.escapeHTML(defender.name)}</strong>.
                  </div>
                </div>
              `
            });
          }
        }

        // A2. Undo Arcane Armor / Shadow Armor / Armor of Agathys melee retaliation if it triggered on this attack
        const ret = defEntry.retaliation;
        if (ret?.triggered) {
          if (ret.autoApplied) {
            await AM.undoRetaliationDamageOnTarget({
              attackerUuid: ledger.attackerUuid,
              attackerActorId: ledger.attackerActorId,
              damage: Number(ret.damage || 5),
              armorLabel: `${ret.armorLabel || "Arcane Armor"} (${sourceLabel} → Miss)`
            });
            ret.autoApplied = false;
          }
          ret.triggered = false;

          const retCard = ret.cardMsgId ? game.messages?.get(ret.cardMsgId) : null;
          if (retCard?.update) {
            await retCard.update({
              content: `
                <div class="altarion-aitusa-ward-chat-tag altarion-arcane-armor-chat-card">
                  <div class="altarion-ward-header">
                    <i class="fas fa-undo"></i>
                    <span>${foundry.utils.escapeHTML(ret.armorLabel || "Arcane Armor")} — Retaliation Reverted (${foundry.utils.escapeHTML(sourceLabel)})</span>
                  </div>
                  <div class="altarion-ward-body">
                    <strong>${foundry.utils.escapeHTML(ledger.attackerName || "Attacker")}</strong>'s melee attack against <strong>${foundry.utils.escapeHTML(defender.name)}</strong> became a <strong class="coria-hl-failure">MISS</strong> (Attack ${total}) after <strong>${foundry.utils.escapeHTML(sourceLabel)}</strong>!<br>
                    &bull; The retaliation damage (<strong>${ret.damage} ${ret.damageTypeLabel || "Force"}</strong>) was automatically undone (<strong class="coria-hl-success">+${ret.damage} HP restored</strong>).
                  </div>
                </div>
              `
            });
          }
        }
      }

      // --- Transition B: MISS -> HIT (Trigger On-Hit Automations!) ---
      if (!wasHit && nowHit && AM.isAuthoritativeClientFor(defender)) {
        // B1. Trigger Ancestral Shielding if active on defender
        if (!defEntry.ancestralShielding?.triggered && AM.hasStatus(defender, "ancestral-shielding")) {
          const shResult = await AM.triggerAncestralShieldingOnHit({
            defender,
            attackerName: ledger.attackerName || "Attacker",
            total,
            defenderAc: targetAc,
            isCrit
          });
          if (shResult) {
            defEntry.ancestralShielding = shResult;
          }
        }

        // B2. Trigger Arcane Armor / Shadow Armor / Armor of Agathys melee retaliation if melee and active
        if (ledger.isMelee && !defEntry.retaliation?.triggered) {
          const armEff = AM.getRetaliatoryArmorEffect(defender);
          const curTemp = Number(defender.system?.attributes?.hp?.temp ?? 0);
          if (armEff && curTemp > 0) {
            const attackerActor = await AM.resolveActorFromUuidOrId(ledger.attackerUuid, ledger.attackerActorId);
            const retResult = await AM.triggerRetaliatoryArmorOnMeleeHit({
              defender,
              armEff,
              curTemp,
              attackerActor,
              attackerUuid: ledger.attackerUuid,
              attackerName: ledger.attackerName || "Attacker",
              total,
              defenderAc: targetAc,
              isCrit
            });
            if (retResult) {
              defEntry.retaliation = retResult;
            }
          }
        }
      }

      defEntry.wasHit = nowHit;
    }

    // Also re-evaluate Spiritual Weapon / Tentacle of the Deeps summon attack outcome if this attack was a summon attack
    if (
      rollMessage?.flags?.[MODULE_ID]?.summonAttackContext &&
      typeof AM.evaluateSummonAttackOutcome === "function"
    ) {
      const updatedAc = Number(ledger.defenders?.[0]?.currentAc ?? ledger.defenders?.[0]?.baseAc ?? NaN);
      await AM.evaluateSummonAttackOutcome({
        attackMessage: rollMessage,
        total,
        nat,
        targetAc: Number.isFinite(updatedAc) ? updatedAc : null,
        sourceLabel
      });
    }

    if (rollMessage) {
      await this._safeUpdateMessage(rollMessage, { [`flags.${MODULE_ID}.rollLedger`]: ledger });
    }
  }
}
