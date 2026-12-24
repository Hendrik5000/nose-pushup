import test from "node:test";
import assert from "node:assert/strict";
import { miraReplyPreferenceExample } from "../src/lib/mira-reply-preferences.ts";

test("fixed example uses language and length without accepting arbitrary supplied text", () => {
  for (const language of ["de", "en"]) {
    const short = miraReplyPreferenceExample({ language, length: "short" });
    const standard = miraReplyPreferenceExample({ language, length: "standard" });
    const detailed = miraReplyPreferenceExample({ language, length: "detailed" });
    assert.ok(short.answer.length < standard.answer.length);
    assert.ok(standard.answer.length < detailed.answer.length);
    assert.equal(short.question, detailed.question);
    assert.equal(short.languageLabel, language === "de" ? "Deutsch" : "Englisch");
    assert.equal(short.lengthLabel, "Kurz");
    assert.ok(detailed.answer.includes(language === "de" ? "Primzahl" : "prime"));
  }
  assert.deepEqual(
    miraReplyPreferenceExample({ length: "SECRET", language: "SECRET" }),
    miraReplyPreferenceExample(null),
  );
});
