/**
 * CoriaShadowHorde — Kyrion's Shadow Extraction / Shadow Essence / Shadow Summoning Suite
 *
 * Features:
 *  - Floating "Shadow Horde" button for Kyrion (draggable HUD button) & GM (automatically docked
 *    inside CoriaGmButtonDock "Bolsa de Botões").
 *  - Dark / obsidian & purple Kyrion-themed "Shadow Horde" management window:
 *      • Lists all stored shadow creatures with portrait/icon, name, HP, AC, CR, Lieutenant tag
 *        and active-on-scene counter.
 *      • Clicking a shadow creature in Browse mode opens its Foundry NPC Actor sheet directly.
 *      • GM-only "Adicionar nova sombra" flow:
 *          1) "Criar uma nova ficha" -> creates a fresh NPC Actor in "Shadow Horde — Kyrion",
 *             grants OWNER permission to Kyrion, adds it to Shadow Horde, and opens its sheet immediately.
 *          2) "Utilizar ficha existente" -> opens a searchable creature picker listing all NPCs in
 *             the world (with an option to clone safely into the Shadow Horde folder or link directly).
 *      • GM-only remove/delete button on each stored shadow (with option to keep or delete exclusive sheet).
 *  - Integrated with Kyrion's `Shadow Summoning` feature:
 *      • Using `Shadow Summoning` automatically opens the Shadow Horde window in Summon Selection mode.
 *      • Selecting a shadow enters interactive grid placement (like Tentacle of the Deeps / Spiritual Weapon)
 *        showing real token dimensions, 30 ft range ring around Kyrion, live distance indicator, and
 *        PIXI shadow portal spawn animation broadcast to all connected clients.
 *      • Spawns independent unlinked friendly tokens via GM socket relay (so Kyrion can summon multiple
 *        shadows simultaneously without needing world TOKEN_CREATE permission).
 *  - Double-clicking any summoned Shadow Horde token opens the Shadow Action & Attack Dialog:
 *      • Full action/attack selector listing ALL attacks, non-attack abilities/spells/actions on the
 *        shadow's sheet, plus standard combat actions (Dodge, Dash, Disengage, Help).
 *      • For attacks: identical streamlined flow to Tentacle of the Deeps / Spiritual Weapon (target list
 *        with map hover highlight & reach indicator, situational bonus, Normal/Advantage/Disadvantage,
 *        full CoriaRollLedger reaction support, and CoriaSmartDamageDialog multi-part damage & Undo/Re-apply).
 *      • Quick buttons in the header to open the shadow token's full sheet or dismiss the shadow from the scene.
 */

import { createV2Dialog, CoriaWindowThemeManager } from "./dialog-v2.js";
import { isIgnoredBackupActor } from "./sync-guard.js";
import {
  isOsirisShadowStrikeAttack,
  OSIRIS_SHADOW_STRIKE_VARIANT_LIST,
  getSelectedOsirisShadowStrikeVariant,
  setSelectedOsirisShadowStrikeVariant
} from "./vfx/shadow-strike-vfx.js";

const MODULE_ID = "altarion-aitusa";
const SETTING_KEY = "kyrionShadowHorde";
const FLOATING_BTN_ID = "kyrion-shadow-horde-floating-btn";
const FOLDER_NAME = "Shadow Horde — Kyrion";
const DEFAULT_SHADOW_IMG = "modules/altarion-aitusa/kyrion_icons/shadow-summoning.jpg";
const DEFAULT_EXTRACT_IMG = "modules/altarion-aitusa/kyrion_icons/shadow-extraction.jpg";

const DAMAGE_TYPE_LABELS = {
  acid: "Acid",
  bludgeoning: "Bludgeoning",
  cold: "Cold",
  fire: "Fire",
  force: "Force",
  lightning: "Lightning",
  necrotic: "Necrotic",
  piercing: "Piercing",
  poison: "Poison",
  psychic: "Psychic",
  radiant: "Radiant",
  slashing: "Slashing",
  thunder: "Thunder"
};

const ACTIVATION_LABELS = {
  action: "Ação",
  bonus: "Ação Bônus",
  reaction: "Reação",
  legendary: "Ação Lendária",
  lair: "Ação de Covil",
  special: "Especial",
  minute: "Minuto(s)",
  hour: "Hora(s)"
};

const BASIC_SHADOW_ACTIONS = [
  {
    key: "basic:dodge",
    kind: "basic",
    basicType: "dodge",
    name: "Esquivar (Dodge)",
    img: "icons/svg/shield.svg",
    activationLabel: "Ação",
    needsTarget: false,
    summary: "Ação padrão sem comando — ataques contra a sombra têm Desvantagem e ela tem Vantagem em testes de DES até o próximo turno."
  },
  {
    key: "basic:dash",
    kind: "basic",
    basicType: "dash",
    name: "Disparada (Dash)",
    img: "icons/svg/wing.svg",
    activationLabel: "Ação",
    needsTarget: false,
    summary: "A sombra ganha deslocamento adicional igual à sua velocidade neste turno."
  },
  {
    key: "basic:disengage",
    kind: "basic",
    basicType: "disengage",
    name: "Desengajar (Disengage)",
    img: "icons/svg/invisible.svg",
    activationLabel: "Ação",
    needsTarget: false,
    summary: "O movimento da sombra não provoca ataques de oportunidade pelo restante do turno."
  },
  {
    key: "basic:help",
    kind: "basic",
    basicType: "help",
    name: "Ajudar (Help)",
    img: "icons/svg/aura.svg",
    activationLabel: "Ação",
    needsTarget: true,
    summary: "Distrai um inimigo em alcance de 5 ft (concedendo Vantagem ao próximo ataque de um aliado contra ele) ou auxilia um aliado em um teste."
  }
];

function escapeHtml(str) {
  return foundry?.utils?.escapeHTML ? foundry.utils.escapeHTML(String(str ?? "")) : String(str ?? "");
}

function stripHtmlText(html) {
  if (!html) return "";
  try {
    const tmp = document.createElement("div");
    tmp.innerHTML = String(html);
    return (tmp.textContent || tmp.innerText || "").replace(/\s+/g, " ").trim();
  } catch (_e) {
    return String(html).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  }
}

function formatDamageTypeLabel(typeKey) {
  const k = String(typeKey || "").trim().toLowerCase();
  return DAMAGE_TYPE_LABELS[k] || (k ? k.charAt(0).toUpperCase() + k.slice(1) : "Necrotic");
}

function formatCr(cr) {
  const n = Number(cr);
  if (!Number.isFinite(n)) return "—";
  if (n === 0.125) return "1/8";
  if (n === 0.25) return "1/4";
  if (n === 0.5) return "1/2";
  return String(n);
}

function simplifyFormulaClean(rawFormula, rollData = {}) {
  const raw = String(rawFormula || "").trim();
  if (!raw) return "";
  try {
    const replaced = Roll.replaceFormulaData(raw, rollData, { missing: "0", warn: false });
    if (typeof globalThis.dnd5e?.dice?.simplifyRollFormula === "function") {
      const simp = globalThis.dnd5e.dice.simplifyRollFormula(replaced, { preserveFlavor: false });
      if (simp && simp.trim()) return simp.trim();
    }
    return replaced.replace(/\s*\+\s*0(?:\s|$)/g, " ").replace(/\s+/g, " ").trim();
  } catch (_e) {
    return raw;
  }
}

export class CoriaShadowHorde {
  static _initialized = false;
  static _socketBound = false;
  static _activeHordeDialog = null;
  static _activeHordeState = null;
  static _cancelPlacementFn = null;

  static init() {
    if (this._initialized) return;
    this._initialized = true;
    globalThis.CoriaShadowHorde = this;

    this.registerSettings();

    Hooks.once("ready", async () => {
      this._bindSocket();
      this._bindRealtimeHooks();
      this.mountFloatingButton();

      if (game.user?.isGM && game.users?.activeGM?.id === game.user.id) {
        await this.reconcileShadowOwnerships();
        if (this.getRawEntries().length > 0) {
          this.scheduleWorkshopShadowSync(2500);
        }
      }
    });

    console.log("[Altarion & Aitusa] CoriaShadowHorde initialized.");
  }

  static registerSettings() {
    if (game.settings?.settings?.has(`${MODULE_ID}.${SETTING_KEY}`)) return;
    game.settings.register(MODULE_ID, SETTING_KEY, {
      name: "Kyrion Shadow Horde Storage",
      scope: "world",
      config: false,
      type: Object,
      default: { entries: [] },
      onChange: () => {
        this.updateFloatingBadge();
        this.refreshOpenHordeDialog();
      }
    });
  }

  static _bindSocket() {
    if (this._socketBound || !game.socket) return;
    this._socketBound = true;

    game.socket.on(`module.${MODULE_ID}`, async payload => {
      try {
        if (!payload || typeof payload !== "object") return;

        // Visual FX runs on ALL clients
        if (payload.type === "coriaShadowHordeSpawnFx") {
          this.playLocalShadowPortalFx(payload.params || {});
          return;
        }

        // GM-only authoritative actions
        if (!game.user?.isGM || game.users?.activeGM?.id !== game.user.id) return;

        if (payload.type === "coriaShadowHordeSpawnToken") {
          await this._gmSpawnShadowTokenPayload(payload.params || {});
        } else if (payload.type === "coriaShadowHordeDismissToken") {
          await this._gmDismissShadowTokenPayload(payload.params || {});
        } else if (payload.type === "coriaShadowHordeEnsureOwnership") {
          const actorId = payload.params?.actorId;
          const actor = actorId ? game.actors?.get(actorId) : null;
          if (actor) await this.ensureShadowActorOwnership(actor);
        }
      } catch (err) {
        console.warn("[Shadow Horde] Socket handler error:", err);
      }
    });
  }

  static _bindRealtimeHooks() {
    const isTrackedShadowActorId = actorId => {
      if (!actorId) return false;
      try {
        const entries = game.settings?.get(MODULE_ID, SETTING_KEY)?.entries;
        return Array.isArray(entries) && entries.some(e => e?.actorId === actorId);
      } catch (_e) {
        return false;
      }
    };

    const refreshIfShadowRelated = doc => {
      try {
        const actorId = doc?.id || doc?.actorId || doc?.actor?.id;
        if (!isTrackedShadowActorId(actorId)) return;
        this.updateFloatingBadge();
        this.refreshOpenHordeDialog();
      } catch (_e) {}
    };

    Hooks.on("updateActor", actor => {
      if (!isTrackedShadowActorId(actor?.id)) return;
      this.updateFloatingBadge();
      this.refreshOpenHordeDialog();
      if (game.user?.isGM) {
        this.scheduleWorkshopShadowSync();
      }
    });
    Hooks.on("createItem", item => {
      const parentId = item?.parent?.id;
      if (game.user?.isGM && isTrackedShadowActorId(parentId)) {
        this.scheduleWorkshopShadowSync();
      }
    });
    Hooks.on("updateItem", item => {
      const parentId = item?.parent?.id;
      if (game.user?.isGM && isTrackedShadowActorId(parentId)) {
        this.scheduleWorkshopShadowSync();
      }
    });
    Hooks.on("deleteItem", item => {
      const parentId = item?.parent?.id;
      if (game.user?.isGM && isTrackedShadowActorId(parentId)) {
        this.scheduleWorkshopShadowSync();
      }
    });
    Hooks.on("deleteActor", actor => {
      if (!actor?.id || !isTrackedShadowActorId(actor.id)) return;
      const raw = this.getRawEntries();
      if (game.user?.isGM && game.users?.activeGM?.id === game.user.id) {
        this.saveEntries(raw.filter(e => e.actorId !== actor.id));
      } else {
        this.updateFloatingBadge();
        this.refreshOpenHordeDialog();
      }
    });
    Hooks.on("createToken", tokenDoc => {
      if (this.isShadowHordeToken(tokenDoc)) {
        this.refreshOpenHordeDialog();
      }
    });
    Hooks.on("deleteToken", tokenDoc => {
      if (this.isShadowHordeToken(tokenDoc)) {
        this.refreshOpenHordeDialog();
      }
    });
    Hooks.on("canvasReady", () => {
      this.refreshOpenHordeDialog();
    });

    // Bind "Invocar outra sombra" button on Shadow Summoning chat cards (works across reloads!)
    Hooks.on("renderChatMessageHTML", (_message, html) => {
      const root = html instanceof HTMLElement ? html : html?.[0];
      if (!root) return;
      for (const btn of root.querySelectorAll(".coria-sh-summon-another-btn")) {
        if (btn.dataset.bound) continue;
        btn.dataset.bound = "true";
        btn.addEventListener("click", ev => {
          ev.preventDefault();
          ev.stopPropagation();
          if (!this.isKyrionController()) {
            ui.notifications?.warn?.("[Shadow Horde] Apenas Kyrion ou o Mestre podem invocar sombras.");
            return;
          }
          this.openHordeDialog({ mode: "summon", caster: this.getKyrionActor() });
        });
      }
    });
  }

  /* -------------------------------------------------------------------------- */
  /*  Actor, Ownership & Storage Helpers                                        */
  /* -------------------------------------------------------------------------- */

  static getKyrionActor() {
    return (
      globalThis.AltarionAutomationManager?.getKyrionActor?.() ||
      game.actors?.find(a => {
        if (!a || a.type !== "character" || isIgnoredBackupActor(a.name)) return false;
        const n = String(a.name || "").trim().toLowerCase();
        return n === "kyrion" || n.startsWith("kyrion ");
      }) ||
      null
    );
  }

  static isKyrionController(user = game.user) {
    if (!user) return false;
    if (user.isGM) return true;
    const kyrion = this.getKyrionActor();
    if (kyrion) {
      if (user.character?.id === kyrion.id) return true;
      if (typeof kyrion.testUserPermission === "function" && kyrion.testUserPermission(user, "OWNER")) {
        return true;
      }
    }
    const uName = String(user.name || "").trim().toLowerCase();
    return uName === "kyrion" || uName.startsWith("kyrion ");
  }

  static getKyrionPlayerUserIds() {
    const ids = new Set();
    const kyrion = this.getKyrionActor();
    for (const u of game.users || []) {
      if (!u || u.isGM) continue;
      const uName = String(u.name || "").trim().toLowerCase();
      if (
        (kyrion && u.character?.id === kyrion.id) ||
        (kyrion && Number(kyrion.ownership?.[u.id] ?? 0) >= (CONST.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3)) ||
        uName === "kyrion" ||
        uName.startsWith("kyrion ")
      ) {
        ids.add(u.id);
      }
    }
    return Array.from(ids);
  }

  static async ensureShadowActorOwnership(actor) {
    if (!actor || !game.user?.isGM) return;
    const kyrionUserIds = this.getKyrionPlayerUserIds();
    const ownerLevel = CONST.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3;
    const ownership = foundry.utils.deepClone(actor.ownership || {});
    let changed = false;

    for (const uid of kyrionUserIds) {
      if (Number(ownership[uid] ?? 0) < ownerLevel) {
        ownership[uid] = ownerLevel;
        changed = true;
      }
    }

    if (changed) {
      try {
        await actor.update({ ownership });
      } catch (err) {
        console.warn(`[Shadow Horde] Could not update ownership on ${actor.name}:`, err);
      }
    }
  }

  static async reconcileShadowOwnerships() {
    if (!game.user?.isGM) return;
    const entries = this.getEntries();
    for (const entry of entries) {
      if (entry.actor) {
        await this.ensureShadowActorOwnership(entry.actor);
      }
    }
  }

  static async ensureShadowHordeFolder() {
    if (!game.user?.isGM) return null;
    const existing = game.folders?.find(f => f.type === "Actor" && f.name === FOLDER_NAME);
    if (existing) return existing;
    try {
      return await Folder.create({
        name: FOLDER_NAME,
        type: "Actor",
        color: "#5b21b6",
        sorting: "a"
      });
    } catch (err) {
      console.warn("[Shadow Horde] Could not create Shadow Horde folder:", err);
      return null;
    }
  }

