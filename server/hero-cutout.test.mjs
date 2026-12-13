import assert from "node:assert/strict";
import { test } from "node:test";
import { heroHandler } from "./hero.mjs";
import { cutout, encode, pixels } from "./hero-png.mjs";

test("cutout tolerates uneven magenta and an opaque corner without deleting interior magenta", () => {
  const size = 64;
  const rgba = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const inside = x >= 18 && x < 46 && y >= 18 && y < 46;
      rgba.writeUInt32BE(inside ? 0x008844ff : 0xb24eb4ff, 4 * (y * size + x));
    }
  }
  rgba.writeUInt32BE(0x000000ff, 0);
  rgba.writeUInt32BE(0xff00ffff, 4 * (32 * size + 32));
  const result = pixels(cutout(encode(size, size, rgba)));
  assert.equal(result.width, 28);
  assert.equal(result.height, 28);
  assert.equal(result.rgba.readUInt32BE(4 * (14 * 28 + 14)), 0xff00ffff);
});

test("removes a detached frame and attached pink spill from an already transparent image", () => {
  const size = 64;
  const rgba = Buffer.alloc(size * size * 4);
  const put = (x, y, color) => rgba.writeUInt32BE(color, 4 * (y * size + x));
  for (let y = 18; y < 46; y++) {
    for (let x = 18; x < 46; x++) put(x, y, 0x008844ff);
    put(17, y, 0xc98daeff); // pale magenta spill connected to the subject
  }
  for (let x = 4; x < 60; x++) put(x, 4, 0xd2789cff);
  for (let y = 5; y < 24; y++) put(4, y, 0xd2789cff);
  put(56, 55, 0x333333ff); // detached non-magenta speck
  put(30, 30, 0xff00ffff); // preserve an interior detail
  const result = pixels(cutout(encode(size, size, rgba)));
  assert.equal(result.width, 28);
  assert.equal(result.height, 28);
  assert.equal(result.rgba.readUInt32BE(0), 0x008844ff);
  assert.equal(result.rgba.readUInt32BE(4 * (12 * 28 + 12)), 0xff00ffff);
});

test("a valid image without a removable matte survives only for providers permitting the fallback", async () => {
  const png = encode(64, 64, Buffer.alloc(64 * 64 * 4, 255));
  const catalog = {
    async saveSprite(picture) {
      assert.deepEqual(picture, png);
      return { imagePath: "/test.png" };
    },
  };
  const generate = async () => png;
  const strict = heroHandler(catalog, generate);
  await assert.rejects(strict({ description: "Fox" }), { code: "INVALID_HERO_IMAGE" });
  const forgiving = heroHandler(catalog, generate, { keepBackground: true });
  assert.deepEqual(await forgiving({ description: "Fox" }), {
    imagePath: "/test.png",
    backgroundRemoved: false,
  });
});

test("fallback does not store a broken or empty PNG", async () => {
  const source = heroHandler(
    { async saveSprite() { assert.fail("invalid output must not be stored"); } },
    async () => encode(64, 64, Buffer.alloc(64 * 64 * 4)),
    { keepBackground: true },
  );
  await assert.rejects(source({ description: "Fox" }), { code: "INVALID_HERO_IMAGE" });
});

test("removes a confirmed white matte while preserving light details inside the hero", () => {
  const size = 64;
  const rgba = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const body = x >= 18 && x < 46 && y >= 18 && y < 46;
      rgba.writeUInt32BE(body ? 0x6011aaff : 0xf3f4f6ff, 4 * (y * size + x));
    }
  }
  rgba.writeUInt32BE(0xffffffff, 4 * (32 * size + 32));
  const result = pixels(cutout(encode(size, size, rgba)));
  assert.equal(result.width, 28);
  assert.equal(result.height, 28);
  assert.equal(result.rgba.readUInt32BE(4 * (14 * 28 + 14)), 0xffffffff);
});

test("accepts a tightly cropped hero if most of its actual border is transparent", () => {
  const size = 64;
  const rgba = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (Math.abs(x - 32) + Math.abs(y - 32) <= 30) {
        rgba.writeUInt32BE(0x6011aaff, 4 * (y * size + x));
      }
    }
  }
  const result = pixels(cutout(encode(size, size, rgba)));
  assert.equal(result.width, 61);
  assert.equal(result.height, 61);
});

