/**
 * FlinnManager Domain Slice: FlinnPortentAndBrowserMixin
 */

import { ArcanePlagueManager } from "../../scripts/arcane-plague.js";
import { AltarionAutomationManager } from "../../scripts/automations.js";
import { createV2Dialog, CoriaWindowThemeManager } from "../../scripts/dialog-v2.js";

const MODULE_ID = "altarion-aitusa";

export class FlinnPortentAndBrowserMixin {
  /* -------------------------------------------- */
  /*  Flinn's Portent Rolls Homebrew System       */
  /* -------------------------------------------- */

  static _activePortentDialog = null;

  static getMaxPortents(actor = null) {
    actor = actor || this.getFlinnActor();
    if (!actor) return 2;
    const { wizardLevel } = this.getLevels(actor);
    return wizardLevel >= 14 ? 3 : 2;
  }

  /**
   * Compute glow color for each Portent die:
   * - "green": strictly highest value (when not tied)
   * - "red": strictly lowest value (when not tied)
   * - "yellow": intermediate value OR any value shared by 2 or more dice
   */
  static computePortentColors(diceList = []) {
    if (!Array.isArray(diceList) || diceList.length === 0) return [];
    const values = diceList.map(d => Number(d.value || 10));
    const freq = new Map();
    for (const v of values) {
      freq.set(v, (freq.get(v) || 0) + 1);
    }
    const maxVal = Math.max(...values);
    const minVal = Math.min(...values);

    return diceList.map(d => {
      const v = Number(d.value || 10);
      let color = "yellow";
      if ((freq.get(v) || 0) >= 2) {
        color = "yellow";
      } else if (v === maxVal && maxVal !== minVal) {
        color = "green";
      } else if (v === minVal && maxVal !== minVal) {
        color = "red";
      } else {
        color = "yellow";
      }
      return {
        id: d.id || foundry.utils.randomID(),
        value: v,
        color
      };
    });
  }

  static getPortentDice(actor = null) {
    actor = actor || this.getFlinnActor();
    if (!actor) return [];
    const raw = actor.flags?.[MODULE_ID]?.portentDice;
    if (!Array.isArray(raw)) return [];
    return raw.filter(d => d && Number.isFinite(Number(d.value)));
  }

  /**
   * Roll Flinn's Portent dice automatically as a Blind GM Roll (only GM sees the rolled values;
   * Flinn only sees the colors in "Flinn's Portent Rolls").
   */
  static async rollFlinnPortentsBlind(actor = null) {
    actor = actor || this.getFlinnActor();
    if (!actor) return [];

    const maxPortents = this.getMaxPortents(actor);
    const roll = await new Roll(`${maxPortents}d20`).evaluate();

    const rawDiceResults =
      roll.dice?.[0]?.results?.map(r => Number(r.result || 10)) ||
      Array.from({ length: maxPortents }, () => 10);

    const coloredDice = this.computePortentColors(
      rawDiceResults.map(v => ({ id: foundry.utils.randomID(), value: v }))
    );

    const portentItem = actor.items.find(
      i => i.type === "feat" && i.name?.trim().toLowerCase().includes("portent")
    );
    if (portentItem) {
      await portentItem.update({
        "system.uses.max": String(maxPortents),
        "system.uses.spent": 0
      });
    }

    await actor.update({
      [`flags.${MODULE_ID}.portentDice`]: coloredDice
    });

    // Send GM-only Portent Rolls message so ONLY the Gamemaster can EVER see the numeric results in chat.
    // When triggered by a non-GM player (e.g. Flinn completing a Long Rest), relay via socket to the active GM
    // so the ChatMessage is authored BY the GM and whispered strictly TO GMs (never visible to Flinn or other players!).
    if (game.user?.isGM) {
      await this.createPortentGmOnlyChatMessage({
        actor,
        actorName: actor.name,
        maxPortents,
        coloredDice
      });
    } else if (game.socket && game.users?.activeGM) {
      game.socket.emit(`module.${MODULE_ID}`, {
        type: "coriaCreatePortentGmMessage",
        params: {
          actorId: actor.id,
          actorName: actor.name,
          maxPortents,
          coloredDice
        }
      });
    }

    this.refreshPortentFloatingButton();
    if (actor.sheet?.rendered) actor.sheet.render(false);
    return coloredDice;
  }

  /**
   * Create the strictly GM-only whisper ChatMessage for Flinn's Portent Rolls.
   * Must run on a GM client so `author` is GM and `whisper` contains ONLY GM user IDs.
   */
  static async createPortentGmOnlyChatMessage({ actor = null, actorId = "", actorName = "Flinn", maxPortents = 2, coloredDice = [] } = {}) {
    if (!game.user?.isGM) return null;
    const resolvedActor = actor || (actorId ? game.actors?.get(actorId) : null) || this.getFlinnActor();
    const displayName = resolvedActor?.name || actorName || "Flinn";
    const gmIds = game.users?.filter(u => u.isGM)?.map(u => u.id) || [];
    if (gmIds.length === 0 && game.user?.id) gmIds.push(game.user.id);

    const colorNameMap = {
      green: "Verde (Maior valor)",
      red: "Vermelho (Menor valor)",
      yellow: "Amarelo (Intermediário / Igual)"
    };
    const gmBreakdownHtml = (Array.isArray(coloredDice) ? coloredDice : [])
      .map(
        (d, idx) =>
          `<div style="display:flex; align-items:center; justify-content:space-between; padding:4px 8px; margin:3px 0; border-radius:5px; background:rgba(0,0,0,0.45); border-left:4px solid ${
            d.color === "green" ? "#22c55e" : d.color === "red" ? "#ef4444" : "#eab308"
          };">
            <span>Dado #${idx + 1} (${colorNameMap[d.color] || "Amarelo"}):</span>
            <strong style="font-size:1.05rem; color:#fff;">d20 = ${d.value}</strong>
          </div>`
      )
      .join("");

    return ChatMessage.create({
      speaker: resolvedActor ? ChatMessage.getSpeaker({ actor: resolvedActor }) : ChatMessage.getSpeaker({ alias: displayName }),
      whisper: gmIds,
      blind: false,
      content: `
        <div class="coria-chat-card chat-arcane">
          <div class="coria-chat-header"><i class="fas fa-eye"></i> Portent Rolls — ${foundry.utils.escapeHTML(displayName)} (Somente Mestre)</div>
          <div class="coria-chat-body" style="text-align:left;">
            <p style="text-align:center; margin-bottom:8px;">
              <strong>${foundry.utils.escapeHTML(displayName)}</strong> rolou seus <strong>${maxPortents} dados de Portent</strong> após o Descanso Longo (visíveis apenas para o Mestre):
            </p>
            ${gmBreakdownHtml}
          </div>
        </div>
      `,
      flags: {
        [MODULE_ID]: {
          isPortentBlindRoll: true,
          gmOnlySecret: true,
          chatChannel: "combat"
        }
      }
    });
  }

