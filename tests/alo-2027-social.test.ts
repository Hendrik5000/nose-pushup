import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { MODEL_FACTS, SUPPORTED_PROVIDER_CATALOG } from "../src/lib/ai-providers";
import { healthOrigin } from "../src/lib/health-origin";
import { miraAnswerSources } from "../src/lib/mira-answer-sources";
import {
  chatImagePath,
  checkChatFile,
  isChatImagePath,
  isChatUploadPath,
} from "../src/lib/nexus-images";
import { deviceName, presenceText, readReceipt, xpReason, type ChatPeer } from "../src/lib/social";

const uuid = "11111111-1111-4111-8111-111111111111";
const bytes = (text: string) => new TextEncoder().encode(text);

test("files are judged by content, name and size", () => {
  const check = (name: string, text: string, size = text.length) =>
    checkChatFile({ name, size }, bytes(text));
  assert.deepEqual(check("Plan.PDF", "%PDF-1.7"), { ok: true, type: "application/pdf" });
  assert.deepEqual(check("notiz.txt", "Hallo"), { ok: true, type: "text/plain" });
  for (const [name, text, size] of [
    ["plan.pdf", "<html>"],
    ["plan.txt", "%PDF-1.7"],
    ["programm.txt", "MZ\0\0"],
    ["seite.html", "Hallo"],
    ["leer.txt", ""],
    ["gross.txt", "a", 5 * 1024 * 1024 + 1],
  ] as [string, string, number?][])
    assert.equal(check(name, text, size).ok, false, name);
});

test("a file path is accepted for uploads but never taken for a picture", () => {
  const path = chatImagePath(uuid, { kind: "dm", id: uuid }, uuid, "application/pdf");
  assert.equal(path, `${uuid}/conv-${uuid}/${uuid}.pdf`);
  assert.equal(isChatUploadPath(path), true);
  assert.equal(isChatImagePath(path), false);
  assert.equal(isChatUploadPath(path.replace(".pdf", ".html")), false);
  assert.equal(isChatUploadPath(`https://example.test/${path}`), false);
});

const peer = (more: Partial<ChatPeer>): ChatPeer => ({
  user_id: uuid,
  name: "Mia",
  typing: false,
  online: false,
  read_at: null,
  ...more,
});

test("read, typing and online say only what the others share", () => {
  const own = { created_at: "2026-12-28T12:00:00Z" };
  assert.equal(readReceipt([peer({})], own, false), "");
  assert.equal(readReceipt([peer({ read_at: "2026-12-28T11:59:00Z" })], own, false), "");
  assert.equal(readReceipt([peer({ read_at: "2026-12-28T12:00:00Z" })], own, false), "Gelesen");
  assert.equal(
    readReceipt([peer({ read_at: "2026-12-28T12:01:00Z" })], own, true),
    "Gelesen von Mia",
  );
  assert.equal(presenceText([], false), "");
  assert.equal(presenceText([peer({ online: true })], false), "Online");
  assert.equal(presenceText([peer({ online: true, typing: true })], false), "Schreibt …");
  assert.equal(presenceText([peer({ online: true }), peer({})], true), "1 online");
});

test("reasons, devices and origins have names people understand", () => {
  assert.equal(xpReason("on_workout_inserted"), "Training");
  assert.equal(xpReason("claim_darts_xp"), "Darts");
  assert.match(xpReason("something_new"), /something new/);
  assert.equal(
    deviceName("Mozilla/5.0 (Linux; Android 15) Chrome/140.0 Mobile"),
    "Chrome · Android",
  );
  assert.equal(deviceName(null), "Unbekanntes Gerät");
  assert.equal(healthOrigin("watch-csv"), "Uhr");
  assert.equal(healthOrigin("x"), "unbekannt");
});

test("an answer names only the sources that were sent", () => {
  const none = { training: false, rooms: 0, notes: false, web: false, files: 0 };
  assert.deepEqual(miraAnswerSources(none), ["deine Frage und dieser Chat"]);
  assert.deepEqual(
    miraAnswerSources({ training: true, rooms: 2, notes: true, web: true, files: 1 }),
    [
      "deine Frage und dieser Chat",
      "Training & Gesundheit",
      "2 Nexus-Räume",
      "gemerkte Notizen",
      "Websuche",
      "1 Anhang",
    ],
  );
});

test("every selectable model states abilities and possible costs", () => {
  for (const model of SUPPORTED_PROVIDER_CATALOG.flatMap((entry) => entry.models))
    if (model !== "auto") assert.ok(MODEL_FACTS[model]?.can && MODEL_FACTS[model].cost, model);
});

test("the draft stays separate, and the app asks only for explicitly provided functions", () => {
  const draft = readFileSync("docs/security/alo-2027/draft.sql", "utf8");
  const files = [
    "lib/social.ts",
    "lib/nexus-cloud.ts",
    "lib/chat-backend.ts",
    ...[
      "ActivityFeed AppRating AccountDevices ChatSocial ClubPrivacy ContentReports CoopChallenges",
      "GameCloudSave HealthOrigins MicroChallengeBonus ReportContent SharedLists SocialPrivacy XpHistory",
    ]
      .join(" ")
      .split(" ")
      .map((name) => `components/social/${name}.tsx`),
    "components/social/useChatPresence.ts",
  ];
  const names = files.flatMap((file) =>
    [
      ...readFileSync(`src/${file}`, "utf8").matchAll(/callSocial(?:<[^(]*>)?\(\s*"([a-z_0-9]+)"/g),
    ].map((match) => match[1]),
  );
  assert.ok(new Set(names).size >= 25, String(new Set(names).size));
  const guardedGameSaves = readFileSync(
    "supabase/migrations/20261231031300_game_save_expected_owner.sql",
    "utf8",
  );
  for (const name of new Set(names)) {
    if (name === "game_save_read_for_owner" || name === "game_save_write_for_owner") {
      assert.match(guardedGameSaves, new RegExp(`create function public\\.${name}\\(`, "i"), name);
      assert.match(
        guardedGameSaves,
        new RegExp(`grant execute on function public\\.${name}\\([^)]*\\) to authenticated;`, "i"),
        `${name} is not granted`,
      );
    } else {
      assert.match(draft, new RegExp(`FUNCTION public\\.${name}\\(`), name);
      assert.ok(draft.includes(`'${name}'`), `${name} is not granted`);
    }
  }
});
