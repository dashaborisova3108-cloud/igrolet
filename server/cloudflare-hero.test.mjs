import assert from "node:assert/strict";
import { test } from "node:test";
import jpeg from "jpeg-js";
import { cloudflareHero, cloudflareScene, cloudflareStoryItem } from "./cloudflare-hero.mjs";
import { cutout, encode, pixels } from "./hero-png.mjs";

const env = { CLOUDFLARE_ACCOUNT_ID: "a".repeat(32), CLOUDFLARE_API_TOKEN: "test-token" };

function rgbaFixture(width, height) {
  const rgba = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const center = x > width / 4 && x < 3 * width / 4 && y > height / 4 && y < 3 * height / 4;
      rgba.writeUInt32BE(center ? 0x008844ff : 0xff00ffff, 4 * (y * width + x));
    }
  }
  return rgba;
}

test("sends a prompt and converts the model's JPEG to a usable PNG", async () => {
  const jpegBytes = jpeg.encode({ data: rgbaFixture(64, 64), width: 64, height: 64 }, 96).data;
  const draw = cloudflareHero(env, async (url, options) => {
    assert.equal(url, "https://api.cloudflare.com/client/v4/accounts/" + env.CLOUDFLARE_ACCOUNT_ID + "/ai/run/@cf/black-forest-labs/flux-2-klein-4b");
    assert.equal(options.headers.Authorization, "Bearer test-token");
    assert.equal(options.redirect, "error");
    assert.match(options.body.get("prompt"), /лиса в сапогах/);
    assert.equal(options.body.get("width"), "512");
    assert.equal(options.body.has("input_image_0"), false);
    return Response.json({ success: true, result: { image: Buffer.from(jpegBytes).toString("base64") } });
  });
  const image = await draw("лиса в сапогах");
  assert.equal(pixels(image).width, 64);
  assert.ok(pixels(cutout(image)).width < 64);
});

test("sends a resized reference for a text edit and accepts a PNG", async () => {
  const original = encode(512, 512, rgbaFixture(512, 512));
  const result = encode(64, 64, rgbaFixture(64, 64));
  const draw = cloudflareHero(env, async (_url, options) => {
    assert.match(options.body.get("prompt"), /добавь шарф/);
    const input = options.body.get("input_image_0");
    assert.equal(input.name, "hero.png");
    assert.equal(input.type, "image/png");
    assert.equal(pixels(Buffer.from(await input.arrayBuffer())).width, 480);
    return new Response(result, { headers: { "Content-Type": "image/png" } });
  });
  assert.deepEqual(await draw("добавь шарф", original), result);
});

test("fails locally without settings and does not retry the daily limit", async () => {
  const missing = cloudflareHero({}, () => assert.fail("unexpected fetch"));
  await assert.rejects(missing("лиса"), { code: "HERO_IMAGE_NOT_CONFIGURED" });
  let calls = 0;
  const limited = cloudflareHero(env, () => {
    calls++;
    return Response.json({ success: false, errors: [{ code: 3036 }] }, { status: 429 });
  });
  await assert.rejects(limited("лиса"), { code: "HERO_LIMIT" });
  assert.equal(calls, 1);
});

test("scene generation takes the requested location and returns the full landscape without cutting it out", async () => {
  const environments = ["Сахара на рассвете", "заснеженный лес"];
  let calls = 0;
  const draw = cloudflareScene(env, async (_url, options) => {
    const prompt = options.body.get("prompt");
    assert.ok(prompt.includes(environments[calls]));
    assert.match(prompt, /flat horizontal terrain/);
    assert.equal(options.body.get("width"), "1280");
    assert.equal(options.body.get("height"), "720");
    assert.match(prompt, /No grain/);
    assert.equal(options.body.has("input_image_0"), false);
    const rgba = Buffer.alloc(96 * 64 * 4, calls++ === 0 ? 255 : 220);
    return new Response(encode(96, 64, rgba), { headers: { "Content-Type": "image/png" } });
  });
  const a = await draw(environments[0]);
  const b = await draw(environments[1]);
  assert.equal(pixels(a).width, 96);
  assert.notDeepEqual(a, b);
  assert.equal(calls, 2);
});