  /**
   * Consume a specific Portent die by its `id` and update Flinn's actor flags & Portent feature uses.
   */
  static async consumePortentDie(actor, dieId) {
    actor = actor || this.getFlinnActor();
    if (!actor) return null;

    const currentDice = foundry.utils.deepClone(this.getPortentDice(actor));
    const idx = currentDice.findIndex(d => d.id === dieId);
    if (idx === -1) return null;

    const [consumed] = currentDice.splice(idx, 1);
    const maxPortents = this.getMaxPortents(actor);
    const newSpent = Math.clamp(maxPortents - currentDice.length, 0, maxPortents);

    const portentItem = actor.items.find(
      i => i.type === "feat" && i.name?.trim().toLowerCase().includes("portent")
    );
    if (portentItem) {
      await portentItem.update({
        "system.uses.max": String(maxPortents),
        "system.uses.spent": newSpent
      });
    }

    await actor.update({
      [`flags.${MODULE_ID}.portentDice`]: currentDice
    });

    this.refreshPortentFloatingButton();
    if (actor.sheet?.rendered) actor.sheet.render(false);
    return consumed;
  }

  /**
   * Inject or update the floating scene button "Flinn's Portent Rolls" (#flinn-portent-floating-btn).
   * Visible ONLY to the GM and the player who controls Flinn.
   */
  static refreshPortentFloatingButton() {
    const existingBtn = document.getElementById("flinn-portent-floating-btn");
    const flinn = this.getFlinnActor();

    if (!this.isUserFlinnController(flinn)) {
      if (existingBtn) existingBtn.remove();
      return;
    }

    const diceCount = flinn ? this.getPortentDice(flinn).length : 0;
    let btn = existingBtn;
    if (!btn) {
      btn = document.createElement("button");
      btn.type = "button";
      btn.id = "flinn-portent-floating-btn";
      btn.title = "Flinn's Portent Rolls";
      btn.addEventListener("click", (ev) => {
        ev.preventDefault();
        const liveFlinn = this.getFlinnActor();
        if (!liveFlinn) {
          ui.notifications.warn("Ficha de Flinn não encontrada no mundo.");
          return;
        }
        this.openPortentRollsDialog(liveFlinn, { mode: "view" });
      });
      document.body.appendChild(btn);
      globalThis.CoriaMakeFloatingButtonDraggable?.(btn, "flinn-portent");
    }

    btn.innerHTML = `
      <span class="flinn-portent-btn-icon"><i class="fas fa-dice-d20"></i></span>
      <span class="flinn-portent-btn-label">Flinn's Portent Rolls</span>
      <span class="flinn-portent-btn-count">${diceCount}</span>
    `;
  }

