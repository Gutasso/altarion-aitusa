/**
 * Coria Hexcrawl Expedition — Real-Time GM Socket Relay (`module.altarion-aitusa`)
 *
 * Guarantees real-time (< 1s) collaboration across GM and all connected players while preserving
 * strict anti-spoiler invariants:
 *  - Only the single active GM client persists state and mutates authoritative expedition data.
 *  - Every socket broadcast (`EXPEDITION_SOCKET_TYPES.SYNC_STATE`) transmits EXCLUSIVELY
 *    `sanitizePublicExpeditionSnapshot(gmState)` — ZERO GM secrets ever travel over the socket!
 *  - Non-GM requests (`CLAIM_ROLE`, `RELEASE_ROLE`, `TOGGLE_READY`, `SET_AITUSA_SUPPORT`) are
 *    re-validated authoritatively on the GM side against `game.users`, ownership, exclusivity,
 *    Passiflora restrictions, Kyrion 2-turn Patrol rule, and Aitusa +2 rules.
 */

import {
  EXPEDITION_ACTION_IDS,
  EXPEDITION_SOCKET_TYPES,
  sanitizePublicExpeditionSnapshot,
  SOCKET_CHANNEL
} from "./expedition-constants.js";
import {
  collectExpeditionParticipants,
  doesUserOwnActor,
  validateAitusaSupportAssignment,
  validateRoleAssignment,
  validateRoleRelease
} from "./expedition-participants.js";
import {
  applyIncomingPublicExpeditionSnapshot,
  getExpeditionGmState,
  resolveExpeditionPeriod,
  saveExpeditionGmState,
  undoLastResolution
} from "./expedition-state.js";
import { isHexcrawlEnabled } from "./hexcrawl-grid.js";
import { hasOnlineGm, isActiveGmClient } from "./hexcrawl-socket.js";

function getUsersArray(users) {
  if (!users) return [];
  if (Array.isArray(users)) return users;
  if (Array.isArray(users.contents)) return users.contents;
  if (typeof users[Symbol.iterator] === "function") return Array.from(users);
  return [];
}

function resolveSceneById(sceneId, g = globalThis.game) {
  if (!sceneId || !g?.scenes) return null;
  if (typeof g.scenes.get === "function") return g.scenes.get(sceneId) || null;
  return Array.from(g.scenes || []).find(s => s?.id === sceneId) || null;
}

function resolveUserById(userId, g = globalThis.game) {
  if (!userId || !g?.users) return null;
  if (typeof g.users.get === "function") return g.users.get(userId) || null;
  return getUsersArray(g.users).find(u => u?.id === userId) || null;
}

