/**
 * CoriaSmartDamageDialog — Unified Single-Button Damage Roll Dialog with:
 *  1. Automatic Critical Hit detection from the preceding Attack Roll (including standard Nat 20,
 *     expanded crit thresholds, and Hexblade's Curse 19-20 against cursed targets!).
 *  2. Live Critical Damage formula & dice preview inside Foundry's native DamageRollConfigurationDialog.
 *  3. Click-to-edit inline base damage formula (clicking e.g. "2d6 + 3" edits the base formula directly).
 *  4. Single unified "Rolar Dano" / "Rolar Dano Crítico" submit button (replacing the redundant 2-button footer),
 *     plus a compact clickable status pill (Acerto Normal / Crítico Automático) as a quick manual override.
 *  5. Interactive Warlock `Hex (+1d6 Necrotic)` toggle box for any caster targeting their Hexed creature.
 *  6. 100% preservation of all existing automations (Dispersão Contagiosa, Arcane Blade, Dark Blade,
 *     Sneak Attack, Shadow Blade, Hexblade's Curse, etc.) without touching any dnd5e system files.
 */

const MODULE_ID = "altarion-aitusa";
const ATTACK_CONTEXT_TTL_MS = 120000; // 2 minutes

export class CoriaSmartDamageDialog {
  static _initialized = false;
  static _lastAttackByActor = new Map();
  static _lastAttackByItemKey = new Map();

  static init() {
    if (this._initialized) return;
    this._initialized = true;
    globalThis.CoriaSmartDamageDialog = this;

    // 1. Track every attack roll (natural d20, expanded crit threshold, Hexblade's Curse 19-20, targets)
    Hooks.on("dnd5e.rollAttackV2", (rolls, data) => {
      try {
        this._recordAttackRoll(rolls, data);
      } catch (err) {
        console.warn("[Altarion & Aitusa] CoriaSmartDamageDialog rollAttackV2 warning:", err);
      }
    });

    // 2. Pre-configure damage roll with auto-detected critical status (works for both dialog & fast-forward!)
    Hooks.on("dnd5e.preRollDamageV2", (config, dialog, message) => {
      try {
        this._prepareDamageRollConfig(config, dialog, message);
      } catch (err) {
        console.warn("[Altarion & Aitusa] CoriaSmartDamageDialog preRollDamageV2 warning:", err);
      }
    });

    // 3. Transform DamageRollConfigurationDialog on render (and partial formulas rebuild!)
    const onRenderDialog = (app, element) => {
      try {
        this._enhanceDamageDialog(app, element);
      } catch (err) {
        console.warn("[Altarion & Aitusa] CoriaSmartDamageDialog render warning:", err);
      }
    };
    Hooks.on("renderDamageRollConfigurationDialog", onRenderDialog);
    Hooks.on("renderRollConfigurationDialog", onRenderDialog);

    console.log("[Altarion & Aitusa] CoriaSmartDamageDialog initialized (Single Button + Auto-Crit + Editable Formula).");
  }

  static getRecentAttackForActor(actorId, itemId = null) {
    if (!actorId) return null;
    const now = Date.now();
    if (itemId) {
      const byItem = this._lastAttackByItemKey.get(`${actorId}:${itemId}`);
      if (byItem && now - byItem.timestamp <= ATTACK_CONTEXT_TTL_MS) return byItem;
    }
    const byActor = this._lastAttackByActor.get(actorId);
    if (byActor && now - byActor.timestamp <= ATTACK_CONTEXT_TTL_MS) return byActor;
    return null;
  }

  static _extractD20Value(roll) {
    if (!roll) return null;
    const d20 = roll.terms?.find?.(t => Number(t?.faces) === 20);
    if (d20 && Number.isFinite(Number(d20.total))) return Number(d20.total);
    if (Array.isArray(d20?.results)) {
      const active = d20.results.find(r => r?.active && !r?.discarded);
      if (active && Number.isFinite(Number(active.result))) return Number(active.result);
    }
    return null;
  }