test("removes a faded light halo but preserves a centered item", () => {
  const width = 64;
  const rgba = Buffer.alloc(width * width * 4);
  for (let y = 0; y < width; y++) {
    for (let x = 0; x < width; x++) {
      const item = x >= 18 && x < 46 && y >= 18 && y < 46;
      const halo = x >= 16 && x < 48 && y >= 16 && y < 48;
      rgba.writeUInt32BE(item ? 0x766130ff : halo ? 0xdcd8d7ff : 0xf3f4f6ff, 4 * (y * width + x));
    }
  }
  const clean = pixels(cutout(encode(width, width, rgba)));
  assert.equal(clean.width, 28);
  assert.equal(clean.height, 28);
  assert.equal(clean.rgba.readUInt32BE(0), 0x766130ff);
});

test("rejects a large opaque tile disguised by a transparent rim", () => {
  const width = 64;
  const rgba = Buffer.alloc(width * width * 4);
  for (let y = 4; y < 60; y++) {
    for (let x = 4; x < 60; x++) rgba.writeUInt32BE(0x7d9d60ff, 4 * (y * width + x));
  }
  assert.throws(() => cutout(encode(width, width, rgba)), /Unusable sprite PNG/);
});

test("removes solid key color in the handle but keeps a tiny interior accent", () => {
  const size = 64;
  const rgba = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const handleHole = x >= 30 && x < 36 && y >= 27 && y < 35;
    const accent = x === 23 && y === 32;
    const solid = x >= 18 && x < 46 && y >= 18 && y < 46 && !handleHole && !accent;
    rgba.writeUInt32BE(solid ? 0x008844ff : 0xff00ffff, 4 * (y * size + x));
  }
  const clean = pixels(cutout(encode(size, size, rgba)));
  assert.equal(clean.width, 28);
  assert.equal(clean.rgba[(14 * 28 + 14) * 4 + 3], 0);
  assert.equal(clean.rgba.readUInt32BE((14 * 28 + 5) * 4), 0xff00ffff);
});

test("clears a flat gray matte without stripping a colored sprite", () => {
  const size = 64, rgba = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const sprite = x >= 18 && x < 46 && y >= 18 && y < 46;
    rgba.writeUInt32BE(sprite ? 0x5092beff : 0x888889ff, 4 * (y * size + x));
  }
  const clean = pixels(cutout(encode(size, size, rgba)));
  assert.equal(clean.width, 28);
  assert.equal(clean.rgba.readUInt32BE(0), 0x5092beff);
});

test("removes a burgundy floor ribbon and wedge without deleting the coat or shoes", () => {
  const size = 96, rgba = Buffer.alloc(size * size * 4);
  const coat = 0xc2347cff, shoes = 0x855a32ff, shadow = 0xb61363ff;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const body = y >= 18 && y < 64 && x >= 30 && x < 66;
    const leg = y >= 64 && y < 73 && ((x >= 33 && x < 44) || (x >= 52 && x < 64));
    const shoe = y >= 73 && y < 77 && ((x >= 31 && x < 45) || (x >= 52 && x < 65));
    const ribbon = y >= 77 && y < 80 && x >= 18 && x < 77;
    const wedge = y >= 69 && y < 77 && x >= 48 - (y - 69) * 0.4 && x <= 48 + (y - 69) * 0.4;
    rgba.writeUInt32BE(body ? coat : leg ? 0x104490ff : shoe ? shoes : ribbon || wedge ? shadow : 0xff00ffff,
      (y * size + x) * 4);
  }
  const clean = pixels(cutout(encode(size, size, rgba)));
  assert.equal(clean.width, 36);
  assert.equal(clean.height, 59);
  assert.equal(clean.rgba.readUInt32BE(0), coat);
  assert.equal(clean.rgba.readUInt32BE(((75 - 18) * 36 + (36 - 30)) * 4), shoes);
  assert.equal(clean.rgba.readUInt32BE(((74 - 18) * 36 + (48 - 30)) * 4), 0);
});

test("cleans matte tint out of an antialiased edge without tinting the opaque artwork", () => {
  const size = 64, rgba = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const core = x >= 18 && x < 46 && y >= 18 && y < 46;
    const edge = x === 17 && y >= 18 && y < 46;
    rgba.writeUInt32BE(core ? 0x128b34ff : edge ? 0x6e5583ff : 0xff00ffff, (y * size + x) * 4);
  }
  const clean = pixels(cutout(encode(size, size, rgba)));
  assert.equal(clean.width, 29);
  const off = (14 * 29) * 4;
  assert.equal(clean.rgba.readUInt32BE(off + 4), 0x128b34ff);
  assert.deepEqual([...clean.rgba.subarray(off, off + 3)], [0x12, 0x8b, 0x34]);
  assert.ok(clean.rgba[off + 3] < 180 && clean.rgba[off + 3] > 135);
});

