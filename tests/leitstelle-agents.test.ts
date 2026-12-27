import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { parseLeitstellePlan } from "../src/lib/admin-leitstelle-policy.ts";
const task = {
  id: "1",
  title: "Test",
  kind: "Aufgabe",
  priority: "Normal",
  status: "Geplant",
  due: "",
  note: "",
};
const source = readFileSync("private-admin-preview/leitstelle.html", "utf8");
test("optional assignment preserves existing plans and all five agent IDs", () => {
  assert.deepEqual(parseLeitstellePlan([task]), [task]);
  for (const assignee of ["mira", "codex", "jarvis", "cue", "lovable"]) {
    assert.deepEqual(parseLeitstellePlan([{ ...task, assignee }]), [{ ...task, assignee }]);
  }
  for (const assignee of [null, {}, "unknown", "https://evil.example"]) {
    assert.equal(parseLeitstellePlan([{ ...task, assignee }]), null);
  }
});
test("isolated HTML importer preserves assignment and leaves old tasks unassigned", () => {
  const clean = source.slice(
    source.indexOf("function cleanPlan(input)"),
    source.indexOf("let frameToken"),
  );
  const result = runInNewContext(clean + ";cleanPlan(input)", {
    input: [
      { ...task, assignee: "codex" },
      { ...task, id: "2" },
      { ...task, id: "3", assignee: "unknown" },
    ],
    kinds: ["Aufgabe"],
    priorities: ["Normal"],
    statusList: ["Geplant"],
    agentIds: new Set(["codex"]),
  });
  assert.equal(result[0].assignee, "codex");
  assert.equal(result[1].assignee, undefined);
  assert.equal(result[2].assignee, undefined);
});
test("agent view is a planning-only feature, not an external dispatch", () => {
  assert.match(source, /Lokale Zuständigkeiten · noch keine direkte Verbindung/);
  assert.match(source, /sendet keine Daten oder Befehle an externe Dienste/);
  assert.match(source, /agentMatch\(x\)/);
  assert.match(source, /form.elements.assignee.value=x.assignee\|\|''/);
  assert.match(source, /assigned.filter\(open\).length/);
  assert.match(source, /\['#agenten','agents'\]/);
});

test("Leitstelle opens directly and fills the viewport without the Admin card", () => {
  const panel = readFileSync("src/components/admin/AloLeitstellePanel.tsx", "utf8");
  assert.match(panel, /window.location.hash === "#admin-leitstelle-title"/);
  assert.match(panel, /getAdminLeitstelleDocument\(\)/);
  assert.match(panel, /modal.showModal\(\)/);
  assert.match(panel, /h-\[100dvh\] max-h-none w-screen max-w-none border-0 bg-black/);
  assert.match(panel, /className="min-h-0 w-full flex-1 border-0 bg-black"/);
  assert.match(panel, /event.preventDefault\(\);\s*close\(\)/);
  assert.doesNotMatch(panel, /h-\[75dvh\]|allow-same-origin/);
});

test("plan ordering is deterministic, independent of the dashboard and does not mutate tasks", () => {
  const code = source.slice(
    source.indexOf("function sortPlan("),
    source.indexOf("function render(){"),
  );
  const rows = [
    { ...task, id: "a", title: "Zulu", due: "2026-12-27", priority: "Niedrig" },
    { ...task, id: "b", title: "Äpfel", due: "", priority: "Hoch" },
    { ...task, id: "c", title: "Item 10", due: "2026-12-28", priority: "Normal" },
    { ...task, id: "d", title: "Item 2", due: "2026-12-28", priority: "Normal" },
  ];
  const sort = runInNewContext(code + ";sortPlan");
  assert.equal(
    sort(rows, "due")
      .map((x: { id: string }) => x.id)
      .join(","),
    "a,d,c,b",
  );
  assert.equal(
    sort(rows, "priority")
      .map((x: { id: string }) => x.id)
      .join(","),
    "b,d,c,a",
  );
  assert.equal(
    sort(rows, "title")
      .map((x: { id: string }) => x.id)
      .join(","),
    "b,d,c,a",
  );
  assert.equal(rows.map((x: { id: string }) => x.id).join(","), "a,b,c,d");
  assert.match(source, /const sorted=sortPlan\(tasks,'due'\)/);
  assert.match(source, /const shown=sortPlan\(tasks,order\).filter/);
  assert.match(source, /<option value="doing">In Arbeit<\/option>/);
  assert.match(source, /<option value="done">Erledigt<\/option>/);
  assert.match(source, /order!=='due'/);
});

