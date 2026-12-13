export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

const forbidden = [
  /https?:\/\/|www\.|t\.me\/|@[\p{L}\d_]{2,}|@[\p{L}\d-]+\.[\p{L}]{2,}/iu,
  /\+?\d[\d\s()\-]{7,}\d/u,
  /(?:^|[^\p{L}\p{N}_])(?:став(?:к(?:а|и|у|е|ой|ою|ам|ами|ах)|ок)|казино|наркот\p{L}*|убий\p{L}*|порно\p{L}*|дурак\p{L}*|идиот\p{L}*)(?=$|[^\p{L}\p{N}_])/iu,
];

export function checkText(value, maxLength = 500) {
  if (typeof value !== "string" || !value.trim() || value.length > maxLength) {
    throw new ApiError(400, "INVALID_HERO_REQUEST", "Опиши героя, не больше 500 символов.");
  }
  const normalized = value.normalize("NFKC").replace(/\p{Cf}/gu, "");
  if (forbidden.some((pattern) => pattern.test(normalized))) {
    throw new ApiError(422, "UNSAFE_CONTENT", "Убери ссылки, контакты, номера телефонов и неподходящие слова.");
  }
  return value.trim();
}