test("removes a solid dark fuchsia ellipse from a tall landmark on a muted matte", () => {
  const size = 128, rgba = Buffer.alloc(size * size * 4);
  const slate = 0x4f706dff, blushWindow = 0x985068ff, dimMatte = 0xec39c6ff;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const roof = y >= 17 && y <= 39 && Math.abs(x - 64) <= 6 + (y - 17) / 3;
    const tower = y >= 38 && y <= 108 && Math.abs(x - 64) <= 9 + (y - 38) / 9;
    const window = y >= 63 && y <= 68 && x >= 60 && x <= 66;
    const ellipse = ((x - 64) / 34) ** 2 + ((y - 108) / 8) ** 2 <= 1;
    rgba.writeUInt32BE(window ? blushWindow : tower || roof ? slate : ellipse ? 0x95236fff : dimMatte,
      (y * size + x) * 4);
  }
  const clean = pixels(cutout(encode(size, size, rgba)));
  assert.equal(clean.height, 92);
  assert.equal(clean.rgba.readUInt32BE((48 * clean.width + Math.floor(clean.width / 2)) * 4), blushWindow);
  assert.equal(clean.rgba.readUInt32BE(((clean.height - 1) * clean.width + Math.floor(clean.width / 2)) * 4), slate);
});

test("removes asymmetric hot pink under cat paws and between legs, preserving a pink collar", () => {
  const size = 128, rgba = Buffer.alloc(size * size * 4);
  const orange = 0xd38635ff, pinkCollar = 0xcb397bff, wedge = 0xe91882ff, ribbon = 0xca0965ff;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const head = y >= 17 && y < 59 && x >= 59 && x < 97;
    const body = y >= 44 && y < 83 && x >= 31 && x < 89;
    const feet = y >= 80 && y < 101 && ((x >= 38 && x < 54) || (x >= 66 && x < 88));
    const gap = y >= 82 && y <= 102 && x >= 48 && x <= 68;
    const base = y >= 96 && y <= 105 && x >= 29 && x <= 89;
    const collar = y >= 50 && y < 55 && x >= 62 && x < 96;
    rgba.writeUInt32BE(collar ? pinkCollar : body || feet || head ? orange : gap ? wedge : base ? ribbon : 0xf900f7ff,
      (y * size + x) * 4);
  }
  const clean = pixels(cutout(encode(size, size, rgba)));
  assert.equal(clean.height, 84);
  assert.equal(clean.rgba.readUInt32BE(((95 - 17) * clean.width + (55 - 31)) * 4), 0);
  assert.equal(clean.rgba.readUInt32BE(((52 - 17) * clean.width + (70 - 31)) * 4), pinkCollar);
  assert.equal(clean.rgba.readUInt32BE(((99 - 17) * clean.width + (75 - 31)) * 4), orange);
});

test("clears a hot pink ground half-oval under one side of a potted plant", () => {
  const size = 128, rgba = Buffer.alloc(size * size * 4);
  const pot = 0x916039ff, leaf = 0x42945fff, base = 0xdf027aff;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const leaves = y >= 26 && y < 65 && x >= 47 && x < 75;
    const planter = y >= 62 && y < 100 && x >= 29 && x < 82;
    const asymmetricOval = ((x - 76) / 31) ** 2 + ((y - 96) / 11) ** 2 <= 1;
    rgba.writeUInt32BE(planter ? pot : leaves ? leaf : asymmetricOval ? base : 0xff00f5ff,
      (y * size + x) * 4);
  }
  const clean = pixels(cutout(encode(size, size, rgba)));
  assert.deepEqual([clean.width, clean.height], [53, 74]);
  assert.equal(clean.rgba.readUInt32BE((clean.width * clean.height - 1) * 4), pot);
});


test("checks an already alpha-matted sprite without wiping separate reserved-pink shoes", () => {
  const size = 96, rgba = Buffer.alloc(size * size * 4);
  const clothes = 0x785337ff, shoes = 0xdb0478ff;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const body = y >= 18 && y < 62 && x >= 23 && x < 73;
    const leg = y >= 60 && y < 76 && ((x >= 25 && x < 35) || (x >= 62 && x < 72));
    const shoe = y >= 75 && y < 82 && ((x >= 24 && x < 35) || (x >= 62 && x < 73));
    rgba.writeUInt32BE(shoe ? shoes : body || leg ? clothes : 0, (y * size + x) * 4);
  }
  const clean = pixels(cutout(encode(size, size, rgba)));
  assert.equal(clean.height, 64);
  assert.equal(clean.rgba.readUInt32BE(((79 - 18) * clean.width + (29 - 23)) * 4), shoes);
  assert.equal(clean.rgba.readUInt32BE(((79 - 18) * clean.width + (69 - 23)) * 4), shoes);
});
