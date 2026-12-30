import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  getMiraSpeechSettings,
  miraVoiceName,
  miraVoicesFor,
  prepareMiraSpeechText,
  speakMiraText,
  splitMiraSpeech,
} from "../src/lib/mira-voice";

test("Mira-Antworten werden für das Vorlesen von Markdown und URLs bereinigt", () => {
  assert.equal(
    prepareMiraSpeechText(
      "## Hallo\n\n**Ruhig** sprechen und [hier](https://example.com) nachsehen.\n\n```js\nalert(1)\n```",
    ),
    "Hallo.\n\nRuhig sprechen und hier nachsehen.",
  );
});

test("Vorlesestimme bevorzugt Deutsch und nutzt ein sanft langsameres Tempo", () => {
  const german = { lang: "de-DE" } as SpeechSynthesisVoice;
  const otherGerman = { lang: "de-AT" } as SpeechSynthesisVoice;
  const english = { lang: "en-US" } as SpeechSynthesisVoice;

  assert.equal(getMiraSpeechSettings([english, otherGerman, german]).voice, german);
  assert.equal(getMiraSpeechSettings([english, otherGerman]).voice, otherGerman);
  assert.equal(getMiraSpeechSettings([english]).voice, null);
  assert.deepEqual(
    (({ lang, rate, pitch, volume }) => ({ lang, rate, pitch, volume }))(
      getMiraSpeechSettings([german]),
    ),
    { lang: "de-DE", rate: 0.96, pitch: 1, volume: 1 },
  );
});

test("Mira spricht aus, was sie abgekürzt schreibt", () => {
  const said = (text: string) => prepareMiraSpeechText(text);
  assert.equal(
    said("Mach z. B. 3x10 Liegestütze, ca. 8–10 Min. pro Tag 💪"),
    "Mach zum Beispiel 3 mal 10 Liegestütze, circa 8 bis 10 Minuten pro Tag.",
  );
  assert.equal(said("Nur 1 Min. Pause, dann 21 Min."), "Nur 1 Minute. Pause, dann 21 Minuten.");
  assert.equal(said("- Brot\n- [x] Milch\n\n> Guten Appetit!"), "Brot.\nMilch.\n\nGuten Appetit!");
  assert.equal(
    said("| Tag | Übung |\n| --- | --- |\n| Mo | Laufen |"),
    "Tag, Übung.\n\nMo, Laufen.",
  );
  assert.equal(said("Öffne Einstellungen → Mira"), "Öffne Einstellungen, Mira.");
  assert.equal(prepareMiraSpeechText("3x10 reps", "en"), "3x10 reps.");
});

test("Lange Antworten werden an Sätzen geteilt und behalten ihre Stelle im Text", () => {
  const text =
    "Am 3. Mai läufst du los. " +
    "Danach dehnst du dich in Ruhe, ".repeat(9) +
    "und trinkst etwas.\nMorgen ist Pause! 1. FC Köln spielt auch.";
  const pieces = splitMiraSpeech(text);
  assert.ok(pieces.length > 3);
  assert.ok(pieces.every(({ text: said }) => said.length <= 180));
  assert.ok(pieces.every(({ text: said, at }) => text.startsWith(said, at)));
  assert.equal(pieces[0].text, "Am 3. Mai läufst du los.");
  assert.equal(pieces.at(-1)?.text, "Morgen ist Pause! 1. FC Köln spielt auch.");
  assert.equal(
    pieces
      .map(({ text: said }) => said)
      .join(" ")
      .replace(/\s+/g, " "),
    text.replace(/\s+/g, " "),
  );
  assert.deepEqual(splitMiraSpeech(" … "), []);
});

test("Ohne eigene Wahl spricht die natürlichste Stimme des Geräts, nicht eine aus dem Internet", () => {
  const voice = (name: string, lang = "de-DE", localService = true) => ({
    name,
    lang,
    localService,
    voiceURI: name,
  });
  const robot = voice("Eddy (Deutsch (Deutschland))");
  const plain = voice("Anna");
  const good = voice("Anna (Premium)");
  const online = voice("Microsoft Katja Online (Natural) - German (Germany)", "de-DE", false);
  const english = voice("Samantha", "en-US");
  const voices = [robot, online, plain, english, good];
  assert.deepEqual(miraVoicesFor(voices), [good, plain, robot, online]);
  assert.equal(getMiraSpeechSettings([online]).voice, online);
  assert.equal(getMiraSpeechSettings([voice("Android", "de_DE")]).voice?.name, "Android");
  const chosen = { voice: online.voiceURI, tempo: "calm" } as const;
  assert.equal(getMiraSpeechSettings(voices, "de", chosen).voice, online);
  assert.equal(getMiraSpeechSettings(voices, "de", chosen).rate, 0.85);
  assert.equal(getMiraSpeechSettings(voices, "en", chosen).voice, english);
  assert.equal(getMiraSpeechSettings([plain], "de", chosen).voice, plain);
  assert.equal(miraVoiceName(online), "Katja");
  assert.equal(miraVoiceName(good), "Anna");
});

