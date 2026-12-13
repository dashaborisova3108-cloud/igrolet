import { test } from "node:test";
import assert from "node:assert/strict";
import { appendDictation, localRecognizer, prepareLocalSpeech } from "./src/dictation.ts";

class Offline {
  processLocally = false;
  static available() { return Promise.resolve("available"); }
}
class RemoteOnly {
  static available() { return Promise.resolve("available"); }
}

test("recognizes only secure on-device speech", () => {
  assert.equal(localRecognizer({ isSecureContext: false, SpeechRecognition: Offline }), null);
  assert.equal(localRecognizer({ isSecureContext: true, SpeechRecognition: class {} }), null);
  assert.throws(() => prepareLocalSpeech(RemoteOnly));
  const engine = prepareLocalSpeech(Offline);
  assert.equal(engine.processLocally, true);
  assert.equal(engine.lang, "ru-RU");
  assert.equal(engine.continuous, false);
});

test("appends speech without clearing text, within both field limits", () => {
  assert.equal(appendDictation("Кот", " собирает   пирамиду ", 500), "Кот собирает пирамиду");
  assert.equal(appendDictation("Добавь", " красный шарф ", 300), "Добавь красный шарф");
  assert.equal(appendDictation("слово", "ещё", 5), "слово");
  assert.equal(appendDictation("кот", " хвост ", 6), "кот хв");
});