  static _resolveCritDetails({ roll, actor, item, activity, targetTokens = [] }) {
    const thresholds = [20];
    const addThreshold = v => {
      const n = Number(v);
      if (Number.isFinite(n) && n >= 2 && n <= 20) thresholds.push(n);
    };
    addThreshold(roll?.options?.criticalSuccess);
    addThreshold(activity?.attack?.critical?.threshold);
    addThreshold(item?.system?.critical?.threshold);
    addThreshold(actor?.flags?.dnd5e?.weaponCriticalThreshold);
    addThreshold(actor?.flags?.dnd5e?.spellCriticalThreshold);

    const hexCursedTargetNames = [];
    for (const tok of targetTokens) {
      const tActor = tok?.actor || tok;
      if (tActor && globalThis.AltarionAutomationManager?.hasHexbladesCurseOnTarget?.(tActor, actor)) {
        hexCursedTargetNames.push(tok?.name || tActor.name);
      }
    }
    if (hexCursedTargetNames.length > 0) {
      thresholds.push(19);
    }

    const critThreshold = Math.min(...thresholds);
    const d20Val = this._extractD20Value(roll);
    const isCritical = Boolean(roll?.isCritical) || (Number.isFinite(d20Val) && d20Val >= critThreshold);

    let critReason = "";
    if (isCritical) {
      if (hexCursedTargetNames.length > 0 && Number.isFinite(d20Val) && d20Val >= 19 && d20Val < 20) {
        critReason = `Hexblade's Curse (19–20 vs ${hexCursedTargetNames.join(", ")})`;
      } else if (critThreshold < 20 && Number.isFinite(d20Val) && d20Val < 20) {
        critReason = `Crítico Expandido (${critThreshold}–20 • d20: ${d20Val})`;
      } else {
        critReason = `Natural ${Number.isFinite(d20Val) ? d20Val : 20}`;
      }
    }

    return {
      isCritical,
      d20Val,
      critThreshold,
      critReason
    };
  }

  static _recordAttackRoll(rolls, data) {
    const roll = Array.isArray(rolls) ? rolls[0] : rolls;
    if (!roll) return;
    const activity = data?.subject;
    const item = activity?.item || null;
    const actor = activity?.actor || item?.actor || null;
    if (!actor?.id) return;

    const targetTokens = Array.from(game.user?.targets || []);
    const targetUuids = targetTokens
      .map(t => t?.document?.uuid || t?.actor?.uuid)
      .filter(Boolean);

    const details = this._resolveCritDetails({
      roll,
      actor,
      item,
      activity,
      targetTokens
    });

    const record = {
      timestamp: Date.now(),
      actorId: actor.id,
      itemId: item?.id || null,
      activityId: activity?.id || null,
      targetUuids,
      ...details
    };

    this._lastAttackByActor.set(actor.id, record);
    if (item?.id) {
      this._lastAttackByItemKey.set(`${actor.id}:${item.id}`, record);
    }
  }

  static _inspectChatCardAttack(config, actor, item, activity) {
    try {
      // 1. Check originating chat message DOM if user clicked Damage directly on an older attack card
      const msgEl = config?.event?.target?.closest?.("[data-message-id]");
      const msgId = msgEl?.dataset?.messageId || null;
      const originMsg = msgId ? game.messages?.get?.(msgId) : null;

      const checkMessageRoll = msg => {
        if (!msg?.rolls?.length) return null;
        const r = msg.rolls[0];
        const isD20 = Boolean(r?.terms?.some?.(t => Number(t?.faces) === 20));
        if (!isD20) return null;
        const msgType = msg.flags?.dnd5e?.roll?.type;
        if (msgType && msgType !== "attack") return null;
        const targetTokens = Array.from(game.user?.targets || []);
        const details = this._resolveCritDetails({
          roll: r,
          actor,
          item,
          activity,
          targetTokens
        });
        return {
          timestamp: msg.timestamp || Date.now(),
          actorId: actor?.id || null,
          itemId: item?.id || null,
          activityId: activity?.id || null,
          targetUuids: targetTokens.map(t => t?.document?.uuid || t?.actor?.uuid).filter(Boolean),
          ...details
        };
      };

      if (originMsg) {
        const direct = checkMessageRoll(originMsg);
        if (direct) return direct;
      }

      // 2. Scan last 12 chat messages for a matching recent attack roll by this actor & item
      const recentMsgs = Array.from(game.messages?.contents || []).slice(-12).reverse();
      const now = Date.now();
      for (const m of recentMsgs) {
        if (now - Number(m.timestamp || 0) > ATTACK_CONTEXT_TTL_MS) continue;
        if (actor?.id && m.speaker?.actor && m.speaker.actor !== actor.id) continue;
        const mItemId = m.flags?.dnd5e?.item?.id || m.flags?.dnd5e?.use?.itemId || null;
        if (item?.id && mItemId && mItemId !== item.id) continue;
        if (m.flags?.dnd5e?.roll?.type === "attack") {
          const found = checkMessageRoll(m);
          if (found) return found;
        }
      }
    } catch (_e) {}
    return null;
  }

