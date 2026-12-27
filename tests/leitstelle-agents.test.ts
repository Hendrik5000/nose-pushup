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
  assert.match(panel, /h-\[100dvh\] max-h-none w-screen max-w-none border-0 p-0/);
  assert.match(panel, /lightPlan \? "bg-white text-black" : "bg-black text-white"/);
  assert.match(panel, /min-h-0 w-full flex-1 border-0/);
  assert.match(panel, /planTheme === "light" \? "bg-white" : "bg-black"/);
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

test("GitHub activity shows eight rows initially and can reveal every loaded PR without claiming a complete fetch", () => {
  const code = source.slice(
    source.indexOf("function getFeedView("),
    source.indexOf("function feed("),
  );
  const view = runInNewContext(code + ";getFeedView");
  const items = Array.from({ length: 12 }, (_, i) => ({ number: i + 1 }));
  const compact = view(items, 45, false);
  assert.equal(compact.shown.length, 8);
  assert.equal(compact.expandable, true);
  assert.equal(compact.label, "8 von 12 geladenen Einträgen · 45 insgesamt");
  const expanded = view(items, 45, true);
  assert.equal(expanded.shown.length, 12);
  assert.equal(expanded.shown[11].number, 12);
  assert.equal(expanded.label, "12 von 12 geladenen Einträgen · 45 insgesamt");
  assert.equal(view([], null, false).label, "Keine bestätigte Gesamtzahl");
  assert.equal(view(items.slice(0, 3), 3, false).expandable, false);
  assert.equal(items.length, 12);
});

test("both activity feeds have independently expandable controls and honest imported coverage", () => {
  for (const id of ["merged", "opened"]) {
    assert.match(
      source,
      new RegExp('id="' + id + '-more" aria-controls="' + id + '" aria-expanded="false" hidden'),
    );
    assert.match(source, new RegExp('id="' + id + '-count"'));
  }
  assert.match(source, /const feedExpanded=new Set\(\)/);
  assert.match(source, /view\.shown\.forEach/);
  assert.match(source, /data\.openCount>data\.open\.length/);
  assert.match(source, /mergedCount:merged\.total/);
});

test("activity controls reveal loaded entries and retain independent expansion on refresh", () => {
  class Element {
    children: (Element | string)[] = [];
    hidden = false;
    textContent = "";
    attrs: Record<string, string> = {};
    onclick = () => {};
    focused = false;
    replaceChildren() {
      this.children = [];
    }
    append(...children: (Element | string)[]) {
      this.children.push(...children);
    }
    setAttribute(key: string, value: string) {
      this.attrs[key] = value;
    }
    focus() {
      this.focused = true;
    }
  }
  const elements = new Map<string, Element>();
  const get = (sel: string) => {
    if (!elements.has(sel)) elements.set(sel, new Element());
    return elements.get(sel)!;
  };
  const code = source.slice(
    source.indexOf("const feedExpanded="),
    source.indexOf("function applyGitHub(data)"),
  );
  const feed = runInNewContext(code + ";feed", {
    $: get,
    el: (_tag: string, label = "") => Object.assign(new Element(), { textContent: label }),
    repo: "example/project",
    fmt: () => "date",
  });
  const items = Array.from({ length: 10 }, (_, i) => ({ number: i + 1, title: "PR " + i }));
  feed("#opened", items, "empty", 23);
  feed("#merged", items, "empty", 20);
  assert.equal(get("#opened").children.length, 8);
  get("#opened-more").onclick();
  assert.equal(get("#opened").children.length, 10);
  assert.equal(get("#opened-more").attrs["aria-expanded"], "true");
  assert.equal(get("#merged").children.length, 8);
  feed("#opened", items, "empty", 24);
  assert.equal(get("#opened").children.length, 10);
  assert.equal(get("#opened-count").textContent, "10 von 10 geladenen Einträgen · 24 insgesamt");
  get("#opened-more").onclick();
  assert.equal(get("#opened").children.length, 8);
  assert.equal(get("#opened-more").focused, true);
});
