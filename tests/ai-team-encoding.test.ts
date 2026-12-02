import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";

const repoRoot = resolve(import.meta.dirname, "..");

test("KI-Register und Roadmap enthalten keine Doppel-Encoding-Mojibake", () => {
  const files = ["docs/AI-TEAM.md", "docs/AI-ROADMAP.md"];
  for (const file of files) {
    const content = readFileSync(resolve(repoRoot, file), "utf8");

    // Klassisches Doppel-/Dreifach-Encoding: Latin-1-Lead-Zeichen (Ã, Â, â)
    // gefolgt von einem UTF-8-Fortsetzungs- bzw. cp1252-Zeichen.
    const mojibakePattern =
      /[\u00c3\u00c2\u00e2][\u0080-\u00ff\u20ac\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u017d\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u017e\u0178]/;
    assert.equal(mojibakePattern.test(content), false, `${file} enthaelt Doppel-Encoding-Mojibake`);

    // Substitutionsschaden: beschädigte Umlaute wurden als Backtick gespeichert
    // (z. B. "K\u00c3`stchen" statt "Kästchen").
    assert.equal(
      content.includes("\u00c3`") || content.includes("\u00c3\u00c2`"),
      false,
      `${file} enthaelt backtick-substituierte Umlaute`,
    );

    assert.equal(content.includes("\ufffd"), false, `${file} enthaelt U+FFFD-Ersatzzeichen`);
  }
});