  static _isDamageOnlyDialog(config, app = null) {
    if (app) {
      const isDmg =
        app.constructor?.name === "DamageRollConfigurationDialog" ||
        app.rollType === CONFIG.Dice?.DamageRoll;
      if (!isDmg) return false;
    }
    const rolls = config?.rolls;
    if (!Array.isArray(rolls) || rolls.length === 0) return false;
    const healingTypes = new Set(Object.keys(CONFIG.DND5E?.healingTypes || { healing: true, temphp: true }));
    const allHealing = rolls.every(r => {
      const t = r?.options?.type || r?.options?.types?.[0];
      return t && healingTypes.has(t);
    });
    return !allHealing;
  }

  static _prepareDamageRollConfig(config, dialog, message) {
    if (!this._isDamageOnlyDialog(config, null)) return;

    const activity = config?.subject;
    const item = activity?.item || null;
    const actor = activity?.actor || item?.actor || null;
    const allowCritical = config?.critical?.allow !== false;

    const recent =
      this._inspectChatCardAttack(config, actor, item, activity) ||
      (actor?.id ? this.getRecentAttackForActor(actor.id, item?.id || null) : null);

    const alreadyCrit = Boolean(config?.isCritical) || dialog?.options?.defaultButton === "critical";
    let isCritical = allowCritical && (alreadyCrit || Boolean(recent?.isCritical));
    let critReason = recent?.critReason || (alreadyCrit ? "Acerto Crítico" : "");

    // Re-check live targets for Hexblade's Curse if the user targeted after rolling a 19!
    if (allowCritical && !isCritical && recent && Number.isFinite(recent.d20Val) && recent.d20Val === 19 && actor) {
      const cursedTarget = Array.from(game.user?.targets || []).find(
        t => t?.actor && globalThis.AltarionAutomationManager?.hasHexbladesCurseOnTarget?.(t.actor, actor)
      );
      if (cursedTarget) {
        isCritical = true;
        critReason = `Hexblade's Curse (19–20 vs ${cursedTarget.name || cursedTarget.actor.name})`;
      }
    }

    config._coriaSmartDamage = {
      isCritical,
      critReason,
      d20Val: recent?.d20Val ?? null,
      critThreshold: recent?.critThreshold ?? 20,
      allowCritical,
      autoDetected: Boolean(recent)
    };

    if (isCritical) {
      config.isCritical = true;
      if (dialog && typeof dialog === "object") {
        dialog.options ??= {};
        dialog.options.defaultButton = "critical";
      }
    }
  }

  static _resolveActorFromApp(app) {
    if (globalThis.ArcanePlagueManager?.resolveDamageRollActor) {
      const a = globalThis.ArcanePlagueManager.resolveDamageRollActor(app);
      if (a) return a;
    }
    const subject = app?.config?.subject;
    return subject?.actor || subject?.item?.actor || null;
  }

  static _buildCriticalPreviewRolls(app) {
    const out = [];
    for (const r of app.rolls || []) {
      try {
        const cloned = r.clone();
        cloned.options = { ...(cloned.options || {}), isCritical: true };
        if (typeof cloned.configureDamage === "function") {
          cloned.configureDamage({ critical: app.config?.critical });
        }
        out.push(cloned);
      } catch (_e) {
        out.push(r);
      }
    }
    return out;
  }