test("Satz für Satz: Wörter zählen im ganzen Text, und nach dem Anhalten kommt nichts mehr", () => {
  type Said = Parameters<typeof speakMiraText>[0]["synthesis"]["speak"] extends (
    said: infer Part,
  ) => void
    ? Part
    : never;
  const text = "Erster Punkt.\nZweiter Punkt.\nDritter Punkt.";
  const read = () => {
    const parts: Said[] = [];
    const log: unknown[] = [];
    const stop = speakMiraText({
      text,
      settings: getMiraSpeechSettings([]),
      createUtterance: () => ({}) as Said,
      synthesis: { speak: (part) => parts.push(part), cancel: () => parts.at(-1)?.onend?.() },
      onStart: () => log.push("start"),
      onWord: (at) => log.push(at),
      onEnd: (failed) => log.push(failed ? "failed" : "end"),
    });
    return { parts, log, stop };
  };
  const whole = read();
  for (let index = 0; index < 3; index += 1) {
    whole.parts[index].onstart?.();
    whole.parts[index].onboundary?.({ name: "word", charIndex: 0 });
    whole.parts[index].onend?.();
  }
  assert.deepEqual(whole.log, ["start", 0, 14, 29, "end"]);

  const halted = read();
  halted.stop();
  assert.equal(halted.parts.length, 1);
  assert.deepEqual(halted.log, []);

  const broken = read();
  broken.parts[0].onerror?.();
  assert.deepEqual(broken.log, ["failed"]);
});

test("Mikrofonklick und Composer-Halten nutzen denselben editierbaren Push-to-talk-Modus", () => {
  const page = readFileSync("src/components/mira/SuperAiPage.tsx", "utf8");
  const controller = readFileSync("src/lib/mira-inline-dictation.ts", "utf8");
  assert.equal((page.match(/<MiraInlineDictationControls/g) ?? []).length, 2);
  assert.equal((page.match(/onClick=\{startInlineDictation\}/g) ?? []).length, 2);
  assert.equal((page.match(/onPointerDown=\{handleComposerPointerDown\}/g) ?? []).length, 2);
  assert.match(page, /new MiraComposerPressAndHold/);
  assert.match(page, /window\.addEventListener\("pointerup", handlePointerUp\)/);
  assert.match(controller, /private readonly delayMs = 300/);
  assert.match(controller, /if \(shouldStop\) this\.onStop\(\)/);
  assert.match(page, /"Ich höre zu …"/);
  assert.match(page, /Diktat abbrechen/);
  assert.match(page, /Diktat übernehmen/);
  assert.match(page, /aria-label="Nachricht senden"/);
  assert.doesNotMatch(page, /MiraVoiceChatDialog|Entwurf im Chat ansehen|toggleVoice/);
  assert.doesNotMatch(controller, /submit\(|sendTranscript|fetch\(/);
  assert.match(controller, /recognition\.lang = "de-DE"/);
  assert.match(controller, /recognition\.abort\(\)/);
});

test("Diktat zeigt Live-Text oberhalb und ersetzt währenddessen die normalen Composer-Aktionen", () => {
  const page = readFileSync("src/components/mira/SuperAiPage.tsx", "utf8");
  assert.equal((page.match(/<MiraInlineDictationPreview/g) ?? []).length, 2);
  assert.equal((page.match(/\{!dictationOpen && \(\s*<MiraAttachmentPreview/g) ?? []).length, 2);
  assert.match(
    page,
    /onInterimTranscript: \(transcript\) =>[\s\S]*?setDictationInterim\(transcript\)/,
  );
  assert.match(page, /aria-label="Erkannter Text"[\s\S]*?aria-live="polite"/);
  assert.match(
    page,
    /dictationOpen \? \([\s\S]*?<MiraInlineDictationControls[\s\S]*?\) : \([\s\S]*?<MiraAttachmentPicker[\s\S]*?<textarea[\s\S]*?onClick=\{startInlineDictation\}/,
  );
});

test("Mikrofon- und Browser-Spracherkennungsdetails stehen in Mira-Einstellungen, nicht in einem Diktat-Modal", () => {
  const page = readFileSync("src/components/mira/SuperAiPage.tsx", "utf8");
  const settingsControls = readFileSync("src/components/mira/MiraAppSettingsControls.tsx", "utf8");
  const speechSettings = readFileSync("src/components/mira/MiraSpeechPrivacySettings.tsx", "utf8");
  const homeVoiceDialog = readFileSync("src/components/mira/MiraVoiceChatDialog.tsx", "utf8");
  const conversationDialog = readFileSync(
    "src/components/mira/MiraVoiceConversationDialog.tsx",
    "utf8",
  );
  assert.equal((page.match(/<MiraAppSettingsControls\b/g) ?? []).length, 2);
  assert.match(settingsControls, /<MiraSpeechPrivacySettings \/>/);
  assert.match(
    speechSettings,
    /Je nach Browser kann Audio an dessen Spracherkennungsdienst übertragen werden/,
  );
  assert.match(speechSettings, /Mira erhält erkannten Text, keine rohe Mikrofonaufnahme/);
  assert.match(speechSettings, /erst nach deinem normalen Tipp\s+auf „Senden“ an Mira übermittelt/);
  assert.doesNotMatch(page, /MiraVoiceChatDialog|Entwurf im Chat ansehen/);
  assert.doesNotMatch(homeVoiceDialog, /Browser-Spracherkennungsdienst|Audio an dessen/);
  assert.doesNotMatch(conversationDialog, /mira-voice-info|Browser-Spracherkennungsdienst/);
});

test("Sprachausgabe startet nur über eine Antwortaktion und lässt sich abbrechen", () => {
  const page = readFileSync("src/components/mira/SuperAiPage.tsx", "utf8");
  const actions = readFileSync("src/components/mira/MiraAnswerActions.tsx", "utf8");
  const dictation = readFileSync("src/lib/mira-inline-dictation.ts", "utf8");
  assert.match(page, /onSpeak=\{\(\) => speakMiraMessage\(i, m\.content\)\}/);
  assert.match(actions, /onClick=\{onSpeak\}/);
  assert.match(page, /window\.speechSynthesis\.cancel\(\)/);
  assert.match(dictation, /Spracherkennung wird in diesem Browser nicht unterstützt/);
  assert.match(dictation, /Mikrofonzugriff wurde nicht erlaubt/);
});
