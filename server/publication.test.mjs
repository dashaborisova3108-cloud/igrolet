import { samples, recovery, mock } from './lab-fixtures.mjs';
import { planRules } from "./rules.mjs";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { once } from "node:events";
import http from "node:http";
import { test } from "node:test";
import { encode } from "./hero-png.mjs";

for (const rules of [undefined,Object.values(samples)[0],await planRules(Object.keys(recovery)[0],mock)])
test("publication fails closed and reopens with art, rules=" + (rules?.mode ?? Boolean(rules)), async () => {
  const raw = JSON.parse((await readFile(new URL("../shared/walk/walk-example.json", import.meta.url), "utf8")).replace(/^\uFEFF/, ""));
  const game = raw.game ?? raw;
  if (rules) game.rules = rules;
  game.stages = game.stages.slice(0, 2);
  game.stages[0].challenge = "pairs";
  game.stages[1].challenge = "lights";
  const bytes = encode(24, 24, Buffer.alloc(24 * 24 * 4, 225));
  const digest = createHash("sha256").update(bytes).digest("hex");
  game.hero.customSprite = "/api/hero-art/" + digest + ".png";
  game.stages[0].background = game.hero.customSprite;
  const draftId = randomUUID();
  const token = "a".repeat(43);
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const payload = {
    title: "Тропинка к морю", idea: rules?.mode==="transform" ? Object.keys(recovery)[0] : "Лисёнок ищет друзей", themeId: null,
    authorNickname: "РыжийЛис", game,
  };

  const realFetch = globalThis.fetch;
  const realCreate = http.createServer;
  const settings = { SUPABASE_URL: "https://test.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "test-only", IGROLET_MOD_PORT: "8787" };
  const oldSettings = Object.fromEntries(Object.keys(settings).map((key) => [key, process.env[key]]));
  Object.assign(process.env, settings);
  let server, mode = "block";
  const acceptedRows = [];
  const checked = new Set();
  try {
    http.createServer = (...args) => {
      server = realCreate(...args);
      const listen = server.listen.bind(server);
      server.listen = (_port, host, callback) => listen(0, host, callback);
      return server;
    };
    globalThis.fetch = async (input, options) => {
      const url = new URL(input);
      if (url.href === "http://127.0.0.1:8787/moderate") {
        const { fields } = JSON.parse(options.body);
        assert.ok(fields.length <= 24);
        for (const { path, text } of fields) {
          checked.add(path);
          assert.equal(text.includes(token), false);
          assert.equal(text.includes("/api/hero-art/"), false);
        }
        if (mode === "offline") return new Response("", { status: 503 });
        if (mode === "malformed") return Response.json({ allowed: true, results: [] });
        const results = fields.map(({ path }) => ({
          path, decision: mode === "block" && path === "game.stages[1].title" ? "rewrite" : "allow",
        }));
        return Response.json({ allowed: results.every((row) => row.decision === "allow"), results });
      }
      assert.equal(url.origin, "https://test.supabase.co");
      if (url.pathname === "/rest/v1/drafts") {
        const owned = url.searchParams.get("id") === "eq." + draftId &&
          url.searchParams.get("edit_token_hash") === "eq." + tokenHash;
        return Response.json(owned ? [{ id: draftId, template_id: "walk-v1", game }] : []);
      }
      if (url.pathname === "/rest/v1/hero_assets") {
        assert.equal(url.searchParams.get("hash"), "in.(" + digest + ")");
        return Response.json([{ hash: digest }]);
      }
      if (url.pathname === "/rest/v1/igrolet_publications") {
        if (options.method === "POST") {
          assert.equal(mode, "allow");
          const row = JSON.parse(options.body);
          acceptedRows.push(row);
          return Response.json([row]);
        }
        const id = url.searchParams.get("id")?.slice(3);
        const hash = url.searchParams.get("art_hashes")?.slice(4, -1);
        return Response.json(acceptedRows.filter((row) =>
          (!id || row.id === id) && (!hash || row.art_hashes.includes(hash))));
      }
      if (url.pathname === "/storage/v1/object/hero-art/" + digest + ".png") {
        return new Response(bytes);
      }
      throw new Error("Unplanned dependency request");
    };

    await import("./index.mjs?rules=" + (rules?.mode ?? Boolean(rules)));
    if (!server.listening) await once(server, "listening");
    const api = "http://127.0.0.1:" + server.address().port;
    const publish = (auth = token, body = payload) => realFetch(api + "/api/games/publish", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Draft-Id": draftId, "X-Edit-Token": auth },
      body: JSON.stringify(body),
    });

    const health = await (await realFetch(api + "/api/health")).json();
    assert.equal(health.mode, "catalog");
    for (const path of ["/api/games/generate","/api/heroes/generate","/api/backgrounds/generate","/api/items/generate"]) {
      const locked = await realFetch(api + path,{method:"POST"});
      assert.equal(locked.status,503);
      assert.equal((await locked.json()).error.code,"CREATION_UNAVAILABLE");
    }
    const badToken = await publish("b".repeat(43));
    assert.equal(badToken.status, 404);
    assert.equal(checked.size, 0);
    const rejected = await publish();
    assert.equal(rejected.status, 422);
    const bad = await rejected.json();
    assert.equal(bad.error.code, "CONTENT_REWRITE");
    assert.equal(bad.error.retryable, false);
    assert.deepEqual(bad.error.fields.map(({ path }) => path), ["game.stages[1].title"]);
    assert.ok(checked.has("title") && checked.has("authorNickname") && checked.has("game.stages[0].messages.start"));
    assert.equal(acceptedRows.length, 0);

    for (mode of ["offline", "malformed"]) {
      const down = await publish();
      assert.equal(down.status, 503);
      const trouble = await down.json();
      assert.equal(trouble.error.code, "MODERATION_UNAVAILABLE");
      assert.equal(trouble.error.retryable, true);
      assert.equal(acceptedRows.length, 0);
    }

    mode = "allow";
    const success = await publish();
    const result = await success.json();
    assert.equal(success.status, 201, JSON.stringify(result));
    assert.equal(acceptedRows.length, 1);
    const saved = result.publishedGame;
    assert.deepEqual(saved.game.rules,rules);
    if (rules) assert.ok(checked.has("game.rules.actions.0.result"));
    const picture = "/api/public-art/" + saved.id + "/" + digest + ".png";
    assert.equal(saved.game.hero.customSprite, picture);
    assert.equal(saved.game.stages[0].background, picture);
    assert.deepEqual(saved.game.stages.map((stage) => stage.challenge), ["pairs", "lights"]);

    // Independent consumer: no author's draft ID or token on any of these.
    const list = await (await realFetch(api + "/api/games")).json();
    assert.deepEqual(list.games.map(({ id }) => id), [saved.id]);
    const opened = await (await realFetch(api + "/api/games/" + saved.id)).json();
    assert.deepEqual(opened.publishedGame, saved);
    const publicImage = await realFetch(api + picture);
    assert.equal(publicImage.status, 200);
    assert.deepEqual(Buffer.from(await publicImage.arrayBuffer()), bytes);
    const unrelated = await realFetch(api + picture.replace(saved.id, randomUUID()));
    assert.equal(unrelated.status, 404);
    assert.equal(JSON.stringify(saved).includes(token), false);
  } finally {
    if (server?.listening) await new Promise((resolve) => server.close(resolve));
    http.createServer = realCreate;
    globalThis.fetch = realFetch;
    for (const [key, value] of Object.entries(oldSettings)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
