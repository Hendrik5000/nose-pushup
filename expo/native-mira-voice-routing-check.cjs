const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path");
const { transformSync } = require("@babel/core");
const cache = new Map();
function load(name) {
  if (cache.has(name)) return cache.get(name);
  const file = path.join(__dirname, name + ".js"),
    out = {};
  const code = transformSync(fs.readFileSync(file, "utf8"), {
    plugins: ["@babel/plugin-transform-modules-commonjs"],
  }).code;
  new Function("require", "exports", code)(load, out);
  cache.set(name, out);
  return out;
}
const { createMiraSpeechCoordinator } = load("./mira-answer-reader");
const wait = () => new Promise((resolve) => setImmediate(resolve));
async function run() {
  const out = [],
    reports = [];
  let live = true,
    choice = { voice: "actual-de", tempo: "calm" },
    stops = 0;
  const speech = {
    maxSpeechInputLength: 3000,
    getAvailableVoicesAsync: async () => [
      { identifier: "actual-de", name: "Deutsch", language: "de-DE" },
      { identifier: "actual-en", name: "English", language: "en-US" },
    ],
    speak: (text, options) => out.push({ text, options }),
    stop: async () => {
      stops++;
    },
  };
  const coordinator = createMiraSpeechCoordinator(speech);
  const owner = coordinator.createOwner({
    current: () => live,
    report: (state) => reports.push(state),
    choice: () => choice,
  });
  owner.mount();
  assert.equal((await coordinator.listVoices(true)).length, 2);
  await owner.start({ role: "assistant", content: "Test-Antwort" }, () => true);
  await wait();
  assert.equal(out.length, 1);
  assert.equal(out[0].options.voice, "actual-de");
  assert.equal(out[0].options.rate, 0.85);
  out[0].options.onStart();
  out[0].options.onDone();
  choice = { voice: "actual-en", tempo: "brisk" };
  const lease = owner.claim("live");
  assert.equal(await lease.ready, true);
  assert(await lease.speak("Test", { language: "de-DE" }));
  assert.equal(out.length, 2);
  assert.equal(out[1].options.voice, undefined);
  assert.equal(out[1].options.rate, 1.15);
  out[1].options.onStart();
  out[1].options.onDone();
  await lease.release();
  const preview = owner.claim("preview");
  assert.equal(await preview.ready, true);
  assert(await preview.speak("English example", { language: "en-US" }));
  assert.equal(out[2].options.voice, "actual-en");
  assert.equal(out[2].options.rate, 1.15);
  live = false;
  await preview.release();
  assert.equal(stops, 1);
  out[2].options.onStart();
  assert(!owner.claim("preview"));
  owner.dispose();
  console.log(
    "Voice coordinator: real option delivery to answer, Live and preview; language match and stale owner cancellation passed",
  );
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
