/**
 * AltarionAutomationManager Domain Slice: EchoesAndDarkVitalityMixin
 * Attached directly onto AltarionAutomationManager via static mixin descriptors.
 */

import { createV2Dialog } from "../dialog-v2.js";
import { CoriaRollLedger } from "../roll-ledger.js";
import { shouldThisClientRunAutoSync } from "../sync-guard.js";

export class EchoesAndDarkVitalityMixin {
  /* -------------------------------------------------------------------------- */
  /*  ALTARION: ESSENCE HARVEST — GM ARCANE ECHOES MANAGER & ABJURER FIX        */
  /* -------------------------------------------------------------------------- */

  static ESSENCE_HARVEST_ECHO_CATALOG = [
    {
      echoKey: "abjurer",
      name: "Abjurer's Echo (Warding Step)",
      school: "Abjuração (Inicial)",
      img: "modules/altarion-aitusa/dr_icons/abjurers-echo.jpg",
      summary: "Ao usar Arcane Step, ganha PV temporários iguais a Proficiência + modificador de Inteligência.",
      isDefault: true
    },
    {
      echoKey: "conjurer",
      name: "Conjurer's Echo (Bounding Step)",
      school: "Conjuração",
      img: "modules/altarion-aitusa/dr_icons/conjurers-echo.jpg",
      summary: "Aumenta o alcance do teleporte de Arcane Step de 30 ft para 60 ft."
    },
    {
      echoKey: "diviner",
      name: "Diviner's Echo (Fated Step)",
      school: "Adivinhação",
      img: "modules/altarion-aitusa/dr_icons/diviners-echo.jpg",
      summary: "Concede Vantagem na próxima jogada de ataque, teste de habilidade ou salvaguarda até o fim do próximo turno."
    },
    {
      echoKey: "enchanter",
      name: "Enchanter's Echo (Beguiling Step)",
      school: "Encantamento",
      img: "modules/altarion-aitusa/dr_icons/enchanters-echo.jpg",
      summary: "Uma criatura a até 10 ft do destino faz Salvaguarda de Sabedoria ou fica Enfeitiçada (Charmed) até o início do próximo turno."
    },
    {
      echoKey: "evoker",
      name: "Evoker's Echo (Forceful Step)",
      school: "Evocação",
      img: "modules/altarion-aitusa/dr_icons/evokers-echo.jpg",
      summary: "Criaturas escolhidas a até 5 ft fazem Salvaguarda de Destreza ou sofrem 4d10 + INT de dano de Força (metade se passar). 1/SR ou LR."
    },
    {
      echoKey: "illusionist",
      name: "Illusionist's Echo (Veiled Step)",
      school: "Ilusão",
      img: "modules/altarion-aitusa/dr_icons/illusionists-echo.jpg",
      summary: "Fica Invisível até o início do próximo turno (ou até atacar, rolar dano ou forçar uma salvaguarda)."
    },
    {
      echoKey: "necromancer",
      name: "Necromancer's Echo (Weakening Step)",
      school: "Necromancia",
      img: "modules/altarion-aitusa/dr_icons/necromancers-echo.jpg",
      summary: "Uma criatura a até 15 ft tem Desvantagem na próxima salvaguarda contra uma magia sua até o fim do próximo turno. 1/SR ou LR."
    },
    {
      echoKey: "transmuter",
      name: "Transmuter's Echo (Warping Step)",
      school: "Transmutação",
      img: "modules/altarion-aitusa/dr_icons/transmuters-echo.jpg",
      summary: "Concede +2 na CA para si mesmo e um aliado voluntário a até 10 ft até o fim do próximo turno."
    }
  ];

  static _activeGMEchoesDialog = null;

  static registerEssenceHarvestEchoesGM() {
    Hooks.once("ready", async () => {
      try {
        const altarion = this.getAltarionActor();
        if (altarion && shouldThisClientRunAutoSync(altarion)) {
          await this.ensureAltarionEchoesAndAbjurerSanitized(altarion);
        }
        if (game.user?.isGM) {
          this.injectGMEchoesFloatingButton();
        }
      } catch (err) {
        console.warn("[Altarion & Aitusa] Error initializing Essence Harvest GM Echoes:", err);
      }
    });
  }