function makeRequestId() {
  if (typeof globalThis.foundry?.utils?.randomID === "function") {
    return `expreq_${globalThis.foundry.utils.randomID(12)}`;
  }
  return `expreq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

const KNOWN_SOCKET_TYPE_SET = new Set(Object.values(EXPEDITION_SOCKET_TYPES));
const _gmMutationQueues = new Map();

function enqueueGmMutation(sceneId, taskFn) {
  const key = String(sceneId || "global");
  const prev = _gmMutationQueues.get(key) || Promise.resolve();
  const next = prev.catch(() => {}).then(() => taskFn());
  const tracked = next.finally(() => {
    if (_gmMutationQueues.get(key) === tracked) {
      _gmMutationQueues.delete(key);
    }
  });
  _gmMutationQueues.set(key, tracked);
  return next;
}

export class CoriaExpeditionSocket {
  static _bound = false;
  static _pendingRequests = new Map();

  static resetForTests() {
    for (const pending of this._pendingRequests.values()) {
      clearTimeout(pending.timer);
    }
    this._pendingRequests.clear();
    _gmMutationQueues.clear();
    this._bound = false;
  }

  static bindSocket({ g = globalThis.game } = {}) {
    if (this._bound || !g?.socket || typeof g.socket.on !== "function") return false;
    this._bound = true;
    g.socket.on(SOCKET_CHANNEL, payload => {
      if (!payload || !KNOWN_SOCKET_TYPE_SET.has(payload.type)) return;
      this.handleSocketMessage(payload, { g }).catch(err => {
        console.warn("[CoriaExpedition] Socket message error:", err);
      });
    });
    return true;
  }

  static _notifyLocalUpdate(sceneId, { kind = "sync", publicSnapshot = null } = {}) {
    if (typeof globalThis.Hooks?.callAll === "function") {
      globalThis.Hooks.callAll("coria.expeditionUpdated", {
        kind,
        sceneId,
        publicSnapshot
      });
    }
  }

  /**
   * GM-ONLY: Broadcast ONLY the strictly sanitized public snapshot to all connected clients.
   */
  static broadcastPublicSnapshot(sceneId, rawStateOrSnapshot, { g = globalThis.game, kind = "sync" } = {}) {
    if (!g?.user?.isGM || !sceneId) return null;
    const publicSnapshot = sanitizePublicExpeditionSnapshot(rawStateOrSnapshot, sceneId);
    if (g.socket && typeof g.socket.emit === "function") {
      g.socket.emit(SOCKET_CHANNEL, {
        type: EXPEDITION_SOCKET_TYPES.SYNC_STATE,
        sceneId,
        kind,
        publicSnapshot
      });
    }
    this._notifyLocalUpdate(sceneId, { kind, publicSnapshot });
    return publicSnapshot;
  }

  /* -------------------------------------------- */
  /*  GM Authoritative State Mutations            */
  /* -------------------------------------------- */

  static async mutateAsGm(
    scene,
    mutatorFn,
    { g = globalThis.game, JournalEntryClass = null, FolderClass = null, kind = "sync" } = {}
  ) {
    if (!g?.user?.isGM) {
      return { ok: false, code: "GM_ONLY", error: "Apenas o Mestre pode alterar esta configuração." };
    }
    if (!scene?.id || !isHexcrawlEnabled(scene)) {
      return { ok: false, code: "HEXCRAWL_DISABLED", error: "Mapa de Hexcrawl não está habilitado nesta cena." };
    }
    return enqueueGmMutation(scene.id, async () => {
      const current = getExpeditionGmState(scene, { g });
      const draft = structuredClone(current);
      const res = await mutatorFn(draft, current);
      if (res && res.ok === false) return res;

      const saved = await saveExpeditionGmState(scene, draft, {
        g,
        JournalEntryClass,
        FolderClass
      });
      this.broadcastPublicSnapshot(scene.id, saved.gmState, { g, kind });
      return {
        ok: true,
        code: "OK",
        gmState: saved.gmState,
        publicSnapshot: saved.publicSnapshot,
        ...(res && typeof res === "object" ? res : {})
      };
    });
  }

  static async resolvePeriodAsGm(
    scene,
    { g = globalThis.game, JournalEntryClass = null, FolderClass = null, extraOptions = {} } = {}
  ) {
    if (!scene?.id) return { ok: false, code: "INVALID_SCENE", error: "Cena inválida." };
    return enqueueGmMutation(scene.id, async () => {
      const res = await resolveExpeditionPeriod(scene, {
        g,
        JournalEntryClass,
        FolderClass,
        extraOptions
      });
      if (res?.ok) {
        this.broadcastPublicSnapshot(scene.id, res.gmState, { g, kind: "resolved" });
      }
      return res;
    });
  }

  static async undoLastAsGm(
    scene,
    { g = globalThis.game, JournalEntryClass = null, FolderClass = null } = {}
  ) {
    if (!scene?.id) return { ok: false, code: "INVALID_SCENE", error: "Cena inválida." };
    return enqueueGmMutation(scene.id, async () => {
      const res = await undoLastResolution(scene, { g, JournalEntryClass, FolderClass });
      if (res?.ok) {
        this.broadcastPublicSnapshot(scene.id, res.gmState, { g, kind: "undone" });
      }
      return res;
    });
  }

  /* -------------------------------------------- */
  /*  Shared Collaborative Actions (GM + Players) */
  /* -------------------------------------------- */

  static _emitPlayerRequest(type, scene, body, { g = globalThis.game, timeoutMs = 8000 } = {}) {
    if (!scene?.id || !isHexcrawlEnabled(scene)) {
      return Promise.resolve({
        ok: false,
        code: "HEXCRAWL_DISABLED",
        error: "O Mapa de Hexcrawl Interativo não está habilitado nesta cena."
      });
    }
    if (!hasOnlineGm(g)) {
      const msg = "Nenhum Mestre conectado no momento para sincronizar o Painel de Expedição.";
      globalThis.ui?.notifications?.warn?.(msg);
      return Promise.resolve({ ok: false, code: "NO_ACTIVE_GM", error: msg });
    }
    if (!g?.socket || typeof g.socket.emit !== "function") {
      return Promise.resolve({
        ok: false,
        code: "NO_SOCKET",
        error: "Conexão de socket indisponível."
      });
    }

    const requestId = makeRequestId();
    const ackPromise = new Promise(resolve => {
      const timer = setTimeout(() => {
        this._pendingRequests.delete(requestId);
        resolve({
          ok: false,
          code: "TIMEOUT",
          error: "Tempo esgotado aguardando sincronização do Mestre."
        });
      }, Math.max(500, Number(timeoutMs) || 8000));
      this._pendingRequests.set(requestId, { resolve, timer });
    });

    g.socket.emit(SOCKET_CHANNEL, {
      type,
      requestId,
      sceneId: scene.id,
      senderUserId: g.user?.id || "",
      senderName: g.user?.name || "Jogador",
      ...body
    });

    return ackPromise;
  }

  static async claimRole(
    scene,
    roleId,
    actorId,
    { g = globalThis.game, allowReplaceOccupied = false, timeoutMs = 8000, JournalEntryClass = null, FolderClass = null } = {}
  ) {
    if (g?.user?.isGM) {
      return this._applyClaimRoleAuthoritative(scene, {
        roleId,
        actorId,
        senderUser: g.user,
        allowReplaceOccupied: Boolean(allowReplaceOccupied),
        g,
        JournalEntryClass,
        FolderClass
      });
    }
    return this._emitPlayerRequest(
      EXPEDITION_SOCKET_TYPES.CLAIM_ROLE,
      scene,
      { roleId, actorId },
      { g, timeoutMs }
    );
  }

  static async releaseRole(
    scene,
    roleId,
    { g = globalThis.game, timeoutMs = 8000, JournalEntryClass = null, FolderClass = null } = {}
  ) {
    if (g?.user?.isGM) {
      return this._applyReleaseRoleAuthoritative(scene, {
        roleId,
        senderUser: g.user,
        g,
        JournalEntryClass,
        FolderClass
      });
    }
    return this._emitPlayerRequest(
      EXPEDITION_SOCKET_TYPES.RELEASE_ROLE,
      scene,
      { roleId },
      { g, timeoutMs }
    );
  }

  static async toggleReady(
    scene,
    actorId,
    ready,
    { g = globalThis.game, timeoutMs = 8000, JournalEntryClass = null, FolderClass = null } = {}
  ) {
    if (g?.user?.isGM) {
      return this._applyToggleReadyAuthoritative(scene, {
        actorId,
        ready,
        senderUser: g.user,
        g,
        JournalEntryClass,
        FolderClass
      });
    }
    return this._emitPlayerRequest(
      EXPEDITION_SOCKET_TYPES.TOGGLE_READY,
      scene,
      { actorId, ready: ready === undefined ? null : Boolean(ready) },
      { g, timeoutMs }
    );
  }

  static async setAitusaSupport(
    scene,
    roleId,
    { g = globalThis.game, timeoutMs = 8000, JournalEntryClass = null, FolderClass = null } = {}
  ) {
    if (g?.user?.isGM) {
      return this._applySetAitusaSupportAuthoritative(scene, {
        roleId: roleId || null,
        senderUser: g.user,
        g,
        JournalEntryClass,
        FolderClass
      });
    }
    return this._emitPlayerRequest(
      EXPEDITION_SOCKET_TYPES.SET_AITUSA_SUPPORT,
      scene,
      { roleId: roleId || null },
      { g, timeoutMs }
    );
  }

  static requestSync(scene, { g = globalThis.game } = {}) {
    if (!scene?.id || !isHexcrawlEnabled(scene)) return false;
    if (g?.user?.isGM) {
      const gmState = getExpeditionGmState(scene, { g });
      this.broadcastPublicSnapshot(scene.id, gmState, { g, kind: "sync" });
      return true;
    }
    if (!g?.socket || typeof g.socket.emit !== "function" || !hasOnlineGm(g)) return false;
    g.socket.emit(SOCKET_CHANNEL, {
      type: EXPEDITION_SOCKET_TYPES.REQUEST_SYNC,
      sceneId: scene.id,
      senderUserId: g.user?.id || ""
    });
    return true;
  }

  /* -------------------------------------------- */
  /*  Authoritative GM Handlers                   */
  /* -------------------------------------------- */

  static async _applyClaimRoleAuthoritative(
    scene,
    { roleId, actorId, senderUser, allowReplaceOccupied = false, g, JournalEntryClass = null, FolderClass = null }
  ) {
    const senderIsGM = Boolean(senderUser?.isGM);
    return this.mutateAsGm(
      scene,
      draft => {
        const roster = collectExpeditionParticipants({ allyActorIds: draft.allyActorIds, g });
        const check = validateRoleAssignment({
          roleId,
          actorId,
          roles: draft.roles,
          action: draft.action,
          leyCalmingUnlocked: draft.gmConfig.leyCalmingUnlocked,
          roster,
          user: senderUser,
          isGM: senderIsGM,
          allowReplaceOccupied: senderIsGM && allowReplaceOccupied
        });
        if (!check.ok) return check;
        draft.roles[roleId] = String(actorId);
        return { ok: true, roleId, actorId: String(actorId) };
      },
      { g, JournalEntryClass, FolderClass, kind: "roles" }
    );
  }

  static async _applyReleaseRoleAuthoritative(
    scene,
    { roleId, senderUser, g, JournalEntryClass = null, FolderClass = null }
  ) {
    const senderIsGM = Boolean(senderUser?.isGM);
    return this.mutateAsGm(
      scene,
      draft => {
        const roster = collectExpeditionParticipants({ allyActorIds: draft.allyActorIds, g });
        const check = validateRoleRelease({
          roleId,
          roles: draft.roles,
          roster,
          user: senderUser,
          isGM: senderIsGM
        });
        if (!check.ok) return check;
        delete draft.roles[roleId];
        return { ok: true, roleId };
      },
      { g, JournalEntryClass, FolderClass, kind: "roles" }
    );
  }

  static async _applyToggleReadyAuthoritative(
    scene,
    { actorId, ready, senderUser, g, JournalEntryClass = null, FolderClass = null }
  ) {
    const senderIsGM = Boolean(senderUser?.isGM);
    return this.mutateAsGm(
      scene,
      draft => {
        const roster = collectExpeditionParticipants({ allyActorIds: draft.allyActorIds, g });
        const participant = roster.byId[String(actorId || "")];
        if (!participant) {
          return { ok: false, code: "PARTICIPANT_NOT_FOUND", error: "Participante não encontrado." };
        }
        if (!senderIsGM && (!senderUser || !doesUserOwnActor(senderUser, participant.actorRef))) {
          return {
            ok: false,
            code: "PERMISSION_DENIED",
            error: "Você só pode alternar 'Pronto!' para personagens que controla."
          };
        }
        const nextReady = ready === null || ready === undefined
          ? !Boolean(draft.readyByParticipantId[participant.id])
          : Boolean(ready);
        if (nextReady) draft.readyByParticipantId[participant.id] = true;
        else delete draft.readyByParticipantId[participant.id];
        return { ok: true, actorId: participant.id, ready: nextReady };
      },
      { g, JournalEntryClass, FolderClass, kind: "ready" }
    );
  }

  static async _applySetAitusaSupportAuthoritative(
    scene,
    { roleId, senderUser, g, JournalEntryClass = null, FolderClass = null }
  ) {
    const senderIsGM = Boolean(senderUser?.isGM);
    return this.mutateAsGm(
      scene,
      draft => {
        const roster = collectExpeditionParticipants({ allyActorIds: draft.allyActorIds, g });
        const check = validateAitusaSupportAssignment({
          roleId: roleId || null,
          action: draft.action,
          leyCalmingUnlocked: draft.gmConfig.leyCalmingUnlocked,
          roster,
          user: senderUser,
          isGM: senderIsGM
        });
        if (!check.ok) return check;
        draft.aitusaSupport = check.roleId;
        return { ok: true, aitusaSupport: check.roleId };
      },
      { g, JournalEntryClass, FolderClass, kind: "aitusa" }
    );
  }

  /* -------------------------------------------- */
  /*  Incoming Socket Router                      */
  /* -------------------------------------------- */

  static async handleSocketMessage(
    payload,
    { g = globalThis.game, JournalEntryClass = null, FolderClass = null } = {}
  ) {
    if (!payload || typeof payload !== "object") return;

    // 1. Broadcast received by all clients (strictly sanitized public snapshot)
    if (payload.type === EXPEDITION_SOCKET_TYPES.SYNC_STATE) {
      if (!g?.user?.isGM && payload.sceneId && payload.publicSnapshot) {
        const clean = applyIncomingPublicExpeditionSnapshot(payload.sceneId, payload.publicSnapshot);
        this._notifyLocalUpdate(payload.sceneId, {
          kind: payload.kind || "sync",
          publicSnapshot: clean
        });
      }
      return;
    }

    // 2. ACK received by the requesting client
    if (payload.type === EXPEDITION_SOCKET_TYPES.ACTION_ACK) {
      const reqId = String(payload.requestId || "");
      const pending = this._pendingRequests.get(reqId);
      if (pending) {
        clearTimeout(pending.timer);
        this._pendingRequests.delete(reqId);
        if (payload.ok && !g?.user?.isGM && payload.sceneId && payload.publicSnapshot) {
          applyIncomingPublicExpeditionSnapshot(payload.sceneId, payload.publicSnapshot);
        }
        pending.resolve({
          ok: Boolean(payload.ok),
          viaSocket: true,
          code: payload.code || (payload.ok ? "OK" : "ERROR"),
          error: payload.error || null,
          publicSnapshot: payload.publicSnapshot || null
        });
      }
      return;
    }

    // 3. All remaining messages are GM-only authoritative mutations/sync requests
    if (!isActiveGmClient(g)) return;

    const scene = resolveSceneById(payload.sceneId, g);
    const requestId = String(payload.requestId || "");
    const sendAck = result => {
      if (g?.socket && typeof g.socket.emit === "function" && requestId) {
        g.socket.emit(SOCKET_CHANNEL, {
          type: EXPEDITION_SOCKET_TYPES.ACTION_ACK,
          requestId,
          sceneId: payload.sceneId,
          ok: Boolean(result.ok),
          code: result.code || (result.ok ? "OK" : "ERROR"),
          error: result.error || null,
          publicSnapshot: result.publicSnapshot
            ? sanitizePublicExpeditionSnapshot(result.publicSnapshot, payload.sceneId)
            : null
        });
      }
    };

    if (!scene || !isHexcrawlEnabled(scene)) {
      if (requestId) {
        sendAck({
          ok: false,
          code: "HEXCRAWL_DISABLED",
          error: "Cena inválida ou sem Hexcrawl habilitado."
        });
      }
      return;
    }

    if (payload.type === EXPEDITION_SOCKET_TYPES.REQUEST_SYNC) {
      const gmState = getExpeditionGmState(scene, { g });
      this.broadcastPublicSnapshot(scene.id, gmState, { g, kind: "sync" });
      return;
    }

    // Resolve authoritative Foundry User from `game.users` (never trust client-asserted isGM!)
    const senderUser = resolveUserById(payload.senderUserId, g);
    if (!senderUser) {
      sendAck({
        ok: false,
        code: "UNKNOWN_USER",
        error: "Usuário remetente não encontrado na sessão."
      });
      return;
    }

    try {
      let res;
      if (payload.type === EXPEDITION_SOCKET_TYPES.CLAIM_ROLE) {
        res = await this._applyClaimRoleAuthoritative(scene, {
          roleId: payload.roleId,
          actorId: payload.actorId,
          senderUser,
          allowReplaceOccupied: false,
          g,
          JournalEntryClass,
          FolderClass
        });
      } else if (payload.type === EXPEDITION_SOCKET_TYPES.RELEASE_ROLE) {
        res = await this._applyReleaseRoleAuthoritative(scene, {
          roleId: payload.roleId,
          senderUser,
          g,
          JournalEntryClass,
          FolderClass
        });
      } else if (payload.type === EXPEDITION_SOCKET_TYPES.TOGGLE_READY) {
        res = await this._applyToggleReadyAuthoritative(scene, {
          actorId: payload.actorId,
          ready: payload.ready,
          senderUser,
          g,
          JournalEntryClass,
          FolderClass
        });
      } else if (payload.type === EXPEDITION_SOCKET_TYPES.SET_AITUSA_SUPPORT) {
        res = await this._applySetAitusaSupportAuthoritative(scene, {
          roleId: payload.roleId,
          senderUser,
          g,
          JournalEntryClass,
          FolderClass
        });
      } else {
        return;
      }

      sendAck(res);
    } catch (err) {
      console.warn("[CoriaExpedition] Authoritative socket mutation error:", err);
      sendAck({
        ok: false,
        code: "SERVER_ERROR",
        error: "Não foi possível sincronizar a alteração no Painel de Expedição."
      });
    }
  }
}

export { EXPEDITION_ACTION_IDS };
