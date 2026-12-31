import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (file: string) =>
  readFileSync(new URL(`../src/components/${file}`, import.meta.url), "utf8");

test("community composer and chat controls have explicit accessible names", () => {
  const chat = read("chat/LocalChatShell.tsx");
  const composer = read("chat/NexusComposer.tsx");
  assert.match(composer, /replyTo \? "Antwort…" : "Nachricht…"/);
  assert.match(composer, /aria-label="Nachricht in Nexus Chat"/);
  assert.match(chat, /aria-label="Nachrichten durchsuchen"/);
  assert.match(chat, /aria-label="Name für Direktnachricht"/);
  assert.match(chat, /aria-label="Neuen Raum erstellen"/);
});

test("local chat labels distinguish device-only chats and rooms from cloud mode", () => {
  const chat = read("chat/LocalChatShell.tsx");
  assert.match(chat, /mode === "local" \? "Lokale Chats" : "Chats"/);
  assert.match(chat, /mode === "local" \? "Lokale Räume" : "Räume"/);
  assert.match(chat, /Nur auf diesem Gerät/);
});

test("new-room dialog has a labeled heading, Escape close, focus containment, and focus return", () => {
  const chat = read("chat/LocalChatShell.tsx");
  assert.match(
    chat,
    /role="dialog"[\s\S]*?aria-modal="true"[\s\S]*?aria-labelledby="new-room-title"/,
  );
  assert.match(chat, /<h2 id="new-room-title"/);
  assert.match(chat, /aria-label="Name des neuen Raums"/);
  assert.match(
    chat,
    /event\.key === "Escape"[\s\S]*?setNewRoomOpen\(false\)[\s\S]*?newRoomTriggerRef\.current\?\.focus\(\)/,
  );
  assert.match(chat, /dialog\?\.querySelectorAll/);
  assert.match(chat, /newRoomTriggerRef\.current = newChatRef\.current/);
});

test("home hub exposes accessible tools, search and area navigation without the removed header menu", () => {
  const home = readFileSync(
    new URL("../src/routes/_authenticated/index.tsx", import.meta.url),
    "utf8",
  );
  const areas = readFileSync(
    new URL("../src/components/alo/AloMobileShell.tsx", import.meta.url),
    "utf8",
  );
  const tools = readFileSync(
    new URL("../src/routes/_authenticated/tools.tsx", import.meta.url),
    "utf8",
  );
  assert.match(home, /aria-label="Alo-Werkzeuge öffnen"/);
  assert.match(home, /aria-label="Überall suchen"/);
  assert.match(home, /to="\/tools"/);
  assert.match(home, /to="\/areas"/);
  assert.match(areas, /<nav[^>]*aria-label="Alle Alo-Apps"/);
  const libraryStart = areas.indexOf('aria-label="Alle Alo-Apps"');
  const library = areas.slice(libraryStart, areas.indexOf("</nav>", libraryStart));
  assert.match(library, /section.apps.map\(\(app\)/);
  assert.match(areas, /const libraryTile = [\s\S]*?<a\s+href=\{app.href\}/);
  assert.match(tools, /<nav[^>]*aria-label="Alo-Werkzeuge"/);
  assert.match(
    tools,
    /\$\{label\} \$\{favorite \? "aus Favoriten " : again \? "wieder " : ""\}öffnen/,
  );
  assert.match(tools, /aria-pressed=\{onToggle \? selected : undefined\}/);
  assert.match(tools, /von Werkzeugfavoriten lösen.*als Werkzeugfavorit anheften/);
  assert.match(tools, /className="alo-compact-list-row"/);
});

test("the draft is only cleared once the outbox keeps the text, also after a failed post", () => {
  const chat = read("chat/LocalChatShell.tsx");
  // First into the outbox on this device, then on its way.
  assert.match(
    chat,
    /changeOutbox\(userId, \(entries\) => \[\.\.\.entries, entry\]\);\s*deliver\(entry\);\s*return true;/,
  );
  assert.match(chat, /if \(!content \|\| !send\(content\) \|\| text !== undefined/);
  assert.match(chat, /setDraft\(""\);\s*saveDraft\(userId, active\.kind, active\.id, ""\);/);
  assert.match(chat, /if \(!posted\) \{\s*setEntry\(\{ status: "failed" \}\);\s*return;/);
  const row = read("chat/NexusMessageRow.tsx");
  for (const words of ["Nicht gesendet", "Erneut senden", "Verwerfen"])
    assert.ok(row.includes(words), words);
});

test("cloud mode offers DMs only with accepted friends and keeps the local DM composer local", () => {
  const chat = read("chat/LocalChatShell.tsx");
  assert.match(chat, /mode !== "local"\) return;/);
  assert.match(chat, /mode === "local" \? \([\s\S]*?dmComposer[\s\S]*?<FriendDmPicker/);
  assert.doesNotMatch(chat, /Direktnachrichten sind derzeit nur lokal/);
  const features = read("chat/NexusFriendFeatures.tsx");
  assert.match(features, /loadFriendEntries/);
  assert.match(features, /openCloudDm/);
  assert.match(features, /aria-label="Bild senden"/);
});
