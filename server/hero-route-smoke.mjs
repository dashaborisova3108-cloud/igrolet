import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { encode } from "./hero-png.mjs";

const origin = "http://127.0.0.1:3001";
const a = "11111111-1111-4111-8111-111111111111";
const b = "22222222-2222-4222-8222-222222222222";
const tokens = new Map([
  [a, "a".repeat(43)],
  [b, "b".repeat(43)],
]);
const hash = (value) => createHash("sha256").update(value).digest("hex");
const assets = [];
const draftRows = new Map();
const imageFiles = new Map();
const forBrowser = process.argv.includes("--browser");
let imageCalls = 0;
let savedPng;

Object.assign(process.env, {
  ENABLE_HERO_IMAGE_GENERATION: "1",
  GEMINI_API_KEY: "test-only",
  GEMINI_IMAGE_MODEL: "test-model",
  GEMINI_MODEL: "test-text-model",
  SUPABASE_URL: "https://test.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "test-only",
});

function fixture(color) {
  const rgba = Buffer.alloc(40 * 40 * 4);
  for (let y = 8; y < 32; y++) {
    for (let x = 8; x < 32; x++) rgba.writeUInt32BE(color, (y * 40 + x) * 4);
  }
  return encode(40, 40, rgba);
}
const realFetch = globalThis.fetch;

globalThis.fetch = async (input, options) => {
  const url = new URL(input);
  if (url.origin === origin) return realFetch(input, options);
  if (url.origin === "https://generativelanguage.googleapis.com") {
    const request = JSON.parse(options.body);
    if (url.pathname.endsWith("/test-text-model:generateContent")) {
      const { originalTexts } = JSON.parse(request.contents[0].parts[0].text);
      const texts = Object.fromEntries(
        Object.entries(originalTexts).map(([key, field]) => [key, field.text]),
      );
      return Response.json({ candidates: [{
        finishReason: "STOP",
        content: { parts: [{ text: JSON.stringify(texts) }] },
      }] });
    }
    const editing = request.contents[0].parts.some((part) => part.inlineData);
    const png = fixture(editing ? 0xcd325cff : 0x008844ff);
    imageCalls++;
    return Response.json({
      candidates: [
        {
          finishReason: "STOP",
          content: {
            parts: [
              {
                inlineData: {
                  mimeType: "image/png",
                  data: png.toString("base64"),
                },
              },
            ],
          },
        },
      ],
    });
  }
  if (url.origin === "https://test.supabase.co") {
    const q = url.searchParams;
    if (url.pathname === "/rest/v1/drafts") {
      if (options.method === "POST") {
        const row = { ...JSON.parse(options.body), id: randomUUID(), revision: 1, updated_at: new Date().toISOString() };
        draftRows.set(row.id, row);
        return Response.json([row]);
      }
      const existing = draftRows.get(q.get("id").slice(3));
      if (existing) {
        return Response.json(q.get("edit_token_hash") === "eq." + existing.edit_token_hash ? [existing] : []);
      }
      const id = q.get("id").slice(3);
      const token = tokens.get(id);
      const valid = token && q.get("edit_token_hash") === "eq." + hash(token);
      return Response.json(valid ? [{ id, template_id: "walk-v1" }] : []);
    }
    if (url.pathname === "/rest/v1/hero_assets") {
      if (options.method === "POST") {
        assert.match(options.headers.Prefer, /resolution=ignore-duplicates/);
        const row = JSON.parse(options.body);
        const duplicate = assets.some(
          (entry) => entry.draft_id === row.draft_id && entry.hash === row.hash,
        );
        if (duplicate) return Response.json([]);
        assets.push(row);
        return Response.json([row]);
      }
      return Response.json(
        assets.filter(
          (row) =>
            q.get("draft_id") === "eq." + row.draft_id &&
            q.get("hash") === "eq." + row.hash,
        ),
      );
    }
    if (
      url.pathname.startsWith("/storage/v1/object/hero-art/") &&
      options.method === "POST"
    ) {
      savedPng = options.body;
      imageFiles.set(url.pathname, savedPng);
      return Response.json({});
    }
  }
  if (
    url.origin === "https://test.supabase.co" &&
    imageFiles.has(url.pathname) &&
    (options.method ?? "GET") === "GET"
  ) {
    return new Response(imageFiles.get(url.pathname));
  }
  throw new Error("Unexpected request: " + url.pathname);
};

async function request(draftId, referencePath) {
  const response = await fetch(origin + "/api/heroes/generate", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Edit-Token": tokens.get(draftId),
    },
    body: JSON.stringify({ draftId, description: "Fox", referencePath }),
  });
  return { status: response.status, body: await response.json() };
}

try {
  await import("./index.mjs");
  if (forBrowser) {
    console.log("BROWSER TEST: fake Gemini and Supabase; leave this window open.");
  } else {
  const created = await request(a);
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const digest = hash(savedPng);
  assert.equal(created.body.imagePath, "/api/hero-art/" + digest + ".png");
  assert.deepEqual(assets, [{ draft_id: a, hash: digest }]);
  console.log("CREATE_AND_LINK: PASS");

  const denied = await request(b, created.body.imagePath);
  assert.equal(denied.status, 404);
  assert.equal(denied.body.error.code, "HERO_NOT_FOUND");
  assert.equal(imageCalls, 1);
  console.log("OTHER_DRAFT_DENIED: PASS");
  const preview = (id) =>
    fetch(origin + created.body.imagePath + "?draftId=" + id, {
      headers: { "X-Edit-Token": tokens.get(id) },
    });

  const own = await preview(a);
  assert.equal(own.status, 200);
  assert.equal(own.headers.get("content-type"), "image/png");
  assert.deepEqual(Buffer.from(await own.arrayBuffer()), savedPng);
  console.log("OWN_PREVIEW: PASS");

  const other = await preview(b);
  assert.equal(other.status, 404);
  assert.equal((await other.json()).error.code, "HERO_NOT_FOUND");
  console.log("OTHER_PREVIEW_DENIED: PASS");
  const repeated = await request(a);
  assert.equal(repeated.status, 201);
  assert.equal(repeated.body.imagePath, created.body.imagePath);
  assert.equal(assets.length, 1);
  assert.equal((await preview(a)).status, 200);
  console.log("REPEATED_IMAGE: PASS");
  const edited = await request(a, created.body.imagePath);
  assert.equal(edited.status, 201);
  assert.notEqual(edited.body.imagePath, created.body.imagePath);
  console.log("EDIT_FROM_REFERENCE: PASS");
  process.exit(0);
  }
} catch (error) {
  console.error(error);
  process.exit(1);
}