test("decodes a wide JPEG generated for a 16:9 first scene", async () => {
  const width = 1280, height = 720;
  const rgba = Buffer.alloc(width * height * 4, 225);
  const bytes = jpeg.encode({ data: rgba, width, height }, 85).data;
  const draw = cloudflareScene(env, async () =>
    new Response(bytes, { headers: { "Content-Type": "image/jpeg" } }));
  const result = pixels(await draw("Оазис"));
  assert.equal(result.width, width);
  assert.equal(result.height, height);
});

test("uses exactly the same style for hero, edit, item and landscape", async () => {
  const img = encode(48, 48, rgbaFixture(48, 48));
  const prompts = [];
  const capture = async (_url, options) => {
    prompts.push(options.body.get("prompt"));
    return new Response(img, { headers: { "Content-Type": "image/png" } });
  };
  await cloudflareHero(env, capture)("A red cat");
  await cloudflareHero(env, capture)("Give it green boots", img);
  await cloudflareScene(env, capture)("Orange desert");
  await cloudflareStoryItem(env, capture)("A blue map");
  const shared = prompts[0].split("\n")[0];
  assert.ok(shared.includes("FIXED ART DIRECTION FOR THIS GAME"));
  assert.ok(prompts.every((prompt) => prompt.split("\n")[0] === shared));
  assert.match(prompts[1], /Give it green boots/);
  assert.match(prompts[3], /A blue map/);
});

test("Mira style applies to all images and differs from the cartoon preset", async () => {
  const img = encode(48, 48, rgbaFixture(48, 48));
  const prompts = [];
  const capture = async (_url, options) => {
    prompts.push(options.body.get("prompt"));
    return new Response(img, { headers: { "Content-Type": "image/png" } });
  };
  await cloudflareHero(env, capture)("A red cat", undefined, undefined, "mira");
  await cloudflareScene(env, capture)("Orange desert", undefined, "mira");
  await cloudflareStoryItem(env, capture)("A blue map", undefined, "mira");
  await cloudflareStoryItem(env, capture)("A blue map", undefined, "cartoon");
  const shared = prompts[0].split("\n")[0];
  assert.match(shared, /Hand-painted 2D children's storybook/);
  assert.ok(prompts.slice(0, 3).every((prompt) => prompt.split("\n")[0] === shared));
  assert.notEqual(prompts[3].split("\n")[0], shared);
});

test("production scene locks to the playfield ratio and keeps the foreground target out of the backdrop", async () => {
  const img = encode(48, 48, rgbaFixture(48, 48));
  const draw = cloudflareScene(env, async (_url, { body }) => {
    assert.equal(body.get("width"), "1280");
    assert.equal(body.get("height"), "640");
    assert.match(body.get("prompt"), /terrain line at exactly 76%/);
    assert.match(body.get("prompt"), /Do not draw any copy.*stone lighthouse/);
    assert.match(body.get("prompt"), /rocks and softly lit kelp/);
    return new Response(img, { headers: { "Content-Type": "image/png" } });
  });
  assert.deepEqual(await draw("An underwater passage with rocks and softly lit kelp", undefined, "auto", {
    floor: 76, foreground: ["a stone lighthouse"],
  }), img);
});

test("exit and platform art use different silhouettes and role instructions", async () => {
  const img = encode(48, 48, rgbaFixture(48, 48));
  const prompts = [];
  const draw = cloudflareStoryItem(env, async (_url, { body }) => {
    prompts.push(body.get("prompt"));
    return new Response(img, { headers: { "Content-Type": "image/png" } });
  });
  await draw("A seabed stone ledge", undefined, "auto", { role: "platform" });
  await draw("A coral arch", undefined, "auto", { role: "exit" });
  assert.match(prompts[0], /horizontal top and bottom/);
  assert.match(prompts[1], /unmistakable doorway/);
  assert.ok(prompts.every((prompt) => !prompt.includes("inventory icon")));
});
