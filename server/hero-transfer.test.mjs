import assert from "node:assert/strict";
import { test } from "node:test";
import { heroHandler, geminiHero } from "./hero.mjs";
import { encode, pixels } from "./hero-png.mjs";
import { createHash } from "node:crypto";

function fixture() {
  const rgba = Buffer.alloc(40 * 40 * 4);
  for (let y = 8; y < 32; y++) {
    for (let x = 8; x < 32; x++) rgba.writeUInt32BE(0x008844ff, (y * 40 + x) * 4);
  }
  return encode(40, 40, rgba);
}

test("generate and edit with asynchronous storage and a PNG reference", async () => {
  const images = new Map();
  const requests = [];
  const storage = {
    async sprite(path) { return images.get(path); },
    async saveSprite(png) {
      const imagePath = "/api/hero-art/" + createHash("sha256").update(png).digest("hex") + ".png";
      images.set(imagePath, png);
      return { imagePath };
    },
  };
  const generator = geminiHero({ GEMINI_API_KEY: "test-only", GEMINI_IMAGE_MODEL: "test-model" },
    async (url, options) => {
      requests.push(JSON.parse(options.body));
      return Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [
        { inlineData: { mimeType: "image/png", data: fixture().toString("base64") } },
      ] } }] });
    });
  const handler = heroHandler(storage, generator);
  const first = await handler({ description: "Лисёнок в шарфе" });
  const edited = await handler({ description: "Добавь дождевик", referencePath: first.imagePath });
  assert.equal(edited.imagePath, first.imagePath);
  assert.equal(requests[1].contents[0].parts[0].inlineData.data, images.get(first.imagePath).toString("base64"));
  const decoded = pixels(images.get(first.imagePath));
  assert.deepEqual([decoded.width, decoded.height], [24, 24]);
  await assert.rejects(handler({ description: "Лис", referencePath: "https://example.invalid/a.png" }),
    { code: "INVALID_HERO_REFERENCE" });
});

test("configuration and invalid PNG errors contain no upstream details", async () => {
  const store = { async saveSprite() { throw Error("must not save"); } };
  await assert.rejects(heroHandler(store, geminiHero({}))({ description: "Лис" }),
    { code: "HERO_IMAGE_NOT_CONFIGURED" });
  await assert.rejects(heroHandler(store, async () => Buffer.from("invalid"))({ description: "Лис" }),
    { code: "INVALID_HERO_IMAGE" });
});