  /**
   * Open the "Flinn's Portent Rolls" dialog window:
   * - Left side: Color Legend (Green = Maior valor, Red = Menor valor, Yellow = Valor intermediário/igual)
   * - Center: Glowing d20 icons (numbers visible ONLY to GM; Flinn sees ONLY colors)
   * - Modes:
   *   - "view": Inspect available Portent dice (GM also has a button to re-roll blind Portents)
   *   - "sacrifice": Top prompt asking Flinn to click a die to sacrifice it for "Reescrever o Destino"
   *   - "use-on-roll": Top prompt asking Flinn to click a die to replace a d20 roll in chat
   */
  static async openPortentRollsDialog(
    actor = null,
    { mode = "view", promptText = "", onSelectDie = null, onCancel = null } = {}
  ) {
    actor = actor || this.getFlinnActor();
    if (!actor) return;

    if (!this.isUserFlinnController(actor)) {
      ui.notifications.warn("Apenas o Mestre e o jogador de Flinn podem visualizar os Portents de Flinn.");
      return;
    }

    const isGM = Boolean(game.user?.isGM);
    const isInteractive = mode === "sacrifice" || mode === "use-on-roll";
    const dice = this.getPortentDice(actor);

    const buildContentHtml = (currentDice) => {
      const promptBannerHtml = promptText
        ? `<div class="flinn-portent-prompt-banner">
             <i class="fas fa-hand-pointer"></i>
             <span>${promptText}</span>
           </div>`
        : "";

      const diceElementsHtml =
        currentDice.length === 0
          ? `<div class="flinn-portent-empty">
               <i class="fas fa-dice-d20"></i>
               <p>Nenhum dado de Portent disponível no momento.</p>
               <span>Os dados de Portent serão rolados automaticamente no próximo Descanso Longo.</span>
             </div>`
          : currentDice
              .map((d, idx) => {
                const colorClass =
                  d.color === "green"
                    ? "is-green"
                    : d.color === "red"
                      ? "is-red"
                      : "is-yellow";
                const colorTitle =
                  d.color === "green"
                    ? "Brilho Verde — Maior valor"
                    : d.color === "red"
                      ? "Brilho Vermelho — Menor valor"
                      : "Brilho Amarelo — Valor intermediário / igual";
                const gmNumberHtml = isGM
                  ? `<span class="flinn-portent-die-number" title="Valor rolado (Visível apenas para o Mestre)">${d.value}</span>`
                  : "";
                return `
                  <div class="flinn-portent-die-card ${colorClass} ${isInteractive ? "is-selectable" : ""}"
                       data-die-id="${d.id}"
                       title="${colorTitle}${isGM ? ` (Valor: ${d.value})` : ""}${isInteractive ? " — Clique para escolher este dado" : ""}">
                    <div class="flinn-portent-die-emblem">
                      <i class="fas fa-dice-d20"></i>
                      ${gmNumberHtml}
                    </div>
                    <span class="flinn-portent-die-caption">Portent #${idx + 1}</span>
                  </div>
                `;
              })
              .join("");

      return `
        <div class="flinn-portent-modal-root">
          ${promptBannerHtml}
          <div class="flinn-portent-main-layout">
            <aside class="flinn-portent-legend">
              <h4><i class="fas fa-palette"></i> Legenda de Cores</h4>
              <div class="flinn-portent-legend-item">
                <span class="flinn-portent-color-box is-green"></span>
                <div class="flinn-portent-legend-text">
                  <strong>Verde</strong>
                  <span>Maior valor</span>
                </div>
              </div>
              <div class="flinn-portent-legend-item">
                <span class="flinn-portent-color-box is-red"></span>
                <div class="flinn-portent-legend-text">
                  <strong>Vermelho</strong>
                  <span>Menor valor</span>
                </div>
              </div>
              <div class="flinn-portent-legend-item">
                <span class="flinn-portent-color-box is-yellow"></span>
                <div class="flinn-portent-legend-text">
                  <strong>Amarelo</strong>
                  <span>Valor intermediário / igual</span>
                </div>
              </div>
              <div class="flinn-portent-legend-note">
                ${
                  isGM
                    ? `<i class="fas fa-user-shield"></i> <strong>Visão do Mestre:</strong> Os números rolados estão visíveis sobre cada d20.`
                    : `<i class="fas fa-eye-slash"></i> <strong>Visão de Flinn:</strong> Os valores numéricos permanecem ocultos; guie-se pelo brilho de cada d20.`
                }
              </div>
            </aside>

            <section class="flinn-portent-center-stage">
              <div class="flinn-portent-dice-row">
                ${diceElementsHtml}
              </div>
            </section>
          </div>
        </div>
      `;
    };

    let dieChosen = false;
    const buttons = {};
    if (isGM && mode === "view") {
      buttons.reroll = {
        icon: '<i class="fas fa-sync-alt"></i>',
        label: "Rolar Novos Portents (Blind GM)",
        callback: async () => {
          dieChosen = true;
          await this.rollFlinnPortentsBlind(actor);
          await this.openPortentRollsDialog(actor, { mode: "view" });
        }
      };
    }
    buttons.close = {
      icon: '<i class="fas fa-times"></i>',
      label: isInteractive ? "Cancelar" : "Fechar",
      callback: async () => {
        if (!dieChosen && typeof onCancel === "function") {
          dieChosen = true;
          await onCancel();
        }
      }
    };

    const d = createV2Dialog(
      {
        title: "Flinn's Portent Rolls",
        content: buildContentHtml(dice),
        buttons,
        default: "close",
        render: (html) => {
          const root = html instanceof HTMLElement ? html : html?.[0];
          if (!root) return;
          root.querySelector('button[data-button="reroll"]')?.classList.add("btn-arcane");
          CoriaWindowThemeManager.bindCustomTheme(actor, root, {
            themeKey: "flinn-portent",
            profileKey: "flinn-portent",
            windowLabel: "Flinn's Portent Rolls"
          });

          for (const dieCard of root.querySelectorAll(".flinn-portent-die-card")) {
            dieCard.addEventListener("click", async (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              if (!isInteractive) return;
              const dieId = dieCard.getAttribute("data-die-id");
              if (!dieId || dieChosen) return;

              dieChosen = true;
              const consumed = await this.consumePortentDie(actor, dieId);
              try {
                d.close();
              } catch (_) {
                // ignore
              }
              if (consumed && typeof onSelectDie === "function") {
                await onSelectDie(consumed);
              }
            });
          }
        },
        close: () => {
          if (this._activePortentDialog === d) {
            this._activePortentDialog = null;
          }
          if (!dieChosen && typeof onCancel === "function") {
            dieChosen = true;
            onCancel();
          }
        }
      },
      { classes: ["coria-dialog", "flinn-portent-dialog"], width: 640 }
    );

    this._activePortentDialog = d;
    d.render(true);
  }

  /* -------------------------------------------- */
  /*  Flinn's Hidden Spells Browser Window        */
  /* -------------------------------------------- */

  static SCHOOL_LABELS_PT = {
    abj: "Abjuração",
    con: "Conjuração",
    div: "Adivinhação",
    enc: "Encantamento",
    evo: "Evocação",
    ill: "Ilusão",
    nec: "Necromancia",
    trs: "Transmutação"
  };

