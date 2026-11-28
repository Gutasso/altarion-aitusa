/**
 * CoriaWorkshopBridge — Foundry VTT v13 Integration for Coria Campaign Skill Workshop (`coriaworkshop.com`)
 *
 * - Embeds the Workshop inside a resizable ApplicationV2 window (`iframe` with `?world=<game.world.id>`).
 * - Adds a draggable floating scene button (`#coria-workshop-floating-btn`) using `CoriaFloatingDragManager`,
 *   fully compatible with `coria-hub` menu hiding and persistent client positions.
 * - Provides GM-only per-world (`game.world.id`) character/item synchronization to the Workshop API,
 *   strictly excluding all `*_Backup` and `*_Bakcup` sheets so test worlds and campaign worlds stay 100% isolated.
 */

import { isIgnoredBackupActor } from "./sync-guard.js";

const MODULE_ID = "altarion-aitusa";
const DEFAULT_WORKSHOP_URL = "https://coriaworkshop.com";

function resolveCharacterKey(actor) {
  if (!actor || isIgnoredBackupActor(actor)) return null;
  const norm = String(actor.name || "").trim().toLowerCase();
  if (norm === "altarion" || norm === "altarion talendris" || norm.startsWith("altarion ")) return "altarion";
  if (norm === "aitusa" || norm.startsWith("aitusa ")) return "aitusa";
  if (norm === "flinn" || norm === "flinn encantor" || norm.startsWith("flinn ")) return "flinn";
  if (norm === "parva" || norm.startsWith("parva ")) return "parva";
  if (norm === "kyrion" || norm.startsWith("kyrion ")) return "kyrion";
  return null;
}