  /**
   * Ensure `Abjurer's Echo (Warding Step)` uses a pure `utility` activity (never a `heal` activity)
   * so using it applies `PB + INT mod` Temp HP ONCE automatically without prompting an extra chat roll.
   */
  static async sanitizeAbjurersEchoItem(item) {
    if (!item || !item.actor?.isOwner) return;
    const rawActs = item.toObject().system?.activities || {};
    const hasHealOrLegacy =
      "echoAbjurerHeal1" in rawActs ||
      Object.values(rawActs).some(a => a?.type === "heal");
    if (!hasHealOrLegacy && "echoAbjurerUtil1" in rawActs) return;

    const actPatch = {
      echoAbjurerUtil1: {
        _id: "echoAbjurerUtil1",
        type: "utility",
        name: "Warding Step (Gain Temp HP)",
        activation: {
          type: "special",
          value: null,
          condition: "When you teleport using Arcane Step",
          override: true
        },
        consumption: {
          targets: [],
          scaling: { allowed: false, max: "" },
          spellSlot: false
        },
        description: {
          chatFlavor:
            "Automatically grants Temporary Hit Points equal to Proficiency Bonus + Intelligence modifier."
        },
        duration: {
          concentration: false,
          value: "",
          units: "inst",
          special: "",
          override: false
        },
        effects: [],
        range: {
          value: null,
          units: "self",
          special: "",
          override: true
        },
        target: {
          template: { count: "", contiguous: false, type: "", size: "", width: "", height: "", units: "ft" },
          affects: { count: "1", type: "self", choice: false, special: "" },
          prompt: false,
          override: true
        },
        uses: { spent: 0, max: "", recovery: [] },
        roll: { prompt: false, visible: false, name: "", formula: "" },
        sort: 0
      }
    };
    for (const oldKey of Object.keys(rawActs)) {
      if (oldKey !== "echoAbjurerUtil1") {
        actPatch[`-=${oldKey}`] = null;
      }
    }
    await item.update({
      "system.activities": actPatch,
      "flags.altarion-aitusa.syncSchemaVersion": 9
    });
  }

  /**
   * Ensure Altarion starts with ONLY `Abjurer's Echo (Warding Step)` unlocked until the GM unlocks others,
   * and sanitize `Abjurer's Echo` so it never double-applies Temp HP.
   */
  static async ensureAltarionEchoesAndAbjurerSanitized(altarion) {
    if (!altarion || !altarion.isOwner) return;

    let unlocked = altarion.getFlag("altarion-aitusa", "unlockedArcaneEchoes");
    if (!Array.isArray(unlocked)) {
      unlocked = ["abjurer"];
      await altarion.setFlag("altarion-aitusa", "unlockedArcaneEchoes", unlocked);
    }
    const unlockedSet = new Set(unlocked.map(k => String(k || "").trim().toLowerCase()));
    unlockedSet.add("abjurer");

    // Remove any locked Echo items on Altarion
    const lockedIds = altarion.items
      .filter(i => {
        if (i.type !== "feat") return false;
        const fl = i.flags?.["altarion-aitusa"] || {};
        if (!fl.isArcaneEcho) return false;
        const eKey = String(fl.echoKey || "").trim().toLowerCase();
        return !unlockedSet.has(eKey);
      })
      .map(i => i.id);
    if (lockedIds.length > 0) {
      await altarion.deleteEmbeddedDocuments("Item", lockedIds);
    }

    // Sanitize Abjurer's Echo if present
    const abjEcho = altarion.items.find(
      i => i.type === "feat" && i.name?.trim().toLowerCase().includes("abjurer's echo")
    );
    if (abjEcho) {
      await this.sanitizeAbjurersEchoItem(abjEcho);
    }
  }

  static injectGMEchoesFloatingButton() {
    if (!game.user?.isGM) return;
    if (document.getElementById("coria-echoes-floating-btn")) return;

    const btn = document.createElement("div");
    btn.id = "coria-echoes-floating-btn";
    btn.title = "Essence Harvest — Liberar Arcane Echoes para Altarion";
    btn.innerHTML = `<i class="fas fa-hat-wizard"></i>`;
    btn.addEventListener("click", () => this.openGMEssenceHarvestEchoesDialog());
    document.body.appendChild(btn);
    globalThis.CoriaMakeFloatingButtonDraggable?.(btn, "essence-harvest");
  }