  /**
   * Open the interactive split-pane window displaying Flinn's unprepared/hidden Cleric & Wizard spells:
   * - Two tabs at the top: "Magias de Clérigo" and "Magias de Mago"
   * - Filter bar: Spell Level dropdown, Magic School dropdown, and Name search input
   * - Left pane: List of spells (icon, name, Concentration/Ritual badges, Level • School pill)
   * - Right pane: Rich header (icon, name, school, casting time, range, target, duration, components,
   *   "Preparar Magia" button, and "Conjurar com Intuitive Arcanum" button for Wizard spells) +
   *   Enriched Rich Text description below.
   */
  static async openHiddenSpellsBrowser(actor = null) {
    actor = actor || this.getFlinnActor();
    if (!actor) return;

    let activeTab = "cleric"; // "cleric" | "wizard"
    let selectedLevel = "all";
    let selectedSchool = "all";
    let searchQuery = "";
    let selectedSpellId = null;

    const getSpellOrigin = (sp) =>
      sp.flags?.[MODULE_ID]?.flinnSpellOrigin ||
      (sp.system?.sourceItem === "class:cleric" ? "cleric" : "wizard");

    const isSpellUnprepared = (sp) => {
      if (sp.type !== "spell") return false;
      const lvl = Number(sp.system?.level ?? 0);
      if (lvl <= 0) return false;
      const prepMode = sp.system?.method || sp.system?.preparation?.mode || "prepared";
      const prepVal = Number(sp.system?.prepared ?? sp.system?.preparation?.prepared ?? 0);
      const isAlways =
        prepVal === 2 ||
        prepMode === "always" ||
        prepMode === "atwill" ||
        prepMode === "innate" ||
        Boolean(sp.flags?.[MODULE_ID]?.isDomainSpell);
      return !isAlways && prepVal < 1;
    };

    const getPrepStats = () => {
      const { wizardLevel, clericLevel } = this.getLevels(actor);
      const intMod = Number(actor.system?.abilities?.int?.mod ?? 0);
      const wizMax = Math.max(1, wizardLevel + intMod);
      const clrMax = Math.max(1, clericLevel + intMod);
      let wizPrep = 0;
      let clrPrep = 0;
      let wizHidden = 0;
      let clrHidden = 0;

      for (const sp of actor.items) {
        if (sp.type !== "spell") continue;
        const lvl = Number(sp.system?.level ?? 0);
        if (lvl <= 0) continue;
        const prepMode = sp.system?.method || sp.system?.preparation?.mode || "prepared";
        const prepVal = Number(sp.system?.prepared ?? sp.system?.preparation?.prepared ?? 0);
        const isAlways =
          prepVal === 2 ||
          prepMode === "always" ||
          prepMode === "atwill" ||
          prepMode === "innate" ||
          Boolean(sp.flags?.[MODULE_ID]?.isDomainSpell);
        if (isAlways) continue;
        const origin = getSpellOrigin(sp);
        if (prepVal >= 1) {
          if (origin === "cleric") clrPrep += 1;
          else wizPrep += 1;
        } else {
          if (origin === "cleric") clrHidden += 1;
          else wizHidden += 1;
        }
      }
      return { wizPrep, wizMax, clrPrep, clrMax, wizHidden, clrHidden };
    };

    const formatSpellMeta = (sp) => {
      const sys = sp.system || {};
      const lvl = Number(sys.level ?? 1);
      const schoolKey = String(sys.school || "abj").toLowerCase();
      const schoolLabel = this.SCHOOL_LABELS_PT[schoolKey] || schoolKey.toUpperCase();
      const props = sys.properties;
      const hasProp = (p) =>
        typeof props?.has === "function" ? props.has(p) : Array.isArray(props) && props.includes(p);

      const isConc = hasProp("concentration") || Boolean(sys.duration?.concentration);
      const isRit = hasProp("ritual");
      const compParts = [];
      if (hasProp("vocal")) compParts.push("V");
      if (hasProp("somatic")) compParts.push("S");
      if (hasProp("material")) {
        const matTxt = sys.materials?.value ? ` (${sys.materials.value})` : "";
        compParts.push(`M${matTxt}`);
      }
      const compStr = compParts.length > 0 ? compParts.join(", ") : "Nenhum";

      const actType = String(sys.activation?.type || "action").toLowerCase();
      const actVal = sys.activation?.value ?? 1;
      const actMap = {
        action: `${actVal} Ação`,
        bonus: `${actVal} Ação Bônus`,
        reaction: `${actVal} Reação`,
        minute: `${actVal} Minuto(s)`,
        hour: `${actVal} Hora(s)`,
        special: "Especial"
      };
      const castTimeStr = actMap[actType] || `${actVal || 1} ${actType}`;

      const rngUnits = String(sys.range?.units || "").toLowerCase();
      const rngVal = sys.range?.value;
      const rangeStr =
        rngUnits === "self"
          ? "Pessoal"
          : rngUnits === "touch"
            ? "Toque"
            : rngVal
              ? `${rngVal} ${rngUnits || "ft"}`
              : rngUnits || "Pessoal";

      const tgtAffects = sys.target?.affects || {};
      const tgtTemplate = sys.target?.template || {};
      let targetStr = "Pessoal";
      if (tgtTemplate?.size && tgtTemplate?.type) {
        targetStr = `${tgtTemplate.type} (${tgtTemplate.size} ${tgtTemplate.units || "ft"})`;
      } else if (tgtAffects?.type) {
        targetStr = `${tgtAffects.count || 1} ${tgtAffects.type}`;
      } else if (rngUnits !== "self") {
        targetStr = "1 criatura / alvo";
      }

      const durUnits = String(sys.duration?.units || "inst").toLowerCase();
      const durVal = sys.duration?.value;
      const durMap = {
        inst: "Instantânea",
        round: `${durVal || 1} Rodada(s)`,
        turn: `${durVal || 1} Turno(s)`,
        minute: `${durVal || 1} Minuto(s)`,
        hour: `${durVal || 1} Hora(s)`,
        day: `${durVal || 1} Dia(s)`,
        perm: "Permanente",
        spec: "Especial"
      };
      const baseDur = durMap[durUnits] || `${durVal || ""} ${durUnits}`.trim();
      const durationStr = isConc ? `Concentração, até ${baseDur}` : baseDur;

      const sourceBook = sys.source?.book || sys.source?.custom || "PHB";
      return {
        lvl,
        schoolKey,
        schoolLabel,
        isConc,
        isRit,
        compStr,
        castTimeStr,
        rangeStr,
        targetStr,
        durationStr,
        sourceBook
      };
    };

    const d = createV2Dialog(
      {
        title: `Magias Escondidas (Não Preparadas) — ${actor.name}`,
        content: `
          <div class="flinn-hs-browser-root">
            <div class="flinn-hs-tabs-bar">
              <button type="button" class="flinn-hs-tab-btn is-cleric active" data-hs-tab="cleric">
                <i class="fas fa-pray"></i>
                <span class="flinn-hs-tab-title">Magias de Clérigo</span>
                <span class="flinn-hs-tab-badge" data-hs-count="cleric">0</span>
              </button>
              <button type="button" class="flinn-hs-tab-btn is-wizard" data-hs-tab="wizard">
                <i class="fas fa-hat-wizard"></i>
                <span class="flinn-hs-tab-title">Magias de Mago</span>
                <span class="flinn-hs-tab-badge" data-hs-count="wizard">0</span>
              </button>
            </div>

            <div class="flinn-hs-filters-bar">
              <select class="flinn-hs-level-select" title="Filtrar por Nível da Magia">
                <option value="all">Todos os Níveis</option>
                <option value="1">1º Nível</option>
                <option value="2">2º Nível</option>
                <option value="3">3º Nível</option>
                <option value="4">4º Nível</option>
                <option value="5">5º Nível</option>
                <option value="6">6º Nível</option>
                <option value="7">7º Nível</option>
                <option value="8">8º Nível</option>
                <option value="9">9º Nível</option>
              </select>

              <select class="flinn-hs-school-select" title="Filtrar por Escola de Magia">
                <option value="all">Todas as Escolas</option>
                <option value="abj">Abjuração</option>
                <option value="div">Adivinhação</option>
                <option value="con">Conjuração</option>
                <option value="enc">Encantamento</option>
                <option value="evo">Evocação</option>
                <option value="ill">Ilusão</option>
                <option value="nec">Necromancia</option>
                <option value="trs">Transmutação</option>
              </select>

              <div class="flinn-hs-search-wrap">
                <i class="fas fa-search"></i>
                <input type="text" class="flinn-hs-name-input" placeholder="Filtrar magia pelo nome..." />
              </div>
            </div>

            <div class="flinn-hs-split-pane">
              <div class="flinn-hs-left-list"></div>
              <div class="flinn-hs-right-detail"></div>
            </div>
          </div>
        `,
        buttons: {
          close: {
            icon: '<i class="fas fa-check"></i>',
            label: "Fechar"
          }
        },
        default: "close",
        render: (html) => {
          const root = html instanceof HTMLElement ? html : html?.[0];
          if (!root) return;
          globalThis.CoriaHeaderColorManager?.applyClassCssVarsToElement?.(actor, root);
          const dlgEl = d?.element instanceof HTMLElement ? d.element : d?.element?.[0];
          if (dlgEl && dlgEl !== root) {
            globalThis.CoriaHeaderColorManager?.applyClassCssVarsToElement?.(actor, dlgEl);
          }
          globalThis.CoriaWindowThemeManager?.bindTitleBarRightClick?.(
            actor,
            dlgEl || root,
            "hidden-spells",
            "Magias Escondidas (Não Preparadas)"
          );

          const tabBtns = root.querySelectorAll(".flinn-hs-tab-btn");
          const lvlSelect = root.querySelector(".flinn-hs-level-select");
          const schoolSelect = root.querySelector(".flinn-hs-school-select");
          const nameInput = root.querySelector(".flinn-hs-name-input");
          const leftList = root.querySelector(".flinn-hs-left-list");
          const rightDetail = root.querySelector(".flinn-hs-right-detail");

          const renderRightPane = async (spell) => {
            if (!rightDetail) return;
            if (!spell) {
              rightDetail.innerHTML = `
                <div class="flinn-hs-empty-detail">
                  <i class="fas fa-book-open"></i>
                  <p>Selecione uma magia na lista à esquerda para visualizar seus detalhes e opções de preparo ou conjuração.</p>
                </div>
              `;
              return;
            }

            const meta = formatSpellMeta(spell);
            const origin = getSpellOrigin(spell);
            const stats = getPrepStats();
            const currentDC = this.getIntuitiveArcanumDC(actor);

            let enrichedDesc = spell.system?.description?.value || "<p>Sem descrição disponível.</p>";
            try {
              if (foundry?.applications?.ux?.TextEditor?.implementation?.enrichHTML) {
                enrichedDesc = await foundry.applications.ux.TextEditor.implementation.enrichHTML(enrichedDesc, {
                  async: true,
                  relativeTo: spell,
                  rollData: spell.getRollData?.() || actor.getRollData?.() || {}
                });
              } else if (globalThis.TextEditor?.enrichHTML) {
                enrichedDesc = await globalThis.TextEditor.enrichHTML(enrichedDesc, {
                  async: true,
                  relativeTo: spell,
                  rollData: spell.getRollData?.() || actor.getRollData?.() || {}
                });
              }
            } catch (_) {
              // fallback to raw HTML
            }

            const isCleric = origin === "cleric";
            const prepCounterText = isCleric
              ? `Preparadas de Clérigo: ${stats.clrPrep} / ${stats.clrMax}`
              : `Preparadas de Mago: ${stats.wizPrep} / ${stats.wizMax}`;

            rightDetail.innerHTML = `
              <div class="flinn-hs-detail-card ${isCleric ? "is-cleric" : "is-wizard"}">
                <div class="flinn-hs-detail-top">
                  <div class="flinn-hs-detail-header-row">
                    <img class="flinn-hs-detail-icon" src="${spell.img}" alt="${spell.name}" />
                    <div class="flinn-hs-detail-title-block">
                      <div class="flinn-hs-detail-name-line">
                        <h3>${spell.name}</h3>
                        <span class="flinn-hs-detail-subtitle">${meta.lvl}º Nível — ${meta.schoolLabel}</span>
                      </div>
                      <div class="flinn-hs-detail-source">
                        Fonte: ${meta.sourceBook} • <strong>${prepCounterText}</strong>
                      </div>
                    </div>
                  </div>
                </div>

                <div class="flinn-hs-detail-meta-box">
                  <div class="flinn-hs-meta-row">
                    <span><i class="fas fa-clock"></i> <strong>Conjuração:</strong> ${meta.castTimeStr}</span>
                    <span><i class="fas fa-ruler-combined"></i> <strong>Alcance:</strong> ${meta.rangeStr}</span>
                    <span><i class="fas fa-hourglass-half"></i> <strong>Duração:</strong> ${meta.durationStr}</span>
                  </div>
                  <div class="flinn-hs-meta-row">
                    <span><i class="fas fa-bullseye"></i> <strong>Alvo:</strong> ${meta.targetStr}</span>
                    <span><i class="fas fa-mortar-pestle"></i> <strong>Comp:</strong> ${meta.compStr}</span>
                    <span><i class="fas fa-brain"></i> <strong>Concentração:</strong> ${meta.isConc ? "Sim" : "Não"}</span>
                    <span><i class="fas fa-book"></i> <strong>Ritual:</strong> ${meta.isRit ? "Sim" : "Não"}</span>
                  </div>
                </div>

                <div class="flinn-hs-detail-body rd__b">
                  ${enrichedDesc}
                </div>

                <div class="flinn-hs-detail-actions">
                  <button type="button" class="flinn-hs-action-prepare ${isCleric ? "is-cleric" : "is-wizard"}">
                    <i class="fas fa-book-medical"></i> Preparar Magia (${isCleric ? "Cleric" : "Wizard"})
                  </button>
                  ${
                    !isCleric
                      ? `<button type="button" class="flinn-hs-action-intuitive">
                           <i class="fas fa-dice-d20"></i> Conjurar via Intuitive Arcanum (CD ${currentDC})
                         </button>`
                      : ""
                  }
                </div>
              </div>
            `;

            const prepBtn = rightDetail.querySelector(".flinn-hs-action-prepare");
            prepBtn?.addEventListener("click", async (ev) => {
              ev.preventDefault();
              await spell.update({ "system.prepared": 1 });
              ui.notifications.info(`[${actor.name}] "${spell.name}" foi preparada e adicionada às magias ativas!`);
              renderBrowser();
            });

            const intuitiveBtn = rightDetail.querySelector(".flinn-hs-action-intuitive");
            intuitiveBtn?.addEventListener("click", async (ev) => {
              ev.preventDefault();
              await this.openIntuitiveArcanumDialog(actor, { spellItem: spell });
            });
          };

          const renderBrowser = () => {
            const stats = getPrepStats();
            const clrBadge = root.querySelector('[data-hs-count="cleric"]');
            const wizBadge = root.querySelector('[data-hs-count="wizard"]');
            if (clrBadge) clrBadge.textContent = `${stats.clrHidden} (Prep: ${stats.clrPrep}/${stats.clrMax})`;
            if (wizBadge) wizBadge.textContent = `${stats.wizHidden} (Prep: ${stats.wizPrep}/${stats.wizMax})`;

            for (const tb of tabBtns) {
              tb.classList.toggle("active", tb.getAttribute("data-hs-tab") === activeTab);
            }

            const matchingSpells = actor.items
              .filter(sp => {
                if (!isSpellUnprepared(sp)) return false;
                if (getSpellOrigin(sp) !== activeTab) return false;
                const lvl = Number(sp.system?.level ?? 0);
                if (selectedLevel !== "all" && lvl !== Number(selectedLevel)) return false;
                const sch = String(sp.system?.school || "").toLowerCase();
                if (selectedSchool !== "all" && sch !== selectedSchool) return false;
                if (searchQuery && !sp.name.toLowerCase().includes(searchQuery)) return false;
                return true;
              })
              .sort((a, b) => Number(a.system?.level || 0) - Number(b.system?.level || 0) || a.name.localeCompare(b.name));

            if (!matchingSpells.some(s => s.id === selectedSpellId)) {
              selectedSpellId = matchingSpells[0]?.id || null;
            }

            if (leftList) {
              const currentDC = this.getIntuitiveArcanumDC(actor);
              if (matchingSpells.length === 0) {
                leftList.innerHTML = `
                  <div class="flinn-hs-empty-list">
                    <i class="fas fa-sparkles"></i>
                    <p>Nenhuma magia não preparada encontrada para este filtro.</p>
                  </div>
                `;
              } else {
                leftList.innerHTML = matchingSpells
                  .map(sp => {
                    const meta = formatSpellMeta(sp);
                    const isSel = sp.id === selectedSpellId;
                    const isClericRow = activeTab === "cleric";
                    return `
                      <div class="flinn-hs-spell-row ${isClericRow ? "is-cleric" : "is-wizard"} ${isSel ? "is-selected" : ""}"
                           data-spell-id="${sp.id}">
                        <img class="flinn-hs-row-icon" src="${sp.img}" alt="${sp.name}" />
                        <div class="flinn-hs-row-main">
                          <span class="flinn-hs-row-name">${sp.name}</span>
                          ${meta.isConc ? `<span class="flinn-hs-mini-tag conc" title="Concentração"><i class="fas fa-brain"></i> Conc.</span>` : ""}
                          ${meta.isRit ? `<span class="flinn-hs-mini-tag rit" title="Ritual"><i class="fas fa-book"></i> Rit.</span>` : ""}
                        </div>
                        <div class="flinn-hs-row-right">
                          <span class="flinn-hs-row-school-pill">${meta.lvl}º • ${meta.schoolLabel}</span>
                          <button type="button"
                                  class="flinn-hs-mini-btn is-prepare ${isClericRow ? "is-cleric" : "is-wizard"}"
                                  data-mini-action="prepare"
                                  data-spell-id="${sp.id}"
                                  title="Preparar Magia (${sp.name})">
                            <i class="fas fa-book-medical"></i>
                          </button>
                          ${
                            !isClericRow
                              ? `<button type="button"
                                         class="flinn-hs-mini-btn is-intuitive"
                                         data-mini-action="intuitive"
                                         data-spell-id="${sp.id}"
                                         title="Conjurar ${sp.name} via Intuitive Arcanum (CD ${currentDC})">
                                   <i class="fas fa-dice-d20"></i> CD: ${currentDC}
                                 </button>`
                              : ""
                          }
                        </div>
                      </div>
                    `;
                  })
                  .join("");

                for (const row of leftList.querySelectorAll(".flinn-hs-spell-row")) {
                  row.addEventListener("click", (ev) => {
                    ev.preventDefault();
                    selectedSpellId = row.getAttribute("data-spell-id");
                    for (const r of leftList.querySelectorAll(".flinn-hs-spell-row")) {
                      r.classList.toggle("is-selected", r === row);
                    }
                    const selSpell = actor.items.get(selectedSpellId);
                    renderRightPane(selSpell);
                  });
                }

                for (const miniBtn of leftList.querySelectorAll(".flinn-hs-mini-btn")) {
                  miniBtn.addEventListener("click", async (ev) => {
                    ev.preventDefault();
                    ev.stopPropagation();
                    const spId = miniBtn.getAttribute("data-spell-id");
                    const action = miniBtn.getAttribute("data-mini-action");
                    const targetSpell = spId ? actor.items.get(spId) : null;
                    if (!targetSpell) return;

                    if (action === "prepare") {
                      await targetSpell.update({ "system.prepared": 1 });
                      ui.notifications.info(
                        `[${actor.name}] "${targetSpell.name}" foi preparada e adicionada às magias ativas!`
                      );
                      renderBrowser();
                    } else if (action === "intuitive") {
                      await this.openIntuitiveArcanumDialog(actor, { spellItem: targetSpell });
                      renderBrowser();
                    }
                  });
                }
              }
            }

            const currentSelectedSpell = selectedSpellId ? actor.items.get(selectedSpellId) : null;
            renderRightPane(currentSelectedSpell);
          };

          for (const tb of tabBtns) {
            tb.addEventListener("click", (ev) => {
              ev.preventDefault();
              activeTab = tb.getAttribute("data-hs-tab") || "cleric";
              selectedSpellId = null;
              renderBrowser();
            });
          }

          lvlSelect?.addEventListener("change", () => {
            selectedLevel = lvlSelect.value || "all";
            renderBrowser();
          });

          schoolSelect?.addEventListener("change", () => {
            selectedSchool = schoolSelect.value || "all";
            renderBrowser();
          });

          nameInput?.addEventListener("input", () => {
            searchQuery = (nameInput.value || "").trim().toLowerCase();
            renderBrowser();
          });

          renderBrowser();
        },
        close: () => {
          if (this._activeHiddenSpellsDialog === d) {
            this._activeHiddenSpellsDialog = null;
          }
        }
      },
      { classes: ["coria-dialog", "flinn-hs-dialog"], width: 920, height: 640, resizable: true }
    );
    this._activeHiddenSpellsDialog = d;
    d.render(true);
  }

