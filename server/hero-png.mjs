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

export function cutout(png) {
  const { width, height, rgba } = pixels(png);
  // Only remove a uniform magenta matte connected to the outside, never
  // similarly coloured isolated details inside a character.
  if (rgba[3] > 16) {
    const queue = new Uint32Array(width * height);
    let read = 0, write = 0;
    function visit(pixel) {
      const i = pixel * 4;
      if (rgba[i + 3] && rgba[i] > 186 && rgba[i + 1] < 80 && rgba[i + 2] > 186) {
        rgba[i + 3] = 0;
        queue[write++] = pixel;
      }
    }
    visit(0);
    while (read < write) {
      const p = queue[read++];
      if (p % width) visit(p - 1);
      if ((p + 1) % width) visit(p + 1);
      if (p >= width) visit(p - width);
      if (p < width * (height - 1)) visit(p + width);
    }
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
