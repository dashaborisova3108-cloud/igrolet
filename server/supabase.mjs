// Только для серверного использования.
// Ключ и полные ответы с данными не выводим в журнал.

const allowedTables = new Set(["drafts", "published_games", "hero_assets", "igrolet_publications", "igrolet_director_publications"]);

export class StorageError extends Error {
  constructor(message, status = 503) {
    super(message);
    this.name = "StorageError";
    this.status = status;
  }
}

export async function databaseRequest(
  table,
  { method = "GET", query = {}, body, ignoreDuplicates = false } = {},
) {
  if (!allowedTables.has(table)) {
    throw new Error("Неизвестная таблица хранилища");
  }

  if (!["GET", "POST", "PATCH"].includes(method)) {
    throw new Error("Недопустимая операция хранилища");
  }

  // На уровне приложения опубликованные снимки не изменяем.
  if ((table === "published_games" || table === "igrolet_publications" || table === "igrolet_director_publications") && method === "PATCH") {
    throw new Error("Опубликованные снимки неизменяемы");
  }

  const base = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!base || !key) {
    throw new StorageError("Не настроено подключение к хранилищу");
  }

  const baseUrl = new URL(base);

  if (
    baseUrl.protocol !== "https:" ||
    !baseUrl.hostname.endsWith(".supabase.co") ||
    baseUrl.username ||
    baseUrl.password ||
    baseUrl.port ||
    baseUrl.pathname !== "/" ||
    baseUrl.search ||
    baseUrl.hash
  ) {
    throw new StorageError("Некорректный адрес хранилища");
  }

  const endpoint = new URL(`/rest/v1/${table}`, baseUrl);

  for (const [name, value] of Object.entries(query)) {
    if (value !== undefined) {
      endpoint.searchParams.set(name, String(value));
    }
  }

  const headers = {
    apikey: key,
    Accept: "application/json",
  };
  // Only legacy service_role keys are JWTs.
  if (!key.startsWith("sb_secret_")) {
    headers.Authorization = `Bearer ${key}`;
  }

  if (method !== "GET") {
    headers["Content-Type"] = "application/json";
    headers.Prefer =
      ignoreDuplicates && method === "POST"
        ? "return=representation,resolution=ignore-duplicates"
        : "return=representation";
  }

  let response;
  let data;

  try {
    response = await fetch(endpoint, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
      redirect: "error",
    });

    data = await response.json();
  } catch {
    // Не пробрасываем исходный сетевой ответ или содержимое запроса.
    throw new StorageError("Хранилище временно недоступно");
  }

  if (!response.ok) {
    const code =
      typeof data?.code === "string" && /^[A-Z0-9_]{1,40}$/i.test(data.code)
        ? data.code
        : "UNKNOWN";

    console.error(
      `Storage: table=${table}, method=${method}, HTTP=${response.status}, code=${code}`,
    );

    throw new StorageError("Не удалось выполнить операцию хранилища");
  }

  if (!Array.isArray(data)) {
    throw new StorageError("Некорректный ответ хранилища");
  }

  return data;
}