  static _renderDiceListForRolls(app, rootEl, rollsToShow) {
    const diceUl = rootEl.querySelector("ul.dice");
    if (!diceUl || !Array.isArray(rollsToShow)) return;

    const allowed = app.options?.rendering?.dice?.denominations || new Set(["d4", "d6", "d8", "d10", "d12", "d20"]);
    const maxIcons = Number(app.options?.rendering?.dice?.max || 5);
    let dice = [];
    let ok = true;

    const visitTerms = terms => {
      for (const term of terms || []) {
        if (term?.faces && term?.denomination) {
          const num = Number(term.number);
          const faces = Number(term.faces);
          if (!Number.isFinite(num) || !Number.isFinite(faces) || !allowed.has(term.denomination)) {
            ok = false;
            return;
          }
          for (let i = 0; i < num; i++) {
            dice.push({
              icon: `systems/dnd5e/icons/svg/dice/${term.denomination}.svg`,
              label: term.denomination,
              denomination: term.denomination
            });
          }
        } else if (Array.isArray(term?.dice)) {
          visitTerms(term.dice);
        }
      }
    };

    for (const r of rollsToShow) visitTerms(r?.terms);

    if (dice.length > maxIcons) {
      const byDenom = {};
      for (const d of dice) {
        byDenom[d.denomination] ??= { icon: d.icon, count: 0 };
        byDenom[d.denomination].count++;
      }
      dice = Object.entries(byDenom).map(([denom, info]) => ({
        icon: info.icon,
        label: `${info.count}${denom}`
      }));
      if (dice.length > maxIcons) ok = false;
    }

    if (!ok || dice.length === 0) return;

    diceUl.innerHTML = dice
      .map(
        d => `
        <li>
          <img src="${d.icon}" alt="${foundry.utils.escapeHTML(d.label)}">
          <span class="label">${foundry.utils.escapeHTML(d.label)}</span>
        </li>`
      )
      .join("");
  }

  static _applySingleSubmitButton(app, rootEl, smart) {
    const nav = rootEl.querySelector("nav.dialog-buttons");
    if (!nav) return;

    const isCrit = Boolean(smart.allowCritical && smart.isCritical);
    const action = isCrit ? "critical" : "normal";
    const label = isCrit ? "Rolar Dano Crítico" : "Rolar Dano";
    const iconHtml = isCrit ? '<i class="fa-solid fa-bomb" inert></i>' : '<i class="fa-solid fa-dice" inert></i>';

    nav.innerHTML = `
      <button type="submit" data-action="${action}" class="coria-single-dmg-btn ${isCrit ? "is-critical" : ""}" autofocus>
        ${iconHtml} ${label}
      </button>
    `;
  }

