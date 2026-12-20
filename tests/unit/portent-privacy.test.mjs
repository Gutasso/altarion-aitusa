import test from "node:test";
import assert from "node:assert/strict";
import { installFoundryStubs } from "../helpers/foundry-stubs.mjs";

const { hookRegistry } = installFoundryStubs();
const { CoriaChatTabs } = await import("../../scripts/chat-tabs.js");
CoriaChatTabs.init();

test("Flinn Portent blind roll messages are strictly hidden from non-GM players and visible only to GM", () => {
  const portentMsg = {
    id: "msg-portent-1",
    blind: true,
    whisper: ["user-gm"],
    author: { id: "user-flinn" },
    flags: { "altarion-aitusa": { isPortentBlindRoll: true } }
  };

  // Non-GM player (even Flinn himself or another player) MUST NOT see blind Portent rolls
  globalThis.game.user = { id: "user-flinn", name: "Flinn", isGM: false };
  assert.equal(CoriaChatTabs._isMessageVisibleToCurrentUser(portentMsg), false);

  globalThis.game.user = { id: "user-parva", name: "Parva", isGM: false };
  assert.equal(CoriaChatTabs._isMessageVisibleToCurrentUser(portentMsg), false);

  // GM MUST see them
  globalThis.game.user = { id: "user-gm", name: "Gamemaster", isGM: true };
  assert.equal(CoriaChatTabs._isMessageVisibleToCurrentUser(portentMsg), true);
});

test("renderChatMessageHTML completely strips Portent blind roll DOM for non-GM players", () => {
  const renderHooks = hookRegistry.get("renderChatMessageHTML") || [];
  assert.ok(renderHooks.length >= 1, "renderChatMessageHTML hook must be registered");

  const fakeEl = Object.assign(new globalThis.HTMLElement(), {
    style: {},
    attrs: {},
    dataset: {},
    innerHTML: "<div class='dice-total'>19</div>",
    setAttribute(k, v) {
      this.attrs[k] = v;
    }
  });
  const portentMsg = {
    id: "msg-portent-dom",
    flags: { "altarion-aitusa": { isPortentBlindRoll: true } }
  };

  // Non-GM client: DOM must be hidden and innerHTML wiped
  globalThis.game.user = { id: "user-kyrion", name: "Kyrion", isGM: false };
  for (const fn of renderHooks) fn(portentMsg, fakeEl);

  assert.equal(fakeEl.style.display, "none", "Portent blind message must be display:none for players");
  assert.equal(fakeEl.attrs["aria-hidden"], "true", "Portent blind message must have aria-hidden=true");
  assert.equal(fakeEl.innerHTML, "", "Portent blind message innerHTML must be completely wiped for players");
});
