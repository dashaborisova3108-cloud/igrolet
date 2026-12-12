// Narrow PNG input for Gemini's RGB/RGBA sprites. Re-encode only pixel data:
// no provider metadata, animation, arbitrary formats or large image downloads.
import { crc32, deflateSync, inflateSync } from "node:zlib";

const signature = Buffer.from("89504e470d0a1a0a", "hex");

function check(ok) {
  if (!ok) throw new Error("Unusable sprite PNG");
}

function paeth(a, b, c) {
  const x = Math.abs(b - c), y = Math.abs(a - c), z = Math.abs(a + b - 2 * c);
  return x <= y && x <= z ? a : y <= z ? b : c;
}

export function pixels(png) {
  check(Buffer.isBuffer(png) && png.length <= 6 * 1024 ** 2 && png.subarray(0, 8).equals(signature));
  let width, height, channels, ended = false;
  const data = [];
  for (let p = 8; p < png.length;) {
    const n = png.readUInt32BE(p);
    const type = png.toString("latin1", p + 4, p + 8);
    const end = p + 8 + n;
    check(end + 4 <= png.length && n <= png.length && crc32(png.subarray(p + 4, end)) === png.readUInt32BE(end));
    if (p === 8) {
      check(type === "IHDR" && n === 13);
      width = png.readUInt32BE(16);
      height = png.readUInt32BE(20);
      check(width >= 16 && height >= 16 && width <= 2048 && height <= 2048);
      check(png[24] === 8 && [2, 6].includes(png[25]) && !png[26] && !png[27] && !png[28]);
      channels = png[25] === 6 ? 4 : 3;
    } else if (type === "IDAT") {
      check(data.length < 4096);
      data.push(png.subarray(p + 8, end));
    } else if (type === "IEND") {
      check(n === 0 && end + 4 === png.length);
      ended = true;
    } else {
      check(type !== "acTL" && type !== "tRNS" && (type === "PLTE" || /^[a-z]/.test(type)));
    }
    p = end + 4;
  }
  check(ended && data.length);
  const stride = 1 + width * channels;
  const raw = inflateSync(Buffer.concat(data), { maxOutputLength: height * stride });
  check(raw.length === height * stride);
  const rgba = Buffer.alloc(width * height * 4, 255);
  for (let y = 0; y < height; y++) {
    const row = y * stride, filter = raw[row];
    check(filter <= 4);
    for (let x = 0; x < stride - 1; x++) {
      const i = row + 1 + x;
      const a = x >= channels ? raw[i - channels] : 0;
      const b = y ? raw[i - stride] : 0;
      const c = y && x >= channels ? raw[i - stride - channels] : 0;
      raw[i] += filter === 0 ? 0 : filter === 1 ? a : filter === 2 ? b :
        filter === 3 ? (a + b) >> 1 : paeth(a, b, c);
      rgba[(y * width + Math.floor(x / channels)) * 4 + x % channels] = raw[i];
    }
  }
  return { width, height, rgba };
}

function chunk(type, bytes) {
  const result = Buffer.alloc(bytes.length + 12);
  result.writeUInt32BE(bytes.length);
  result.write(type, 4);
  bytes.copy(result, 8);
  result.writeUInt32BE(crc32(result.subarray(4, -4)), result.length - 4);
  return result;
}

