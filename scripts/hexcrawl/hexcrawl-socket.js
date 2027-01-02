/**
 * Coria Hexcrawl — Validated GM Socket Relay for Player Notebook Edits
 *
 * Allows non-GM players (e.g. Parva) to save freeform field notes into the shared
 * "Caderno do Cartógrafo — <Nome da Cena>" JournalEntry without needing write permissions
 * on the Scene or JournalEntry, while strictly enforcing anti-spoiler and anti-tamper rules
 * on the single active GM client:
 *  - Players can ONLY save `title` and `notes` on hexes whose public status is
 *    `explored` (Amarelo) or `cataloged` (Verde).
 *  - Players can NEVER alter `status`, `thoroughlyExplored`, or any GM Atlas field.
 *  - If no GM is currently connected, returns a clear, non-technical warning.
 */

import {
  isPlayerAccessibleStatus,
  MAX_NOTEBOOK_NOTES_LENGTH,
  MAX_NOTEBOOK_TITLE_LENGTH,
  SOCKET_CHANNEL,
  SOCKET_TYPES
} from "./hexcrawl-constants.js";
import { isHexcrawlEnabled, normalizeHexCoord } from "./hexcrawl-grid.js";
import { getPublicHexState, writePlayerNotebookEntryDirect } from "./hexcrawl-storage.js";

function getUsersArray(users) {
  if (!users) return [];
  if (Array.isArray(users)) return users;
  if (Array.isArray(users.contents)) return users.contents;
  if (typeof users[Symbol.iterator] === "function") return Array.from(users);
  return [];
}

export function isActiveGmClient(g = globalThis.game) {
  if (!g?.user?.isGM) return false;
  const activeGM = g.users?.activeGM || null;
  if (activeGM && activeGM.id !== g.user.id) return false;
  return true;
}

export function hasOnlineGm(g = globalThis.game) {
  if (g?.users?.activeGM) return true;
  if (g?.user?.isGM) return true;
  return getUsersArray(g?.users).some(u => Boolean(u?.isGM && u?.active));
}