  /* -------------------------------------------- */
  /*  Helper: Reaction Spell & Luck Eligibility   */
  /* -------------------------------------------- */

  static getFlinnLuckyFeatItem(flinn = null) {
    flinn = flinn || this.getFlinnActor();
    if (!flinn) return null;
    return (
      flinn.items.find(
        i =>
          i.type === "feat" &&
          (i.flags?.[MODULE_ID]?.isFlinnLuckyFeat ||
            i.flags?.[MODULE_ID]?.featureKey === "feat:lucky:phb" ||
            (i.name?.trim().toLowerCase() === "lucky" && i.system?.type?.value !== "race"))
      ) || null
    );
  }

  static getAvailableLuckPoints(flinn = null) {
    const feat = this.getFlinnLuckyFeatItem(flinn);
    if (!feat) return 0;
    const max = Math.max(3, Number(feat.system?.uses?.max || 3));
    const spent = Number(feat.system?.uses?.spent || 0);
    return Math.max(0, max - spent);
  }

  /**
   * Check whether `actor` (typically an NPC / Monster) has `Legendary Resistance` uses remaining.
   * Supports both feature items (`"Legendary Resistance"` / `"Resistência Lendária"`) and `actor.system.resources.legres`.
   */
  static getLegendaryResistanceInfo(actor) {
    if (!actor) return null;
    const legItem =
      actor.items?.find(i => {
        if (i.type !== "feat") return false;
        const n = String(i.name || "").trim().toLowerCase();
        return n.includes("legendary resistance") || n.includes("resistência lendária");
      }) || null;

    const legRes = actor.system?.resources?.legres;
    const resMax = Number(legRes?.max || 0);
    const resVal = Number(legRes?.value ?? 0);

    let itemMax = Number(legItem?.system?.uses?.max || 0);
    const itemSpent = Number(legItem?.system?.uses?.spent || 0);
    if (!itemMax && legItem) {
      const m = String(legItem.name || "").match(/\((\d+)\s*\/\s*day\)/i);
      if (m) itemMax = Number(m[1]);
    }
    const itemVal = itemMax > 0 ? Math.max(0, itemMax - itemSpent) : 0;

    if (!legItem && resMax <= 0) return null;

    const usesMax = Math.max(resMax, itemMax, 3);
    const usesLeft =
      resMax > 0 && itemMax > 0
        ? Math.min(resVal, itemVal)
        : resMax > 0
          ? resVal
          : itemMax > 0
            ? itemVal
            : 0;

    if (usesLeft <= 0) return null;
    return {
      item: legItem,
      usesLeft,
      usesMax,
      hasLegResResource: resMax > 0,
      hasItemUses: itemMax > 0
    };
  }