  static async grantOrRevokeAltarionEcho(altarion, echoKey, grant = true) {
    if (!altarion || !echoKey) return;
    const cleanKey = String(echoKey).trim().toLowerCase();

    let unlocked = altarion.getFlag("altarion-aitusa", "unlockedArcaneEchoes");
    if (!Array.isArray(unlocked)) unlocked = ["abjurer"];
    const nextSet = new Set(unlocked.map(k => String(k || "").trim().toLowerCase()));
    nextSet.add("abjurer");

    if (grant) nextSet.add(cleanKey);
    else if (cleanKey !== "abjurer") nextSet.delete(cleanKey);

    await altarion.setFlag("altarion-aitusa", "unlockedArcaneEchoes", Array.from(nextSet));

    if (grant) {
      // Check if the item already exists on Altarion
      const existing = altarion.items.find(
        i =>
          i.type === "feat" &&
          i.flags?.["altarion-aitusa"]?.isArcaneEcho &&
          String(i.flags?.["altarion-aitusa"]?.echoKey || "").toLowerCase() === cleanKey
      );
      if (!existing && globalThis.PlutoniumDataBridge?.pBuildAltarionRaceAndEchoes) {
        const { racialFeatures } = await globalThis.PlutoniumDataBridge.pBuildAltarionRaceAndEchoes();
        const echoDoc = racialFeatures?.find(
          f =>
            f.flags?.["altarion-aitusa"]?.isArcaneEcho &&
            String(f.flags?.["altarion-aitusa"]?.echoKey || "").toLowerCase() === cleanKey
        );
        if (echoDoc) {
          const raceItem = altarion.items.find(i => i.type === "race");
          const clone = foundry.utils.deepClone(echoDoc);
          if (raceItem?.id) {
            clone.flags = foundry.utils.mergeObject(clone.flags || {}, {
              dnd5e: {
                advancementOrigin: raceItem.id,
                advancementRoot: raceItem.id
              }
            });
          }
          await altarion.createEmbeddedDocuments("Item", [clone]);

          await this.sendMinimalistFeatureCard(altarion, {
            icon: "fa-sparkles",
            title: `Essence Harvest — ${clone.name} Unlocked!`,
            bodyHtml: `
              <strong>${foundry.utils.escapeHTML(altarion.name)}</strong> absorbed the arcane essence of a fallen simulacrum of Taelion!<br>
              &bull; New Arcane Echo added to sheet &amp; <strong>Arcane Step</strong> options: <strong class="coria-hl-gold">${foundry.utils.escapeHTML(
                clone.name
              )}</strong>.
            `
          });
        }
      }
      const meta = this.ESSENCE_HARVEST_ECHO_CATALOG.find(e => e.echoKey === cleanKey);
      ui.notifications?.info?.(
        `[Essence Harvest] "${meta?.name || cleanKey}" enviado para a ficha de ${altarion.name}!`
      );
    } else if (cleanKey !== "abjurer") {
      const toDelIds = altarion.items
        .filter(
          i =>
            i.type === "feat" &&
            i.flags?.["altarion-aitusa"]?.isArcaneEcho &&
            String(i.flags?.["altarion-aitusa"]?.echoKey || "").toLowerCase() === cleanKey
        )
        .map(i => i.id);
      if (toDelIds.length > 0) {
        await altarion.deleteEmbeddedDocuments("Item", toDelIds);
      }
      const meta = this.ESSENCE_HARVEST_ECHO_CATALOG.find(e => e.echoKey === cleanKey);
      ui.notifications?.info?.(
        `[Essence Harvest] "${meta?.name || cleanKey}" removido da ficha de ${altarion.name}.`
      );
    }

    if (altarion.sheet?.rendered) altarion.sheet.render(false);
  }