function makeRequestId() {
  if (typeof globalThis.foundry?.utils?.randomID === "function") {
    return `hex_${globalThis.foundry.utils.randomID(12)}`;
  }
  return `hex_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export class CoriaHexcrawlSocket {
  static _bound = false;
  static _pendingRequests = new Map();

  static resetForTests() {
    for (const pending of this._pendingRequests.values()) {
      clearTimeout(pending.timer);
    }
    this._pendingRequests.clear();
    this._bound = false;
  }

  static bindSocket({ g = globalThis.game } = {}) {
    if (this._bound || !g?.socket || typeof g.socket.on !== "function") return false;
    this._bound = true;
    g.socket.on(SOCKET_CHANNEL, payload => {
      this.handleSocketMessage(payload, { g }).catch(err => {
        console.warn("[CoriaHexcrawl] Socket message error:", err);
      });
    });
    return true;
  }

  /**
   * Save a Player Notebook entry:
   * - If GM: writes directly to the Caderno JournalEntry.
   * - If Player: validates public hex access + online GM, relays safely via `game.socket`,
   *   and resolves when the active GM sends back the ACK.
   */
  static async savePlayerNotebookEntry(
    scene,
    coord,
    { title = "", notes = "" } = {},
    {
      g = globalThis.game,
      timeoutMs = 10000,
      JournalEntryClass = null,
      FolderClass = null
    } = {}
  ) {
    if (!scene?.id || !isHexcrawlEnabled(scene)) {
      return {
        ok: false,
        code: "HEXCRAWL_DISABLED",
        error: "O Mapa de Hexcrawl Interativo não está habilitado nesta cena."
      };
    }

    const cleanCoord = normalizeHexCoord(coord);
    if (!cleanCoord) {
      return {
        ok: false,
        code: "INVALID_COORD",
        error: `Coordenada hexagonal inválida: "${coord}".`
      };
    }

    const cleanTitle = String(title ?? "").trim().slice(0, MAX_NOTEBOOK_TITLE_LENGTH);
    const cleanNotes = String(notes ?? "").slice(0, MAX_NOTEBOOK_NOTES_LENGTH);

    // GM writes directly without socket round-trip
    if (g?.user?.isGM) {
      const entry = await writePlayerNotebookEntryDirect(
        scene,
        cleanCoord,
        {
          title: cleanTitle,
          notes: cleanNotes,
          authorName: g.user.name || "Mestre",
          authorUserId: g.user.id || ""
        },
        { g, JournalEntryClass, FolderClass }
      );
      if (typeof globalThis.Hooks?.callAll === "function") {
        globalThis.Hooks.callAll("coria.hexcrawlUpdated", {
          kind: "notebook",
          sceneId: scene.id,
          coord: cleanCoord,
          entry
        });
      }
      return { ok: true, viaSocket: false, sceneId: scene.id, coord: cleanCoord, entry };
    }

    // Non-GM player: enforce public status locally before relaying
    const pubState = getPublicHexState(scene, cleanCoord);
    if (!isPlayerAccessibleStatus(pubState.status)) {
      return {
        ok: false,
        code: "HEX_UNEXPLORED",
        error: `O hexágono ${cleanCoord} ainda é inexplorado e não pode ser anotado.`
      };
    }

    if (!hasOnlineGm(g)) {
      const msg = "Nenhum Mestre conectado no momento para salvar as anotações do Caderno do Cartógrafo.";
      globalThis.ui?.notifications?.warn?.(msg);
      return { ok: false, code: "NO_ACTIVE_GM", error: msg };
    }

    if (!g?.socket || typeof g.socket.emit !== "function") {
      const msg = "Conexão de socket indisponível para salvar no Caderno do Cartógrafo.";
      globalThis.ui?.notifications?.warn?.(msg);
      return { ok: false, code: "NO_SOCKET", error: msg };
    }

    const requestId = makeRequestId();
    const ackPromise = new Promise(resolve => {
      const timer = setTimeout(() => {
        this._pendingRequests.delete(requestId);
        resolve({
          ok: false,
          code: "TIMEOUT",
          error: "Tempo esgotado aguardando confirmação do Mestre ao salvar o Caderno."
        });
      }, Math.max(500, Number(timeoutMs) || 10000));
      this._pendingRequests.set(requestId, { resolve, timer });
    });

    g.socket.emit(SOCKET_CHANNEL, {
      type: SOCKET_TYPES.SAVE_NOTEBOOK,
      requestId,
      sceneId: scene.id,
      coord: cleanCoord,
      title: cleanTitle,
      notes: cleanNotes,
      authorUserId: g.user?.id || "",
      authorName: g.user?.name || "Jogador"
    });

    return ackPromise;
  }

  /**
   * Handle incoming socket messages on `module.altarion-aitusa`.
   */
  static async handleSocketMessage(
    payload,
    { g = globalThis.game, JournalEntryClass = null, FolderClass = null } = {}
  ) {
    if (!payload || typeof payload !== "object") return;

    if (payload.type === SOCKET_TYPES.SAVE_NOTEBOOK_ACK) {
      const reqId = String(payload.requestId || "");
      const pending = this._pendingRequests.get(reqId);
      if (pending) {
        clearTimeout(pending.timer);
        this._pendingRequests.delete(reqId);
        pending.resolve({
          ok: Boolean(payload.ok),
          viaSocket: true,
          code: payload.code || (payload.ok ? "OK" : "ERROR"),
          error: payload.error || null,
          sceneId: payload.sceneId || null,
          coord: payload.coord || null,
          entry: payload.entry || null
        });
      }
      if (payload.ok && typeof globalThis.Hooks?.callAll === "function") {
        globalThis.Hooks.callAll("coria.hexcrawlUpdated", {
          kind: "notebook",
          sceneId: payload.sceneId,
          coord: payload.coord,
          entry: payload.entry
        });
      }
      return;
    }

    if (payload.type !== SOCKET_TYPES.SAVE_NOTEBOOK) return;

    // Strictly process writes ONLY on the single active GM client
    if (!isActiveGmClient(g)) return;

    const requestId = String(payload.requestId || "");
    const sendAck = result => {
      if (g?.socket && typeof g.socket.emit === "function") {
        g.socket.emit(SOCKET_CHANNEL, {
          type: SOCKET_TYPES.SAVE_NOTEBOOK_ACK,
          requestId,
          ...result
        });
      }
    };

    try {
      const scene =
        typeof g.scenes?.get === "function"
          ? g.scenes.get(payload.sceneId)
          : Array.from(g.scenes || []).find(s => s?.id === payload.sceneId) || null;

      if (!scene || !isHexcrawlEnabled(scene)) {
        sendAck({
          ok: false,
          code: "HEXCRAWL_DISABLED",
          error: "Cena inválida ou sem Mapa de Hexcrawl habilitado."
        });
        return;
      }

      const cleanCoord = normalizeHexCoord(payload.coord);
      if (!cleanCoord) {
        sendAck({
          ok: false,
          code: "INVALID_COORD",
          error: "Coordenada hexagonal inválida."
        });
        return;
      }

      // Resolve actual user from Foundry's authoritative `game.users` collection
      const senderUser =
        (typeof g.users?.get === "function"
          ? g.users.get(payload.authorUserId)
          : getUsersArray(g.users).find(u => u?.id === payload.authorUserId)) || null;

      const senderIsGM = Boolean(senderUser?.isGM);

      // Authoritative GM-side anti-spoiler & anti-tamper guard:
      // Non-GM senders may NEVER write notes on unexplored hexes!
      if (!senderIsGM) {
        const pubState = getPublicHexState(scene, cleanCoord);
        if (!isPlayerAccessibleStatus(pubState.status)) {
          sendAck({
            ok: false,
            code: "HEX_UNEXPLORED",
            error: `O hexágono ${cleanCoord} ainda é inexplorado e não pode ser editado por jogadores.`
          });
          return;
        }
      }

      const authorName = senderUser?.name || String(payload.authorName || "Jogador").slice(0, 100);
      const authorUserId = senderUser?.id || String(payload.authorUserId || "").slice(0, 64);

      // Strictly allow ONLY title and notes — never status, thoroughlyExplored, or GM Atlas fields!
      const entry = await writePlayerNotebookEntryDirect(
        scene,
        cleanCoord,
        {
          title: String(payload.title ?? "").trim().slice(0, MAX_NOTEBOOK_TITLE_LENGTH),
          notes: String(payload.notes ?? "").slice(0, MAX_NOTEBOOK_NOTES_LENGTH),
          authorName,
          authorUserId
        },
        { g, JournalEntryClass, FolderClass }
      );

      if (typeof globalThis.Hooks?.callAll === "function") {
        globalThis.Hooks.callAll("coria.hexcrawlUpdated", {
          kind: "notebook",
          sceneId: scene.id,
          coord: cleanCoord,
          entry
        });
      }

      sendAck({
        ok: true,
        code: "OK",
        sceneId: scene.id,
        coord: cleanCoord,
        entry
      });
    } catch (err) {
      console.warn("[CoriaHexcrawl] GM socket relay write failed:", err);
      sendAck({
        ok: false,
        code: "WRITE_ERROR",
        error: "Não foi possível salvar no Caderno do Cartógrafo."
      });
    }
  }
}
