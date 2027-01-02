const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { transformSync } = require("@babel/core");
const cache = new Map();
function load(name) {
  const base = name.replace(/\.(js|ts)$/, "");
  if (cache.has(base)) return cache.get(base);
  const file = [".ts", ".js"].map((ext) => path.join(__dirname, base + ext)).find(fs.existsSync);
  assert(file, name);
  const result = {};
  cache.set(base, result);
  const code = transformSync(fs.readFileSync(file, "utf8"), {
    plugins: ["@babel/plugin-transform-typescript", "@babel/plugin-transform-modules-commonjs"],
    filename: file,
  }).code;
  new Function("exports", "require", code)(result, load);
  return result;
}
async function run() {
  const { runNativeMiraDailyAction } = load("./native-mira-daily-action");
  const { createNativeDailyStore } = load("./native-daily-tools");
  const data = new Map();
  let active = true;
  let fail = false;
  const store = createNativeDailyStore({
    getItemAsync: async (k) => data.get(k) ?? null,
    setItemAsync: async (k, v) => {
      if (fail) throw Error("synthetic disk failure");
      data.set(k, v);
    },
  });
  const recorded = [];
  const args = {
    owner: "account-a",
    store,
    current: () => active,
    makeId: () => "00000000-0000-4000-8000-000000000001",
    today: () => "2027-01-02",
    onConfirmed: async (kind, count) => {
      recorded.push([kind, count]);
    },
  };
  const act = (command, input, overrides = {}) =>
    runNativeMiraDailyAction({ ...args, command, input, ...overrides });
  assert.match(await act("shopping-add", "Einkaufsliste hinzufügen: Milch, Brot"), /hinzugefügt/);
  assert.deepEqual(recorded, [["shopping-add", 2]]);
  await act("shopping-add", "Einkaufsliste hinzufügen: Milch");
  await act("shopping-read", "Einkaufsliste anzeigen");
  assert.equal(recorded.length, 1);
  assert.match(await act("grade-add", "Note eintragen: Mathe | 2 | einfach"), /Eingetragen/);
  assert.deepEqual(recorded.at(-1), ["grade-add", 1]);
  assert.match(
    await act("countdown-add", "Countdown hinzufügen: 2027-04-05 | Ferien"),
    /hinzugefügt/,
  );
  assert.deepEqual(recorded.at(-1), ["countdown-add", 1]);
  assert.match(
    await act("cards-add", "Lernkarten speichern: Algebra\nx: Variable\ny: Term"),
    /2 Lernkarten/,
  );
  assert.deepEqual(recorded.at(-1), ["cards-add", 2]);
  assert.equal(recorded.length, 4);
  fail = true;
  assert.match(await act("shopping-add", "Einkaufsliste hinzufügen: Banane"), /nicht bestätigt/);
  assert.equal(recorded.length, 4);
  fail = false;
  assert.match(
    await act("shopping-add", "Einkaufsliste hinzufügen: Banane", {
      onConfirmed: async () => {
        throw Error("log full");
      },
    }),
    /hinzugefügt/,
  );
  active = false;
  await assert.rejects(() => act("shopping-add", "Einkaufsliste hinzufügen: Äpfel"));
  assert.equal(recorded.length, 4);
  console.log(
    "Mira daily actions: only confirmed real writes log category/count, no duplicates or reads, log errors do not mask success",
  );
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
