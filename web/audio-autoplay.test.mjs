import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import test from "node:test";

const source = readFileSync(new URL("./src/game-audio.ts", import.meta.url), "utf8");
const plain = stripTypeScriptTypes(source.replace("import.meta.env.BASE_URL", '"/"'));
const url = "data:text/javascript;base64," + Buffer.from(plain).toString("base64");

async function scenario(id, { blocked = false, savedMusic = true, hidden = false } = {}) {
  const handlers = new Map();
  let attempts = 0;
  let track;
  let block = blocked;
  class MockElement { closest() { return null; } }
  globalThis.Element = MockElement;
  globalThis.document = {
    hidden,
    addEventListener(name, fn) { handlers.set(name, fn); },
    removeEventListener(name) { handlers.delete(name); },
  };
  globalThis.window = {
    addEventListener(name, fn) { handlers.set(name, fn); },
    removeEventListener(name) { handlers.delete(name); },
  };
  globalThis.localStorage = { getItem() { return JSON.stringify({ music: savedMusic }); }, setItem() {} };
  globalThis.Audio = class {
    constructor() { track = this; }
    paused = true;
    play() {
      attempts += 1;
      if (block) return Promise.reject(new Error("NotAllowedError"));
      this.paused = false;
      return Promise.resolve();
    }
    pause() { this.paused = true; }
  };
  const mod = await import(url + "#" + id);
  const close = mod.installGameAudio();
  return {
    close, mod,
    leavePage: () => handlers.get("pagehide")(),
    attempts: () => attempts,
    track: () => track,
    hide: () => { document.hidden = true; handlers.get("visibilitychange")(); },
    show: () => { document.hidden = false; handlers.get("visibilitychange")(); },
    click: () => { block = false; handlers.get("click")({ isTrusted: true, button: 0, target: new MockElement() }); },
  };
}

test("attempts looped playback during startup without a click", async () => {
  const s = await scenario("allow");
  assert.equal(s.attempts(), 1);
  assert.equal(s.track().paused, false);
  assert.equal(s.track().loop, true);
  s.close();
});
test("recovers if autoplay is blocked and the user clicks", async () => {
  const s = await scenario("deny", { blocked: true });
  assert.equal(s.attempts(), 1);
  assert.equal(s.track().paused, true);
  s.click();
  assert.equal(s.attempts(), 2);
  assert.equal(s.track().paused, false);
  s.close();
});
test("does not override a saved music mute or start in a hidden tab", async () => {
  const muted = await scenario("muted", { savedMusic: false });
  muted.click();
  assert.equal(muted.attempts(), 0);
  muted.close();
  const background = await scenario("hidden", { hidden: true });
  assert.equal(background.attempts(), 0);
  background.show();
  assert.equal(background.attempts(), 1);
  background.close();
});

test("keeps music playing when another tab is selected, but pauses on navigation or mute", async () => {
  const s = await scenario("switch");
  s.hide();
  assert.equal(s.track().paused, false);
  s.show();
  assert.equal(s.attempts(), 1);
  s.leavePage();
  assert.equal(s.track().paused, true);
  s.show();
  assert.equal(s.track().paused, false);
  s.hide();
  s.mod.setSoundPreference("music", 0);
  assert.equal(s.track().paused, true);
  s.show();
  assert.equal(s.track().paused, true);
  s.close();
});

test("migrates mute settings and adjusts live volume without restarting", async () => {
  const s = await scenario("sliders", { savedMusic: 24 });
  assert.equal(s.track().volume, 0.24);
  s.mod.setSoundPreference("music", 42);
  s.mod.setSoundPreference("clicks", 14);
  assert.equal(s.track().volume, 0.42);
  assert.equal(s.attempts(), 1);
  assert.equal(s.mod.preferences.clicks, 14);
  s.mod.setSoundPreference("clicks", 300);
  assert.equal(s.mod.preferences.clicks, 100);
  s.mod.setSoundPreference("music", 0);
  assert.equal(s.track().paused, true);
  assert.equal(s.mod.preferences.clicks, 100);
  s.close();
});