export function encode(width, height, rgba) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  const stride = width * 4 + 1;
  const rows = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    rgba.copy(rows, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([signature, chunk("IHDR", header), chunk("IDAT", deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
}

// A drawn floor shadow is a distinct, thin chroma-colored ribbon, not a
// second global key color. Only remove it after finding a coherent silhouette
// and require it to extend well outside the feet. This leaves pink clothing
// and ordinary brown/red shoes alone.
function removeGroundKey(rgba, width, height, queue, confirmedPinkMatte) {
  function isWine(p) {
    const i = p * 4;
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
    return rgba[i + 3] > 16 && r >= 90 && r - g >= 46 &&
      b - g >= 22 && b >= r * 0.39 && b <= r * 1.18;
  }
  // A strongly saturated reserved-key pixel, not the softer rose shades
  // intended for painted details and clothing.
  function isHotKey(p) {
    const i = p * 4;
    const [r, g, b, a] = [rgba[i], rgba[i + 1], rgba[i + 2], rgba[i + 3]];
    return a > 16 && r >= 148 && g <= 47 && b >= 84 &&
      r - g >= 112 && b - g >= 65 && b >= r * 0.45;
  }
  let x0 = width, x1 = -1, y0 = height, y1 = -1;
  for (let p = 0; p < width * height; p++) {
    if (rgba[p * 4 + 3] <= 16) continue;
    const x = p % width, y = Math.floor(p / width);
    x0 = Math.min(x0, x); x1 = Math.max(x1, x);
    y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  const span = x1 - x0 + 1, tall = y1 - y0 + 1;
  if (span < 18 || tall < 18) return;

  // Limit candidates to the lower quarter of the silhouette and start where
  // they actually touch the bottom-facing alpha edge.
  const floor = Math.max(y0, y1 - Math.ceil(tall * 0.29));
  const seen = new Uint8Array(width * height);
  for (let x = x0; x <= x1; x++) {
    let y = y1;
    while (y >= floor && rgba[(y * width + x) * 4 + 3] <= 16) y--;
    if (y < floor) continue;
    const p0 = y * width + x;
    if (seen[p0] || !isWine(p0)) continue;
    queue[0] = p0;
    seen[p0] = 1;
    let read = 0, write = 1;
    let sx0 = x, sx1 = x, sy0 = y, sy1 = y;
    let hot = 0, bottomContacts = 0, aboveSolid = 0, minBottomX = width, maxBottomX = -1;
    while (read < write) {
      const p = queue[read++], cx = p % width, cy = Math.floor(p / width);
      sx0 = Math.min(sx0, cx); sx1 = Math.max(sx1, cx);
      sy0 = Math.min(sy0, cy); sy1 = Math.max(sy1, cy);
      if (isHotKey(p)) hot++;
      if (cy === y1 || rgba[(p + width) * 4 + 3] <= 16) {
        bottomContacts++;
        minBottomX = Math.min(minBottomX, cx); maxBottomX = Math.max(maxBottomX, cx);
      }
      if (cy > 0 && rgba[(p - width) * 4 + 3] > 16 && !isWine(p - width)) aboveSolid++;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = cx + dx, yy = cy + dy;
        if (xx < 0 || xx >= width || yy < floor || yy > y1) continue;
        const next = yy * width + xx;
        if (seen[next] || !isWine(next)) continue;
        seen[next] = 1;
        queue[write++] = next;
      }
    }
    const sw = sx1 - sx0 + 1, sh = sy1 - sy0 + 1;
    if (sy1 < y1 - Math.max(2, Math.floor(tall * 0.045)) || sy0 <= floor) continue;

    // There must be a non-magenta body above the shadow and transparent
    // "wings" on both lateral edges. Shoes or a cropped red skirt don't
    // normally produce an alpha gap immediately above BOTH outer wings.
    const inset = Math.max(2, Math.floor(sw * 0.13));
    const top = Math.max(y0, Math.min(sy0, sy1 - Math.max(2, Math.ceil(tall * 0.1))));
    function clearAbove(a, b) {
      let clear = 0, samples = 0;
      for (let xx = a; xx <= b; xx++) for (let yy = top - 1; yy >= Math.max(y0, top - 4); yy--) {
        samples++;
        if (rgba[(yy * width + xx) * 4 + 3] <= 16) clear++;
      }
      return samples > 0 && clear >= samples * 0.8;
    }
    const twoWings = clearAbove(sx0, sx0 + inset - 1) && clearAbove(sx1 - inset + 1, sx1);

    const sampleY = Math.max(y0, top - 1);
    let subjectWidth = 0;
    for (let xx = sx0 + inset; xx <= sx1 - inset; xx++) {
      const p = sampleY * width + xx;
      if (rgba[p * 4 + 3] > 16 && !isWine(p)) subjectWidth++;
    }
    const wideRibbon = confirmedPinkMatte && sw >= span * 0.7 && sw >= sh * 3.5 && twoWings && subjectWidth >= sw * 0.22;
    // A pot can fill one end of the image, and a cat leg gap can interrupt
    // the opposite wing. Accept those asymmetric bases only with strong
    // reserved chroma, a wide transparent bottom boundary, and contact with
    // the actual object immediately above. Do not blanket-delete pink.
    const asymmetricBase = hot >= write * 0.64 && sw >= Math.max(9, span * 0.28) && sw >= sh * 1.15 &&
      bottomContacts >= sw * 0.28 && (maxBottomX - minBottomX + 1) >= sw * 0.45 &&
      aboveSolid >= Math.max(3, sw * 0.12) &&
      (clearAbove(sx0, sx0 + inset - 1) || clearAbove(sx1 - inset + 1, sx1) || subjectWidth >= sw * 0.42);
    if (!wideRibbon && !asymmetricBase) {
      // If the reserved pink geometry is still visibly a large base, never
      // save a misleading "clean" preview. A retry can get a different drawing.
      const obviousRemainder = hot >= write * 0.78 && hot >= span * tall * 0.006 &&
        sw >= span * 0.32 && bottomContacts >= sw * 0.45 && aboveSolid >= Math.max(3, sw * 0.1);
      check(!obviousRemainder);
      continue;
    }
    for (let k = 0; k < write; k++) rgba[queue[k] * 4 + 3] = 0;
  }
}

// Recover the foreground color of antialiased edge pixels if their RGB
// closely fits a mix of the confirmed pink matte and a neighboring interior
// color. Keep semi-transparent edges rather than eroding the sprite.
function unspillKey(rgba, width, height, matte) {
  const clean = [];
  for (let y = 2; y < height - 2; y++) for (let x = 2; x < width - 2; x++) {
    const i = (y * width + x) * 4;
    if (rgba[i + 3] <= 16) continue;
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
    if (r - g < 16 || b - g < 10) continue;
    let edge = false, inColor = 0, bestError = Infinity, best, fraction;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      if ((!dx && !dy) || Math.abs(dx) + Math.abs(dy) > 3) continue;
      const j = ((y + dy) * width + x + dx) * 4;
      if (rgba[j + 3] <= 16) {
        if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) edge = true;
        continue;
      }
      if (Math.abs(r - rgba[j]) + Math.abs(g - rgba[j + 1]) + Math.abs(b - rgba[j + 2]) < 22) inColor++;
      if (rgba[j + 3] < 235) continue;
      const dr = matte[0] - rgba[j], dg = matte[1] - rgba[j + 1], db = matte[2] - rgba[j + 2];
      const denom = dr * dr + dg * dg + db * db;
      if (denom < 3500 || (r - g) - (rgba[j] - rgba[j + 1]) < 15 ||
          (b - g) - (rgba[j + 2] - rgba[j + 1]) < 12) continue;
      const a = ((r - rgba[j]) * dr + (g - rgba[j + 1]) * dg + (b - rgba[j + 2]) * db) / denom;
      if (a < 0.14 || a > 0.9) continue;
      const error = Math.abs(r - rgba[j] - a * dr) + Math.abs(g - rgba[j + 1] - a * dg) +
        Math.abs(b - rgba[j + 2] - a * db);
      if (error < bestError) { bestError = error; best = j; fraction = a; }
    }
    if (edge && inColor < 7 && bestError < 21) {
      clean.push([i, rgba[best], rgba[best + 1], rgba[best + 2], Math.round(rgba[i + 3] * (1 - fraction))]);
    }
  }
  for (const [i, r, g, b, a] of clean) {
    rgba[i] = r; rgba[i + 1] = g; rgba[i + 2] = b; rgba[i + 3] = a;
  }
}

export function cutout(png) {
  const { width, height, rgba } = pixels(png);
  // Some edits return a near-white matte instead of the requested magenta.
  // Only key it out when almost the whole outer border confirms that matte.
  function isLightNeutral(i) {
    const low = Math.min(rgba[i], rgba[i + 1], rgba[i + 2]);
    const high = Math.max(rgba[i], rgba[i + 1], rgba[i + 2]);
    return low >= 225 && high - low <= 25;
  }
  function keyedPink(i) {
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
    return r >= 148 && b >= 100 && g <= 55 && r - g >= 104 && b - g >= 67 && r * 1.25 >= b;
  }
  const frame = [];
  let edgePixels = 0, lightPixels = 0, alphaPixels = 0, pinkPixels = 0, purePinkPixels = 0;
  function pureKey(i) {
    return rgba[i] >= 225 && rgba[i + 1] <= 24 && rgba[i + 2] >= 218;
  }
  function sampleEdge(p) {
    edgePixels++;
    const i = p * 4;
    if (rgba[i + 3] <= 16) alphaPixels++;
    else {
      frame.push(i);
      if (isLightNeutral(i)) lightPixels++;
      if (keyedPink(i)) pinkPixels++;
      if (pureKey(i)) purePinkPixels++;
    }
  }
  for (let x = 0; x < width; x++) {
    sampleEdge(x);
    sampleEdge((height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y++) {
    sampleEdge(y * width);
    sampleEdge(y * width + width - 1);
  }
  const lightMatte = lightPixels >= edgePixels * 0.78;
  const alreadyTransparent = alphaPixels >= edgePixels * 0.7;
  const pinkMatte = pinkPixels >= edgePixels * 0.35;
  const strongPinkMatte = purePinkPixels >= edgePixels * 0.65;
  const nearStrongKey = (r, g, b) => r >= 163 && b >= 163 && g <= 100 &&
    Math.abs(r - b) <= 68 && Math.min(r, b) - g >= 70;

  // A soft/compressed fuchsia backdrop may never reach the pure key but
  // still leaves the same dark keyed shadow and color spill. Require a solid
  // majority of the border before using its median color for edge cleanup.
  const pinkFrame = frame.filter((i) => {
    const [r, g, b] = [rgba[i], rgba[i + 1], rgba[i + 2]];
    return r >= 148 && b >= 120 && g <= 100 && Math.min(r, b) - g >= 70 &&
      Math.abs(r - b) <= 95;
  });
  const matte = pinkFrame.length < edgePixels * 0.65 ? null :
    [0, 1, 2].map((channel) => pinkFrame.map((i) => rgba[i + channel]).sort((a, b) => a - b)[Math.floor(pinkFrame.length / 2)]);

  // A generator occasionally uses a uniform gray matte instead. Accept it only
  // if nearly the whole outer border agrees and the color is near-neutral.
  let neutral = null;
  if (!lightMatte && !alreadyTransparent && !pinkMatte) {
    const bins = new Uint32Array(16);
    for (const i of frame) {
      const lo = Math.min(rgba[i], rgba[i + 1], rgba[i + 2]);
      const hi = Math.max(rgba[i], rgba[i + 1], rgba[i + 2]);
      if (hi - lo <= 16) bins[Math.floor((lo + hi) / 32)]++;
    }
    const best = bins.indexOf(Math.max(...bins));
    const center = 8 + best * 16;
    const matches = (i) => Math.max(
      Math.abs(rgba[i] - center), Math.abs(rgba[i + 1] - center), Math.abs(rgba[i + 2] - center),
    ) <= 18;
    if (frame.filter(matches).length >= edgePixels * 0.9) neutral = matches;
  }

  // Remove only background-like pixels connected to the outside.
  // Seed the whole frame: JPEG noise or an opaque corner must not stop cutout.
  const queue = new Uint32Array(width * height);
  const seen = new Uint8Array(width * height);
  let read = 0, write = 0;
  function visit(pixel) {
    if (seen[pixel]) return;
    seen[pixel] = 1;
    const i = pixel * 4;
    const [r, g, b, a] = [rgba[i], rgba[i + 1], rgba[i + 2], rgba[i + 3]];
    const magenta = Math.min(r, b) > 135 && Math.min(r, b) - g >= 52 && Math.abs(r - b) <= 100;
    const pink = strongPinkMatte ? nearStrongKey(r, g, b) : magenta || (pinkMatte && keyedPink(i));
    if (a <= 16 || pink || (lightMatte && isLightNeutral(i)) || neutral?.(i)) {
      rgba[i + 3] = 0;
      queue[write++] = pixel;
    }
  }
  for (let x = 0; x < width; x++) {
    visit(x);
    visit((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    visit(y * width);
    visit(y * width + width - 1);
  }
  while (read < write) {
    const p = queue[read++];
    if (p % width) visit(p - 1);
    if ((p + 1) % width) visit(p + 1);
    if (p >= width) visit(p - width);
    if (p < width * (height - 1)) visit(p + width);
  }

  // Strong chroma-key matte can also remain in closed gaps (e.g. the handle of
  // a cup). Don't apply this to white, weak magenta, or isolated pink pixels.
  if (purePinkPixels >= edgePixels * 0.8) {
    const inner = new Uint8Array(width * height);
    for (let start = 0; start < inner.length; start++) {
      if (inner[start] || rgba[start * 4 + 3] <= 16 || !pureKey(start * 4)) continue;
      inner[start] = 1;
      queue[0] = start;
      let first = 0, last = 1;
      const add = (p) => {
        if (inner[p] || rgba[p * 4 + 3] <= 16 || !pureKey(p * 4)) return;
        inner[p] = 1;
        queue[last++] = p;
      };
      while (first < last) {
        const p = queue[first++];
        if (p % width) add(p - 1);
        if ((p + 1) % width) add(p + 1);
        if (p >= width) add(p - width);
        if (p < width * (height - 1)) add(p + width);
      }
      if (last >= 12) for (let i = 0; i < last; i++) rgba[queue[i] * 4 + 3] = 0;
    }
  }
  // Trim the outermost compression ring before isolating the sprite.
  for (let x = 0; x < width; x++) {
    rgba[x * 4 + 3] = 0;
    rgba[((height - 1) * width + x) * 4 + 3] = 0;
  }
  for (let y = 0; y < height; y++) {
    rgba[y * width * 4 + 3] = 0;
    rgba[(y * width + width - 1) * 4 + 3] = 0;
  }
  // Remove pink spill only close to the already transparent edge. Do not
  // recolor any interior pixels, such as a pink coat or accessory.
  let trimCount = 0;
  for (let p = 0; p < width * height; p++) {
    const i = p * 4;
    if (rgba[i + 3] <= 16) continue;
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
    const spill = strongPinkMatte
      ? nearStrongKey(r, g, b)
      : Math.min(r, b) >= 112 && Math.min(r, b) - g >= 28 && Math.abs(r - b) <= 65;
    const paleSpill = lightMatte && Math.min(r, g, b) >= 200 && Math.max(r, g, b) - Math.min(r, g, b) <= 23;
    if (!spill && !paleSpill && !(!strongPinkMatte && pinkMatte && keyedPink(i))) continue;
    const x = p % width, y = Math.floor(p / width);
    let atEdge = false;
    for (let dy = -5; dy <= 5 && !atEdge; dy++) {
      for (let dx = -5; dx <= 5; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || xx >= width || yy < 0 || yy >= height ||
            rgba[(yy * width + xx) * 4 + 3] <= 16) {
          atEdge = true;
          break;
        }
      }
    }
    if (atEdge) queue[trimCount++] = p;
  }
  for (let k = 0; k < trimCount; k++) rgba[queue[k] * 4 + 3] = 0;

  // Keep the main connected silhouette, not any detached specks or frame.
  const labels = new Uint32Array(width * height);
  let label = 0, largest = 0, largestSize = 0;
  for (let start = 0; start < labels.length; start++) {
    if (labels[start] || rgba[start * 4 + 3] <= 16) continue;
    label++;
    labels[start] = label;
    queue[0] = start;
    let first = 0, last = 1;
    while (first < last) {
      const p = queue[first++];
      const x = p % width, y = Math.floor(p / width);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || xx >= width || yy < 0 || yy >= height) continue;
          const next = yy * width + xx;
          if (labels[next] || rgba[next * 4 + 3] <= 16) continue;
          labels[next] = label;
          queue[last++] = next;
        }
      }
    }
    if (last > largestSize) {
      largest = label;
      largestSize = last;
    }
  }
  for (let p = 0; p < labels.length; p++) {
    if (labels[p] !== largest) rgba[p * 4 + 3] = 0;
  }
  if (matte || alreadyTransparent) {
    removeGroundKey(rgba, width, height, queue, Boolean(matte));
    if (matte) unspillKey(rgba, width, height, matte);
  }

  let x0 = width, y0 = height, x1 = -1, y1 = -1, count = 0;
  for (let p = 0; p < width * height; p++) {
    if (rgba[p * 4 + 3] <= 16) continue;
    const x = p % width, y = Math.floor(p / width);
    x0 = Math.min(x0, x); x1 = Math.max(x1, x);
    y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    count++;
  }
  // Reject empty, opaque, or clipped frames instead of giving the player a tile.
  check(x0 > 0 && y0 > 0 && x1 < width - 1 && y1 < height - 1);
  check(count > width * height * 0.02 && count < width * height * 0.9);
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  check(alreadyTransparent || w < width * 0.94 || h < height * 0.94);
  // A near-full, almost solid rectangle is usually a matte with an alpha rim,
  // not a centered sprite. Do not silently use it on the game scene.
  check(w < width * 0.8 || h < height * 0.8 || count < w * h * 0.93);
  check(w >= 16 && h >= 16 && w <= h * 4 && h <= w * 4);
  // Limit download & decode cost on the phone. Keep feet at the lower edge.
  const scale = Math.min(1, 640 / Math.max(w, h));
  const outW = Math.round(w * scale), outH = Math.round(h * scale);
  const out = Buffer.alloc(outW * outH * 4);
  for (let y = 0; y < outH; y++) {
    const sy = y0 + Math.floor((y + 0.5) * h / outH);
    for (let x = 0; x < outW; x++) {
      const sx = x0 + Math.floor((x + 0.5) * w / outW);
      const i = (sy * width + sx) * 4;
      if (rgba[i + 3] > 16) out.writeUInt32BE(rgba.readUInt32BE(i), (y * outW + x) * 4);
    }
  }
  return encode(outW, outH, out);
}