  static _usingLegendaryResistanceReactionBtn = false;

  /**
   * Check whether an actor has a given spell (`"shield"` or `"silvery barbs"`) prepared
   * AND ready to be cast (either free/innate uses remaining OR available spell slots / Pact Magic slots).
   */
  static getReadyReactionSpellInfo(actor, spellNameLower) {
    if (!actor || !actor.items) return null;
    // Aitusa can NEVER cast spells as a Reaction (Draconic Focus only channels Action/Bonus Action spells as her Action)
    if (globalThis.AltarionAutomationManager?.isAitusa?.(actor)) return null;
    const cleanTarget = String(spellNameLower || "").trim().toLowerCase().replace(/’/g, "'");
    const spellItem = actor.items.find(
      i => i.type === "spell" && i.name?.trim().toLowerCase().replace(/’/g, "'") === cleanTarget
    );
    if (!spellItem) return null;

    const prepMode = String(spellItem.system?.method || spellItem.system?.preparation?.mode || "spell").toLowerCase();
    const prepVal = Number(spellItem.system?.prepared ?? spellItem.system?.preparation?.prepared ?? 0);

    // Check if the actor has any prepared-caster classes (Wizard, Cleric, Druid, Paladin)
    const isPreparedCaster = actor.items.some(
      i =>
        i.type === "class" &&
        ["wizard", "cleric", "druid", "paladin"].includes(String(i.system?.identifier || "").toLowerCase())
    );
    const isPrepared =
      prepVal >= 1 ||
      ["always", "innate", "atwill", "pact"].includes(prepMode) ||
      Boolean(spellItem.flags?.[MODULE_ID]?.isDomainSpell) ||
      !isPreparedCaster;

    let requiresIntuitiveArcanum = false;
    if (!isPrepared) {
      // Flinn can still cast unprepared Wizard spells from his spellbook via Intuitive Arcanum!
      if (this.isFlinn(actor)) {
        const origin =
          spellItem.flags?.[MODULE_ID]?.flinnSpellOrigin ||
          (spellItem.system?.sourceItem === "class:cleric" ? "cleric" : "wizard");
        if (origin === "wizard") {
          requiresIntuitiveArcanum = true;
        } else {
          return null;
        }
      } else {
        return null;
      }
    }

    // 1. Check innate/item uses that don't require a spell slot (only when prepared/innate)
    if (!requiresIntuitiveArcanum) {
      const maxUses = Number(spellItem.system?.uses?.max || 0);
      const spentUses = Number(spellItem.system?.uses?.spent || 0);
      const hasFreeCastActivity = Array.from(spellItem.system?.activities?.values?.() || []).some(
        a => a?.consumption?.spellSlot === false
      );
      if (maxUses > 0 && spentUses < maxUses && (prepMode === "innate" || prepMode === "atwill" || hasFreeCastActivity)) {
        return {
          spellItem,
          consumeType: "uses",
          slotKey: null,
          slotLevel: Number(spellItem.system?.level || 1),
          requiresIntuitiveArcanum: false
        };
      }
      if (prepMode === "atwill") {
        return {
          spellItem,
          consumeType: "atwill",
          slotKey: null,
          slotLevel: Number(spellItem.system?.level || 1),
          requiresIntuitiveArcanum: false
        };
      }
    }

    // 2. Check leveled spell slots (from spell.system.level up to 9)
    const minLvl = Math.max(1, Number(spellItem.system?.level || 1));
    for (let lvl = minLvl; lvl <= 9; lvl++) {
      const slotKey = `spell${lvl}`;
      const avail = Number(actor.system?.spells?.[slotKey]?.value || 0);
      if (avail > 0) {
        return {
          spellItem,
          consumeType: "slot",
          slotKey,
          slotLevel: lvl,
          requiresIntuitiveArcanum
        };
      }
    }

    // 3. Check Pact Magic slots
    if (!requiresIntuitiveArcanum) {
      const pactAvail = Number(actor.system?.spells?.pact?.value || 0);
      const pactLvl = Number(actor.system?.spells?.pact?.level || 0);
      if (pactAvail > 0 && pactLvl >= minLvl) {
        return {
          spellItem,
          consumeType: "pact",
          slotKey: "pact",
          slotLevel: pactLvl,
          requiresIntuitiveArcanum: false
        };
      }
    }

    return null;
  }

