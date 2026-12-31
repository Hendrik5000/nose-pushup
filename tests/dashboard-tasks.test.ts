import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  addTask,
  loadTasks,
  normalizeTask,
  parseTasks,
  removeTask,
  tasksStorageKey,
  toggleTask,
} from "../src/lib/tasks";

const read = (path: string) => readFileSync(path, "utf-8");

test("Alo 1.273: Aufgaben-Validierung verwirft leere Titel ehrlich", () => {
  // Gültige Aufgabe bleibt erhalten
  const ok = normalizeTask({ id: "task-abc123", title: "Mathe-Hausaufgabe", done: false });
  assert.ok(ok, "gültige Aufgabe akzeptiert");
  assert.equal(ok!.title, "Mathe-Hausaufgabe");
  assert.equal(ok!.done, false);

  // Leerer Titel wird verworfen
  assert.equal(normalizeTask({ title: "   " }), null, "leerer Titel wird verworfen");
  assert.equal(normalizeTask(null), null);
  assert.equal(normalizeTask({}), null);

  // Fehlende ID erzeugt eine ehrliche generierte ID
  const generated = normalizeTask({ title: "Neue Aufgabe" });
  assert.ok(generated);
  assert.match(generated!.id, /^task-[a-z0-9]+-[a-z0-9]+$/);

  // Unbekannte Werte für done werden zu false (nicht erfunden)
  const notDone = normalizeTask({ id: "task-abc456", title: "X", done: "ja" });
  assert.equal(notDone!.done, false);
});

test("Alo 1.273: parseTasks erhält Reihenfolge, dedupliziert per ID und cappt bei 50", () => {
  const tasks = parseTasks([
    { id: "task-aaa111", title: "Erste" },
    { id: "task-bbb222", title: "Zweite" },
    { id: "task-aaa111", title: "Erste-Duplikat" },
    { title: "Leer bleibt nicht leer — bekommt eigene ID" },
    { title: "" },
  ]);
  assert.equal(tasks.length, 3, "Duplikat + leerer Titel verworfen");
  assert.deepEqual(
    tasks.map((task) => task.title),
    ["Erste", "Zweite", "Leer bleibt nicht leer — bekommt eigene ID"],
    "Reihenfolge bleibt erhalten",
  );

  // Cap bei 50
  const many = Array.from({ length: 60 }, (_, index) => ({
    id: `task-cap-${String(index).padStart(3, "0")}`,
    title: `Aufgabe ${index}`,
  }));
  assert.equal(parseTasks(many).length, 50, "ehrliches Limit von 50 Aufgaben");
});

test("Alo 1.273: addTask/toggleTask/removeTask arbeiten unveränderlich", () => {
  const base = parseTasks([{ id: "task-abc123", title: "Erste" }]);

  const { tasks: withSecond, task } = addTask(base, { title: "Zweite" });
  assert.ok(task);
  assert.equal(withSecond.length, 2);
  assert.equal(base.length, 1, "Original unverändert");

  const toggled = toggleTask(withSecond, "task-abc123");
  assert.equal(toggled.find((t) => t.id === "task-abc123")!.done, true);
  assert.equal(withSecond.find((t) => t.id === "task-abc123")!.done, false);

  const removed = removeTask(toggled, "task-abc123");
  assert.deepEqual(
    removed.map((t) => t.title),
    ["Zweite"],
  );

  // Limit: ab 50 Aufgaben wird ehrlich null geliefert statt zu schneiden
  const full = Array.from({ length: 50 }, (_, index) => ({
    id: `task-full-${String(index).padStart(3, "0")}`,
    title: `Aufgabe ${index}`,
    done: false,
    createdAt: "",
  }));
  const rejected = addTask(full, { title: "Nr. 51" });
  assert.equal(rejected.task, null);
  assert.equal(rejected.tasks.length, 50);
});

test("Alo 1.273: Storage-Key ist user-scoped und Load ist ehrlich bei kaputtem JSON", () => {
  assert.match(tasksStorageKey("user-1"), /np-tasks/);
  assert.notEqual(tasksStorageKey("user-1"), tasksStorageKey("user-2"));

  const storage = {
    getItem() {
      return "{ kaputt";
    },
  };
  assert.deepEqual(loadTasks(storage, "user-1"), [], "kaputtes JSON → leere Liste");
});

test("Alo 1.273: Verdrahtung — Widget im Katalog, Union, Standard und beiden Dashboards", () => {
  const layout = read("src/lib/dashboard-layout.ts");
  const layoutTest = read("tests/dashboard-layout.test.ts");
  const dashboard = read("src/components/TrainingDashboard.tsx");
  const home = read("src/components/home/HomeDashboard.tsx");

  assert.match(layout, /"tasks"/, "WidgetId-Union enthält tasks");
  assert.match(
    layout,
    /id: "tasks",\s*\n\s*label: "Aufgaben",\s*\n\s*description: "Aufgaben aus Dashboard und Arbeitsbereich",/,
    "Katalog-Eintrag",
  );
  assert.match(layout, /\{ id: "tasks", size: "md" \}/, "DEFAULT_LAYOUT enthält tasks");
  assert.match(layoutTest, /"tasks",/, "Test-Sync-Liste enthält tasks");

  assert.match(
    dashboard,
    /import \{ DashboardTasksCard \} from "@\/components\/DashboardTasksCard";/,
  );
  assert.match(
    dashboard,
    /import \{ DashboardTimetableCard \} from "@\/components\/DashboardTimetableCard";/,
  );
  assert.match(
    dashboard,
    /case "tasks":\s*\n\s*return userId \? wrap\(<DashboardTasksCard userId=\{userId\} \/>, size\) : null;/,
  );

  assert.match(home, /"tasks"/);
  assert.match(home, /import \{ DashboardTasksCard \} from "@\/components\/DashboardTasksCard";/);
  assert.match(
    home,
    /case "tasks":\s*\n\s*return \{\s*body: <DashboardTasksCard userId=\{userId\} \/>,\s*hasRenderableContent: true\s*\};/,
  );
});

test("Alo 1.273: Das Widget bleibt ehrlich — Cloud-Abgleich nur nach Freigabe, echte Aktionen", () => {
  const card = read("src/components/DashboardTasksCard.tsx");
  // Ehrlicher Rahmen im Widget-Text und gemeinsamer Speichervorgang
  assert.match(card, /Lokal auf diesem Gerät gespeichert/);
  assert.match(card, /keine Cloud-Synchronisation/);
  assert.match(card, /Cloud-Abgleich aktiviert/);
  assert.match(card, /saveDashboardTaskChanges\(userId, epoch, tasks, next\)/);
  assert.match(card, /Übernahme bestätigen/);
  // Aktionen sind echt verdrahtet, nicht dekorativ
  assert.match(card, /persist\(toggleTask\(tasks, task\.id\)\)/);
  assert.match(card, /persist\(removeTask\(tasks, task\.id\)\)/);
  assert.match(card, /persist\(next\)/);
  assert.match(card, /role="alert"/);
  assert.match(card, /aria-label="Aufgaben — deine eigene To-do-Liste"/);
});