function stripHtmlShort(html, maxLen = 320) {
  const plain = String(html || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
  if (!plain) return "";
  return plain.length > maxLen ? `${plain.slice(0, maxLen - 1).trim()}…` : plain;
}

function getWorkshopBaseUrl() {
  try {
    const val = String(game.settings.get(MODULE_ID, "workshopUrl") || "").trim();
    return (val || DEFAULT_WORKSHOP_URL).replace(/\/+$/, "");
  } catch (_e) {
    return DEFAULT_WORKSHOP_URL;
  }
}

function getWorkshopSyncToken() {
  try {
    return String(game.settings.get(MODULE_ID, "workshopSyncToken") || "").trim();
  } catch (_e) {
    return "";
  }
}

let CoriaWorkshopAppClass = null;

function getWorkshopAppClass() {
  if (CoriaWorkshopAppClass) return CoriaWorkshopAppClass;
  const BaseAppV2 = foundry?.applications?.api?.ApplicationV2;
  if (!BaseAppV2) return null;

  CoriaWorkshopAppClass = class CoriaWorkshopApp extends BaseAppV2 {
    static DEFAULT_OPTIONS = {
      id: "coria-skill-workshop-app",
      classes: ["coria-dialog", "coria-workshop-window"],
      tag: "section",
      window: {
        title: "Coria Campaign Skill Workshop",
        icon: "fas fa-wand-magic-sparkles",
        resizable: true,
        minimizable: true
      },
      position: {
        width: Math.min(1380, Math.max(920, Math.round(window.innerWidth * 0.88))),
        height: Math.min(860, Math.max(600, Math.round(window.innerHeight * 0.86)))
      }
    };

    async _renderHTML() {
      const baseUrl = getWorkshopBaseUrl();
      const worldId = encodeURIComponent(game.world?.id || "curated-default");
      const iframeSrc = `${baseUrl}/?world=${worldId}&embedded=foundry`;
      const isGm = Boolean(game.user?.isGM);

      const wrapper = document.createElement("div");
      wrapper.className = "coria-workshop-shell";
      wrapper.innerHTML = `
        <div class="coria-workshop-bar">
          <div class="coria-workshop-bar-left">
            <span class="coria-workshop-world-pill">
              <i class="fas fa-globe"></i> World: <strong>${foundry.utils.escapeHTML(game.world?.id || "local")}</strong>
            </span>
            <span class="coria-workshop-url-pill" title="${foundry.utils.escapeHTML(baseUrl)}">
              ${foundry.utils.escapeHTML(baseUrl)}
            </span>
          </div>
          <div class="coria-workshop-bar-right">
            ${
              isGm
                ? `<button type="button" class="coria-ws-btn primary" data-ws-action="sync-world" title="Exporta as 5 fichas ativas deste world (ignorando _Backup) para a Workshop">
                     <i class="fas fa-cloud-upload-alt"></i> Sincronizar World
                   </button>`
                : ""
            }
            <button type="button" class="coria-ws-btn" data-ws-action="refresh-vfx" title="Atualizar cache de animações VFX salvas na Workshop">
              <i class="fas fa-sparkles"></i> Atualizar VFX
            </button>
            <button type="button" class="coria-ws-btn" data-ws-action="reload-iframe" title="Recarregar Workshop">
              <i class="fas fa-sync"></i>
            </button>
            <button type="button" class="coria-ws-btn" data-ws-action="open-external" title="Abrir no navegador externo">
              <i class="fas fa-external-link-alt"></i>
            </button>
          </div>
        </div>
        <div class="coria-workshop-frame-wrap">
          <iframe class="coria-workshop-iframe"
                  src="${foundry.utils.escapeHTML(iframeSrc)}"
                  allow="clipboard-read; clipboard-write"
                  referrerpolicy="no-referrer-when-downgrade"></iframe>
        </div>
      `;
      return wrapper;
    }

    _replaceHTML(result, content) {
      content.replaceChildren(result);
    }

    _onRender(_context, _options) {
      const root = this.element;
      if (!root) return;
      const iframe = root.querySelector(".coria-workshop-iframe");

      root.querySelector('[data-ws-action="sync-world"]')?.addEventListener("click", async () => {
        const ok = await CoriaWorkshopBridge.syncCurrentWorldToWorkshop({ silent: false });
        if (ok && iframe) {
          iframe.src = iframe.src;
        }
      });

      root.querySelector('[data-ws-action="refresh-vfx"]')?.addEventListener("click", async () => {
        await globalThis.CoriaWorkshopVfx?.refreshCache?.({ notify: true });
      });

      root.querySelector('[data-ws-action="reload-iframe"]')?.addEventListener("click", () => {
        if (iframe) iframe.src = iframe.src;
      });

      root.querySelector('[data-ws-action="open-external"]')?.addEventListener("click", () => {
        const baseUrl = getWorkshopBaseUrl();
        const worldId = encodeURIComponent(game.world?.id || "curated-default");
        window.open(`${baseUrl}/?world=${worldId}`, "_blank", "noopener");
      });
    }
  };

  return CoriaWorkshopAppClass;
}

export class CoriaWorkshopBridge {
  static _initialized = false;
  static _appInstance = null;

  static init() {
    if (this._initialized) return;
    this._initialized = true;
    globalThis.CoriaWorkshopBridge = this;

    try {
      if (!game.settings.settings?.has(`${MODULE_ID}.workshopUrl`)) {
        game.settings.register(MODULE_ID, "workshopUrl", {
          name: "Coria Skill Workshop — URL do Servidor",
          hint: "Endereço da Coria Campaign Skill Workshop (padrão: https://coriaworkshop.com; para testes locais use http://localhost:3450).",
          scope: "world",
          config: true,
          type: String,
          default: DEFAULT_WORKSHOP_URL
        });
      }
      if (!game.settings.settings?.has(`${MODULE_ID}.workshopSyncToken`)) {
        game.settings.register(MODULE_ID, "workshopSyncToken", {
          name: "Coria Skill Workshop — Token de Sincronização (GM)",
          hint: "Opcional: token WORKSHOP_SYNC_TOKEN do arquivo .env do servidor para sincronizar fichas deste world diretamente pelo Foundry.",
          scope: "world",
          config: true,
          type: String,
          default: ""
        });
      }
      if (!game.settings.settings?.has(`${MODULE_ID}.workshopEnableVfx`)) {
        game.settings.register(MODULE_ID, "workshopEnableVfx", {
          name: "Coria Skill Workshop — Reproduzir Animações VFX no Canvas",
          hint: "Reproduz automaticamente no mapa do Foundry as animações Trail e Area configuradas na Workshop.",
          scope: "client",
          config: true,
          type: Boolean,
          default: true
        });
      }
    } catch (_e) {
      // ignore if already registered
    }

    Hooks.once("ready", () => {
      this.injectFloatingButton();
    });
  }

  static injectFloatingButton() {
    if (document.getElementById("coria-workshop-floating-btn")) return;

    const btn = document.createElement("div");
    btn.id = "coria-workshop-floating-btn";
    btn.title = "Coria Campaign Skill Workshop — Animações & Requerimentos";
    btn.innerHTML = `<i class="fas fa-wand-magic-sparkles"></i>`;
    btn.addEventListener("click", () => this.openWorkshop());
    document.body.appendChild(btn);
    globalThis.CoriaMakeFloatingButtonDraggable?.(btn, "coria-workshop");
  }

  static openWorkshop() {
    const AppClass = getWorkshopAppClass();
    if (!AppClass) {
      const baseUrl = getWorkshopBaseUrl();
      window.open(`${baseUrl}/?world=${encodeURIComponent(game.world?.id || "curated-default")}`, "_blank", "noopener");
      return;
    }
    if (!this._appInstance) {
      this._appInstance = new AppClass();
    }
    this._appInstance.render({ force: true });
  }

  /**
   * Export active party sheets from THIS specific Foundry `game.world.id` into its own isolated Workshop world snapshot.
   * Strictly ignores ALL `*_Backup` and `*_Bakcup` actors!
   */
  static async syncCurrentWorldToWorkshop({ silent = false } = {}) {
    if (!game.user?.isGM) {
      if (!silent) ui.notifications?.warn?.("[Workshop] Apenas o Mestre pode sincronizar fichas para a Workshop.");
      return false;
    }

    const baseUrl = getWorkshopBaseUrl();
    const syncToken = getWorkshopSyncToken();
    const worldId = game.world?.id || "foundry-world";
    const worldTitle = game.world?.title || worldId;

    const exportedActors = [];
    const seenCharKeys = new Set();

    for (const actor of game.actors || []) {
      if (!actor || isIgnoredBackupActor(actor)) continue;
      const charKey = resolveCharacterKey(actor);
      if (!charKey || seenCharKeys.has(charKey)) continue;
      seenCharKeys.add(charKey);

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
          description: stripHtmlShort(sys.description?.value || "", 320)
        });
      }

      exportedActors.push({
        id: actor.id,
        name: actor.name,
        level: Number(actor.system?.details?.level || 4),
        items
      });
    }

    try {
      const headers = { "Content-Type": "application/json" };
      if (syncToken) headers["X-Workshop-Sync-Token"] = syncToken;

      const res = await fetch(`${baseUrl}/api/worlds/${encodeURIComponent(worldId)}/sync`, {
        method: "POST",
        headers,
        credentials: "include",
        body: JSON.stringify({
          worldTitle,
          syncedBy: game.user?.name || "Gamemaster",
          actors: exportedActors
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }

      if (!silent) {
        ui.notifications?.info?.(
          `[Coria Workshop] World "${worldId}" sincronizado com sucesso (${exportedActors.length} fichas ativas, backups excluídos)!`
        );
      }
      return true;
    } catch (err) {
      console.warn("[Altarion & Aitusa] Workshop world sync failed:", err);
      if (!silent) {
        ui.notifications?.warn?.(
          `[Coria Workshop] Falha ao sincronizar world "${worldId}": ${err.message}. Verifique a URL e o Token nas configurações do módulo.`
        );
      }
      return false;
    }
  }
}

globalThis.CoriaWorkshopBridge = CoriaWorkshopBridge;