  static getRawEntries() {
    try {
      const data = game.settings?.get(MODULE_ID, SETTING_KEY);
      if (Array.isArray(data?.entries)) return foundry.utils.deepClone(data.entries);
    } catch (_e) {}
    return [];
  }

  static getEntries() {
    const raw = this.getRawEntries();
    const valid = [];
    for (const item of raw) {
      if (!item?.actorId) continue;
      const actor = game.actors?.get(item.actorId) || null;
      if (!actor) continue;
      valid.push({
        id: item.id || foundry.utils.randomID(),
        actorId: actor.id,
        isLieutenant: Boolean(item.isLieutenant),
        isExclusiveSheet: Boolean(item.isExclusiveSheet || actor.flags?.[MODULE_ID]?.isShadowHordeExclusive),
        addedAt: Number(item.addedAt || Date.now()),
        actor
      });
    }
    return valid;
  }

  static async saveEntries(rawEntries) {
    if (!game.user?.isGM) {
      ui.notifications?.warn?.("[Shadow Horde] Apenas o Mestre pode modificar a lista da Shadow Horde.");
      return;
    }
    const clean = (rawEntries || [])
      .filter(e => e && e.actorId)
      .map(e => ({
        id: e.id || foundry.utils.randomID(),
        actorId: String(e.actorId),
        isLieutenant: Boolean(e.isLieutenant),
        isExclusiveSheet: Boolean(e.isExclusiveSheet),
        addedAt: Number(e.addedAt || Date.now())
      }));

    await game.settings.set(MODULE_ID, SETTING_KEY, { entries: clean });

    // Keep Kyrion's Shadow Storage secondary resource synced nicely with stored count
    try {
      const kyrion = this.getKyrionActor();
      if (kyrion?.isOwner) {
        const { maxStorage } = this.getKyrionLimits(kyrion);
        const usedSlots = clean.reduce((sum, e) => sum + (e.isLieutenant ? 2 : 1), 0);
        await kyrion.update({
          "system.resources.secondary.label": "Shadow Storage",
          "system.resources.secondary.value": usedSlots,
          "system.resources.secondary.max": maxStorage,
          "system.resources.secondary.sr": false,
          "system.resources.secondary.lr": false
        });
      }
    } catch (_e) {}

    this.updateFloatingBadge();
    this.refreshOpenHordeDialog();
    this.scheduleWorkshopShadowSync();
  }

  static _workshopSyncTimer = null;

  static scheduleWorkshopShadowSync(delayMs = 600) {
    if (!game.user?.isGM) return;
    if (this._workshopSyncTimer) clearTimeout(this._workshopSyncTimer);
    this._workshopSyncTimer = setTimeout(() => {
      this._workshopSyncTimer = null;
      this.syncShadowHordeToWorkshop({ silent: true }).catch(() => {});
    }, delayMs);
  }

  static buildWorkshopShadowPayload() {
    const entries = this.getEntries();
    return entries.map(entry => {
      const actor = entry.actor;
      const items = [];
      for (const item of actor.items || []) {
        if (!item?.name) continue;
        if (["class", "subclass", "race", "background"].includes(item.type)) continue;
        const sys = item.system || {};
        const hasTemplate = Boolean(
          sys.target?.template?.type ||
            Array.from(sys.activities?.values?.() || []).some(a => Boolean(a?.target?.template?.type))
        );
        const rangeUnits = String(sys.range?.units || "").toLowerCase();
        const affectsType = String(sys.target?.affects?.type || "").toLowerCase();
        const targeting = hasTemplate ? "area" : rangeUnits === "self" || affectsType === "self" ? "self" : "target";

        items.push({
          id: item.id,
          name: item.name,
          type: item.type,
          img: item.img || "",
          level: item.type === "spell" ? Number(sys.level ?? 0) : null,
          school: item.type === "spell" ? String(sys.school || "") : "",
          activationType: String(sys.activation?.type || ""),
          targeting,
          description: stripHtmlText(sys.description?.value || "").slice(0, 320)
        });
      }

      const protoSrc = String(actor.prototypeToken?.texture?.src || "").trim();
      const safeProtoSrc = protoSrc && !protoSrc.includes("*") ? protoSrc : "";
      const rawImg = safeProtoSrc || actor.img || DEFAULT_SHADOW_IMG;
      return {
        entryId: entry.id,
        actorId: actor.id,
        shadowKey: `shadow:${actor.id}`,
        name: actor.name,
        img: rawImg,
        portrait: actor.img || rawImg,
        tokenImg: rawImg,
        isLieutenant: Boolean(entry.isLieutenant),
        size: String(actor.system?.traits?.size || "med").toLowerCase(),
        hpMax: Number(actor.system?.attributes?.hp?.max ?? actor.system?.attributes?.hp?.value ?? 0),
        ac: Number(actor.system?.attributes?.ac?.value ?? 10),
        cr: actor.system?.details?.cr ?? null,
        items
      };
    });
  }

  static async syncShadowHordeToWorkshop({ silent = true } = {}) {
    if (!game.user?.isGM) return false;
    try {
      const bridge = globalThis.CoriaWorkshopBridge;
      const baseUrl =
        bridge?.getEffectiveBaseUrl?.() ||
        String(game.settings.get(MODULE_ID, "workshopUrl") || "https://coriaworkshop.com").replace(/\/+$/, "");
      const syncToken = String(game.settings.get(MODULE_ID, "workshopSyncToken") || "").trim();
      const rawWorldId = String(game.world?.id || "").trim().toLowerCase();
      const worldId =
        !rawWorldId || rawWorldId === "gutaum-hub" || rawWorldId === "campanha-sla-um-nome-ai"
          ? "campanha-sla-um-nome-ai"
          : game.world.id;
      const headers = { "Content-Type": "application/json" };
      if (syncToken) headers["X-Workshop-Sync-Token"] = syncToken;

      const shadows = this.buildWorkshopShadowPayload();
      const res = await fetch(`${baseUrl}/api/worlds/${encodeURIComponent(worldId)}/shadow-horde`, {
        method: "POST",
        headers,
        credentials: "include",
        body: JSON.stringify({
          syncedBy: game.user?.name || "Gamemaster",
          shadows
        })
      });
      if (!res.ok) return false;
      if (!silent) {
        ui.notifications?.info?.(`[Shadow Horde] ${shadows.length} sombra(s) sincronizada(s) com a Coria Workshop.`);
      }
      return true;
    } catch (_err) {
      return false;
    }
  }

  static getKyrionLimits(kyrion = null) {
    const actor = kyrion || this.getKyrionActor();
    const prof = Number(actor?.system?.attributes?.prof ?? 2);
    const chaMod = Number(actor?.system?.abilities?.cha?.mod ?? 3);
    const maxStorage = Math.max(1, prof + chaMod);
    const maxActive = Math.max(1, chaMod);
    return { prof, chaMod, maxStorage, maxActive };
  }

  static resolveShadowEntryForToken(tokenOrDoc) {
    if (!tokenOrDoc) return null;
    const doc = tokenOrDoc.document || tokenOrDoc;
    const flag = doc?.flags?.[MODULE_ID]?.shadowHordeToken;
    const baseActorId = flag?.shadowActorId || doc?.actorId || tokenOrDoc.actor?.id || "";
    const entries = this.getRawEntries();
    if (flag?.shadowEntryId) {
      const byId = entries.find(e => e.id === flag.shadowEntryId);
      if (byId) return byId;
    }
    if (baseActorId) {
      const byActor = entries.find(e => e.actorId === baseActorId);
      if (byActor) return byActor;
    }
    return null;
  }

  static isShadowHordeToken(tokenOrDoc) {
    if (!tokenOrDoc) return false;
    const doc = tokenOrDoc.document || tokenOrDoc;
    if (doc?.flags?.[MODULE_ID]?.shadowHordeToken?.isShadowHordeToken) return true;
    const baseActor = (doc?.actorId ? game.actors?.get(doc.actorId) : null) || tokenOrDoc.actor || null;
    if (baseActor?.flags?.[MODULE_ID]?.isShadowHordeExclusive) return true;
    if (baseActor?.folder?.name === FOLDER_NAME) return true;
    return Boolean(this.resolveShadowEntryForToken(tokenOrDoc));
  }

  static getActiveShadowTokensOnScene(scene = canvas?.scene) {
    if (!scene) return [];
    return Array.from(scene.tokens || []).filter(t => this.isShadowHordeToken(t));
  }

  /* -------------------------------------------------------------------------- */
  /*  Floating Button (Kyrion standalone / GM auto-docked in Bolsa de Botões)   */
  /* -------------------------------------------------------------------------- */