  static _syncFormulaPreviewAndCritBar(app, rootEl, smart) {
    const rollsWrap = rootEl.querySelector('[data-application-part="formulas"] .rolls') || rootEl.querySelector(".rolls");
    if (!rollsWrap) return;

    const isCrit = Boolean(smart.allowCritical && smart.isCritical);
    const displayRolls = isCrit ? this._buildCriticalPreviewRolls(app) : app.rolls || [];

    // 1. Compact auto-crit status bar right above formulas
    let bar = rollsWrap.querySelector(".coria-smart-crit-bar");
    if (!bar) {
      bar = document.createElement("div");
      bar.className = "coria-smart-crit-bar";
      const formulasUl = rollsWrap.querySelector("ul.formulas");
      if (formulasUl) rollsWrap.insertBefore(bar, formulasUl);
      else rollsWrap.prepend(bar);
    }

    if (smart.allowCritical) {
      bar.classList.toggle("is-critical", isCrit);
      const reasonText = isCrit
        ? smart.critReason || "Crítico"
        : Number.isFinite(smart.d20Val)
          ? `Ataque d20: ${smart.d20Val} (crítico em ${smart.critThreshold}+)`
          : "Sem crítico detectado";

      bar.innerHTML = `
        <div class="coria-crit-bar-info">
          <i class="fa-solid ${isCrit ? "fa-bomb" : "fa-crosshairs"}"></i>
          <strong>${isCrit ? "Crítico Automático" : "Dano Normal"}</strong>
          <span class="coria-crit-bar-reason">${foundry.utils.escapeHTML(reasonText)}</span>
        </div>
        <button type="button" class="coria-crit-override-btn" title="Alternar manualmente entre dano Normal e Crítico">
          ${isCrit ? "Usar Normal" : "Forçar Crítico"}
        </button>
      `;

      const toggleBtn = bar.querySelector(".coria-crit-override-btn");
      toggleBtn?.addEventListener("click", ev => {
        ev.preventDefault();
        ev.stopPropagation();
        smart.isCritical = !smart.isCritical;
        smart.critReason = smart.isCritical ? "Crítico (Manual)" : "";
        app.config.isCritical = smart.isCritical;
        this._syncFormulaPreviewAndCritBar(app, rootEl, smart);
        this._applySingleSubmitButton(app, rootEl, smart);
      });
    } else {
      bar.remove();
    }

    // 2. Update dice icons at top to reflect Critical doubling live
    this._renderDiceListForRolls(app, rootEl, displayRolls);

    // 3. Make every base formula span clickable for inline editing & display critical preview
    const liNodes = Array.from(rollsWrap.querySelectorAll("ul.formulas > li"));
    liNodes.forEach((li, idx) => {
      const baseRoll = app.rolls?.[idx];
      const dispRoll = displayRolls[idx] || baseRoll;
      const rollCfg = app.config?.rolls?.[idx];
      const formulaSpan = li.querySelector(".formula-line .formula");
      if (!formulaSpan || !baseRoll || !rollCfg) return;

      const baseFormulaStr = String(baseRoll.formula || "").trim();
      const dispFormulaStr = String(dispRoll?.formula || baseFormulaStr).trim();

      formulaSpan.classList.add("coria-editable-formula");
      formulaSpan.title = isCrit
        ? `Fórmula Crítica: ${dispFormulaStr} (Base: ${baseFormulaStr}) — Clique para editar a fórmula base`
        : `Fórmula Base: ${baseFormulaStr} — Clique para editar`;

      if (isCrit && dispFormulaStr !== baseFormulaStr) {
        formulaSpan.innerHTML = `
          <span class="coria-formula-text is-crit">${foundry.utils.escapeHTML(dispFormulaStr)}</span>
          <span class="coria-formula-base-hint">(base: ${foundry.utils.escapeHTML(baseFormulaStr)})</span>
          <i class="fa-solid fa-pen coria-formula-edit-ico"></i>
        `;
      } else {
        formulaSpan.innerHTML = `
          <span class="coria-formula-text">${foundry.utils.escapeHTML(baseFormulaStr)}</span>
          <i class="fa-solid fa-pen coria-formula-edit-ico"></i>
        `;
      }

      if (formulaSpan.dataset.coriaFormulaBound === "1") return;
      formulaSpan.dataset.coriaFormulaBound = "1";

      formulaSpan.addEventListener("click", ev => {
        ev.preventDefault();
        ev.stopPropagation();
        if (formulaSpan.dataset.editing === "1") return;
        formulaSpan.dataset.editing = "1";

        const currentBase = String(app.rolls?.[idx]?.formula || "").trim();
        const input = document.createElement("input");
        input.type = "text";
        input.className = "coria-formula-inline-input";
        input.value = currentBase;
        input.setAttribute("aria-label", "Editar fórmula base de dano");

        // Prevent bubbling into Foundry's RollConfigurationDialog _onChangeForm while typing
        input.addEventListener("change", e => e.stopPropagation());
        input.addEventListener("input", e => e.stopPropagation());

        let finished = false;
        const commit = cancel => {
          if (finished) return;
          finished = true;
          formulaSpan.dataset.editing = "0";
          const nextRaw = String(input.value || "").trim();

          if (cancel || !nextRaw || nextRaw === currentBase) {
            this._syncFormulaPreviewAndCritBar(app, rootEl, smart);
            return;
          }

          let valid = false;
          try {
            valid = Roll.validate(nextRaw);
          } catch (_e) {
            valid = false;
          }
          if (!valid) {
            ui.notifications?.warn?.(`[Dano] Fórmula inválida: "${nextRaw}". Mantendo "${currentBase}".`);
            this._syncFormulaPreviewAndCritBar(app, rootEl, smart);
            return;
          }

          rollCfg.parts = [nextRaw];
          rollCfg._coriaEditedFormula = nextRaw;
          // Clear any old situational value baked into parts? No, Foundry keeps situational separate!
          if (typeof app.rebuild === "function") {
            app.rebuild();
          } else {
            this._syncFormulaPreviewAndCritBar(app, rootEl, smart);
          }
        };

        input.addEventListener("keydown", ke => {
          if (ke.key === "Enter") {
            ke.preventDefault();
            ke.stopPropagation();
            commit(false);
          } else if (ke.key === "Escape") {
            ke.preventDefault();
            ke.stopPropagation();
            commit(true);
          }
        });
        input.addEventListener("blur", () => commit(false));

        formulaSpan.innerHTML = "";
        formulaSpan.appendChild(input);
        input.focus();
        input.select();
      });
    });
  }

