export async function readJsonResponse(response) {
  const body = await response.text();
  try {
    return JSON.parse(body);
  } catch {
    const looksLikeHtml = /^(?:\s*<!doctype\s+html|\s*<html\b)/i.test(body);
    throw new Error(looksLikeHtml
      ? 'Сервер генерации вернул страницу вместо данных. Проверь подключение мастерской и попробуй ещё раз.'
      : 'Сервер генерации вернул некорректный ответ. Попробуй ещё раз.');
  }
}
