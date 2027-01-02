const assert = require("node:assert/strict");
module.exports = async ({
  load,
  render,
  reset,
  nodes,
  text,
  press,
  field,
  storage,
  dimensions,
  theme,
  tools,
}) => {
  const { nativeFreeTime, validPlanRows, planDay, shiftPlanDay } = load("./native-freetime");
  const { createNativeDailyStore } = load("./native-daily-tools");
  const { NativeFreetime } = load("./NativeFreetime");
  const at = new Date(2027, 0, 2, 10, 15),
    day = planDay(at);
  const lesson = {
    id: "00000000-0000-4000-8000-000000000001",
    kind: "lesson",
    title: "Mathe",
    day,
    start: "11:00",
    end: "12:00",
  };
  const appointment = {
    id: "00000000-0000-4000-8000-000000000002",
    kind: "appointment",
    title: "Termin",
    day,
    start: "13:00",
    end: "",
  };
  assert.deepEqual(nativeFreeTime([lesson, appointment], day, at).gaps, [
    { start: "10:15", end: "11:00" },
    { start: "12:00", end: "13:00" },
    { start: "14:00", end: "21:00" },
  ]);
  assert.equal(nativeFreeTime([], day, at).known, false);
  assert.equal(nativeFreeTime([], day, at, true).gaps[0].start, "10:15");
  assert.deepEqual(nativeFreeTime([lesson], day, new Date(2027, 0, 2, 21, 0)).gaps, []);
  assert.equal(shiftPlanDay("2027-01-31", 1), "2027-02-01");
  assert(!validPlanRows([{ ...lesson, end: "10:00" }]));
  assert(!validPlanRows([lesson, lesson]));
  const weekly = { ...lesson, weekly: true };
  assert(validPlanRows([weekly, appointment]));
  assert(!validPlanRows([{ ...appointment, weekly: true }]));
  assert(!validPlanRows([{ ...lesson, weekly: false }]));
  assert.equal(nativeFreeTime([weekly], "2027-01-09", at).rows.length, 1);
  assert.equal(nativeFreeTime([weekly], "2027-01-03", at).rows.length, 0);
  assert.equal(nativeFreeTime([weekly], "2026-12-26", at).rows.length, 0);

  const vault = new Map(),
    store = createNativeDailyStore({
      getItemAsync: async (k) => vault.get(k) ?? null,
      setItemAsync: async (k, v) => vault.set(k, v),
    });
  await store.change(
    "alice",
    "freetime",
    () => true,
    () => [lesson],
  );
  assert.deepEqual(await store.read("bob", "freetime", () => true), []);
  assert.deepEqual(await store.read("alice", "freetime", () => true), [lesson]);
  await assert.rejects(
    store.change(
      "alice",
      "freetime",
      () => false,
      () => [],
    ),
    /Konto/,
  );
  assert.deepEqual(await store.read("alice", "freetime", () => true), [lesson]);
  const settle = async () => {
    for (let i = 0; i < 8; i++) await new Promise((r) => setImmediate(r));
  };
  for (const width of [320, 390, 768])
    for (const light of [false, true]) {
      reset();
      dimensions({ width, height: 800, fontScale: 1 });
      theme(light);
      let active = true;
      const uid = "time-" + width + "-" + light;
      const screen = () =>
        render(NativeFreetime, {
          tone: tools(60, light),
          uid,
          current: () => active,
        });
      screen();
      await settle();
      let t = screen();
      press(t, "Tag danach");
      t = screen();
      assert(text(t).includes("Freie Zeit ist noch nicht bekannt."));
      assert(!text(t).includes("Mögliche freie Zeit"));
      field(t, "Titel", "Mathe");
      field(t, "Beginn", "09:00");
      field(t, "Ende", "10:00");
      t = screen();
      press(t, "Zeit eintragen");
      await settle();
      t = screen();
      assert(text(t).includes("Mögliche freie Zeit"));
      assert(text(t).includes("Mathe"));
      assert(text(t).includes("08:00 bis 09:00"));
      assert(text(t).includes("10:00 bis 21:00"));
      press(t, "Mathe bearbeiten");
      t = screen();
      field(t, "Ende", "11:00");
      t = screen();
      press(t, "Änderung speichern");
      await settle();
      t = screen();
      assert(text(t).includes("11:00 bis 21:00"));
      press(t, "Mathe entfernen");
      await settle();
      t = screen();
      assert(!text(t).includes("Mathe"));
      assert(text(t).includes("Freie Zeit ist noch nicht bekannt."));
      press(t, "Rückgängig");
      await settle();
      t = screen();
      assert(text(t).includes("Mathe"));
      // A genuine weekly lesson is visible every seven days, but not on an
      // intervening day. Editing any occurrence retains the initial anchor.
      press(t, "Mathe entfernen");
      await settle();
      t = screen();
      press(t, "Wöchentlich wiederholen");
      t = screen();
      field(t, "Titel", "Deutsch");
      field(t, "Beginn", "09:00");
      field(t, "Ende", "10:00");
      t = screen();
      press(t, "Zeit eintragen");
      await settle();
      t = screen();
      assert(text(t).includes("Wöchentlich"));
      const actualKey = "tools.daily.freetime." + uid;
      const initial = JSON.parse(storage.get(actualKey))[0];
      assert.equal(initial.weekly, true);
      press(t, "Tag danach");
      t = screen();
      assert(!text(t).includes("Deutsch"));
      for (let d = 0; d < 6; d++) {
        press(t, "Tag danach");
        t = screen();
      }
      assert(text(t).includes("Deutsch"));
      press(t, "Deutsch Serie bearbeiten");
      t = screen();
      field(t, "Ende", "11:00");
      t = screen();
      press(t, "Änderung speichern");
      await settle();
      t = screen();
      const changed = JSON.parse(storage.get(actualKey))[0];
      assert.equal(changed.day, initial.day);
      assert.equal(changed.weekly, true);
      assert.equal(changed.end, "11:00");
      press(t, "Deutsch Serie entfernen");
      await settle();
      t = screen();
      assert(!text(t).includes("Deutsch"));
      press(t, "Rückgängig");
      await settle();
      t = screen();
      assert(text(t).includes("Deutsch"));
      active = false;
      t = screen();
      assert(!text(t).includes("Mathe"));
      assert(!text(t).includes("Deutsch"));
    }
  reset();
  console.log(
    "Free time: Web exact gap calculation, honest empty day, account-private verified writes, edits/delete/undo, and 320/390/768 both themes",
  );
};