  static _injectHexBonusBox(app, rootEl) {
    if (rootEl.querySelector(".coria-hex-damage-box")) return;
    const actor = this._resolveActorFromApp(app);
    if (!actor) return;

    const hexTargets = globalThis.AltarionAutomationManager?.getTargetedHexActorsForCaster?.(actor) || [];
    const hasHexRoll = Boolean(app.config?.rolls?.some(r => r?.options?.coriaHexDamage));
    if (hexTargets.length === 0 && !hasHexRoll) return;

    const configPart =
      rootEl.querySelector('[data-application-part="configuration"]') ||
      rootEl.querySelector("form .configuration") ||
      rootEl.querySelector("form");
    if (!configPart) return;

    const targetNames =
      hexTargets.map(t => t.name).join(", ") ||
      app.config.rolls.find(r => r?.options?.coriaHexDamage)?.options?.coriaHexTargetNames ||
      "Alvo Amaldiçoado";

    const box = document.createElement("fieldset");
    box.className = "altarion-contagious-dispersion-box coria-hex-damage-box";
    box.style.borderColor = "rgba(192, 132, 252, 0.5)";
    box.innerHTML = `
      <legend style="color: #e9d5ff;"><i class="fas fa-skull"></i> Hex (Bruxaria)</legend>
      <label class="coria-dispersion-label">
        <input type="checkbox" name="coriaHexDamageToggle" ${hasHexRoll ? "checked" : ""} />
        <div class="coria-dispersion-text">
          <strong>Hex (+1d6 Necrotic)</strong>
          <span>Alvo amaldiçoado por ${foundry.utils.escapeHTML(actor.name)}: ${foundry.utils.escapeHTML(targetNames)}. Dobrado automaticamente em críticos.</span>
        </div>
      </label>
    `;

    const cb = box.querySelector('input[name="coriaHexDamageToggle"]');
    cb?.addEventListener("change", ev => {
      const checked = Boolean(ev.currentTarget.checked);
      app.config.rolls = app.config.rolls.filter(r => !r?.options?.coriaHexDamage);
      if (checked) {
        delete app.config._coriaHexManuallyUnchecked;
        app.config.rolls.push({
          parts: ["1d6"],
          data: {},
          situational: false,
          options: {
            type: "necrotic",
            types: ["necrotic"],
            coriaHexDamage: true,
            coriaHexCasterId: actor.id,
            coriaHexTargetNames: targetNames
          }
        });
      } else {
        app.config._coriaHexManuallyUnchecked = true;
      }
    });

    configPart.appendChild(box);
  }

  static _enhanceDamageDialog(app, element) {
    const rootEl = element instanceof HTMLElement ? element : element?.[0];
    if (!rootEl || !app?.config?.rolls?.length) return;
    if (!this._isDamageOnlyDialog(app.config, app)) return;

    // Ensure smart state exists even if dialog opened through an indirect pathway
    if (!app.config._coriaSmartDamage) {
      const allowCritical = app.config.critical?.allow !== false;
      const isCritical = allowCritical && (Boolean(app.config.isCritical) || app.options?.defaultButton === "critical");
      app.config._coriaSmartDamage = {
        isCritical,
        critReason: isCritical ? "Acerto Crítico" : "",
        d20Val: null,
        critThreshold: 20,
        allowCritical,
        autoDetected: false
      };
    }

    const smart = app.config._coriaSmartDamage;
    rootEl.classList.add("coria-smart-damage-dialog");

    this._injectHexBonusBox(app, rootEl);
    this._syncFormulaPreviewAndCritBar(app, rootEl, smart);
    this._applySingleSubmitButton(app, rootEl, smart);
  }
}
