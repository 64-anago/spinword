const { test } = require("node:test");
const assert = require("node:assert/strict");
const { audioSource, playbackRate } = require("./load-ts.cjs")("lib/audio-playback.ts");
test("登録音声URLを扱い、利用条件が未確認の辞書音声は読み上げに回す", () => {
  assert.equal(audioSource("//example.com/word.mp3"), "https://example.com/word.mp3");
  assert.equal(audioSource("https://ssl.gstatic.com/dictionary/sounds/hello.mp3"), undefined);
  assert.equal(audioSource("https://api.dictionaryapi.dev/media/hello.mp3"), undefined);
  assert.equal(audioSource("javascript:alert(1)"), undefined);
  assert.equal(audioSource(""), undefined);
});
test("再生速度を対応範囲に収める", () => {
  assert.equal(playbackRate(0.1), 0.5);
  assert.equal(playbackRate(3), 2);
  assert.equal(playbackRate(NaN), 1);
  assert.equal(playbackRate(1.25), 1.25);
});