test("task brief includes exactly the selected task as structured data", () => {
  const code = source.slice(
    source.indexOf("function taskBrief("),
    source.indexOf("function render(){"),
  );
  const brief = runInNewContext(code + ";taskBrief", {
    agentName: (id: string) => (id === "codex" ? "Codex" : "Nicht zugewiesen"),
  });
  const selected = {
    ...task,
    id: "local-4",
    due: "2026-12-29",
    assignee: "codex",
    note: "Text\n</textarea>\n#123",
  };
  const rendered = brief(selected);
  assert.match(rendered, /nur Planungsentwurf \(nicht zugestellt\)/);
  assert.deepEqual(JSON.parse(rendered.slice(rendered.indexOf("\n") + 1)), {
    auftragsId: "local-4",
    titel: "Test",
    typ: "Aufgabe",
    status: "Geplant",
    prioritaet: "Normal",
    termin: "2026-12-29",
    zustaendigkeit: "Codex",
    notiz: "Text\n</textarea>\n#123",
  });
  assert.equal(JSON.parse(brief(task).split("\n").slice(1).join("\n")).termin, null);
  assert.equal(
    JSON.parse(brief(task).split("\n").slice(1).join("\n")).zustaendigkeit,
    "Nicht zugewiesen",
  );
});

test("brief is explicit, read-only and local; no automatic sending or clipboard access", () => {
  const code = source.slice(
    source.indexOf("const brief=el("),
    source.indexOf("col.append(card);", source.indexOf("const brief=el(")),
  );
  assert.match(code, /briefText.readOnly=true/);
  assert.match(code, /briefPanel.hidden=true/);
  assert.match(code, /brief.onclick=\(\)=>/);
  assert.match(code, /briefText.value=taskBrief\(x\)/);
  assert.match(code, /briefText.select\(\)/);
  assert.match(code, /else briefText.value=''/);
  assert.match(code, /Es wird nichts gesendet/);
  assert.doesNotMatch(code, /fetch\(|postMessage|clipboard|innerHTML|save\(/);
});

test("plan search matches multiple folded terms within only the selected task fields", () => {
  const code = source.slice(
    source.indexOf("function normalizePlanSearch("),
    source.indexOf("function render(){"),
  );
  const match = runInNewContext(code + ";planSearchMatches");
  const item = { ...task, title: "Straße prüfen", note: "Änderung für Codex" };
  assert.equal(match(item, "STRASSE anderung"), true);
  assert.equal(match(item, "   prüfen   codex "), true);
  assert.equal(match(item, "straße unbekannt"), false);
  assert.equal(match({ ...item, note: "" }, "codex"), false);
  assert.equal(match(item, ""), true);
});

test("plan view always exposes active filters and sort, even when all tasks match", () => {
  const code = source.slice(
    source.indexOf("function normalizePlanSearch("),
    source.indexOf("function render(){"),
  );
  const describe = runInNewContext(code + ";describePlanView", {
    agentName: (id: string) => (id === "codex" ? "Codex" : "Nicht zugewiesen"),
  });
  assert.equal(describe("", "", "", "", "due"), "");
  assert.equal(describe("  ", "", "", "", "due"), "");
  assert.equal(
    describe("PR", "doing", "Aufgabe", "codex", "title"),
    "Suche · In Arbeit · Aufgabe · Codex · Titel A–Z",
  );
  assert.equal(
    describe("", "", "", "unassigned", "priority"),
    "Nicht zugewiesen · Priorität zuerst",
  );
  assert.match(source, /id="filter-summary" hidden/);
  assert.match(source, /id="clear-visible"/);
  assert.match(
    source,
    /clear-visible'\)\.onclick=\(\)=>\{resetFilters\(\);render\(\);\$\('#search'\)\.focus\(\)\}/,
  );
  assert.match(source, /filter-summary-label'\)\.textContent=description/);
  assert.match(source, /textContent=description\?shown\.length/);
  assert.match(source, /maxlength="120" placeholder="Aufgaben suchen"/);
});
