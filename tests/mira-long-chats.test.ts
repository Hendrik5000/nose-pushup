import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test, { beforeEach } from "node:test";
import { setAloOwner, listAlo } from "../src/lib/alo-store";
import {
  fitMiraHistory,
  fitMiraSystemBlocks,
  MIRA_INPUT_MAX_CHARS,
  MIRA_SYSTEM_MAX_CHARS,
  miraQuestionProblem,
  shortenMiraText,
  trimMiraChat,
} from "../src/lib/mira-context-window";
import { describeMiraFailure } from "../src/lib/mira-failure";
import {
  endMiraRun,
  findMiraRun,
  finishMiraRun,
  isMiraRunWanted,
  openMiraRun,
  saveMiraChat,
  startMiraRun,
  stopMiraRun,
  subscribeMiraRuns,
  takeBackMiraQuestion,
} from "../src/lib/mira-runs";
import { loadSessions } from "../src/lib/super-ai-tools";
import { withMiraResponseDeadline } from "../src/lib/mira-response-deadline";

const user = (content: string) => ({ role: "user" as const, content });
const mira = (content: string) => ({ role: "assistant" as const, content });
const size = (messages: { content: string }[]) =>
  messages.reduce((sum, message) => sum + message.content.length, 0);

beforeEach(() => {
  const stored = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
    removeItem: (key: string) => void stored.delete(key),
  };
  Object.assign(globalThis, {
    window: Object.assign(new EventTarget(), { localStorage }),
    localStorage,
  });
  setAloOwner("konto-a", true);
});

test("a short chat goes along unchanged and only with role and text", () => {
  const chat = [user("Hallo"), { ...mira("Hallo zurück"), answerRating: "up" }, user("Wie spät?")];
  assert.deepEqual(fitMiraHistory(chat), [user("Hallo"), mira("Hallo zurück"), user("Wie spät?")]);
});

test("a long chat always fits what the server accepts, newest messages first", () => {
  const server = readFileSync(new URL("../src/lib/super-ai.functions.ts", import.meta.url), "utf8");
  assert.match(server, /const MAX_INPUT_CHARS = 12_000/);
  assert.equal(MIRA_INPUT_MAX_CHARS, 12_000);
  for (const length of [50, 900, 3400, 8000])
    for (const reserved of [0, 5000, 11_990]) {
      const chat = Array.from({ length: 41 }, (_, i) =>
        i % 2 ? mira(`Antwort ${i} ${"x".repeat(length)} Ende ${i}`) : user(`Frage ${i}`),
      );
      const fitted = fitMiraHistory(chat, reserved);
      assert.ok(size(fitted) + reserved <= MIRA_INPUT_MAX_CHARS, `${length}/${reserved}`);
      assert.ok(fitted.length <= 16);
      assert.equal(fitted[0].role, "user");
      assert.deepEqual(fitted.at(-1), user("Frage 40"));
      if (reserved < 11_000) assert.match(fitted.at(-2)!.content, /^Antwort 39[\s\S]*Ende 39$/);
    }
});

test("the newest question is never shortened, even when it fills the request alone", () => {
  const question = "ä".repeat(MIRA_INPUT_MAX_CHARS);
  assert.deepEqual(fitMiraHistory([user("a"), mira("b"), user(question)]), [user(question)]);
  assert.equal(miraQuestionProblem(question), null);
  assert.match(miraQuestionProblem(`${question}!`)!, /12\.001 Zeichen/);
  assert.match(miraQuestionProblem("Frage", MIRA_INPUT_MAX_CHARS)!, /Textdateien/);
});

test("a question that never got its answer is asked together with the next one", () => {
  assert.deepEqual(fitMiraHistory([user("Erste"), user("Zweite")]), [user("Erste\n\nZweite")]);
});

test("shortened text keeps its beginning and more of its end", () => {
  const short = shortenMiraText(`Anfang${"-".repeat(2000)}Schluss`, 300);
  assert.equal(short.length, 300);
  assert.match(short, /^Anfang[\s\S]*gekürzt[\s\S]*Schluss$/);
});

test("notes, app data and web results share the room without losing a short block", () => {
  const fixed = "A".repeat(7000);
  const notes = "Notiz: mag Tee";
  const app = Array.from({ length: 400 }, (_, i) => `Training ${i}`).join("\n");
  const web = Array.from({ length: 400 }, (_, i) => `Treffer ${i}`).join("\n");
  const system = fitMiraSystemBlocks(fixed, [notes, app, web]);
  assert.ok(system.length <= MIRA_SYSTEM_MAX_CHARS);
  assert.ok(system.startsWith(fixed));
  assert.ok(system.includes(notes));
  assert.match(system, /Training 0\n[\s\S]*Training 100\n/);
  assert.match(system, /Treffer 0\n[\s\S]*Treffer 100\n/);
  assert.equal((system.match(/gekürzt/g) ?? []).length, 2);
  assert.equal(fitMiraSystemBlocks(fixed, ["", notes]), `${fixed}\n\n${notes}`);
});

