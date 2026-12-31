import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MiraAnswerText } from "../src/components/mira/MiraAnswerText.tsx";
import { parseMiraAnswer } from "../src/lib/mira-answer-markdown.ts";

test("Mira answer parser groups headings, lists, quotes, code and simple tables", () => {
  const blocks = parseMiraAnswer(
    [
      "# Kurzüberblick",
      "",
      "**Empfehlung:** ruhig starten.",
      "- Erstes Ziel",
      "- Nächster Schritt",
      "",
      "> Das bleibt ein Vorschlag.",
      "",
      "| Bereich | Status |",
      "| --- | --- |",
      "| Mira | bereit |",
      "",
      "```ts",
      "const safe = true;",
      "```",
    ].join("\n"),
  );

  assert.deepEqual(
    blocks.map((block) => block.type),
    ["heading", "paragraph", "list", "quote", "table", "code"],
  );
  assert.deepEqual(blocks[2], {
    type: "list",
    ordered: false,
    items: ["Erstes Ziel", "Nächster Schritt"],
  });
  assert.deepEqual(blocks[4], {
    type: "table",
    headers: ["Bereich", "Status"],
    rows: [["Mira", "bereit"]],
  });
});

test("visual answer markup remains semantic, mobile-scrollable and safe for untrusted text", () => {
  const html = renderToStaticMarkup(
    createElement(MiraAnswerText, {
      text: [
        "## Übersicht",
        "",
        "**Sicher** und `lesbar`.",
        "- Ein Punkt",
        "",
        "| Option | Wert |",
        "| --- | --- |",
        "| Layout | frei |",
        "",
        "[unsicher](javascript:alert(1))",
        "<script>alert(1)</script>",
      ].join("\n"),
    }),
  );

  assert.match(html, /<h4/);
  assert.match(html, /<strong>Sicher<\/strong>/);
  assert.match(html, /<ul/);
  assert.match(html, /<table/);
  assert.match(html, /overflow-x-auto/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script>|href="javascript:/i);
});

test("code blocks have independent labeled copy and wrap controls without changing source text", () => {
  const first = "  echo hi";
  const second = "  const x = \t1;\n    console.log(x);";
  const html = renderToStaticMarkup(
    createElement(MiraAnswerText, {
      text: ["```bash", first, "```", "```ts", second, "```", "```unknown", "raw", "```"].join(
        "\n",
      ),
    }),
  );
  assert.match(html, /<figcaption[^>]*><span[^>]*>Bash<\/span>/);
  assert.match(html, /<figcaption[^>]*><span[^>]*>TypeScript<\/span>/);
  assert.doesNotMatch(html, /<figcaption[^>]*><span[^>]*>unknown<\/span>/);
  assert.match(html, /Codeblock 1 kopieren/);
  assert.match(html, /Codeblock 2 kopieren/);
  assert.match(html, /Zeilenumbruch für Codeblock 2/);
  assert.ok(html.includes(`<code>${second}</code>`));
  assert.match(html, /white-space:pre/);
  assert.match(html, /overflow-wrap:anywhere/);
});

test("tables preserve code pipes and escaped pipes, pad missing cells and keep malformed extra text", () => {
  const blocks = parseMiraAnswer(
    [
      "| Name | Formel | Anzahl |",
      "| :--- | :---: | ---: |",
      "| A | `a|b` | 20 |",
      "| B | c\\|d |",
      "| C | ``a`|b`` | 30 | Zusatz |",
    ].join("\n"),
  );
  assert.deepEqual(blocks, [
    {
      type: "table",
      headers: ["Name", "Formel", "Anzahl"],
      rows: [
        ["A", "`a|b`", "20"],
        ["B", "c|d", ""],
        ["C", "``a`|b``", "30 | Zusatz"],
      ],
      alignments: ["left", "center", "right"],
    },
  ]);
});

test("bordered table ends before unbounded prose with a literal pipe, even without blank line", () => {
  assert.deepEqual(
    parseMiraAnswer(
      "| Name | Wert |\n| --- | --- |\n| A | 1 |\nDanach gilt links | rechts als Beschreibung.",
    ),
    [
      { type: "table", headers: ["Name", "Wert"], rows: [["A", "1"]] },
      { type: "paragraph", text: "Danach gilt links | rechts als Beschreibung." },
    ],
  );
  assert.deepEqual(parseMiraAnswer("Name | Wert | Notiz\n--- | --- | ---\nA | 1"), [
    { type: "table", headers: ["Name", "Wert", "Notiz"], rows: [["A", "1", ""]] },
  ]);
  assert.deepEqual(parseMiraAnswer("| A | B |\n| --- | --- | --- |\nText"), [
    { type: "paragraph", text: "| A | B |\n| --- | --- | --- |\nText" },
  ]);
});

test("semantic table renders alignment, inline code and accessible blank missing value", () => {
  const html = renderToStaticMarkup(
    createElement(MiraAnswerText, {
      text: "| Name | Formel | Anzahl |\n| :--- | :---: | ---: |\n| A | `a|b` | 20 |\n| B | c\\|d |",
    }),
  );
  assert.equal((html.match(/<td\b/g) ?? []).length, 6);
  assert.match(html, /<code[^>]*>a\|b<\/code>/);
  assert.match(html, /aria-label="Kein Wert angegeben"/);
  assert.match(html, /text-align:right[^>]*>20<\/td>/);
  assert.match(html, /text-align:center/);
  assert.doesNotMatch(html, /Seitlich scrollen für weitere Spalten/);
});

test("checklist states are readable but cannot change tasks, and quotes remain separate", () => {
  const html = renderToStaticMarkup(
    createElement(MiraAnswerText, {
      text: "- [x] **Fertig**\n- [ ] Offen\n- Dritter Punkt\n\n> Erster Absatz\n>\n> Zweiter Absatz\n\nNachbar.",
    }),
  );
  assert.match(html, /Erledigt: /);
  assert.match(html, /Offen: /);
  assert.match(html, /<strong>Fertig<\/strong>/);
  assert.doesNotMatch(html, /<input|role="checkbox"/);
  assert.match(html, /whitespace-pre-wrap/);
  assert.match(html, /Erster Absatz\n\nZweiter Absatz/);
  assert.match(html, /Zitat 1 kopieren/);
});

test("table excerpt action is expandable and names the selected row", () => {
  const html = renderToStaticMarkup(
    createElement(MiraAnswerText, {
      text: "| Ort | Wert |\n| --- | --- |\n| Altstadt | 20 |\n| Hafen | 30 |",
    }),
  );
  assert.match(html, /<details[^>]*>.*<summary[^>]*>Tabellenzeile kopieren<\/summary>/);
  assert.match(html, /aria-label="Ausgewählte Tabellenzeile"/);
  assert.match(html, /<option value="1">Zeile 2<\/option>/);
  assert.match(html, /Tabellenzeile 1 kopieren/);
});

test("links keep balanced parentheses and punctuation, format labels only once", () => {
  const html = renderToStaticMarkup(
    createElement(MiraAnswerText, {
      text: "Siehe [**Dokumentation**](https://example.test/wiki/Topic_(A_(B))). Danach [*Info*](https://example.test/info).",
    }),
  );
  assert.match(html, /href="https:\/\/example\.test\/wiki\/Topic_\(A_\(B\)\)"/);
  assert.match(html, /<strong>Dokumentation<\/strong><\/a>\. Danach/);
  assert.match(html, /<em>Info<\/em><\/a>\./);
  assert.equal((html.match(/<a\b/g) ?? []).length, 2);
  assert.equal((html.match(/rel="noopener noreferrer"/g) ?? []).length, 2);
});

test("unsafe and incomplete links remain text, including nested parentheses", () => {
  const html = renderToStaticMarkup(
    createElement(MiraAnswerText, {
      text: "[JS](javascript:alert(1)) [Data](data:text/html,test) [Angabe](https://user@example.test/a) [Broken](https://example.test/a(b)\n\n[No host](https://) [Space](https://example.test/a b)",
    }),
  );
  assert.doesNotMatch(html, /<a\b/);
  assert.match(html, /\[JS\]\(javascript:alert\(1\)\)/);
  assert.match(html, /\[Broken\]\(https:\/\/example\.test\/a\(b\)/);
});

test("escaped formatting is literal, without accidentally making the following sentence italic", () => {
  const html = renderToStaticMarkup(
    createElement(MiraAnswerText, {
      text: String.raw`\*literal* und *echt* sowie \[Text\] und **a \* b**. \`x\*y\``,
    }),
  );
  assert.match(html, /\*literal\* und <em>echt<\/em>/);
  assert.match(html, /\[Text\]/);
  assert.match(html, /<strong>a \* b<\/strong>/);
  assert.equal((html.match(/<em>/g) ?? []).length, 1);
});

test("formatting markers are not displayed, but literal hashes in technical answers stay exact", () => {
  const answer = [
    "### Was ich bisher sehe:",
    "* **Architektur:** Ein Projekt in `src/lib`.",
    "* Issue #123 und #Tag bleiben lesbar.",
    "",
    "## C# ###",
    "## F#",
    "```c",
    "#include <stdio.h>",
    "```",
    "",
    "<img src='https://example.test/untrusted'>",
  ].join("\n");
  const blocks = parseMiraAnswer(answer);
  assert.deepEqual(
    blocks.filter((block) => block.type === "heading").map((block) => block.text),
    ["Was ich bisher sehe:", "C#", "F#"],
  );
  const html = renderToStaticMarkup(createElement(MiraAnswerText, { text: answer }));
  assert.match(html, /<h5[^>]*>Was ich bisher sehe:<\/h5>/);
  assert.match(html, /<strong>Architektur:<\/strong>/);
  assert.match(html, /<code[^>]*>src\/lib<\/code>/);
  assert.match(html, /Issue #123 und #Tag/);
  assert.match(html, /<code>#include &lt;stdio.h&gt;<\/code>/);
  assert.doesNotMatch(html, /### Was|\*\*Architektur|<img\b/);
});

test("a work answer normalizes skipped heading levels under its page title", () => {
  const html = renderToStaticMarkup(
    createElement(MiraAnswerText, {
      headingStartLevel: 2,
      text: "### Ergebnis\n\n##### Einzelheit\n\n###### Detail\n\n### Nächster Teil\n\n# Abschluss",
    }),
  );
  assert.match(html, /<h2 data-level="3">Ergebnis<\/h2>/);
  assert.match(html, /<h3 data-level="5">Einzelheit<\/h3>/);
  assert.match(html, /<h4 data-level="6">Detail<\/h4>/);
  assert.match(html, /<h2 data-level="3">Nächster Teil<\/h2>/);
  assert.match(html, /<h2 data-level="1">Abschluss<\/h2>/);
});
