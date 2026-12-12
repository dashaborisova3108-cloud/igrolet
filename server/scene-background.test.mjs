import assert from "node:assert/strict";
import { once } from "node:events";
import http from "node:http";
import { encode, pixels } from "./hero-png.mjs";
import { test } from "node:test";

test("background route requires draft access and renders the original idea or explicit override", async () => {
  const idea = "Лисёнок ищет оазис в Сахаре";
  const draftId = "11111111-1111-4111-8111-111111111111";
  const token = "a".repeat(43);
  const png = encode(48, 32, Buffer.alloc(48 * 32 * 4, 255));
  const iconRgba = Buffer.alloc(48 * 48 * 4);
  for (let y = 0; y < 48; y++) {
    for (let x = 0; x < 48; x++) {
      const object = x >= 12 && x < 36 && y >= 12 && y < 36;
      iconRgba.writeUInt32BE(object ? 0x338844ff : 0xff00ffff, (y * 48 + x) * 4);
    }
  }
  const brief = {
    treatment: "storybook", hero: "A non-human bear cub with brown fur, round ears and a furry muzzle",
    background0: "An empty sandstone valley with low dunes and quiet palms under turquoise sky",
    background1: "A calm oasis among golden cliffs", item0: "A brass leaf pendant",
    item1: "A glass bead shaped like a drop", platform: "A low flat sandstone bench",
    exit: "An ancient rounded archway", target: "A wide round stone fountain",
  };
  let activeBrief;
  const icon = encode(48, 48, iconRgba);
  const requests = [];
  const originalFetch = globalThis.fetch;
  const originalCreate = http.createServer;
  const settings = {
    HERO_IMAGE_PROVIDER: "cloudflare",
    ENABLE_HERO_IMAGE_GENERATION: "1",
    CLOUDFLARE_ACCOUNT_ID: "a".repeat(32),
    CLOUDFLARE_API_TOKEN: "test-token",
    SUPABASE_URL: "https://test.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "test-only",
    GEMINI_MODEL: "test-text",
    GEMINI_API_KEY: "test-only",
  };
  const oldSettings = Object.fromEntries(Object.keys(settings).map((key) => [key, process.env[key]]));
  Object.assign(process.env, settings);
  let server;
  try {
    http.createServer = (...args) => {
      server = originalCreate(...args);
      const listen = server.listen.bind(server);
      server.listen = (_port, host, callback) => listen(0, host, callback);
      return server;
    };
    globalThis.fetch = async (input, options) => {
      const url = new URL(input);
      if (url.origin === "https://test.supabase.co" && url.pathname === "/rest/v1/drafts") {
        if (options.method === "POST") {
          const saved = JSON.parse(options.body);
          assert.equal(saved.game.artStyleId, "mira");
          return Response.json([{ ...saved, id: draftId, revision: 1 }], { status: 201 });
        }
        assert.equal(url.searchParams.get("id"), "eq." + draftId);
        const game = { artStyleId: activeBrief ? "auto" : "mira", ...(activeBrief ? { artBrief: activeBrief } : {}), stages: [
          { title: "Тайный проход", item: { name: "Раковина с картой" } },
          { title: "Затонувший корабль", item: { name: "Светящаяся жемчужина" } },
        ] };
        return Response.json([{ id: draftId, template_id: "walk-v1", idea, game }]);
      }
      if (url.origin === "https://test.supabase.co" && url.pathname === "/rest/v1/hero_assets" && options.method === "POST") {
        return Response.json([JSON.parse(options.body)]);
      }
      if (url.origin === "https://test.supabase.co" && url.pathname.startsWith("/storage/v1/object/hero-art/") && options.method === "POST") {
        return Response.json({});
      }
      if (url.origin === "https://generativelanguage.googleapis.com") {
        const input = JSON.parse(JSON.parse(options.body).contents[0].parts[0].text);
        const replacements = {
          "stages[0].title": "Подводные ворота",
          "stages[1].title": "Путь к кораллам",
          "stages[1].messages.completed": "Ты осветил путь домой!",
        };
        const output = Object.fromEntries(Object.entries(input.originalTexts)
          .map(([key, value]) => [key, replacements[value.field] ?? value.text]));
        if (input.idea.startsWith("Медвежонок")) {
          for (const [key, value] of Object.entries(brief)) output["visual_" + key] = value;
          output.mini_game_0 = "pairs";
          output.mini_game_1 = "lights";
        }
        return Response.json({ candidates: [{
          finishReason: "STOP",
          content: { parts: [{ text: JSON.stringify(output) }] },
        }] });
      }
      if (url.origin === "https://api.cloudflare.com") {
        const prompt = options.body.get("prompt");
        requests.push(prompt);
        return new Response(/inventory icon|full-body character sprite/u.test(prompt) ? icon : png, { headers: { "Content-Type": "image/png" } });
      }
      throw new Error("Unexpected outgoing request");
    };

    await import("./index.mjs");
    if (!server.listening) await once(server, "listening");
    const path = "http://127.0.0.1:" + server.address().port + "/api/backgrounds/generate";
    const story = await originalFetch(path.replace("/backgrounds/", "/games/"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idea: "Осьминог ищет путь домой", artStyleId: "mira" }),
    });
    const storyBody = await story.json();
    assert.equal(story.status, 200, JSON.stringify(storyBody));
    assert.deepEqual(storyBody.game.stages.map((stage) => stage.title), ["Подводные ворота", "Путь к кораллам"]);
    assert.equal(storyBody.game.stages[1].messages.completed, "Ты осветил путь домой!");
    assert.equal(storyBody.game.artStyleId, "mira");
    const saved = await originalFetch(path.replace("/backgrounds/generate", "/drafts"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idea, title: "Подводные ворота", game: storyBody.game, templateId: "walk-v1" }),
    });
    const savedBody = await saved.json();
    assert.equal(saved.status, 201, JSON.stringify(savedBody));
    assert.equal(savedBody.draft.game.artStyleId, "mira");
    const request = (description, editToken, stageIndex) => originalFetch(path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(editToken ? { "X-Edit-Token": editToken } : {}),
      },
      body: JSON.stringify({ draftId, description, stageIndex }),
    });
    const denied = await request(undefined, undefined);
    assert.equal(denied.status, 401);
    assert.equal((await denied.json()).error.code, "EDIT_TOKEN_REQUIRED");
    assert.equal(requests.length, 0);

    const automatic = await request(undefined, token);
    assert.equal(automatic.status, 200);
    assert.equal(automatic.headers.get("content-type"), "image/png");
    assert.match(automatic.headers.get("X-Game-Art-Path"), /^\/api\/hero-art\/[a-f0-9]{64}\.png$/);
    assert.deepEqual(Buffer.from(await automatic.arrayBuffer()), png);
    assert.ok(requests[0].includes(idea));
    assert.match(requests[0], /sand gold, warm terracotta/);

    const edited = await request("Заснеженный лес", token, 1);
    assert.equal(edited.status, 200);
    await edited.arrayBuffer();
    assert.match(requests[1], /takes precedence.*Заснеженный лес/);
    assert.match(requests[1], /Second scene: Затонувший корабль/);

    const item = (stageIndex) => originalFetch(path.replace("/backgrounds/", "/items/"), {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Edit-Token": token },
      body: JSON.stringify({ draftId, stageIndex }),
    });
    const unsupported = await item(2);
    assert.equal(unsupported.status, 400);
    const second = await item(1);
    assert.equal(second.status, 200);
    assert.match(second.headers.get("X-Game-Art-Path"), /^\/api\/hero-art\/[a-f0-9]{64}\.png$/);
    const sprite = pixels(Buffer.from(await second.arrayBuffer()));
    assert.deepEqual([sprite.width, sprite.height], [24, 24]);
    assert.match(requests[2], /Only draw this item: Светящаяся жемчужина/);
    assert.match(requests[2], /Full-color painted illustration/);
    assert.match(requests[2], /sand gold, warm terracotta/);
    assert.equal(sprite.rgba.readUInt32BE(0), 0x338844ff);
    assert.doesNotMatch(requests[2], /Раковина с картой/);

    const planned = await originalFetch(path.replace("/backgrounds/", "/games/"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idea: "Медвежонок в Сахаре", themeId: "space", templateId: "walk-v1" }),
    });
    const plannedBody = await planned.json();
    assert.equal(planned.status, 200, JSON.stringify(plannedBody));
    assert.deepEqual(plannedBody.game.artBrief, brief);
    assert.deepEqual(plannedBody.game.stages.map((stage) => stage.challenge), ["pairs", "lights"]);
    activeBrief = plannedBody.game.artBrief;
    const automaticBg = await request(undefined, token, 0);
    assert.equal(automaticBg.status, 200);
    await automaticBg.arrayBuffer();
    const hero = await originalFetch(path.replace("/backgrounds/", "/heroes/"), {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Edit-Token": token },
      body: JSON.stringify({ draftId, description: "Имя героя" }),
    });
    assert.equal(hero.status, 201, JSON.stringify(await hero.json()));
    const automaticItem = await item(0);
    assert.equal(automaticItem.status, 200);
    await automaticItem.arrayBuffer();
    assert.match(requests[3], /empty sandstone valley/);
    assert.doesNotMatch(requests[3], /Лисёнок ищет|Тайный проход/);
    assert.match(requests[4], /non-human bear cub/);
    assert.doesNotMatch(requests[4], /Имя героя/);
    assert.match(requests[5], /brass leaf pendant/);
    assert.ok(requests.slice(3).every((prompt) => prompt.split("\n")[0] === requests[3].split("\n")[0]));
  } finally {
    if (server?.listening) await new Promise((resolve) => server.close(resolve));
    http.createServer = originalCreate;
    globalThis.fetch = originalFetch;
    for (const [key, value] of Object.entries(oldSettings)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