test("a chat keeps its beginning far beyond the former sixty messages", () => {
  const chat = Array.from({ length: 300 }, (_, i) => (i % 2 ? mira(`${i}`) : user(`${i}`)));
  assert.equal(trimMiraChat(chat).length, 300);
  const heavy = Array.from({ length: 300 }, () => mira("x".repeat(6000)));
  const kept = trimMiraChat(heavy);
  assert.ok(kept.length < 100 && kept.length > 90);
  assert.ok(JSON.stringify(kept).length < 1_900_000);
  assert.equal(trimMiraChat([mira("x".repeat(900_000))]).length, 1);
});

test("saving one chat leaves the others and its own title alone", () => {
  saveMiraChat("a", [user("Rezept für Linsensuppe"), mira("Gern")]);
  saveMiraChat("b", [user("Wetter morgen"), mira("Sonnig")]);
  const before = listAlo("mira").find((row) => row.id === "mira:a");
  const title = loadSessions().find((session) => session.id === "b")!.title;
  assert.equal(saveMiraChat("b", [user("Etwas anderes"), mira("Gut")]), true);
  assert.equal(saveMiraChat("b", [user("Etwas anderes"), mira("Gut")]), false);
  assert.equal(loadSessions().find((session) => session.id === "b")!.title, title);
  assert.deepEqual(
    listAlo("mira").find((row) => row.id === "mira:a"),
    before,
  );
});

test("a question is saved before its answer, and the answer lands in its own chat", () => {
  const run = startMiraRun("a", [], user("Bleibt das?"));
  assert.deepEqual(loadSessions()[0].messages, [user("Bleibt das?")]);
  assert.equal(openMiraRun(), "a");
  assert.equal(finishMiraRun(run, { answer: mira("Ja.") }), "waiting");
  assert.deepEqual(loadSessions()[0].messages, [user("Bleibt das?"), mira("Ja.")]);
  assert.equal(findMiraRun("a"), null);
  assert.equal(finishMiraRun(run, { answer: mira("Doppelt") }), null);

  const seen: string[] = [];
  const stop = subscribeMiraRuns((done) => {
    seen.push(done.sessionId);
    return true;
  });
  assert.equal(finishMiraRun(startMiraRun("b", [], user("?")), { problem: "Nein" }), "shown");
  stop();
  assert.deepEqual(seen, ["b"]);
  assert.deepEqual(loadSessions().find((session) => session.id === "b")?.messages, [user("?")]);
});

test("a stopped question or another account never receives a late answer", () => {
  const stopped = startMiraRun("a", [], user("Halt"));
  assert.equal(stopMiraRun("a"), stopped);
  assert.equal(stopped.signal.aborted, true);
  assert.equal(finishMiraRun(stopped, { answer: mira("Zu spät") }), null);
  assert.equal(loadSessions()[0].messages.length, 1);

  const other = startMiraRun("a", [], user("Geheim"));
  setAloOwner("konto-b");
  assert.equal(isMiraRunWanted(other), false);
  assert.equal(finishMiraRun(other, { answer: mira("Fremd") }), null);
  assert.deepEqual(loadSessions(), []);
  // Back in the first account the old request is still not taken up again.
  setAloOwner("konto-a");
  assert.equal(findMiraRun("a"), null);
});

test("a failed question goes back to the field and leaves the chat as it was", () => {
  const first = startMiraRun("neu", [], user("Erste Frage"));
  endMiraRun(first);
  takeBackMiraQuestion(first);
  assert.deepEqual(loadSessions(), []);

  const chat = [user("Frage"), mira("Alte Antwort")];
  saveMiraChat("alt", chat);
  const again = startMiraRun("alt", [], user("Frage"), chat);
  assert.equal(loadSessions()[0].messages.length, 1);
  endMiraRun(again);
  takeBackMiraQuestion(again);
  assert.deepEqual(loadSessions()[0].messages, chat);
});

test("stopping ends the wait at once and passes the abort on", async () => {
  const stop = new AbortController();
  let aborted = false;
  const waiting = withMiraResponseDeadline(
    (signal) => new Promise(() => signal.addEventListener("abort", () => (aborted = true))),
    60_000,
    "zu spät",
    stop.signal,
  );
  setTimeout(() => stop.abort(), 5);
  await assert.rejects(waiting, { name: "AbortError" });
  assert.equal(aborted, true);
});

test("failures are explained in German, Alo's own messages stay as they are", () => {
  const own = "OpenRouter hat nicht rechtzeitig geantwortet. Bitte versuche es erneut.";
  assert.equal(describeMiraFailure(new Error(own)), own);
  assert.match(describeMiraFailure(new Error(own), false), /Keine Verbindung/);
  for (const text of ["Failed to fetch", "Load failed", "<html>502 Bad Gateway</html>", ""])
    assert.match(describeMiraFailure(new Error(text)), /gerade nicht erreichbar/);
  assert.match(describeMiraFailure(new Error("Unauthorized: Invalid token")), /neu an/);
  assert.match(describeMiraFailure("etwas"), /gerade nicht erreichbar/);
});
