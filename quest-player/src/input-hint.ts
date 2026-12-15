// Generated hints sometimes include desktop keys. Keep the goal and show touch controls on phones.
export function touchHint(hint:string, fallback:string) {
  return /(?:\bWASD\b|\b[EWASD]\b|пробел|клавиш|мыш|стрелк(?:и|ами|у|ой))/iu.test(hint) ? fallback : hint;
}