  /**
   * Consume the spell slot or innate use for a reaction spell cast from chat (`Shield` or `Silvery Barbs`).
   */
  static async consumeReactionSpellResource(actor, spellInfo) {
    if (!actor || !spellInfo?.spellItem) return;
    const { spellItem, consumeType, slotKey, slotLevel } = spellInfo;

    if (consumeType === "uses") {
      const spent = Number(spellItem.system?.uses?.spent || 0);
      await spellItem.update({ "system.uses.spent": spent + 1 });
    } else if (consumeType === "slot" && slotKey) {
      const cur = Number(actor.system?.spells?.[slotKey]?.value || 0);
      await actor.update({ [`system.spells.${slotKey}.value`]: Math.max(0, cur - 1) });
    } else if (consumeType === "pact") {
      const cur = Number(actor.system?.spells?.pact?.value || 0);
      await actor.update({ "system.spells.pact.value": Math.max(0, cur - 1) });
    }

    // If Altarion casts an Abjuration spell (like Shield), weave/recharge Arcane Ward (+2 * slotLevel)
    const school = String(spellItem.system?.school || "").toLowerCase();
    if (
      school === "abj" &&
      AltarionAutomationManager.isAltarion(actor) &&
      typeof AltarionAutomationManager.handleArcaneWardAbjurationCast === "function"
    ) {
      await AltarionAutomationManager.handleArcaneWardAbjurationCast(actor, spellItem, slotLevel || 1);
    }
  }

