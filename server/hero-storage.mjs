import { createHash } from "node:crypto";
import { ApiError } from "./hero-errors.mjs";

const MAX_PNG = 6 * 1024 ** 2;
const signature = Buffer.from("89504e470d0a1a0a", "hex");
const pathPattern = /^\/api\/hero-art\/([a-f0-9]{64})\.png$/;

function storageFailure() {
  return new ApiError(
    503,
    "HERO_STORAGE_UNAVAILABLE",
    "Хранилище героев временно недоступно.",
  );
}

function connection(filename) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  let base;

  try {
    base = new URL(process.env.SUPABASE_URL);
  } catch {
    throw storageFailure();
  }

  if (
    !key ||
    base.protocol !== "https:" ||
    !base.hostname.endsWith(".supabase.co") ||
    base.username ||
    base.password ||
    base.port ||
    base.pathname !== "/" ||
    base.search ||
    base.hash
  ) {
    throw storageFailure();
  }

  return {
    url: new URL(`/storage/v1/object/hero-art/${filename}`, base),
    headers: {
      apikey: key,
      ...(key.startsWith("sb_secret_") ? {} : {Authorization: `Bearer ${key}`}),
    },
  };
}

function hash(png) {
  return createHash("sha256").update(png).digest("hex");
}

// Внутренний метод: принимает только результат обработки PNG.
// Не подключать напрямую к пользовательской загрузке файлов.
export async function saveHeroPng(png) {
  if (
    !Buffer.isBuffer(png) ||
    png.length < 8 ||
    png.length > MAX_PNG ||
    !png.subarray(0, 8).equals(signature)
  ) {
    throw new ApiError(
      400,
      "INVALID_HERO_IMAGE",
      "Некорректный PNG героя.",
    );
  }

  const digest = hash(png);
  const { url, headers } = connection(`${digest}.png`);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        ...headers,
        "Content-Type": "image/png",
        // По этому имени всегда сохраняются одни и те же байты:
        // имя вычислено по SHA-256 содержимого.
        "x-upsert": "true",
      },
      body: png,
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });

    await response.body?.cancel();

    if (!response.ok) throw storageFailure();
  } catch {
    throw storageFailure();
  }

  return { imagePath: `/api/hero-art/${digest}.png` };
}

// ВАЖНО: право доступа проверяет вызывающий HTTP-обработчик.
// Само знание пути не является разрешением на чтение или редактирование.
export async function readHeroPng(imagePath) {
  const match =
    typeof imagePath === "string" && pathPattern.exec(imagePath);

  if (!match) {
    throw new ApiError(
      400,
      "INVALID_HERO_REFERENCE",
      "Некорректный путь героя.",
    );
  }

  const { url, headers } = connection(`${match[1]}.png`);

  try {
    const response = await fetch(url, {
      headers,
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });

    if (!response.ok) {
      await response.body?.cancel();
      throw storageFailure();
    }

    const chunks = [];
    let size = 0;

    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > MAX_PNG) throw storageFailure();
      chunks.push(chunk);
    }

    const png = Buffer.concat(chunks);

    if (
      png.length < 8 ||
      !png.subarray(0, 8).equals(signature) ||
      hash(png) !== match[1]
    ) {
      throw storageFailure();
    }

    return png;
  } catch {
    // Не возвращаем ответы провайдера и секреты.
    throw storageFailure();
  }
}