  static openGMEssenceHarvestEchoesDialog() {
    if (!game.user?.isGM) return;
    const altarion = this.getAltarionActor();
    if (!altarion) {
      ui.notifications?.warn?.("Ficha de Altarion não encontrada no mundo.");
      return;
    }

    if (this._activeGMEchoesDialog?.rendered) {
      try {
        this._activeGMEchoesDialog.close();
      } catch (_e) {
        // ignore
      }
    }

    const buildRowsHtml = () => {
      const unlockedRaw = altarion.getFlag("altarion-aitusa", "unlockedArcaneEchoes");
      const unlockedSet = new Set(
        (Array.isArray(unlockedRaw) ? unlockedRaw : ["abjurer"]).map(k => String(k || "").trim().toLowerCase())
      );
      unlockedSet.add("abjurer");

      return this.ESSENCE_HARVEST_ECHO_CATALOG.map(entry => {
        const isUnlocked = unlockedSet.has(entry.echoKey);
        const hasItemOnSheet = altarion.items.some(
          i =>
            i.type === "feat" &&
            i.flags?.["altarion-aitusa"]?.isArcaneEcho &&
            String(i.flags?.["altarion-aitusa"]?.echoKey || "").toLowerCase() === entry.echoKey
        );
        const active = isUnlocked && hasItemOnSheet;

        const actionBtn = entry.isDefault
          ? `<span style="padding:4px 9px; border-radius:5px; background:rgba(22,163,74,0.28); border:1px solid #4ade80; color:#bbf7d0; font-size:0.75rem; font-weight:800; white-space:nowrap;">
               <i class="fas fa-check-circle"></i> Inicial
             </span>`
          : active
            ? `<button type="button" class="coria-echo-gm-btn is-revoke" data-echo-key="${entry.echoKey}" data-echo-grant="false" style="padding:5px 10px; border-radius:5px; background:rgba(127,29,29,0.85); border:1px solid #f87171; color:#fecaca; font-size:0.76rem; font-weight:800; cursor:pointer; white-space:nowrap;">
                 <i class="fas fa-times"></i> Remover
               </button>`
            : `<button type="button" class="coria-echo-gm-btn is-grant" data-echo-key="${entry.echoKey}" data-echo-grant="true" style="padding:5px 10px; border-radius:5px; background:linear-gradient(135deg, #4f46e5, #7c3aed); border:1px solid #c4b5fd; color:#ffffff; font-size:0.76rem; font-weight:800; cursor:pointer; white-space:nowrap;">
                 <i class="fas fa-paper-plane"></i> Enviar para Ficha
               </button>`;

        return `
          <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; padding:8px 10px; border-radius:7px; background:${
            active ? "rgba(30, 27, 75, 0.72)" : "rgba(10, 14, 24, 0.78)"
          }; border:1px solid ${active ? "rgba(167, 139, 250, 0.65)" : "rgba(255, 255, 255, 0.12)"};">
            <div style="display:flex; align-items:center; gap:10px; min-width:0; flex:1;">
              <img src="${entry.img}" style="width:38px; height:38px; border-radius:6px; object-fit:cover; border:1.5px solid ${
                active ? "#c4b5fd" : "#475569"
              }; flex-shrink:0;" />
              <div style="min-width:0;">
                <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                  <strong style="color:#f8fafc; font-size:0.88rem;">${foundry.utils.escapeHTML(entry.name)}</strong>
                  <span style="font-size:0.7rem; padding:1px 6px; border-radius:4px; background:rgba(139,92,246,0.22); border:1px solid rgba(167,139,250,0.45); color:#ddd6fe;">${foundry.utils.escapeHTML(
                    entry.school
                  )}</span>
                </div>
                <div style="font-size:0.75rem; color:#cbd5e1; margin-top:2px; line-height:1.3;">
                  ${foundry.utils.escapeHTML(entry.summary)}
                </div>
              </div>
            </div>
            <div style="flex-shrink:0;">
              ${actionBtn}
            </div>
          </div>
        `;
      }).join("");
    };

    const d = createV2Dialog(
      {
        title: `Essence Harvest — Arcane Echoes (${altarion.name})`,
        content: `
          <div class="coria-arcane-box" style="text-align:left; padding:12px 14px;">
            <h3 style="text-align:center; margin:0 0 6px 0;">Essence Harvest — Simulacros de Taelion</h3>
            <p style="font-size:0.82rem; color:#cbd5e1; text-align:center; margin:0 0 10px 0;">
              Libere os <strong>Arcane Echoes</strong> na ficha de <strong>${foundry.utils.escapeHTML(
                altarion.name
              )}</strong> conforme os simulacros de Taelion forem destruídos na campanha.
            </p>
            <div class="coria-gm-echoes-list" style="display:flex; flex-direction:column; gap:7px; max-height:430px; overflow-y:auto; padding-right:4px;">
              ${buildRowsHtml()}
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

          const bindRowButtons = () => {
            for (const btn of root.querySelectorAll(".coria-echo-gm-btn")) {
              btn.addEventListener("click", async (ev) => {
                ev.preventDefault();
                ev.stopPropagation();
                const echoKey = btn.getAttribute("data-echo-key");
                const grant = btn.getAttribute("data-echo-grant") === "true";
                btn.disabled = true;
                btn.innerHTML = `<i class="fas fa-spinner fa-spin"></i>`;
                await this.grantOrRevokeAltarionEcho(altarion, echoKey, grant);
                const listEl = root.querySelector(".coria-gm-echoes-list");
                if (listEl) {
                  listEl.innerHTML = buildRowsHtml();
                  bindRowButtons();
                }
              });
            }
          };
          bindRowButtons();
        },
        close: () => {
          if (this._activeGMEchoesDialog === d) {
            this._activeGMEchoesDialog = null;
          }
        }
      },
      { classes: ["coria-dialog"], width: 590 }
    );
    this._activeGMEchoesDialog = d;
    d.render(true);
  }

  /* -------------------------------------------------------------------------- */
  /*  KYRION: DARK VITALITY (Passive Status Effect Automation)                  */
  /*  - Necrotic & Poison damage -> 0 damage taken, restores HP by same amount  */
  /*  - Healing effects -> 0 HP restored, deals equal damage + reaction buttons */
  /* -------------------------------------------------------------------------- */

  static isDarkVitalityActive(actor) {
    if (!actor) return false;
    return Boolean(
      actor.effects?.some(
        e =>
          !e.disabled &&
          (e.statuses?.has?.("dark-vitality") ||
            e.flags?.["altarion-aitusa"]?.statusId === "dark-vitality" ||
            e.flags?.["altarion-aitusa"]?.isDarkVitalityEffect ||
            e.name?.trim().toLowerCase() === "dark vitality")
      )
    );
  }

  static async ensureKyrionDarkVitalityEffect(actor) {
    if (!actor || !actor.isOwner || !this.isKyrion(actor)) return;
    const existing = actor.effects?.find(
      e =>
        e.statuses?.has?.("dark-vitality") ||
        e.flags?.["altarion-aitusa"]?.statusId === "dark-vitality" ||
        e.flags?.["altarion-aitusa"]?.isDarkVitalityEffect ||
        e.name?.trim().toLowerCase() === "dark vitality"
    );
    if (existing) {
      const targetImg = "modules/altarion-aitusa/kyrion_icons/dark-vitality.jpg";
      if (existing.img !== targetImg) {
        try {
          await existing.update({ img: targetImg });
        } catch (_e) {}
      }
      return;
    }

    try {
      await actor.createEmbeddedDocuments("ActiveEffect", [
        {
          name: "Dark Vitality",
          img: "modules/altarion-aitusa/kyrion_icons/dark-vitality.jpg",
          description:
            "<p><strong>Dark Vitality (Passive):</strong> Necrotic and Poison damage instead heal you for the same amount (0 damage taken). Healing effects instead deal damage to you equal to the amount of Hit Points you would have regained.</p>",
          disabled: false,
          statuses: ["dark-vitality"],
          changes: [],
          flags: {
            "altarion-aitusa": {
              statusId: "dark-vitality",
              isDarkVitalityEffect: true,
              isPassiveEffect: true
            }
          }
        }
      ]);
    } catch (err) {
      console.warn("[Dark Vitality] Could not create passive Dark Vitality effect on Kyrion:", err);
    }
  }

  static registerKyrionDarkVitalityHooks() {
    Hooks.once("ready", async () => {
      const kyrion = this.getKyrionActor();
      if (kyrion && shouldThisClientRunAutoSync(kyrion)) {
        await this.ensureKyrionDarkVitalityEffect(kyrion);
      }
    });

    // 1. Intercept damage & healing BEFORE dnd5e applies resistances/immunities/negation
    Hooks.on("dnd5e.preCalculateDamage", (actor, damages, options) => {
      try {
        if (!actor || !this.isDarkVitalityActive(actor)) return;
        if (options?.coriaDarkVitalityBypass || options?.coriaDamageReactionInternal) return;
        if (!Array.isArray(damages) || damages.length === 0) return;

        const mult = Number(options?.multiplier ?? 1);
        if (mult === 0) return;

        const absorbedEntries = [];
        const invertedHealEntries = [];

        for (const d of damages) {
          if (!d || typeof d !== "object") continue;
          const val = Number(d.value || 0);
          if (val === 0) continue;
          const dType = String(d.type || "").trim().toLowerCase();

          // A. Necrotic or Poison damage -> Convert into full HP healing (ignores resistance/immunity)
          if ((dType === "necrotic" || dType === "poison") && val > 0 && mult > 0) {
            const effAmt = Math.max(1, Math.trunc(val * mult));
            absorbedEntries.push({
              origType: dType,
              origLabel: dType === "poison" ? "Poison" : "Necrotic",
              amount: effAmt
            });
            d.type = "healing";
            d._fromDarkVitality = true;
            if (options.only === "damage") options.only = undefined;
            continue;
          }

          // B. Healing effect -> Convert into unresisted damage of equal amount
          const isExplicitHealing = dType === "healing" && !d._fromDarkVitality && val > 0 && mult > 0;
          const isNegativeHealClick =
            !d._fromDarkVitality &&
            dType !== "temphp" &&
            dType !== "maximum" &&
            ((val > 0 && mult < 0) || (val < 0 && mult > 0));

          if (isExplicitHealing || isNegativeHealClick) {
            const healAmt = Math.max(1, Math.trunc(Math.abs(val * mult)));
            invertedHealEntries.push({ amount: healAmt });
            d.type = "darkvitality";
            d.value = mult < 0 ? -Math.abs(val) : Math.abs(val);
            if (options.only === "healing") options.only = undefined;
          }
        }

        if (absorbedEntries.length > 0) {
          options._darkVitalityAbsorbed = absorbedEntries;
          options._darkVitalityPreHp = Number(actor.system?.attributes?.hp?.value ?? 0);
        }
        if (invertedHealEntries.length > 0) {
          options._darkVitalityInvertedHeal = invertedHealEntries;
          options._darkVitalityPreHp = Number(actor.system?.attributes?.hp?.value ?? 0);
          options._darkVitalityPreTemp = Number(actor.system?.attributes?.hp?.temp ?? 0);
        }
      } catch (err) {
        console.warn("[Dark Vitality] preCalculateDamage error:", err);
      }
    });

    // 2. Post styled chat cards when Dark Vitality ACTUALLY applies (never on tooltip previews!)
    Hooks.on("dnd5e.applyDamage", async (actor, amount, options) => {
      try {
        if (!actor) return;

        // A. Necrotic / Poison Absorbed into HP Healing
        if (Array.isArray(options?._darkVitalityAbsorbed) && options._darkVitalityAbsorbed.length > 0) {
          const totalHealed = options._darkVitalityAbsorbed.reduce((s, e) => s + Number(e.amount || 0), 0);
          const preHp = Number(options._darkVitalityPreHp ?? actor.system?.attributes?.hp?.value ?? 0);
          const breakdown = options._darkVitalityAbsorbed
            .map(e => `<strong>${e.amount} ${foundry.utils.escapeHTML(e.origLabel)}</strong>`)
            .join(" + ");

          await this.sendMinimalistFeatureCard(actor, {
            icon: "fa-biohazard",
            title: `Dark Vitality — Absorbed +${totalHealed} HP!`,
            bodyHtml: `
              <strong>${foundry.utils.escapeHTML(actor.name)}</strong>'s <strong>Dark Vitality</strong> absorbed incoming ${breakdown} damage!<br>
              &bull; <strong>Damage Negated:</strong> <strong>0</strong> damage taken &rarr; Restored <strong class="coria-hl-success">+${totalHealed} HP</strong>!
            `,
            buttonsHtml: `
              <button type="button" class="coria-min-card-btn-secondary coria-dv-absorb-undo-btn"
                      data-target-uuid="${actor.uuid}"
                      data-target-actor-id="${actor.id}"
                      data-prev-hp="${preHp}"
                      style="width:100%;">
                <i class="fas fa-undo"></i> Undo Absorption (HP &rarr; ${preHp})
              </button>
            `,
            flags: {
              isDarkVitalityCard: true,
              isDamageReactionCard: true
            }
          });
        }

        // B. Healing Inverted into Damage -> Expose full Damage Reaction Buttons (Project Ward, Echoing Ward, Shadow Rebuke, etc.)!
        if (Array.isArray(options?._darkVitalityInvertedHeal) && options._darkVitalityInvertedHeal.length > 0) {
          const totalDmg = options._darkVitalityInvertedHeal.reduce((s, e) => s + Number(e.amount || 0), 0);
          if (totalDmg <= 0) return;

          const preHp = Number(options._darkVitalityPreHp ?? actor.system?.attributes?.hp?.value ?? 0);
          const preTemp = Number(options._darkVitalityPreTemp ?? actor.system?.attributes?.hp?.temp ?? 0);
          const RL = globalThis.CoriaRollLedger;
          const dvDamageLayers = RL?.computeDamageLayersDiff
            ? RL.computeDamageLayersDiff(
                { hp: preHp, temp: preTemp, ward: 0, wardMax: 0, wardActive: false },
                RL.captureActorVitalLayers(actor),
                totalDmg
              )
            : null;
          if (dvDamageLayers && RL?.pushActorDamageLayerEvent) {
            RL.pushActorDamageLayerEvent(actor, dvDamageLayers, "");
          }

          // Try to identify the creature that cast the healing effect
          let sourceMsg = options?.originatingMessage || null;
          if (!sourceMsg) {
            const allMsgs = game.messages?.contents || Array.from(game.messages || []);
            sourceMsg = allMsgs
              .slice(-8)
              .reverse()
              .find(m => {
                if (!m || Date.now() - Number(m.timestamp || 0) > 20000) return false;
                const dndRollType = String(m.flags?.dnd5e?.roll?.type || "").toLowerCase();
                const rType = String(m.rolls?.[0]?.options?.type || "").toLowerCase();
                return dndRollType === "healing" || rType === "healing";
              }) || null;
          }

          const healerActor =
            (sourceMsg?.speaker && ChatMessage.getSpeakerActor?.(sourceMsg.speaker)) ||
            (sourceMsg?.speaker?.actor && game.actors?.get(sourceMsg.speaker.actor)) ||
            actor;
          const healerName = healerActor?.name || actor.name;

          await this.sendMinimalistFeatureCard(actor, {
            icon: "fa-skull",
            title: `Dark Vitality — Healing Inverted (-${totalDmg} HP)!`,
            bodyHtml: `
              Restorative magic violently backfired against <strong>${foundry.utils.escapeHTML(actor.name)}</strong>'s shadow-infused vessel!<br>
              &bull; <strong>Inverted Mending:</strong> Instead of regaining HP, <strong>${foundry.utils.escapeHTML(actor.name)}</strong> took <strong class="coria-hl-failure"><span class="coria-custom-dmg-num">${totalDmg}</span> Dark Vitality damage</strong>!
            `,
            buttonsHtml: `
              <button type="button" class="coria-min-card-btn-secondary coria-dv-undo-btn"
                      data-target-uuid="${actor.uuid}"
                      data-target-actor-id="${actor.id}"
                      data-damage="${totalDmg}">
                <i class="fas fa-undo"></i> Undo (+${totalDmg} HP)
              </button>
              <button type="button" class="coria-min-card-btn-primary coria-dv-reapply-btn"
                      data-target-uuid="${actor.uuid}"
                      data-target-actor-id="${actor.id}"
                      data-damage="${totalDmg}"
                      disabled>
                <i class="fas fa-bolt"></i> Re-apply (${totalDmg} Dark Vitality)
              </button>
            `,
            flags: {
              isDarkVitalityCard: true,
              coriaCustomDamage: {
                cardKind: "dark-vitality",
                sourceName: "Dark Vitality (Healing Inversion)",
                attackerActorId: healerActor?.id || actor.id,
                attackerUuid: healerActor?.uuid || actor.uuid,
                attackerName: healerName,
                targetActorId: actor.id,
                targetUuid: actor.uuid,
                targetName: actor.name,
                damageType: "untyped",
                damageTypeLabel: "Dark Vitality",
                origDamage: totalDmg,
                currentDamage: totalDmg,
                autoApplied: true,
                preHp,
                preTemp,
                damageLayers: dvDamageLayers
              }
            }
          });
        }
      } catch (err) {
        console.warn("[Dark Vitality] applyDamage post-hook error:", err);
      }
    });
  }

}