  /**
   * Open Foundry's standard spell casting dialog (`activity.use` / `spellItem.use`) for a Reaction spell
   * (`Shield`, `Silvery Barbs`, `Shadow Rebuke`, `Absorb Elements`, `Altarion's Echoing Ward`)
   * — or if `spellInfo.requiresIntuitiveArcanum` is true on Flinn, open the Intuitive Arcanum dialog!
   */
  static async castReactionSpellWithFoundryDialog(
    actor,
    spellInfo,
    { returnDetails = false, reactionContext = null } = {}
  ) {
    if (!actor || !spellInfo?.spellItem) {
      return returnDetails ? { completed: false, slotLevel: 1, viaIntuitiveArcanum: false } : false;
    }
    const spellItem = spellInfo.spellItem;
    const activities = Array.from(spellItem.system?.activities?.values?.() || []);
    const primaryActivity = activities[0] || null;

    // If this is an unprepared Wizard spell on Flinn, route through Intuitive Arcanum!
    if (spellInfo.requiresIntuitiveArcanum && this.isFlinn(actor)) {
      const iaResult = await this.openIntuitiveArcanumDialog(actor, {
        spellItem,
        activity: primaryActivity,
        reactionContext
      });
      return returnDetails ? iaResult : Boolean(iaResult?.completed);
    }

    let capturedSlotLevel = Number(spellInfo.slotLevel || spellItem.system?.level || 1);
    const hookId = Hooks.on("dnd5e.postUseActivity", (act, usageConfig, results) => {
      try {
        if (act?.item?.id !== spellItem.id) return;
        const PM = globalThis.ArcanePlagueManager;
        if (PM && typeof PM.resolveCastSpellSlotLevel === "function") {
          const resolved = PM.resolveCastSpellSlotLevel(actor, spellItem, usageConfig, results?.message);
          if (resolved >= 1) capturedSlotLevel = resolved;
        }
      } catch (_e) {
        // ignore
      }
    });

    try {
      let usageResult = null;
      if (primaryActivity && typeof primaryActivity.use === "function") {
        usageResult = await primaryActivity.use({}, { configure: true });
      } else if (typeof spellItem.use === "function") {
        usageResult = await spellItem.use({}, { configure: true });
      } else {
        await this.consumeReactionSpellResource(actor, spellInfo);
        return returnDetails
          ? { completed: true, slotLevel: capturedSlotLevel, viaIntuitiveArcanum: false }
          : true;
      }
      if (!usageResult) {
        return returnDetails
          ? { completed: false, slotLevel: capturedSlotLevel, viaIntuitiveArcanum: false }
          : false;
      }
      if (Array.isArray(usageResult) && usageResult.length === 0) {
        return returnDetails
          ? { completed: false, slotLevel: capturedSlotLevel, viaIntuitiveArcanum: false }
          : false;
      }
      if (
        typeof usageResult === "object" &&
        "message" in usageResult &&
        !usageResult.message &&
        !usageResult.rolls?.length
      ) {
        return returnDetails
          ? { completed: false, slotLevel: capturedSlotLevel, viaIntuitiveArcanum: false }
          : false;
      }
      return returnDetails
        ? { completed: true, slotLevel: capturedSlotLevel, viaIntuitiveArcanum: false }
        : true;
    } catch (err) {
      console.warn(`[Reaction Spell] Error opening standard cast dialog for ${spellItem.name}:`, err);
      return returnDetails
        ? { completed: false, slotLevel: capturedSlotLevel, viaIntuitiveArcanum: false }
        : false;
    } finally {
      Hooks.off("dnd5e.postUseActivity", hookId);
    }
  }
}