  static mountFloatingButton() {
    if (!document.body || !this.isKyrionController()) return;
    if (document.getElementById(FLOATING_BTN_ID)) {
      this.updateFloatingBadge();
      return;
    }

    const btn = document.createElement("button");
    btn.id = FLOATING_BTN_ID;
    btn.type = "button";
    btn.className = "coria-gm-dockable-btn";
    btn.title = game.user?.isGM
      ? "Shadow Horde (Kyrion) — Gerenciar e visualizar sombras armazenadas"
      : "Shadow Horde — Sombras armazenadas do Kyrion (Arraste para mover)";
    btn.innerHTML = `
      <i class="fa-solid fa-skull coria-sh-btn-ico"></i>
      <span class="coria-sh-btn-badge" id="kyrion-shadow-horde-badge">0</span>
    `;
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      ev.stopPropagation();
      this.openHordeDialog({ mode: "browse" });
    });

    document.body.appendChild(btn);

    if (!game.user?.isGM) {
      globalThis.CoriaMakeFloatingButtonDraggable?.(btn, "kyrion-shadow-horde");
    } else {
      globalThis.CoriaGmButtonDock?.sweepButtons?.();
    }

    this.updateFloatingBadge();
  }

  static updateFloatingBadge() {
    const badge = document.getElementById("kyrion-shadow-horde-badge");
    if (!badge) return;
    const count = this.getEntries().length;
    badge.textContent = String(count);
    badge.classList.toggle("is-zero", count === 0);
  }

  /* -------------------------------------------------------------------------- */
  /*  Main Window: Shadow Horde (Browse & Shadow Summoning Selection Modes)     */
  /* -------------------------------------------------------------------------- */

  static _buildHordeDialogInnerHtml({ mode = "browse", caster = null } = {}) {
    const kyrion = caster || this.getKyrionActor();
    const isGM = Boolean(game.user?.isGM);
    const isSummonMode = mode === "summon";
    const entries = this.getEntries();
    const { maxStorage, maxActive } = this.getKyrionLimits(kyrion);
    const usedStorage = entries.reduce((sum, e) => sum + (e.isLieutenant ? 2 : 1), 0);

    const activeTokens = this.getActiveShadowTokensOnScene();
    const activeSlots = activeTokens.reduce(
      (sum, t) => sum + (t.flags?.[MODULE_ID]?.shadowHordeToken?.isLieutenant ? 2 : 1),
      0
    );
    const activeCountByActorId = new Map();
    for (const tok of activeTokens) {
      const aid = tok.flags?.[MODULE_ID]?.shadowHordeToken?.shadowActorId || tok.actorId;
      if (aid) activeCountByActorId.set(aid, (activeCountByActorId.get(aid) || 0) + 1);
    }

    const summonBannerHtml = isSummonMode
      ? `
        <div class="coria-sh-summon-banner">
          <div class="coria-sh-summon-banner-icon"><i class="fas fa-skull-crossbones"></i></div>
          <div class="coria-sh-summon-banner-text">
            <strong>Shadow Summoning — Invocar Sombra</strong>
            <span>Clique em uma sombra abaixo para escolher a posição no grid (até <strong>30 ft</strong> de ${escapeHtml(
              kyrion?.name || "Kyrion"
            )}).</span>
          </div>
        </div>
      `
      : "";

    const storagePctWarn = usedStorage > maxStorage ? " is-over" : "";
    const activePctWarn = activeSlots >= maxActive ? " is-full" : "";

    let listHtml = "";
    if (entries.length === 0) {
      listHtml = `
        <div class="coria-sh-empty">
          <i class="fas fa-skull"></i>
          <h4>Nenhuma sombra armazenada ainda</h4>
          <p>${
            isGM
              ? 'Use o botão <strong>"Adicionar nova sombra"</strong> abaixo para criar uma nova ficha ou vincular uma criatura existente da mesa.'
              : "Quando o Mestre adicionar as sombras extraídas por Kyrion, elas aparecerão aqui para consulta e invocação."
          }</p>
        </div>
      `;
    } else {
      listHtml = entries
        .map(entry => {
          const actor = entry.actor;
          const img = actor.prototypeToken?.texture?.src || actor.img || DEFAULT_SHADOW_IMG;
          const hpVal = Number(actor.system?.attributes?.hp?.value ?? 0);
          const hpMax = Number(actor.system?.attributes?.hp?.max ?? hpVal);
          const acVal = Number(actor.system?.attributes?.ac?.value ?? 10);
          const crLabel = formatCr(actor.system?.details?.cr);
          const activeHere = activeCountByActorId.get(actor.id) || 0;
          const clickHint = isSummonMode
            ? "Clique para invocar esta sombra no grid"
            : "Clique para abrir a ficha desta sombra";

          const secondaryActions = [];
          if (isSummonMode) {
            secondaryActions.push(`
              <button type="button" class="coria-sh-icon-btn" data-sh-action="open-sheet" data-entry-id="${escapeHtml(
                entry.id
              )}" title="Abrir ficha da criatura">
                <i class="fas fa-scroll"></i>
              </button>
            `);
          } else {
            secondaryActions.push(`
              <button type="button" class="coria-sh-icon-btn is-summon" data-sh-action="summon-one" data-entry-id="${escapeHtml(
                entry.id
              )}" title="Invocar esta sombra no mapa">
                <i class="fas fa-crosshairs"></i>
              </button>
            `);
          }

          if (isGM) {
            secondaryActions.push(`
              <button type="button" class="coria-sh-icon-btn ${
                entry.isLieutenant ? "is-lieutenant-on" : ""
              }" data-sh-action="toggle-lieutenant" data-entry-id="${escapeHtml(
                entry.id
              )}" title="${
                entry.isLieutenant
                  ? "Shadow Lieutenant (2 slots) — Clique para voltar a Soldado comum (1 slot)"
                  : "Marcar como Shadow Lieutenant (conta como 2 slots)"
              }">
                <i class="fas fa-crown"></i>
              </button>
              <button type="button" class="coria-sh-icon-btn is-danger" data-sh-action="remove-shadow" data-entry-id="${escapeHtml(
                entry.id
              )}" title="Remover sombra da Shadow Horde">
                <i class="fas fa-trash-alt"></i>
              </button>
            `);
          }

          return `
            <div class="coria-sh-card ${isSummonMode ? "is-summon-pick" : ""} ${
              entry.isLieutenant ? "is-lieutenant" : ""
            }" data-sh-card="true" data-entry-id="${escapeHtml(entry.id)}" title="${clickHint}">
              <div class="coria-sh-avatar-wrap">
                <img src="${escapeHtml(img)}" class="coria-sh-avatar" alt="${escapeHtml(actor.name)}" />
                ${
                  entry.isLieutenant
                    ? `<span class="coria-sh-lt-crown" title="Shadow Lieutenant (2 slots)"><i class="fas fa-crown"></i></span>`
                    : ""
                }
              </div>
              <div class="coria-sh-card-main">
                <div class="coria-sh-card-title-row">
                  <span class="coria-sh-name">${escapeHtml(actor.name)}</span>
                  ${
                    activeHere > 0
                      ? `<span class="coria-sh-pill is-active"><i class="fas fa-sparkles"></i> Em campo${
                          activeHere > 1 ? ` ×${activeHere}` : ""
                        }</span>`
                      : ""
                  }
                </div>
                <div class="coria-sh-stats-row">
                  <span class="coria-sh-stat"><i class="fas fa-heart"></i> ${hpVal}/${hpMax}</span>
                  <span class="coria-sh-stat"><i class="fas fa-shield-halved"></i> CA ${acVal}</span>
                  <span class="coria-sh-stat"><i class="fas fa-skull"></i> ND ${escapeHtml(crLabel)}</span>
                  ${
                    isSummonMode
                      ? `<span class="coria-sh-stat is-hint"><i class="fas fa-hand-pointer"></i> Selecionar</span>`
                      : ""
                  }
                </div>
              </div>
              <div class="coria-sh-card-actions">
                ${secondaryActions.join("")}
              </div>
            </div>
          `;
        })
        .join("");
    }

    const gmToolbarHtml = isGM
      ? `
        <div class="coria-sh-gm-bar">
          <button type="button" class="coria-sh-primary-btn" data-sh-action="add-shadow">
            <i class="fas fa-plus-circle"></i> Adicionar nova sombra
          </button>
        </div>
      `
      : "";

    return `
      <div class="coria-sh-root">
        <div class="coria-sh-header">
          <div class="coria-sh-emblem">
            <img src="${DEFAULT_SHADOW_IMG}" alt="Shadow Horde" />
          </div>
          <div class="coria-sh-header-info">
            <div class="coria-sh-title-line">
              <h3>Shadow Horde</h3>
              <span class="coria-sh-owner-tag">${escapeHtml(kyrion?.name || "Kyrion")}</span>
            </div>
            <div class="coria-sh-counters">
              <span class="coria-sh-counter${storagePctWarn}" title="Capacidade de armazenamento: Bônus de Proficiência + Mod. de Carisma">
                <i class="fas fa-skull"></i> Armazenadas: <strong>${usedStorage} / ${maxStorage}</strong>
              </span>
              <span class="coria-sh-counter${activePctWarn}" title="Limite de sombras invocadas simultaneamente: Mod. de Carisma (mínimo 1)">
                <i class="fas fa-moon"></i> Ativas na Cena: <strong>${activeSlots} / ${maxActive}</strong>
              </span>
            </div>
          </div>
        </div>

        ${summonBannerHtml}

        <div class="coria-sh-list">
          ${listHtml}
        </div>

        ${gmToolbarHtml}
      </div>
    `;
  }

  static _bindHordeDialogEvents(root, { mode = "browse", caster = null, item = null, dialog = null } = {}) {
    if (!root) return;
    const entries = this.getEntries();
    const entryById = new Map(entries.map(e => [e.id, e]));

    const openCreatureSheet = async actor => {
      if (!actor) return;
      if (!game.user?.isGM && !actor.testUserPermission?.(game.user, "LIMITED")) {
        if (game.socket && game.users?.activeGM) {
          game.socket.emit(`module.${MODULE_ID}`, {
            type: "coriaShadowHordeEnsureOwnership",
            params: { actorId: actor.id }
          });
          await new Promise(r => setTimeout(r, 320));
        }
      }
      try {
        actor.sheet?.render(true);
      } catch (err) {
        ui.notifications?.warn?.(`Não foi possível abrir a ficha de ${actor.name}.`);
        console.warn("[Shadow Horde] openCreatureSheet error:", err);
      }
    };

    // Card click: browse -> open sheet; summon -> place on grid
    for (const card of root.querySelectorAll('[data-sh-card="true"]')) {
      card.addEventListener("click", async ev => {
        if (ev.target?.closest?.(".coria-sh-card-actions")) return;
        ev.preventDefault();
        ev.stopPropagation();
        const entryId = card.getAttribute("data-entry-id");
        const entry = entryById.get(entryId);
        if (!entry?.actor) return;

        if (mode === "summon") {
          try {
            dialog?.close?.();
          } catch (_e) {}
          await this.startShadowPlacement(entry, entry.actor, { caster: caster || this.getKyrionActor(), item });
        } else {
          await openCreatureSheet(entry.actor);
        }
      });
    }

    // Secondary buttons inside cards & GM toolbar
    for (const btn of root.querySelectorAll("[data-sh-action]")) {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        ev.stopPropagation();
        const action = btn.getAttribute("data-sh-action");
        const entryId = btn.getAttribute("data-entry-id");
        const entry = entryId ? entryById.get(entryId) : null;

        if (action === "add-shadow") {
          await this.openAddShadowChoiceDialog();
        } else if (action === "open-sheet" && entry?.actor) {
          await openCreatureSheet(entry.actor);
        } else if (action === "summon-one" && entry?.actor) {
          try {
            dialog?.close?.();
          } catch (_e) {}
          await this.startShadowPlacement(entry, entry.actor, { caster: caster || this.getKyrionActor(), item });
        } else if (action === "toggle-lieutenant" && entry && game.user?.isGM) {
          const raw = this.getRawEntries();
          const target = raw.find(e => e.id === entry.id || e.actorId === entry.actorId);
          if (target) {
            target.isLieutenant = !target.isLieutenant;
            await this.saveEntries(raw);
            ui.notifications?.info?.(
              target.isLieutenant
                ? `[Shadow Horde] ${entry.actor.name} promovido a Shadow Lieutenant (2 slots).`
                : `[Shadow Horde] ${entry.actor.name} definido como sombra comum (1 slot).`
            );
          }
        } else if (action === "remove-shadow" && entry && game.user?.isGM) {
          await this.confirmRemoveShadowDialog(entry);
        }
      });
    }
  }

  static refreshOpenHordeDialog() {
    const dlg = this._activeHordeDialog;
    const state = this._activeHordeState;
    if (!dlg || !dlg.rendered || !dlg.element || !state) return;

    const rootContainer = dlg.element.querySelector(".coria-sh-root");
    if (!rootContainer) return;

    const prevScroll = rootContainer.querySelector(".coria-sh-list")?.scrollTop || 0;
    const tmp = document.createElement("div");
    tmp.innerHTML = this._buildHordeDialogInnerHtml(state);
    const freshRoot = tmp.firstElementChild;
    if (!freshRoot) return;

    rootContainer.replaceWith(freshRoot);
    const newList = freshRoot.querySelector(".coria-sh-list");
    if (newList) newList.scrollTop = prevScroll;

    this._bindHordeDialogEvents(freshRoot, { ...state, dialog: dlg });
  }

  static openHordeDialog({ mode = "browse", caster = null, item = null } = {}) {
    if (!this.isKyrionController()) {
      ui.notifications?.warn?.("[Shadow Horde] Apenas Kyrion ou o Mestre podem acessar a Shadow Horde.");
      return;
    }

    // Close existing instance cleanly if switching modes
    if (this._activeHordeDialog?.rendered) {
      try {
        this._activeHordeDialog.close();
      } catch (_e) {}
    }

    const state = { mode, caster: caster || this.getKyrionActor(), item };
    const title = mode === "summon" ? "Shadow Horde — Invocar Sombra" : "Shadow Horde — Kyrion";

    const d = createV2Dialog(
      {
        title,
        content: this._buildHordeDialogInnerHtml(state),
        buttons: {
          close: {
            icon: '<i class="fas fa-times"></i>',
            label: "Fechar"
          }
        },
        default: "close",
        render: html => {
          const el = html instanceof HTMLElement ? html : html?.[0];
          if (!el) return;
          this._bindHordeDialogEvents(el, { ...state, dialog: d });
          const themeOwner = state.caster || this.getKyrionActor();
          if (themeOwner) {
            CoriaWindowThemeManager.bindCustomTheme(themeOwner, el, {
              themeKey: "shadow-horde",
              profileKey: "shadow-horde",
              windowLabel: "Shadow Horde"
            });
          }
        },
        close: () => {
          if (this._activeHordeDialog === d) {
            this._activeHordeDialog = null;
            this._activeHordeState = null;
          }
        }
      },
      {
        classes: ["coria-dialog", "coria-shadow-horde-dialog"],
        width: 520,
        minWidth: 360,
        minHeight: 280,
        resizable: true,
        persistSizeKey: "shadow-horde"
      }
    );

    this._activeHordeDialog = d;
    this._activeHordeState = state;
    d.render(true);
  }

  /* -------------------------------------------------------------------------- */
  /*  GM Management: Add New Shadow (Create Fresh / Pick Existing) & Remove     */
  /* -------------------------------------------------------------------------- */

  static async openAddShadowChoiceDialog() {
    if (!game.user?.isGM) return;

    const d = createV2Dialog(
      {
        title: "Shadow Horde — Adicionar Nova Sombra",
        content: `
          <div class="coria-sh-subdialog">
            <p class="coria-sh-sublead">Como deseja adicionar a nova criatura à <strong>Shadow Horde</strong> do Kyrion?</p>
            <div class="coria-sh-choice-grid">
              <button type="button" class="coria-sh-choice-card" data-sh-choice="create-new">
                <div class="coria-sh-choice-ico"><i class="fas fa-wand-magic-sparkles"></i></div>
                <div class="coria-sh-choice-body">
                  <strong>Criar uma nova ficha</strong>
                  <span>Cria automaticamente uma nova ficha de criatura (NPC) no Foundry, adiciona à Shadow Horde e abre na hora para edição.</span>
                </div>
              </button>
              <button type="button" class="coria-sh-choice-card" data-sh-choice="use-existing">
                <div class="coria-sh-choice-ico"><i class="fas fa-book-skull"></i></div>
                <div class="coria-sh-choice-body">
                  <strong>Utilizar ficha existente</strong>
                  <span>Abre uma janela de seleção com todas as criaturas da mesa para escolher qual adicionar como sombra do Kyrion.</span>
                </div>
              </button>
            </div>
          </div>
        `,
        buttons: {
          cancel: {
            icon: '<i class="fas fa-times"></i>',
            label: "Cancelar"
          }
        },
        default: "cancel",
        render: html => {
          const el = html instanceof HTMLElement ? html : html?.[0];
          if (!el) return;
          el.querySelector('[data-sh-choice="create-new"]')?.addEventListener("click", async ev => {
            ev.preventDefault();
            ev.stopPropagation();
            try {
              d.close();
            } catch (_e) {}
            await this.createFreshShadowActor();
          });
          el.querySelector('[data-sh-choice="use-existing"]')?.addEventListener("click", async ev => {
            ev.preventDefault();
            ev.stopPropagation();
            try {
              d.close();
            } catch (_e) {}
            await this.openSelectExistingCreatureDialog();
          });
        }
      },
      {
        classes: ["coria-dialog", "coria-shadow-horde-dialog"],
        width: 470
      }
    );
    d.render(true);
  }

  static async createFreshShadowActor() {
    if (!game.user?.isGM) return;

    const folder = await this.ensureShadowHordeFolder();
    const existingCount = this.getEntries().length;
    const defaultName = `Nova Sombra ${existingCount + 1}`;
    const kyrionUserIds = this.getKyrionPlayerUserIds();
    const ownerLevel = CONST.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3;
    const ownership = { default: 0 };
    for (const uid of kyrionUserIds) ownership[uid] = ownerLevel;

    try {
      const created = await Actor.create({
        name: defaultName,
        type: "npc",
        img: DEFAULT_SHADOW_IMG,
        folder: folder?.id || null,
        ownership,
        system: {
          attributes: {
            hp: { value: 18, max: 18 },
            ac: { flat: 13, calc: "flat" },
            movement: { walk: 30 }
          },
          details: {
            type: { value: "undead", custom: "Shadow" }
          }
        },
        prototypeToken: {
          name: defaultName,
          texture: { src: DEFAULT_SHADOW_IMG },
          disposition: CONST.TOKEN_DISPOSITIONS?.FRIENDLY ?? 1,
          actorLink: false,
          displayName: CONST.TOKEN_DISPLAY_MODES?.HOVER ?? 30,
          displayBars: CONST.TOKEN_DISPLAY_MODES?.OWNER_HOVER ?? 20
        },
        flags: {
          [MODULE_ID]: {
            isShadowHordeExclusive: true
          }
        }
      });

      if (!created) return;

      const raw = this.getRawEntries();
      raw.push({
        id: foundry.utils.randomID(),
        actorId: created.id,
        isLieutenant: false,
        isExclusiveSheet: true,
        addedAt: Date.now()
      });
      await this.saveEntries(raw);

      ui.notifications?.info?.(
        `[Shadow Horde] Nova ficha "${created.name}" criada e adicionada à Shadow Horde! Edite os atributos na ficha aberta.`
      );
      created.sheet?.render(true);
    } catch (err) {
      console.error("[Shadow Horde] Failed to create fresh shadow actor:", err);
      ui.notifications?.error?.("[Shadow Horde] Erro ao criar nova ficha de criatura.");
    }
  }

  static async openSelectExistingCreatureDialog() {
    if (!game.user?.isGM) return;

    const existingIds = new Set(this.getEntries().map(e => e.actorId));

    const creatures = Array.from(game.actors || [])
      .filter(a => {
        if (!a || a.type !== "npc") return false;
        if (isIgnoredBackupActor(a.name)) return false;
        if (a.flags?.[MODULE_ID]?.summonData?.isCoriaSummonToken) return false;
        return true;
      })
      .sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "pt-BR"));

    if (creatures.length === 0) {
      ui.notifications?.warn?.("[Shadow Horde] Nenhuma criatura (NPC) encontrada na mesa.");
      return;
    }

    const buildRowsHtml = (filterText = "") => {
      const q = String(filterText || "").trim().toLowerCase();
      const filtered = q
        ? creatures.filter(a => {
            const nameMatch = String(a.name || "").toLowerCase().includes(q);
            const folderMatch = String(a.folder?.name || "").toLowerCase().includes(q);
            return nameMatch || folderMatch;
          })
        : creatures;

      if (filtered.length === 0) {
        return `<div class="coria-sh-picker-empty">Nenhuma criatura encontrada para "${escapeHtml(filterText)}".</div>`;
      }

      return filtered
        .map((a, idx) => {
          const img = a.prototypeToken?.texture?.src || a.img || "icons/svg/mystery-man.svg";
          const hp = Number(a.system?.attributes?.hp?.max ?? a.system?.attributes?.hp?.value ?? 0);
          const ac = Number(a.system?.attributes?.ac?.value ?? 10);
          const cr = formatCr(a.system?.details?.cr);
          const folderLabel = a.folder?.name ? `<span class="coria-sh-folder-pill">${escapeHtml(a.folder.name)}</span>` : "";
          const alreadyTag = existingIds.has(a.id)
            ? `<span class="coria-sh-pill is-already">Já na Horde</span>`
            : "";
          const inShadowFolder = a.folder?.name === FOLDER_NAME || Boolean(a.flags?.[MODULE_ID]?.isShadowHordeExclusive);

          return `
            <label class="coria-sh-picker-row" data-actor-id="${escapeHtml(a.id)}" data-in-sh-folder="${
              inShadowFolder ? "true" : "false"
            }">
              <input type="radio" name="coriaShExistingActor" value="${escapeHtml(a.id)}" ${idx === 0 ? "checked" : ""} />
              <img src="${escapeHtml(img)}" class="coria-sh-picker-img" alt="" />
              <div class="coria-sh-picker-info">
                <div class="coria-sh-picker-name-row">
                  <strong>${escapeHtml(a.name)}</strong>
                  ${alreadyTag}
                </div>
                <div class="coria-sh-picker-meta">
                  <span>PV ${hp}</span> &bull; <span>CA ${ac}</span> &bull; <span>ND ${escapeHtml(cr)}</span>
                  ${folderLabel}
                </div>
              </div>
            </label>
          `;
        })
        .join("");
    };

    const firstInFolder =
      creatures[0]?.folder?.name === FOLDER_NAME || Boolean(creatures[0]?.flags?.[MODULE_ID]?.isShadowHordeExclusive);

    const d = createV2Dialog(
      {
        title: "Shadow Horde — Selecionar Criatura Existente",
        content: `
          <div class="coria-sh-subdialog">
            <div class="coria-sh-search-wrap">
              <i class="fas fa-search"></i>
              <input type="text" id="coria-sh-creature-search" placeholder="Filtrar criaturas da mesa por nome ou pasta..." autocomplete="off" />
            </div>
            <div class="coria-sh-picker-list" id="coria-sh-creature-list">
              ${buildRowsHtml("")}
            </div>
            <label class="coria-sh-clone-opt">
              <input type="checkbox" id="coria-sh-clone-checkbox" ${firstInFolder ? "" : "checked"} />
              <span>
                <strong>Criar cópia exclusiva na pasta Shadow Horde</strong>
                <small>Recomendado para criaturas do bestiário — evita alterar a ficha original ou dar permissão sobre inimigos da mesa. Desmarque para vincular a ficha original diretamente.</small>
              </span>
            </label>
          </div>
        `,
        buttons: {
          add: {
            icon: '<i class="fas fa-plus"></i>',
            label: "Adicionar à Shadow Horde",
            callback: async html => {
              const el = html instanceof HTMLElement ? html : html?.[0];
              const actorId = el?.querySelector('input[name="coriaShExistingActor"]:checked')?.value;
              const shouldClone = Boolean(el?.querySelector("#coria-sh-clone-checkbox")?.checked);
              if (!actorId) return;
              const sourceActor = game.actors?.get(actorId);
              if (!sourceActor) return;
              await this.addExistingCreatureToHorde(sourceActor, { cloneExclusive: shouldClone });
            }
          },
          cancel: {
            icon: '<i class="fas fa-times"></i>',
            label: "Cancelar"
          }
        },
        default: "add",
        render: html => {
          const el = html instanceof HTMLElement ? html : html?.[0];
          if (!el) return;
          const searchInput = el.querySelector("#coria-sh-creature-search");
          const listEl = el.querySelector("#coria-sh-creature-list");
          const cloneCb = el.querySelector("#coria-sh-clone-checkbox");

          const bindRowChange = () => {
            for (const radio of listEl?.querySelectorAll('input[name="coriaShExistingActor"]') || []) {
              radio.addEventListener("change", () => {
                const row = radio.closest(".coria-sh-picker-row");
                if (row && cloneCb) {
                  const isAlreadyExclusive = row.getAttribute("data-in-sh-folder") === "true";
                  cloneCb.checked = !isAlreadyExclusive;
                }
              });
            }
          };

          bindRowChange();

          searchInput?.addEventListener("input", () => {
            if (!listEl) return;
            listEl.innerHTML = buildRowsHtml(searchInput.value);
            bindRowChange();
          });

          setTimeout(() => searchInput?.focus?.(), 40);
        }
      },
      {
        classes: ["coria-dialog", "coria-shadow-horde-dialog"],
        width: 520,
        resizable: true
      }
    );
    d.render(true);
  }

  static async addExistingCreatureToHorde(sourceActor, { cloneExclusive = true } = {}) {
    if (!game.user?.isGM || !sourceActor) return;

    let targetActor = sourceActor;
    let isExclusiveSheet = Boolean(sourceActor.flags?.[MODULE_ID]?.isShadowHordeExclusive);

    if (cloneExclusive) {
      const folder = await this.ensureShadowHordeFolder();
      const cloneData = sourceActor.toObject();
      delete cloneData._id;
      cloneData.folder = folder?.id || null;
      cloneData.ownership = { default: 0 };
      const ownerLevel = CONST.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3;
      for (const uid of this.getKyrionPlayerUserIds()) {
        cloneData.ownership[uid] = ownerLevel;
      }
      cloneData.prototypeToken ??= {};
      cloneData.prototypeToken.disposition = CONST.TOKEN_DISPOSITIONS?.FRIENDLY ?? 1;
      cloneData.prototypeToken.actorLink = false;
      cloneData.flags ??= {};
      cloneData.flags[MODULE_ID] = {
        ...(cloneData.flags[MODULE_ID] || {}),
        isShadowHordeExclusive: true,
        clonedFromActorId: sourceActor.id
      };
      try {
        targetActor = await Actor.create(cloneData);
        isExclusiveSheet = true;
      } catch (err) {
        console.error("[Shadow Horde] Failed to clone existing creature:", err);
        ui.notifications?.error?.(`[Shadow Horde] Erro ao clonar ficha de ${sourceActor.name}.`);
        return;
      }
    } else {
      await this.ensureShadowActorOwnership(targetActor);
    }

    if (!targetActor) return;

    const raw = this.getRawEntries();
    if (!cloneExclusive && raw.some(e => e.actorId === targetActor.id)) {
      ui.notifications?.info?.(`[Shadow Horde] "${targetActor.name}" já está na Shadow Horde.`);
      return;
    }

    raw.push({
      id: foundry.utils.randomID(),
      actorId: targetActor.id,
      isLieutenant: false,
      isExclusiveSheet,
      addedAt: Date.now()
    });
    await this.saveEntries(raw);

    ui.notifications?.info?.(
      `[Shadow Horde] "${targetActor.name}" adicionada à Shadow Horde do Kyrion!`
    );
  }

  static async confirmRemoveShadowDialog(entry) {
    if (!game.user?.isGM || !entry) return;
    const actor = entry.actor;
    const name = actor?.name || "Sombra";
    const canDeleteSheet = Boolean(entry.isExclusiveSheet && actor);

    const buttons = {
      removeOnly: {
        icon: '<i class="fas fa-minus-circle"></i>',
        label: "Remover do menu",
        callback: async () => {
          const raw = this.getRawEntries().filter(e => e.id !== entry.id && e.actorId !== entry.actorId);
          await this.saveEntries(raw);
          ui.notifications?.info?.(`[Shadow Horde] "${name}" removida do menu Shadow Horde.`);
        }
      }
    };

    if (canDeleteSheet) {
      buttons.removeAndDelete = {
        icon: '<i class="fas fa-trash-alt"></i>',
        label: "Remover e excluir ficha",
        callback: async () => {
          const raw = this.getRawEntries().filter(e => e.id !== entry.id && e.actorId !== entry.actorId);
          await this.saveEntries(raw);
          try {
            await actor.delete();
          } catch (_e) {}
          ui.notifications?.info?.(`[Shadow Horde] "${name}" removida e ficha exclusiva excluída.`);
        }
      };
    }

    buttons.cancel = {
      icon: '<i class="fas fa-times"></i>',
      label: "Cancelar"
    };

    const d = createV2Dialog(
      {
        title: `Remover Sombra — ${name}`,
        content: `
          <div class="coria-sh-subdialog">
            <p class="coria-sh-sublead">
              Deseja remover <strong>${escapeHtml(name)}</strong> da <strong>Shadow Horde</strong> do Kyrion?
            </p>
            ${
              canDeleteSheet
                ? `<p class="coria-sh-subnote">Esta criatura usa uma ficha exclusiva da pasta <em>${escapeHtml(
                    FOLDER_NAME
                  )}</em>. Você pode apenas removê-la do menu ou excluir a ficha também.</p>`
                : `<p class="coria-sh-subnote">A ficha original da criatura no Foundry será preservada — ela será apenas removida do menu Shadow Horde.</p>`
            }
          </div>
        `,
        buttons,
        default: "cancel"
      },
      {
        classes: ["coria-dialog", "coria-shadow-horde-dialog"],
        width: 440
      }
    );
    d.render(true);
  }

  /* -------------------------------------------------------------------------- */
  /*  Interactive Grid Placement & Token Spawning (Shadow Summoning)            */
  /* -------------------------------------------------------------------------- */

  static async startShadowPlacement(entry, shadowActor, { caster = null, item = null } = {}) {
    if (!shadowActor || !canvas?.ready || !canvas?.scene) {
      ui.notifications?.warn?.("[Shadow Summoning] Abra uma cena ativa para posicionar a sombra no mapa.");
      return;
    }

    const kyrion = caster || this.getKyrionActor();

    if (typeof this._cancelPlacementFn === "function") {
      this._cancelPlacementFn();
    }
    if (typeof globalThis.AltarionAutomationManager?._cancelActiveSummonPlacement === "function") {
      globalThis.AltarionAutomationManager._cancelActiveSummonPlacement();
    }

    const shadowName = shadowActor.name || "Sombra";
    const img = shadowActor.prototypeToken?.texture?.src || shadowActor.img || DEFAULT_SHADOW_IMG;
    const tokWUnits = Math.max(0.5, Number(shadowActor.prototypeToken?.width || 1));
    const tokHUnits = Math.max(0.5, Number(shadowActor.prototypeToken?.height || 1));

    // Minimize Kyrion sheet if open so the tactical map is clear
    const wasSheetMaximized = Boolean(kyrion?.sheet?.rendered && !kyrion.sheet?._minimized);
    try {
      if (wasSheetMaximized && typeof kyrion.sheet?.minimize === "function") {
        await kyrion.sheet.minimize();
      }
    } catch (_e) {}

    // Floating purple/obsidian placement banner at top of viewport
    let banner = document.getElementById("coria-shadow-placement-banner");
    if (banner) banner.remove();
    banner = document.createElement("div");
    banner.id = "coria-shadow-placement-banner";
    banner.className = "coria-sh-placement-banner";
    banner.innerHTML = `
      <img src="${escapeHtml(img)}" class="coria-sh-placement-img" alt="" />
      <div class="coria-sh-placement-text">
        <div class="coria-sh-placement-title">
          Shadow Summoning: ${escapeHtml(shadowName)}
          <span class="coria-sh-placement-dist" id="coria-sh-placement-dist"></span>
        </div>
        <div class="coria-sh-placement-hint">
          Clique com o <strong>botão esquerdo</strong> no espaço desejado do grid para invocar (<strong>Botão direito</strong> ou <strong>ESC</strong> para cancelar).
        </div>
      </div>
      <button type="button" class="coria-sh-placement-cancel-btn">
        <i class="fas fa-times"></i> Cancelar
      </button>
    `;
    document.body.appendChild(banner);

    const gridSize = Number(canvas.grid?.size || canvas.scene?.grid?.size || 100);
    const gridDist = Number(canvas.scene?.grid?.distance || canvas.grid?.distance || 5);
    const pxW = Math.round(tokWUnits * gridSize);
    const pxH = Math.round(tokHUnits * gridSize);

    const casterTok = kyrion ? globalThis.AltarionAutomationManager?.getActorCanvasToken?.(kyrion) : null;

    let previewContainer = null;
    let rangeRing = null;

    if (window.PIXI) {
      // Subtle 30 ft summoning range circle around Kyrion if present on scene
      if (casterTok?.center) {
        const radiusPx = (30 / Math.max(1, gridDist)) * gridSize;
        rangeRing = new PIXI.Graphics();
        rangeRing.eventMode = "none";
        rangeRing.lineStyle(2.5, 0x6e4a8d, 0.65);
        rangeRing.beginFill(0x381f4d, 0.12);
        rangeRing.drawCircle(casterTok.center.x, casterTok.center.y, radiusPx);
        rangeRing.endFill();
        (canvas.interface || canvas.stage)?.addChild(rangeRing);
      }

      previewContainer = new PIXI.Container();
      previewContainer.eventMode = "none";
      previewContainer.interactiveChildren = false;

      const glowBg = new PIXI.Graphics();
      glowBg.lineStyle(3, 0x7d589b, 0.95);
      glowBg.beginFill(0x381f4d, 0.42);
      glowBg.drawRoundedRect(0, 0, pxW, pxH, 14);
      glowBg.endFill();
      previewContainer.addChild(glowBg);

      try {
        const tex = PIXI.Texture.from(img);
        if (tex) {
          const spr = new PIXI.Sprite(tex);
          spr.width = pxW;
          spr.height = pxH;
          spr.x = 0;
          spr.y = 0;
          spr.alpha = 0.86;
          spr.tint = 0xc9b3dc;
          previewContainer.addChild(spr);
        }
      } catch (_e) {}

      previewContainer.x = casterTok ? casterTok.document.x : 0;
      previewContainer.y = casterTok ? casterTok.document.y : 0;
      (canvas.interface || canvas.stage)?.addChild(previewContainer);
    }

    const snapToGridTopLeft = (worldX, worldY) => {
      try {
        if (typeof canvas.grid?.getTopLeftPoint === "function") {
          const pt = canvas.grid.getTopLeftPoint({ x: worldX, y: worldY });
          if (pt && Number.isFinite(pt.x) && Number.isFinite(pt.y)) {
            return { x: Math.round(pt.x), y: Math.round(pt.y) };
          }
        }
        if (typeof canvas.grid?.getTopLeft === "function") {
          const [gx, gy] = canvas.grid.getTopLeft(worldX, worldY);
          if (Number.isFinite(gx) && Number.isFinite(gy)) {
            return { x: Math.round(gx), y: Math.round(gy) };
          }
        }
      } catch (_e) {}
      return {
        x: Math.floor(worldX / gridSize) * gridSize,
        y: Math.floor(worldY / gridSize) * gridSize
      };
    };

    const getCanvasWorldPos = (clientX, clientY) => {
      if (canvas.stage?.toLocal) {
        const pt = canvas.stage.toLocal({ x: clientX, y: clientY });
        if (pt && Number.isFinite(pt.x) && Number.isFinite(pt.y)) return pt;
      }
      return { x: clientX, y: clientY };
    };

    const distBadgeEl = banner.querySelector("#coria-sh-placement-dist");
    const updateDistBadge = snapped => {
      if (!distBadgeEl || !casterTok?.center) return;
      const destCx = snapped.x + pxW / 2;
      const destCy = snapped.y + pxH / 2;
      const dx = Math.abs(destCx - casterTok.center.x);
      const dy = Math.abs(destCy - casterTok.center.y);
      const ft = Math.round((Math.max(dx, dy) / Math.max(1, gridSize)) * gridDist);
      distBadgeEl.textContent = `${ft} ft`;
      distBadgeEl.classList.toggle("is-out-of-range", ft > 30);
    };

    const onMouseMove = ev => {
      const worldPt = getCanvasWorldPos(ev.clientX, ev.clientY);
      const snapped = snapToGridTopLeft(worldPt.x, worldPt.y);
      if (previewContainer) {
        previewContainer.x = snapped.x;
        previewContainer.y = snapped.y;
      }
      updateDistBadge(snapped);
    };

    const cleanupPlacement = () => {
      window.removeEventListener("pointermove", onMouseMove, true);
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
      if (banner?.parentNode) banner.remove();
      for (const obj of [previewContainer, rangeRing]) {
        if (!obj) continue;
        try {
          obj.parent?.removeChild(obj);
          obj.destroy?.({ children: true });
        } catch (_e) {}
      }
      this._cancelPlacementFn = null;
      try {
        if (wasSheetMaximized && typeof kyrion?.sheet?.maximize === "function") {
          kyrion.sheet.maximize();
        }
      } catch (_e) {}
    };

    const onKeyDown = ev => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        cleanupPlacement();
        ui.notifications?.info?.(`[Shadow Summoning] Posicionamento de ${shadowName} cancelado.`);
      }
    };

    const onPointerDown = async ev => {
      if (banner && banner.contains(ev.target)) return;
      if (ev.button === 2) {
        ev.preventDefault();
        ev.stopPropagation();
        cleanupPlacement();
        ui.notifications?.info?.(`[Shadow Summoning] Posicionamento de ${shadowName} cancelado.`);
        return;
      }
      if (ev.button !== 0) return;

      const boardEl = document.getElementById("board") || canvas?.app?.view;
      if (boardEl && ev.target !== boardEl && !boardEl.contains?.(ev.target)) return;

      ev.preventDefault();
      ev.stopPropagation();

      const worldPt = getCanvasWorldPos(ev.clientX, ev.clientY);
      const dest = snapToGridTopLeft(worldPt.x, worldPt.y);
      cleanupPlacement();

      await this.spawnShadowTokenAt({
        caster: kyrion,
        entry,
        shadowActor,
        item,
        x: dest.x,
        y: dest.y
      });
    };

    banner.querySelector(".coria-sh-placement-cancel-btn")?.addEventListener("click", ev => {
      ev.preventDefault();
      ev.stopPropagation();
      cleanupPlacement();
      ui.notifications?.info?.(`[Shadow Summoning] Posicionamento de ${shadowName} cancelado.`);
    });

    this._cancelPlacementFn = cleanupPlacement;
    window.addEventListener("pointermove", onMouseMove, true);
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
  }

  static async spawnShadowTokenAt({ caster, entry, shadowActor, item = null, x = 0, y = 0 }) {
    if (!shadowActor || !canvas?.scene) return;

    const kyrion = caster || this.getKyrionActor();
    const payload = {
      sceneId: canvas.scene.id,
      shadowEntryId: entry?.id || "",
      shadowActorId: shadowActor.id,
      shadowName: shadowActor.name,
      isLieutenant: Boolean(entry?.isLieutenant),
      casterActorId: kyrion?.id || "",
      casterName: kyrion?.name || "Kyrion",
      x: Number(x || 0),
      y: Number(y || 0)
    };

    // Check if Workshop has an animation configured for Shadow Summoning; if so, play it instead of the built-in fallback
    let playedWorkshopSummonVfx = false;
    const gridSize = Number(canvas.grid?.size || 100);
    const tokW = Math.max(0.5, Number(shadowActor.prototypeToken?.width || 1));
    const tokH = Math.max(0.5, Number(shadowActor.prototypeToken?.height || 1));
    const targetPoint = { x: Number(x) + (tokW * gridSize) / 2, y: Number(y) + (tokH * gridSize) / 2 };
    const summonItem =
      item ||
      kyrion?.items?.find(i => i.type === "feat" && i.name?.trim().toLowerCase() === "shadow summoning") ||
      null;

    try {
      const vfx = globalThis.CoriaWorkshopVfx;
      if (summonItem && kyrion && vfx?.playForItem) {
        const hasConfigured = Boolean(vfx.hasConfiguredAnimationForItem?.(kyrion, summonItem));
        if (hasConfigured) {
          playedWorkshopSummonVfx = true;
        }
      }
    } catch (_e) {}

    payload.skipBuiltInPortalFx = playedWorkshopSummonVfx;

    if (game.user?.isGM) {
      await this._gmSpawnShadowTokenPayload(payload);
    } else if (game.socket && game.users?.activeGM) {
      game.socket.emit(`module.${MODULE_ID}`, {
        type: "coriaShadowHordeSpawnToken",
        params: payload
      });
    } else {
      await this._gmSpawnShadowTokenPayload(payload);
    }

    // Trigger Workshop VFX configured on Shadow Summoning centered on the newly spawned shadow token
    try {
      if (summonItem && kyrion && globalThis.CoriaWorkshopVfx?.playForItem) {
        // Wait briefly for the new token to appear on canvas so dynamic token-size scaling reads the summoned shadow's size!
        setTimeout(() => {
          const spawnedTok =
            (canvas?.tokens?.placeables || []).find(
              t =>
                t.document?.flags?.[MODULE_ID]?.shadowHordeToken?.shadowActorId === shadowActor.id &&
                Math.abs(Number(t.document.x) - Number(x)) <= gridSize * 0.6 &&
                Math.abs(Number(t.document.y) - Number(y)) <= gridSize * 0.6
            ) || null;
          globalThis.CoriaWorkshopVfx.playForItem({
            actor: kyrion,
            item: summonItem,
            targetTokens: spawnedTok ? [spawnedTok] : [],
            targetPoint
          });
        }, 80);
      }
    } catch (_vfxErr) {}

    // Post Shadow-themed invocation chat card
    const img = shadowActor.prototypeToken?.texture?.src || shadowActor.img || DEFAULT_SHADOW_IMG;
    const hpMax = Number(shadowActor.system?.attributes?.hp?.max ?? shadowActor.system?.attributes?.hp?.value ?? 0);
    const acVal = Number(shadowActor.system?.attributes?.ac?.value ?? 10);

    await ChatMessage.create({
      speaker: kyrion ? ChatMessage.getSpeaker({ actor: kyrion }) : ChatMessage.getSpeaker(),
      content: `
        <div class="altarion-aitusa-ward-chat-tag altarion-arcane-armor-chat-card coria-shadow-chat-card">
          <div class="altarion-ward-header coria-shadow-chat-header">
            <i class="fas fa-skull"></i>
            <span>Shadow Summoning — ${escapeHtml(shadowActor.name)}</span>
          </div>
          <div class="altarion-ward-body coria-shadow-chat-body">
            <div style="display:flex; align-items:center; gap:10px; margin-bottom:6px;">
              <img src="${escapeHtml(img)}" style="width:38px; height:38px; border-radius:8px; object-fit:cover; border:1.5px solid #6E4A8D; flex-shrink:0;" />
              <div>
                <strong>${escapeHtml(kyrion?.name || "Kyrion")}</strong> invocou <strong style="color:#d2bae8;">${escapeHtml(
                  shadowActor.name
                )}</strong> das sombras!${entry?.isLieutenant ? ' <span style="color:#eab308; font-weight:800;">(Shadow Lieutenant)</span>' : ""}<br>
                <span style="font-size:0.78rem; color:#b4a2c7;">PV ${hpMax} &bull; CA ${acVal} &bull; Age imediatamente após o turno de ${escapeHtml(
                  kyrion?.name || "Kyrion"
                )}</span>
              </div>
            </div>
            &bull; <strong>Ações &amp; Ataques:</strong> Dê um <strong>clique duplo</strong> no token de <strong>${escapeHtml(
              shadowActor.name
            )}</strong> no mapa para escolher ataques, habilidades ou ações!
          </div>
          <div class="altarion-arcane-armor-btn-row" style="flex-wrap:wrap;">
            <button type="button" class="coria-min-card-btn-secondary coria-sh-summon-another-btn">
              <i class="fas fa-skull"></i> Invocar outra sombra
            </button>
          </div>
        </div>
      `,
      flags: {
        [MODULE_ID]: {
          isShadowHordeChatCard: true
        }
      }
    });
  }

  static async _gmSpawnShadowTokenPayload({
    sceneId,
    shadowEntryId = "",
    shadowActorId = "",
    shadowName = "Sombra",
    isLieutenant = false,
    casterActorId = "",
    casterName = "Kyrion",
    x = 0,
    y = 0,
    skipBuiltInPortalFx = false
  }) {
    const scene = (sceneId && game.scenes?.get(sceneId)) || canvas?.scene;
    const shadowActor = shadowActorId ? game.actors?.get(shadowActorId) : null;
    if (!scene || !shadowActor) return;

    await this.ensureShadowActorOwnership(shadowActor);

    const shadowHordeToken = {
      isShadowHordeToken: true,
      shadowEntryId,
      shadowActorId: shadowActor.id,
      shadowName: shadowActor.name || shadowName,
      isLieutenant: Boolean(isLieutenant),
      casterActorId,
      casterName
    };

    let tokenData = null;
    try {
      if (typeof shadowActor.getTokenDocument === "function") {
        const doc = await shadowActor.getTokenDocument({
          x: Number(x || 0),
          y: Number(y || 0),
          disposition: CONST.TOKEN_DISPOSITIONS?.FRIENDLY ?? 1,
          actorLink: false,
          flags: {
            [MODULE_ID]: {
              shadowHordeToken
            }
          }
        });
        tokenData = doc?.toObject ? doc.toObject() : null;
      }
    } catch (err) {
      console.warn("[Shadow Horde] getTokenDocument fallback:", err);
    }

    if (!tokenData) {
      const proto = shadowActor.prototypeToken?.toObject ? shadowActor.prototypeToken.toObject() : {};
      tokenData = {
        ...proto,
        name: proto.name || shadowActor.name || shadowName,
        actorId: shadowActor.id,
        actorLink: false,
        x: Number(x || 0),
        y: Number(y || 0),
        disposition: CONST.TOKEN_DISPOSITIONS?.FRIENDLY ?? 1,
        flags: foundry.utils.mergeObject(proto.flags || {}, {
          [MODULE_ID]: {
            shadowHordeToken
          }
        })
      };
    }

    await scene.createEmbeddedDocuments("Token", [tokenData]);

    // Broadcast built-in shadow-portal arrival FX ONLY if Workshop did not already play a configured animation
    if (!skipBuiltInPortalFx) {
      const gridSize = Number(scene.grid?.size || 100);
      const tokW = Math.max(0.5, Number(tokenData.width || 1));
      const tokH = Math.max(0.5, Number(tokenData.height || 1));
      const fxParams = {
        sceneId: scene.id,
        cx: Number(x || 0) + (tokW * gridSize) / 2,
        cy: Number(y || 0) + (tokH * gridSize) / 2,
        radius: Math.max(tokW, tokH) * gridSize * 0.72
      };
      this.playLocalShadowPortalFx(fxParams);
      if (game.socket) {
        game.socket.emit(`module.${MODULE_ID}`, {
          type: "coriaShadowHordeSpawnFx",
          params: fxParams
        });
      }
    }
  }

  static async _gmDismissShadowTokenPayload({ sceneId, tokenId }) {
    const scene = (sceneId && game.scenes?.get(sceneId)) || canvas?.scene;
    if (!scene || !tokenId) return;
    const tok = scene.tokens?.get(tokenId);
    if (!tok) return;
    try {
      await scene.deleteEmbeddedDocuments("Token", [tokenId]);
    } catch (err) {
      console.warn("[Shadow Horde] Failed to dismiss shadow token:", err);
    }
  }

  static playLocalShadowPortalFx({ sceneId = "", cx = 0, cy = 0, radius = 72 } = {}) {
    try {
      if (!canvas?.ready || !window.PIXI) return;
      if (sceneId && canvas.scene?.id && canvas.scene.id !== sceneId) return;
      const layer = canvas.primary || canvas.interface || canvas.stage;
      if (!layer) return;

      const fx = new PIXI.Container();
      fx.x = Number(cx || 0);
      fx.y = Number(cy || 0);
      fx.eventMode = "none";
      fx.interactiveChildren = false;

      const tex = PIXI.Texture.from(`modules/${MODULE_ID}/assets/vfx/shadow-summoning/shadow-portal-hd.png`);
      const mainSp = new PIXI.Sprite(tex);
      mainSp.anchor.set(0.5);
      const echoSp = new PIXI.Sprite(tex);
      echoSp.anchor.set(0.5);
      echoSp.tint = 0x7d589b;

      fx.addChild(echoSp);
      fx.addChild(mainSp);

      let mounted = false;
      if (canvas.primary && typeof canvas.primary.addChild === "function") {
        try {
          const tokensSortLayer =
            foundry?.canvas?.groups?.PrimaryCanvasGroup?.SORT_LAYERS?.TOKENS ??
            globalThis.PrimaryCanvasGroup?.SORT_LAYERS?.TOKENS ??
            700;
          fx.elevation = 0;
          fx.sortLayer = tokensSortLayer - 50;
          fx.sort = 0;
          fx.zIndex = 0;
          canvas.primary.addChild(fx);
          if ("sortDirty" in canvas.primary) canvas.primary.sortDirty = true;
          mounted = true;
        } catch (_err) {
          mounted = false;
        }
      }
      if (!mounted) {
        const fallbackLayer = canvas.interface || canvas.stage;
        if (!fallbackLayer) return;
        fallbackLayer.addChild(fx);
      }

      const targetDiameter = Math.max(140, Number(radius || 72) * 2.6);
      const start = performance.now();
      const durationMs = 1150;

      const tick = now => {
        const p = Math.min(1, (now - start) / durationMs);
        const texW = Math.max(1, tex.width || 1024);
        const baseScale = targetDiameter / texW;
        const openEase = p < 0.24 ? 1 - Math.pow(1 - p / 0.24, 3) : 1;
        const closeFade = p < 0.68 ? 1 : Math.pow(Math.max(0, 1 - (p - 0.68) / 0.32), 1.35);
        const pulse = 1 + 0.04 * Math.sin(p * Math.PI * 5);

        mainSp.scale.set(baseScale * (0.18 + 0.88 * openEase) * pulse);
        mainSp.rotation = p * 1.15;
        mainSp.alpha = (p < 0.1 ? p / 0.1 : 1) * closeFade * 0.96;

        echoSp.scale.set(baseScale * (0.24 + 0.94 * openEase));
        echoSp.rotation = -p * 0.82 + 0.4;
        echoSp.alpha = closeFade * 0.42;

        if (p < 1 && fx.parent) {
          requestAnimationFrame(tick);
        } else {
          try {
            fx.parent?.removeChild(fx);
            fx.destroy({ children: true });
          } catch (_e) {}
        }
      };

      requestAnimationFrame(tick);
    } catch (_e) {}
  }

  /* -------------------------------------------------------------------------- */
  /*  Introspection: Extract Attacks & Non-Attack Actions from Shadow Actor     */
  /* -------------------------------------------------------------------------- */

  static _extractItemActivities(item) {
    const raw = item?.system?.activities;
    if (!raw) return [];
    if (typeof raw.values === "function") return Array.from(raw.values()).filter(Boolean);
    if (Array.isArray(raw)) return raw.filter(Boolean);
    if (typeof raw === "object") return Object.values(raw).filter(Boolean);
    return [];
  }

  static _extractAttackDetails(shadowActor, item, activity = null) {
    const rollData =
      (typeof activity?.getRollData === "function" ? activity.getRollData() : null) ||
      (typeof item?.getRollData === "function" ? item.getRollData() : null) ||
      (typeof shadowActor?.getRollData === "function" ? shadowActor.getRollData() : {}) ||
      {};

    // 1. Attack Bonus / To-Hit
    let attackBonus = 0;
    let toHitLabel = "+0";
    try {
      if (activity?.labels?.toHit) {
        toHitLabel = String(activity.labels.toHit).trim();
        const parsed = Number(toHitLabel.replace(/\s+/g, ""));
        if (Number.isFinite(parsed)) attackBonus = parsed;
      } else if (typeof activity?.getAttackData === "function") {
        const { parts, data } = activity.getAttackData() || {};
        if (Array.isArray(parts) && parts.length > 0) {
          const joined = simplifyFormulaClean(parts.join(" + "), data || rollData);
          const parsed = Number(joined.replace(/\s+/g, ""));
          if (Number.isFinite(parsed)) {
            attackBonus = parsed;
            toHitLabel = parsed >= 0 ? `+${parsed}` : `${parsed}`;
          } else if (joined) {
            toHitLabel = /^[+-]/.test(joined) ? joined : `+${joined}`;
          }
        }
      } else {
        // Legacy fallback without dnd5e v5 activity
        const prof = Number(shadowActor?.system?.attributes?.prof ?? 2);
        const abilKey = String(item?.system?.ability || "str").toLowerCase();
        const abilMod = Number(shadowActor?.system?.abilities?.[abilKey]?.mod ?? 0);
        const flatBonus = Number(item?.system?.attack?.bonus || 0) || 0;
        attackBonus = prof + abilMod + flatBonus;
        toHitLabel = attackBonus >= 0 ? `+${attackBonus}` : `${attackBonus}`;
      }
    } catch (_e) {}

    // 2. Attack Type & Range
    const actionType =
      (typeof activity?.getActionType === "function" ? activity.getActionType() : null) ||
      String(item?.system?.actionType || "mwak").toLowerCase();
    const isRanged = actionType === "rwak" || actionType === "rsak" || activity?.attack?.type?.value === "ranged";
    const isSpell = actionType === "msak" || actionType === "rsak" || activity?.attack?.type?.classification === "spell";

    const attackTypeLabel = isSpell
      ? isRanged
        ? "Ataque Mágico à Distância"
        : "Ataque Mágico Corpo a Corpo"
      : isRanged
        ? "Ataque com Arma à Distância"
        : "Ataque Corpo a Corpo";

    const rawRange = activity?.range || item?.system?.range || {};
    const reachVal = Number(rawRange.reach || 0);
    const valRange = Number(rawRange.value || 0);
    const longRange = Number(rawRange.long || 0);
    const units = rawRange.units || "ft";
    let rangeFt = isRanged ? valRange || 30 : reachVal || valRange || 5;
    let rangeLabel = `${rangeFt} ${units}`;
    if (isRanged && longRange > rangeFt) {
      rangeLabel = `${rangeFt}/${longRange} ${units}`;
    }

    // 3. Damage Parts (supports single and multi-part creature attacks!)
    const damageParts = [];
    try {
      if (typeof activity?.getDamageConfig === "function") {
        const dmgCfg = activity.getDamageConfig();
        for (const r of dmgCfg?.rolls || []) {
          const formulaStr = simplifyFormulaClean((r.parts || []).filter(Boolean).join(" + "), r.data || rollData);
          if (!formulaStr) continue;
          const tKey =
            String(r.options?.type || (Array.isArray(r.options?.types) ? r.options.types[0] : "") || "bludgeoning")
              .trim()
              .toLowerCase();
          damageParts.push({
            formula: formulaStr,
            type: tKey || "bludgeoning",
            typeLabel: formatDamageTypeLabel(tKey || "bludgeoning")
          });
        }
      }
    } catch (_e) {}

    if (damageParts.length === 0 && Array.isArray(activity?.labels?.damage)) {
      for (const d of activity.labels.damage) {
        if (!d?.formula) continue;
        const tKey = String(d.damageType || "bludgeoning").trim().toLowerCase();
        damageParts.push({
          formula: simplifyFormulaClean(d.formula, rollData),
          type: tKey,
          typeLabel: formatDamageTypeLabel(tKey)
        });
      }
    }

    if (damageParts.length === 0 && Array.isArray(item?.system?.damage?.parts)) {
      for (const [f, t] of item.system.damage.parts) {
        if (!f) continue;
        const tKey = String(t || "bludgeoning").trim().toLowerCase();
        damageParts.push({
          formula: simplifyFormulaClean(f, rollData),
          type: tKey,
          typeLabel: formatDamageTypeLabel(tKey)
        });
      }
    }

    if (damageParts.length === 0 && item?.system?.damage?.base?.formula) {
      const base = item.system.damage.base;
      const tKey = String(Array.from(base.types || [])[0] || "bludgeoning").trim().toLowerCase();
      damageParts.push({
        formula: simplifyFormulaClean(base.formula, rollData),
        type: tKey,
        typeLabel: formatDamageTypeLabel(tKey)
      });
    }

    const damageSummary =
      damageParts.length > 0
        ? damageParts.map(p => `${p.formula} ${p.typeLabel}`).join(" + ")
        : "Sem dano cadastrado";

    // 4. Critical threshold
    const critCandidates = [20];
    const pushCrit = v => {
      const n = Number(v);
      if (Number.isFinite(n) && n >= 2 && n <= 20) critCandidates.push(n);
    };
    pushCrit(activity?.attack?.critical?.threshold);
    pushCrit(item?.system?.critical?.threshold);
    const critThreshold = Math.min(...critCandidates);

    // 5. Secondary Save on same item (e.g., Wolf knockdown / Poison CON save)
    let secondarySaveNote = "";
    const otherActs = this._extractItemActivities(item).filter(a => a && a !== activity);
    const saveAct = otherActs.find(a => a.type === "save");
    if (saveAct) {
      const dc = saveAct.save?.dc?.value || saveAct.labels?.save || "";
      const abils = Array.from(saveAct.save?.ability || []).map(s => String(s).toUpperCase()).join("/");
      secondarySaveNote = dc
        ? `Efeito adicional: Teste de Resistência ${abils ? `${abils} ` : ""}(CD ${dc})`
        : "Este ataque possui teste de resistência adicional na ficha.";
    }

    return {
      attackBonus,
      toHitLabel,
      attackTypeLabel,
      isRanged,
      isSpell,
      rangeFt,
      longRange,
      rangeLabel,
      damageParts,
      damageSummary,
      critThreshold,
      secondarySaveNote
    };
  }

  static _formatItemUsesLabel(item, activity = null) {
    const uses = activity?.uses?.max ? activity.uses : item?.system?.uses;
    if (!uses) return "";
    const maxVal = Number(uses.max || 0);
    if (maxVal > 0) {
      const spent = Number(uses.spent ?? 0);
      const remaining = Math.max(0, Number(uses.value ?? maxVal - spent));
      return `Usos: ${remaining}/${maxVal}`;
    }
    const rec = item?.system?.uses?.recovery || activity?.uses?.recovery || [];
    const rechargeEntry = Array.isArray(rec) ? rec.find(r => r?.period === "recharge") : null;
    if (rechargeEntry?.formula) {
      return `Recarga ${rechargeEntry.formula}–6`;
    }
    return "";
  }

  static collectShadowActionOptions(shadowActor) {
    const attacks = [];
    const otherActions = [];
    if (!shadowActor?.items) {
      return { attacks, otherActions, basicActions: [...BASIC_SHADOW_ACTIONS] };
    }

    const items = Array.from(shadowActor.items).filter(Boolean);
    for (const item of items) {
      // Skip non-usable pure inventory/class/race metadata
      if (["class", "subclass", "background", "race", "loot", "container", "backpack"].includes(item.type)) {
        continue;
      }

      const activities = this._extractItemActivities(item);
      const attackActivities = activities.filter(a => a.type === "attack");
      const nonAttackActivities = activities.filter(a => a.type !== "attack");
      const descFull = stripHtmlText(item.system?.description?.value || "");
      const descShort = descFull.length > 260 ? `${descFull.slice(0, 257)}...` : descFull;
      const itemActType = String(item.system?.activation?.type || "").toLowerCase();

      // A. Register every Attack Activity
      if (attackActivities.length > 0) {
        for (const act of attackActivities) {
          const details = this._extractAttackDetails(shadowActor, item, act);
          const actLabelRaw = String(act.activation?.type || itemActType || "action").toLowerCase();
          const activationLabel = ACTIVATION_LABELS[actLabelRaw] || "Ação";
          const suffix =
            attackActivities.length > 1 && act.name && act.name.toLowerCase() !== "attack"
              ? ` (${act.name})`
              : "";
          attacks.push({
            key: `atk:${item.id}:${act.id || "0"}`,
            kind: "attack",
            item,
            activity: act,
            name: `${item.name}${suffix}`,
            img: item.img || DEFAULT_SHADOW_IMG,
            activationLabel,
            usesLabel: this._formatItemUsesLabel(item, act),
            description: descShort,
            descriptionFull: descFull,
            ...details
          });
        }
      } else if (["mwak", "rwak", "msak", "rsak"].includes(String(item.system?.actionType || "").toLowerCase())) {
        // Legacy fallback item with actionType attack
        const details = this._extractAttackDetails(shadowActor, item, null);
        attacks.push({
          key: `atk:${item.id}:legacy`,
          kind: "attack",
          item,
          activity: null,
          name: item.name,
          img: item.img || DEFAULT_SHADOW_IMG,
          activationLabel: ACTIVATION_LABELS[itemActType] || "Ação",
          usesLabel: this._formatItemUsesLabel(item, null),
          description: descShort,
          descriptionFull: descFull,
          ...details
        });
      }

      // B. Register Non-Attack Usable Actions, Spells & Special Abilities
      if (nonAttackActivities.length > 0) {
        for (const act of nonAttackActivities) {
          const actType = String(act.activation?.type || itemActType || "").toLowerCase();
          // Skip purely passive activities unless it's a spell or has save/damage/heal/utility
          const hasActiveType = Boolean(actType && actType !== "none");
          const isExplicitEffect = ["save", "heal", "damage", "utility", "check", "summon", "enchant", "cast"].includes(
            act.type
          );
          if (!hasActiveType && !isExplicitEffect && item.type !== "spell") continue;

          const suffix =
            (activities.length > 1 && act.name && act.name.toLowerCase() !== item.name.toLowerCase())
              ? ` (${act.name})`
              : "";

          const badges = [];
          if (item.type === "spell") {
            const lvl = Number(item.system?.level || 0);
            badges.push(lvl === 0 ? "Truque" : `Magia Nv ${lvl}`);
          }
          if (act.type === "save") {
            const dc = act.save?.dc?.value || "";
            const abils = Array.from(act.save?.ability || []).map(s => String(s).toUpperCase()).join("/");
            badges.push(`Save ${abils}${dc ? ` CD ${dc}` : ""}`);
          } else if (act.type === "heal") {
            badges.push("Cura");
          } else if (act.type === "damage") {
            badges.push("Dano");
          }
          const usesLbl = this._formatItemUsesLabel(item, act);
          if (usesLbl) badges.push(usesLbl);

          const affectsType = String(act.target?.affects?.type || item.system?.target?.affects?.type || "").toLowerCase();
          const needsTarget =
            ["creature", "enemy", "ally", "creatureorobject", "any"].includes(affectsType) || act.type === "save";

          otherActions.push({
            key: `act:${item.id}:${act.id || "0"}`,
            kind: "action",
            item,
            activity: act,
            name: `${item.name}${suffix}`,
            img: item.img || DEFAULT_SHADOW_IMG,
            activationLabel: ACTIVATION_LABELS[actType] || (item.type === "spell" ? "Magia" : "Habilidade"),
            badges,
            needsTarget,
            description: descShort || "Executa esta habilidade/ação da ficha da sombra.",
            descriptionFull: descFull
          });
        }
      } else if (attackActivities.length === 0) {
        // Items with no activities (e.g., Multiattack or plain action feat or spell)
        const isUsableAction =
          (itemActType && itemActType !== "none") ||
          item.type === "spell" ||
          item.name?.trim().toLowerCase().includes("multiattack") ||
          item.name?.trim().toLowerCase().includes("ataque múltiplo");
        if (!isUsableAction) continue;

        const badges = [];
        if (item.type === "spell") {
          const lvl = Number(item.system?.level || 0);
          badges.push(lvl === 0 ? "Truque" : `Magia Nv ${lvl}`);
        }
        const usesLbl = this._formatItemUsesLabel(item, null);
        if (usesLbl) badges.push(usesLbl);

        otherActions.push({
          key: `act:${item.id}:plain`,
          kind: "action",
          item,
          activity: null,
          name: item.name,
          img: item.img || DEFAULT_SHADOW_IMG,
          activationLabel: ACTIVATION_LABELS[itemActType] || (item.type === "spell" ? "Magia" : "Ação"),
          badges,
          needsTarget: false,
          description: descShort || "Executa esta ação da ficha da sombra.",
          descriptionFull: descFull
        });
      }
    }

    return {
      attacks,
      otherActions,
      basicActions: [...BASIC_SHADOW_ACTIONS]
    };
  }

  /* -------------------------------------------------------------------------- */
  /*  Double-Click Dialog on Summoned Shadow Token (Attacks & Other Actions)    */
  /* -------------------------------------------------------------------------- */

  static async openShadowTokenActionDialog(shadowToken) {
    if (!shadowToken) return;
    const rawFlag = shadowToken.document?.flags?.[MODULE_ID]?.shadowHordeToken;
    const matchedEntry = this.resolveShadowEntryForToken(shadowToken);
    if (!rawFlag?.isShadowHordeToken && !this.isShadowHordeToken(shadowToken)) return;

    const baseShadowActorId =
      rawFlag?.shadowActorId || shadowToken.document?.actorId || shadowToken.actor?.id || "";
    const defaultKyrion = this.getKyrionActor();
    const tokenFlag = rawFlag?.isShadowHordeToken
      ? rawFlag
      : {
          isShadowHordeToken: true,
          shadowEntryId: matchedEntry?.id || "",
          shadowActorId: baseShadowActorId,
          shadowName: shadowToken.name || shadowToken.actor?.name || "Sombra",
          isLieutenant: Boolean(matchedEntry?.isLieutenant),
          casterActorId: defaultKyrion?.id || "",
          casterName: defaultKyrion?.name || "Kyrion"
        };

    const shadowActor = shadowToken.actor || (baseShadowActorId ? game.actors?.get(baseShadowActorId) : null);
    if (!shadowActor) {
      ui.notifications?.warn?.("[Shadow Horde] Não foi possível localizar a ficha desta sombra.");
      return;
    }

    const kyrion =
      (tokenFlag.casterActorId && game.actors?.get(tokenFlag.casterActorId)) || defaultKyrion;

    if (!game.user?.isGM && !shadowActor.isOwner && !kyrion?.isOwner) {
      ui.notifications?.warn?.(
        `Apenas ${tokenFlag.casterName || "Kyrion"} ou o Mestre podem comandar ${shadowToken.name || shadowActor.name}.`
      );
      return;
    }

    const AM = globalThis.AltarionAutomationManager;
    const { attacks, otherActions, basicActions } = this.collectShadowActionOptions(shadowActor);
    const allOptions = [...attacks, ...otherActions, ...basicActions];
    const optionByKey = new Map(allOptions.map(o => [o.key, o]));
    const defaultOption = allOptions[0];

    const tokenName = shadowToken.name || shadowActor.name || "Sombra";
    const tokenImg = shadowToken.document?.texture?.src || shadowActor.img || DEFAULT_SHADOW_IMG;
    const hpVal = Number(shadowActor.system?.attributes?.hp?.value ?? 0);
    const hpMax = Number(shadowActor.system?.attributes?.hp?.max ?? hpVal);
    const acVal = Number(shadowActor.system?.attributes?.ac?.value ?? 10);
    const walkSpeed = Number(shadowActor.system?.attributes?.movement?.walk ?? 30);

    // Build candidate targets on active scene (excluding this shadow token itself)
    const currentUserTargetIds = new Set(Array.from(game.user?.targets || []).map(t => t.id));
    const placeables = (canvas?.tokens?.placeables || []).filter(t => {
      if (!t?.actor) return false;
      if (t.id === shadowToken.id) return false;
      if (t.document?.flags?.[MODULE_ID]?.summonData?.isCoriaSummonToken) return false;
      return true;
    });

    const candidates = placeables
      .map(tok => {
        const distFt = AM?.getTokenDistanceFt ? AM.getTokenDistanceFt(shadowToken, tok) : null;
        const isTargeted = currentUserTargetIds.has(tok.id);
        return {
          token: tok,
          tokenId: tok.id,
          actor: tok.actor,
          uuid: tok.actor?.uuid || tok.document?.uuid || "",
          name: tok.name || tok.actor.name,
          img: tok.document?.texture?.src || tok.actor.img || "icons/svg/mystery-man.svg",
          ac: Number(tok.actor?.system?.attributes?.ac?.value ?? 10),
          distFt,
          isTargeted
        };
      })
      .sort((a, b) => {
        if (a.isTargeted !== b.isTargeted) return a.isTargeted ? -1 : 1;
        return (a.distFt ?? 999) - (b.distFt ?? 999);
      });

    const preselectedTokenId = candidates[0]?.tokenId || "";

    const buildSelectOptionsHtml = () => {
      const groups = [];
      if (attacks.length > 0) {
        groups.push(
          `<optgroup label="⚔️ Ataques (${attacks.length})">${attacks
            .map(
              o =>
                `<option value="${escapeHtml(o.key)}" ${o.key === defaultOption.key ? "selected" : ""}>${escapeHtml(
                  o.name
                )} (${escapeHtml(o.toHitLabel)} | ${escapeHtml(o.damageSummary)})</option>`
            )
            .join("")}</optgroup>`
        );
      }
      if (otherActions.length > 0) {
        groups.push(
          `<optgroup label="✨ Outras Ações &amp; Habilidades (${otherActions.length})">${otherActions
            .map(
              o =>
                `<option value="${escapeHtml(o.key)}" ${o.key === defaultOption.key ? "selected" : ""}>${escapeHtml(
                  o.name
                )} [${escapeHtml(o.activationLabel)}]</option>`
            )
            .join("")}</optgroup>`
        );
      }
      groups.push(
        `<optgroup label="🛡️ Ações Básicas de Combate">${basicActions
          .map(
            o =>
              `<option value="${escapeHtml(o.key)}" ${o.key === defaultOption.key ? "selected" : ""}>${escapeHtml(
                o.name
              )}</option>`
          )
          .join("")}</optgroup>`
      );
      return groups.join("");
    };

    const buildTargetsHtml = (reachFt = 5, allowNone = false) => {
      if (candidates.length === 0) {
        return `<div class="coria-sh-no-targets">Nenhum outro token encontrado nesta cena.</div>`;
      }
      const noneRow = allowNone
        ? `
          <label class="coria-sh-target-row" data-token-id="">
            <div class="coria-sh-target-left">
              <input type="radio" name="coriaShadowTargetToken" value="" ${!currentUserTargetIds.size ? "checked" : ""} />
              <div class="coria-sh-target-none-ico"><i class="fas fa-ban"></i></div>
              <div class="coria-sh-target-text">
                <strong>Sem alvo específico</strong>
                <span>Executar ação diretamente</span>
              </div>
            </div>
          </label>
        `
        : "";

      const rows = candidates
        .map(c => {
          const inReach = c.distFt !== null && c.distFt <= Math.max(5, reachFt);
          const distBadge =
            c.distFt !== null
              ? `<span class="coria-sh-dist-badge ${inReach ? "is-in-reach" : ""}">${c.distFt} ft</span>`
              : "";
          const checked = allowNone
            ? c.isTargeted && c.tokenId === preselectedTokenId
            : c.tokenId === preselectedTokenId;

          return `
            <label class="coria-creature-pick-row coria-sh-target-row ${
              c.isTargeted ? "is-targeted" : ""
            }" data-token-id="${escapeHtml(c.tokenId)}">
              <div class="coria-sh-target-left">
                <input type="radio" name="coriaShadowTargetToken" value="${escapeHtml(c.tokenId)}" ${
                  checked ? "checked" : ""
                } />
                <img src="${escapeHtml(c.img)}" class="coria-sh-target-img" alt="" />
                <div class="coria-sh-target-text">
                  <strong>${escapeHtml(c.name)}</strong>
                  ${
                    c.isTargeted
                      ? `<span class="coria-sh-targeted-lbl"><i class="fas fa-crosshairs"></i> Alvo Atual</span>`
                      : ""
                  }
                </div>
              </div>
              <div class="coria-sh-target-right">${distBadge}</div>
            </label>
          `;
        })
        .join("");

      return noneRow + rows;
    };

    const buildOptionPreviewHtml = opt => {
      if (!opt) return "";
      if (opt.kind === "attack") {
        return `
          <div class="coria-sh-opt-preview">
            <img src="${escapeHtml(opt.img)}" class="coria-sh-opt-ico" alt="" />
            <div class="coria-sh-opt-info">
              <div class="coria-sh-opt-meta-row">
                <span class="coria-sh-badge is-atk"><i class="fas fa-crosshairs"></i> Ataque ${escapeHtml(
                  opt.toHitLabel
                )}</span>
                <span class="coria-sh-badge is-dmg"><i class="fas fa-burst"></i> ${escapeHtml(
                  opt.damageSummary
                )}</span>
                <span class="coria-sh-badge"><i class="fas fa-ruler"></i> ${escapeHtml(opt.rangeLabel)}</span>
                ${opt.usesLabel ? `<span class="coria-sh-badge is-uses">${escapeHtml(opt.usesLabel)}</span>` : ""}
              </div>
              <div class="coria-sh-opt-sub">${escapeHtml(opt.attackTypeLabel)}${
                opt.secondarySaveNote ? ` &bull; <strong style="color:#f0abfc;">${escapeHtml(opt.secondarySaveNote)}</strong>` : ""
              }</div>
              ${opt.description ? `<div class="coria-sh-opt-desc">${escapeHtml(opt.description)}</div>` : ""}
            </div>
          </div>
        `;
      }

      const badgesHtml = (opt.badges || [])
        .map(b => `<span class="coria-sh-badge">${escapeHtml(b)}</span>`)
        .join("");

      return `
        <div class="coria-sh-opt-preview">
          <img src="${escapeHtml(opt.img)}" class="coria-sh-opt-ico" alt="" />
          <div class="coria-sh-opt-info">
            <div class="coria-sh-opt-meta-row">
              <span class="coria-sh-badge is-act">${escapeHtml(opt.activationLabel)}</span>
              ${badgesHtml}
            </div>
            <div class="coria-sh-opt-desc">${escapeHtml(opt.description || opt.summary || "")}</div>
          </div>
        </div>
      `;
    };

    const d = createV2Dialog(
      {
        title: `${tokenName} — Ações da Sombra`,
        content: `
          <div class="coria-sh-action-root">
            <div class="coria-sh-action-header">
              <img src="${escapeHtml(tokenImg)}" class="coria-sh-action-portrait" alt="" />
              <div class="coria-sh-action-title-wrap">
                <h3>${escapeHtml(tokenName)}</h3>
                <div class="coria-sh-action-vitals">
                  <span><i class="fas fa-heart"></i> PV <strong>${hpVal}/${hpMax}</strong></span>
                  <span><i class="fas fa-shield-halved"></i> CA <strong>${acVal}</strong></span>
                  <span><i class="fas fa-shoe-prints"></i> <strong>${walkSpeed} ft</strong></span>
                </div>
              </div>
              <div class="coria-sh-action-quick-btns">
                <button type="button" class="coria-sh-mini-btn" id="coria-sh-open-token-sheet" title="Abrir ficha completa desta sombra">
                  <i class="fas fa-scroll"></i> Ficha
                </button>
                <button type="button" class="coria-sh-mini-btn is-danger" id="coria-sh-dismiss-token" title="Dispensar esta sombra do mapa">
                  <i class="fas fa-wind"></i> Dispensar
                </button>
              </div>
            </div>

            <div class="coria-sh-field-group">
              <label class="coria-sh-field-label" for="coria-sh-action-select">
                <i class="fas fa-hand-sparkles"></i> Selecione o Ataque ou Ação da Sombra:
              </label>
              <select id="coria-sh-action-select" class="coria-sh-select">
                ${buildSelectOptionsHtml()}
              </select>
              <div id="coria-sh-opt-preview-host">
                ${buildOptionPreviewHtml(defaultOption)}
              </div>
            </div>

            <div id="coria-sh-vfx-variant-group" class="coria-sh-field-group" style="display:none;">
              <label class="coria-sh-field-label" for="coria-sh-vfx-variant-select">
                <i class="fas fa-film"></i> Versão do VFX — Shadow Strike (Osiris):
              </label>
              <select id="coria-sh-vfx-variant-select" class="coria-sh-select">
                ${OSIRIS_SHADOW_STRIKE_VARIANT_LIST.map(
                  v => `<option value="${escapeHtml(v.id)}">${escapeHtml(v.label)}</option>`
                ).join("")}
              </select>
              <div id="coria-sh-vfx-variant-hint" style="font-size:0.72rem; color:#c4b5fd; margin-top:4px; line-height:1.3;"></div>
            </div>

            <div id="coria-sh-target-section" class="coria-sh-field-group">
              <label class="coria-sh-field-label" id="coria-sh-target-label">
                <i class="fas fa-crosshairs"></i> Selecione o Alvo (passe o mouse para destacar no mapa):
              </label>
              <div class="coria-sh-target-list" id="coria-sh-target-list">
                ${buildTargetsHtml(defaultOption?.rangeFt || 5, defaultOption?.kind !== "attack")}
              </div>
            </div>

            <div id="coria-sh-attack-controls">
              <div id="coria-sh-inherited-atk-banner" style="display:none; font-size:0.76rem; color:#86efac; margin-bottom:7px; padding:5px 8px; border-radius:6px; background:rgba(20,83,45,0.28); border:1px solid rgba(74,222,128,0.38); line-height:1.35;"></div>
              <div class="coria-sh-field-group">
                <label class="coria-sh-field-label" for="coria-sh-sit-bonus">
                  Bônus Situacional no Ataque (opcional — ex.: +1d4, +2):
                </label>
                <input type="text" id="coria-sh-sit-bonus" class="coria-sh-input" placeholder="Ex.: +1d4, +2, -1d4" />
              </div>

              <div class="coria-sh-rollmode-row">
                <label class="coria-sh-rollmode-pill is-normal">
                  <input type="radio" name="coriaShadowRollMode" value="normal" checked />
                  <span>Normal</span>
                </label>
                <label class="coria-sh-rollmode-pill is-adv">
                  <input type="radio" name="coriaShadowRollMode" value="advantage" />
                  <span>Vantagem</span>
                </label>
                <label class="coria-sh-rollmode-pill is-dis">
                  <input type="radio" name="coriaShadowRollMode" value="disadvantage" />
                  <span>Desvantagem</span>
                </label>
              </div>
            </div>
          </div>
        `,
        buttons: {
          execute: {
            icon: '<i class="fas fa-crosshairs"></i>',
            label:
              defaultOption.kind === "attack"
                ? `Atacar com ${defaultOption.name}`
                : `Usar ${defaultOption.name}`,
            callback: async html => {
              AM?.clearAllTokenHoverRings?.();
              const root = html instanceof HTMLElement ? html : html?.[0];
              const selectedKey = root?.querySelector("#coria-sh-action-select")?.value || defaultOption.key;
              const opt = optionByKey.get(selectedKey) || defaultOption;
              const chosenTokId = root?.querySelector('input[name="coriaShadowTargetToken"]:checked')?.value || "";
              const targetCand = chosenTokId ? candidates.find(c => c.tokenId === chosenTokId) || null : null;

              if (opt.kind === "attack") {
                const effTarget = targetCand || candidates[0];
                if (!effTarget) {
                  ui.notifications?.warn?.(`[${tokenName}] Nenhum alvo disponível na cena para atacar.`);
                  return;
                }
                const rollMode =
                  root?.querySelector('input[name="coriaShadowRollMode"]:checked')?.value || "normal";
                const situationalBonus = String(root?.querySelector("#coria-sh-sit-bonus")?.value || "").trim();

                await this.executeShadowTokenAttack({
                  kyrion,
                  shadowToken,
                  shadowActor,
                  option: opt,
                  targetCand: effTarget,
                  rollMode,
                  situationalBonus
                });
              } else if (opt.kind === "action") {
                await this.executeShadowTokenAbility({
                  kyrion,
                  shadowToken,
                  shadowActor,
                  option: opt,
                  targetCand
                });
              } else {
                await this.executeShadowBasicAction({
                  kyrion,
                  shadowToken,
                  shadowActor,
                  option: opt,
                  targetCand
                });
              }
            }
          },
          cancel: {
            icon: '<i class="fas fa-times"></i>',
            label: "Cancelar",
            callback: () => AM?.clearAllTokenHoverRings?.()
          }
        },
        default: "execute",
        render: html => {
          const root = html instanceof HTMLElement ? html : html?.[0];
          if (!root) return;

          const themeOwner = kyrion || shadowActor;
          const perShadowKey = `shadow-action:${baseShadowActorId || shadowActor.id}`;
          if (themeOwner) {
            CoriaWindowThemeManager.bindCustomTheme(themeOwner, root, {
              themeKey: perShadowKey,
              profileKey: "shadow-action",
              windowLabel: `${shadowActor.name || tokenName} — Sombra`,
              subtitleNote: `Tema individual salvo exclusivamente para "${shadowActor.name || tokenName}".`
            });
          }

          const selectEl = root.querySelector("#coria-sh-action-select");
          const previewHost = root.querySelector("#coria-sh-opt-preview-host");
          const vfxVariantGroup = root.querySelector("#coria-sh-vfx-variant-group");
          const vfxVariantSelect = root.querySelector("#coria-sh-vfx-variant-select");
          const vfxVariantHint = root.querySelector("#coria-sh-vfx-variant-hint");
          const targetSection = root.querySelector("#coria-sh-target-section");
          const targetLabel = root.querySelector("#coria-sh-target-label");
          const targetList = root.querySelector("#coria-sh-target-list");
          const attackControls = root.querySelector("#coria-sh-attack-controls");
          const inheritedBanner = root.querySelector("#coria-sh-inherited-atk-banner");
          const execBtn = root.querySelector('button[data-button="execute"], button[data-action="execute"]');
          if (execBtn) execBtn.classList.add("coria-sh-exec-btn");

          if (vfxVariantSelect) {
            vfxVariantSelect.value = getSelectedOsirisShadowStrikeVariant({ kyrionActor: kyrion });
            vfxVariantSelect.addEventListener("change", async () => {
              const nextVariant = await setSelectedOsirisShadowStrikeVariant(vfxVariantSelect.value, {
                kyrionActor: kyrion
              });
              const chosenSpec = OSIRIS_SHADOW_STRIKE_VARIANT_LIST.find(v => v.id === nextVariant);
              if (chosenSpec) {
                ui.notifications?.info?.(`[Shadow Strike] VFX definido para: ${chosenSpec.shortLabel}`);
              }
            });
          }

          const syncUiForOption = opt => {
            if (!opt) return;
            if (previewHost) previewHost.innerHTML = buildOptionPreviewHtml(opt);

            const isOsirisStrike = isOsirisShadowStrikeAttack(shadowActor, opt.item || opt.name, {
              token: shadowToken
            });
            if (vfxVariantGroup) {
              vfxVariantGroup.style.display = isOsirisStrike ? "" : "none";
              if (isOsirisStrike && vfxVariantSelect) {
                vfxVariantSelect.value = getSelectedOsirisShadowStrikeVariant({ kyrionActor: kyrion });
              }
              if (isOsirisStrike && vfxVariantHint) {
                const hasWsOverride = Boolean(
                  globalThis.CoriaWorkshopVfx?.hasExplicitWorkshopOverride?.(
                    shadowActor,
                    opt.item || { name: opt.name }
                  )
                );
                vfxVariantHint.textContent = hasWsOverride
                  ? "Animação personalizada salva na Coria Workshop está ativa para esta sombra (prevalece sobre o seletor rápido)."
                  : "Troca instantaneamente entre as 3 versões do Osiris (ou personalize livremente na Coria Workshop).";
              }
            }

            const isAtk = opt.kind === "attack";
            const showTargets = isAtk || Boolean(opt.needsTarget);

            if (attackControls) attackControls.style.display = isAtk ? "" : "none";
            if (targetSection) targetSection.style.display = showTargets ? "" : "none";

            if (inheritedBanner) {
              if (isAtk && typeof AM?.collectInheritedCasterAttackBonuses === "function") {
                const inhPrev = AM.collectInheritedCasterAttackBonuses({
                  caster: kyrion,
                  summonActor: shadowActor,
                  isMelee: !opt.isRanged,
                  isSpell: Boolean(opt.isSpell)
                });
                const tags = [
                  ...(inhPrev.labels || []),
                  ...(inhPrev.advantageSources || []).map(s => `${s.label} (Vantagem)`)
                ];
                if (tags.length > 0) {
                  const ownerLabel = kyrion?.name ? `${kyrion.name} / Sombra` : "Sombra";
                  inheritedBanner.innerHTML = `<i class="fas fa-sparkles"></i> Bônus de ataque ativos (${escapeHtml(ownerLabel)}): <strong>${escapeHtml(tags.join(", "))}</strong>`;
                  inheritedBanner.style.display = "block";
                } else {
                  inheritedBanner.style.display = "none";
                }
              } else {
                inheritedBanner.style.display = "none";
              }
            }

            if (showTargets && targetList) {
              const prevSelected = targetList.querySelector('input[name="coriaShadowTargetToken"]:checked')?.value;
              targetList.innerHTML = buildTargetsHtml(opt.rangeFt || (opt.basicType === "help" ? 5 : 30), !isAtk);
              if (prevSelected) {
                const match = targetList.querySelector(
                  `input[name="coriaShadowTargetToken"][value="${CSS.escape(prevSelected)}"]`
                );
                if (match) match.checked = true;
              }
              AM?.bindTokenHoverHighlightListeners?.(targetList, ".coria-creature-pick-row");
            }

            if (targetLabel) {
              targetLabel.innerHTML = isAtk
                ? '<i class="fas fa-crosshairs"></i> Selecione o Alvo do Ataque (passe o mouse para destacar no mapa):'
                : '<i class="fas fa-crosshairs"></i> Selecione o Alvo da Ação (opcional — passe o mouse para destacar):';
            }

            if (execBtn) {
              const labelText = isAtk
                ? `Atacar com ${opt.name}`
                : opt.kind === "basic"
                  ? `Executar ${opt.name}`
                  : `Usar ${opt.name}`;
              const iconCls = isAtk ? "fas fa-crosshairs" : opt.kind === "basic" ? "fas fa-shield-halved" : "fas fa-sparkles";
              execBtn.innerHTML = `<i class="${iconCls}"></i> <span>${escapeHtml(labelText)}</span>`;
            }
          };

          syncUiForOption(defaultOption);

          selectEl?.addEventListener("change", () => {
            const opt = optionByKey.get(selectEl.value);
            syncUiForOption(opt);
          });

          // Open shadow token's full NPC sheet
          root.querySelector("#coria-sh-open-token-sheet")?.addEventListener("click", ev => {
            ev.preventDefault();
            ev.stopPropagation();
            AM?.clearAllTokenHoverRings?.();
            try {
              d.close();
            } catch (_e) {}
            shadowActor.sheet?.render(true);
          });

          // Dismiss shadow token from scene
          root.querySelector("#coria-sh-dismiss-token")?.addEventListener("click", async ev => {
            ev.preventDefault();
            ev.stopPropagation();
            AM?.clearAllTokenHoverRings?.();
            const confirmed = await foundry.applications.api.DialogV2.confirm({
              window: { title: `Dispensar ${tokenName}` },
              classes: ["coria-dialog", "coria-shadow-horde-dialog"],
              content: `<p>Deseja remover <strong>${escapeHtml(tokenName)}</strong> do mapa e retorná-la às sombras?</p>`,
              yes: { label: "Dispensar", icon: "fas fa-wind" },
              no: { label: "Cancelar", icon: "fas fa-times" }
            }).catch(() => false);
            if (!confirmed) return;
            try {
              d.close();
            } catch (_e) {}
            const payload = { sceneId: shadowToken.scene?.id || canvas?.scene?.id, tokenId: shadowToken.id };
            if (game.user?.isGM || shadowToken.document?.isOwner) {
              await this._gmDismissShadowTokenPayload(payload);
            } else if (game.socket && game.users?.activeGM) {
              game.socket.emit(`module.${MODULE_ID}`, {
                type: "coriaShadowHordeDismissToken",
                params: payload
              });
            }
            ui.notifications?.info?.(`[Shadow Horde] ${tokenName} retornou às sombras.`);
          });
        },
        close: () => {
          AM?.clearAllTokenHoverRings?.();
        }
      },
      {
        classes: ["coria-dialog", "coria-shadow-horde-dialog", "coria-shadow-action-dialog"],
        width: 500,
        height: 710,
        minWidth: 360,
        minHeight: 360,
        resizable: true,
        persistSizeKey: "shadow-action"
      }
    );

    d.render(true);
  }

  /* -------------------------------------------------------------------------- */
  /*  Execution: Shadow Attack, Non-Attack Ability, and Basic Actions           */
  /* -------------------------------------------------------------------------- */

  static async executeShadowTokenAttack({
    kyrion,
    shadowToken,
    shadowActor,
    option,
    targetCand,
    rollMode = "normal",
    situationalBonus = ""
  }) {
    const AM = globalThis.AltarionAutomationManager;
    if (!shadowActor || !option || !targetCand?.actor || !AM) return;

    const tokenName = shadowToken?.name || shadowActor.name || "Sombra";
    const displayLabel = `${tokenName} — ${option.name}`;
    const img = option.img || shadowToken?.document?.texture?.src || shadowActor.img || DEFAULT_SHADOW_IMG;

    // Target enemy on canvas so dnd5e & reactions see it
    if (targetCand.token?.setTarget) {
      try {
        targetCand.token.setTarget(true, { user: game.user, releaseOthers: true, groupSelection: false });
      } catch (_e) {}
    }

    const ownerKyrion = kyrion || this.getKyrionActor?.() || AM.resolveSummonOwnerActor?.(shadowActor) || null;
    const isMeleeAtk = !option.isRanged;
    const isSpellAtk = Boolean(option.isSpell);

    // Collect inherited attack-roll bonuses & one-shot advantage sources from Kyrion and the shadow (Bless, Bane, Silvery Barbs, etc.)
    const inheritedAtk =
      AM.collectInheritedCasterAttackBonuses?.({
        caster: ownerKyrion,
        summonActor: shadowActor,
        isMelee: isMeleeAtk,
        isSpell: isSpellAtk
      }) || { exprs: [], labels: [], advantageSources: [] };

    // Resolve Advantage / Disadvantage (including Blur & Silvery Barbs / Fated Step)
    let hasAdv = rollMode === "advantage";
    let hasDis = rollMode === "disadvantage";
    if (AM.hasStatus?.(targetCand.actor, "blur") && !AM.getActorBlurImmunityReason?.(shadowActor)) {
      hasDis = true;
      ui.notifications?.info?.(
        `[Blur] ${targetCand.actor.name} está borrado (Blur) — Desvantagem aplicada ao ataque de ${tokenName}!`
      );
    }
    if (!hasAdv && inheritedAtk.advantageSources.length > 0) {
      const advSrc = inheritedAtk.advantageSources[0];
      hasAdv = true;
      await AM.removeStatusEffect?.(advSrc.actor, advSrc.statusId, { allowGmRelay: true });
      ui.notifications?.info?.(
        `[${advSrc.label}] Vantagem aplicada ao ataque de ${tokenName}!`
      );
    }
    const effectiveRollMode = hasAdv && !hasDis ? "advantage" : hasDis && !hasAdv ? "disadvantage" : "normal";

    const atkBonus = Number(option.attackBonus || 0);
    const modSign = atkBonus >= 0 ? `+ ${atkBonus}` : `- ${Math.abs(atkBonus)}`;

    let sitExpr = "";
    const cleanSit = String(situationalBonus || "").trim();
    if (cleanSit) {
      sitExpr = /^[+-]/.test(cleanSit) ? cleanSit : `+ ${cleanSit}`;
    }

    const rollData = shadowActor.getRollData?.() || {};

    const primaryDmg = option.damageParts?.[0] || {
      formula: "1d6",
      type: "necrotic",
      typeLabel: "Necrotic"
    };
    const inherited =
      AM.collectInheritedCasterDamageBonuses?.({
        caster: ownerKyrion,
        summonActor: shadowActor,
        summonToken: shadowToken,
        targetActor: targetCand.actor,
        targetToken: targetCand.token || null,
        isMelee: isMeleeAtk,
        isSpell: isSpellAtk,
        primaryDamageType: primaryDmg.type
      }) || { critThreshold: 20, critReasons: [], bonusParts: [], labels: [] };
    const effectiveCritThreshold = Math.min(Number(option.critThreshold || 20), Number(inherited.critThreshold || 20));

    const rollRes = await AM.rollSummonD20Attack({
      effectiveRollMode,
      critThreshold: effectiveCritThreshold,
      modSign,
      bonusExprs: inheritedAtk.exprs,
      sitExpr,
      cleanSit,
      rollData,
      label: displayLabel
    });
    const atkRoll = rollRes.roll;
    sitExpr = rollRes.usedSitExpr;

    const d20Term =
      atkRoll.terms?.find(t => t?.faces === 20) ||
      atkRoll.dice?.find(d => d?.faces === 20) ||
      null;
    const nat = Number(
      d20Term?.results?.find(r => r.active)?.result ??
        d20Term?.results?.[0]?.result ??
        10
    );
    const total = Number(atkRoll.total ?? 10);
    const targetAc = Number(targetCand.actor?.system?.attributes?.ac?.value ?? targetCand.ac ?? 10);

    const baseDamageParts =
      Array.isArray(option.damageParts) && option.damageParts.length > 0 ? [...option.damageParts] : [primaryDmg];
    const combinedDamageParts = [...baseDamageParts, ...inherited.bonusParts];

    const summonAttackContext = {
      summonType: "shadow-horde",
      theme: "shadow",
      tokenName: displayLabel,
      shadowName: tokenName,
      attackName: option.name,
      img,
      casterActorId: kyrion?.id || shadowActor.id,
      casterName: kyrion?.name || "Kyrion",
      shadowActorId: shadowActor.id,
      shadowTokenId: shadowToken?.id || "",
      shadowItemId: option.item?.id || "",
      slotLevel: 1,
      critThreshold: effectiveCritThreshold,
      critReasons: inherited.critReasons,
      isMelee: isMeleeAtk,
      isSpell: isSpellAtk,
      damageFormula: primaryDmg.formula,
      damageType: primaryDmg.type,
      damageTypeLabel: primaryDmg.typeLabel,
      damageParts: combinedDamageParts,
      inheritedBonusLabels: inherited.labels,
      secondarySaveNote: option.secondarySaveNote || "",
      targetUuid: targetCand.uuid,
      targetActorId: targetCand.actor.id,
      targetTokenId: targetCand.tokenId,
      targetName: targetCand.name,
      targetAc,
      lastTotal: total,
      lastNat: nat,
      lastSourceLabel: "",
      damageRolled: false,
      rolledFormulaText: "",
      appliedDamage: 0,
      slowApplied: false,
      outcomeCardMsgId: ""
    };

    // Trigger Workshop VFX configured for this shadow creature's attack item (or built-in Osiris Shadow Strike preset)
    try {
      const vfxItemRef = option.item || (option.name ? { id: option.itemId || "shadow-strike", name: option.name } : null);
      if (vfxItemRef && globalThis.CoriaWorkshopVfx?.playForItem) {
        globalThis.CoriaWorkshopVfx.playForItem({
          actor: shadowActor,
          item: vfxItemRef,
          sourceToken: shadowToken || null,
          targetTokens: targetCand.token ? [targetCand.token] : [],
          targetPoint: targetCand.token?.center || null
        });
      }
    } catch (_vfxErr) {}

    const atkMsg = await atkRoll.toMessage({
      speaker: ChatMessage.getSpeaker({ token: shadowToken?.document, actor: shadowActor }),
      flavor: `<strong>${escapeHtml(displayLabel)}</strong> (${escapeHtml(option.attackTypeLabel)}) vs <strong>${escapeHtml(
        targetCand.name
      )}</strong>${
        effectiveRollMode === "advantage"
          ? " (Vantagem)"
          : effectiveRollMode === "disadvantage"
            ? " (Desvantagem)"
            : ""
      }${inheritedAtk.labels.length ? ` <em>[${escapeHtml(inheritedAtk.labels.join(", "))}]</em>` : ""}${sitExpr ? ` <em>[Bônus: ${escapeHtml(sitExpr)}]</em>` : ""}`,
      flags: {
        dnd5e: {
          roll: {
            type: "attack"
          },
          targets: [
            {
              name: targetCand.name,
              img: targetCand.img,
              uuid: targetCand.uuid,
              ac: targetAc
            }
          ]
        },
        [MODULE_ID]: {
          isSummonSpellAttack: true,
          isShadowHordeAttack: true,
          summonAttackContext
        }
      }
    });

    await AM.evaluateSummonAttackOutcome({
      attackMessage: atkMsg,
      total,
      nat,
      targetAc,
      sourceLabel: ""
    });
  }

  static async executeShadowTokenAbility({ kyrion, shadowToken, shadowActor, option, targetCand = null }) {
    if (!shadowActor || !option) return;

    if (targetCand?.token?.setTarget) {
      try {
        targetCand.token.setTarget(true, { user: game.user, releaseOthers: true, groupSelection: false });
      } catch (_e) {}
    }

    // Trigger Workshop VFX configured for this shadow creature's non-attack ability/item (if any)
    try {
      if (option.item && globalThis.CoriaWorkshopVfx?.playForItem) {
        globalThis.CoriaWorkshopVfx.playForItem({
          actor: shadowActor,
          item: option.item,
          sourceToken: shadowToken || null,
          targetTokens: targetCand?.token ? [targetCand.token] : [],
          targetPoint: targetCand?.token?.center || shadowToken?.center || null
        });
      }
    } catch (_vfxErr) {}

    // Prefer native dnd5e v5 activity.use() or item.use() so saves, spells, templates, and resource uses all work natively!
    try {
      if (option.activity && typeof option.activity.use === "function") {
        await option.activity.use({}, { configure: true }, {});
        return;
      }
      if (option.item && typeof option.item.use === "function") {
        await option.item.use({}, { configure: true }, {});
        return;
      }
    } catch (err) {
      console.warn("[Shadow Horde] Native ability use fallback to chat card:", err);
    }

    // Fallback: Post a clean shadow-themed action card in chat
    const tokenName = shadowToken?.name || shadowActor.name || "Sombra";
    const descHtml = option.item?.system?.description?.value || `<p>${escapeHtml(option.descriptionFull || option.description || "")}</p>`;
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ token: shadowToken?.document, actor: shadowActor }),
      content: `
        <div class="altarion-aitusa-ward-chat-tag altarion-arcane-armor-chat-card coria-shadow-chat-card">
          <div class="altarion-ward-header coria-shadow-chat-header">
            <i class="fas fa-sparkles"></i>
            <span>${escapeHtml(tokenName)} — ${escapeHtml(option.name)}</span>
          </div>
          <div class="altarion-ward-body coria-shadow-chat-body">
            ${
              targetCand
                ? `<div style="margin-bottom:6px; color:#d8b4fe;"><strong>Alvo:</strong> ${escapeHtml(targetCand.name)}</div>`
                : ""
            }
            ${descHtml}
          </div>
        </div>
      `
    });
  }

  static async executeShadowBasicAction({ kyrion, shadowToken, shadowActor, option, targetCand = null }) {
    const tokenName = shadowToken?.name || shadowActor?.name || "Sombra";
    const iconMap = {
      dodge: "fa-shield-halved",
      dash: "fa-wind",
      disengage: "fa-person-running",
      help: "fa-handshake"
    };
    const ico = iconMap[option.basicType] || "fa-skull";

    let extraLine = "";
    if (option.basicType === "help" && targetCand) {
      extraLine = `<br>&bull; <strong>Alvo escolhido:</strong> <strong style="color:#d8b4fe;">${escapeHtml(
        targetCand.name
      )}</strong>`;
      if (targetCand.token?.setTarget) {
        try {
          targetCand.token.setTarget(true, { user: game.user, releaseOthers: true, groupSelection: false });
        } catch (_e) {}
      }
    }

    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ token: shadowToken?.document, actor: shadowActor }),
      content: `
        <div class="altarion-aitusa-ward-chat-tag altarion-arcane-armor-chat-card coria-shadow-chat-card">
          <div class="altarion-ward-header coria-shadow-chat-header">
            <i class="fas ${ico}"></i>
            <span>${escapeHtml(tokenName)} — ${escapeHtml(option.name)}</span>
          </div>
          <div class="altarion-ward-body coria-shadow-chat-body">
            <strong>${escapeHtml(tokenName)}</strong> (sombra de ${escapeHtml(kyrion?.name || "Kyrion")}) executou <strong>${escapeHtml(
              option.name
            )}</strong>.<br>
            <span style="color:#cbd5e1;">${escapeHtml(option.summary)}</span>
            ${extraLine}
          </div>
        </div>
      `
    });
  }
}
