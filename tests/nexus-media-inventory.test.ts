import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  buildNexusMediaInventory,
  filterNexusMedia,
  formatNexusMediaBytes,
  type NexusMediaMessage,
} from "../src/lib/nexus-media-inventory.ts";

const owner = "account-a";
const target = { kind: "dm", id: "current" } as const;
function message(id: string, patch: Partial<NexusMediaMessage> = {}): NexusMediaMessage {
  return {
    id,
    user_id: owner,
    room_id: null,
    conversation_id: target.id,
    created_at: "2026-12-27T13:00:00Z",
    attachment_url: `private/${id}`,
    attachment_type: "image/jpeg",
    attachment_name: `${id}.jpg`,
    attachment_size: 1024,
    ...patch,
  };
}

test("only attachments from the explicitly active conversation are included", () => {
  const inventory = buildNexusMediaInventory(
    [
      message("own"),
      message("received", { user_id: "account-b" }),
      message("foreign", { conversation_id: "other" }),
      message("room", { room_id: target.id, conversation_id: null }),
      message("ambiguous", { room_id: target.id }),
      message("text", { attachment_url: null }),
    ],
    owner,
    target,
  );
  assert.deepEqual(
    inventory.entries.map((entry) => [entry.id, entry.own]),
    [
      ["own", true],
      ["received", false],
    ],
  );
  assert.equal(inventory.knownBytes, 2048);
  assert.equal(buildNexusMediaInventory([message("own")], "", target).entries.length, 0);
  assert.equal(
    buildNexusMediaInventory([message("own")], owner, {
      kind: "room",
      id: "current",
    }).entries.length,
    0,
  );
});

test("duplicate references count only once in totals, while message navigation remains available", () => {
  const msgs = [message("a"), message("b", { attachment_url: "private/a" }), message("a")];
  const inventory = buildNexusMediaInventory(msgs, owner, target);
  assert.equal(inventory.entries.length, 2);
  assert.equal(inventory.distinctFiles, 1);
  assert.equal(inventory.knownBytes, 1024);
  assert.equal(inventory.unknownFiles, 0);
  assert.deepEqual(
    inventory.entries.map((entry) => entry.references),
    [2, 2],
  );
  assert.deepEqual(
    inventory.entries.map((m) => m.id),
    ["a", "b"],
  );
  assert.equal(JSON.stringify(inventory).includes("private/a"), false);
});

test("unknown, malformed and disagreeing sizes never become invented totals", () => {
  const inventory = buildNexusMediaInventory(
    [
      message("a"),
      message("b", { attachment_url: "private/a", attachment_size: 2048 }),
      message("negative", { attachment_size: -1 }),
      message("fraction", { attachment_size: 1.9 }),
      message("unsafe", { attachment_size: Number.MAX_SAFE_INTEGER + 1 }),
      message("missing", { attachment_size: null }),
      message("valid", { attachment_size: 2048 }),
    ],
    owner,
    target,
  );
  assert.equal(inventory.unknownFiles, 5);
  assert.equal(inventory.knownBytes, 2048);
  assert.deepEqual(
    inventory.entries.slice(0, 2).map((entry) => [entry.bytes, entry.references]),
    [
      [null, 2],
      [null, 2],
    ],
  );
  assert.deepEqual(filterNexusMedia(inventory.entries, "all", "", "large"), []);
  const overflow = buildNexusMediaInventory(
    [message("large", { attachment_size: Number.MAX_SAFE_INTEGER }), message("small")],
    owner,
    target,
  );
  assert.equal(overflow.knownBytes, null);
  assert.equal(formatNexusMediaBytes(null), "Größe unbekannt");
  assert.equal(formatNexusMediaBytes(1024), "1 KiB");
  assert.equal(formatNexusMediaBytes(1536), "1,5 KiB");
});

test("names are bounded and path-free; missing names never expose the storage reference", () => {
  const result = buildNexusMediaInventory(
    [
      message("a", { attachment_name: "private/folder/Grüße\u0000.jpg" }),
      message("b", {
        attachment_name: null,
        attachment_url: "private/sensitive-reference",
      }),
      message("c", {
        attachment_name: "x".repeat(500),
        attachment_type: "application/pdf",
      }),
    ],
    owner,
    target,
  );
  assert.equal(result.entries[0].name, "Grüße .jpg");
  assert.equal(result.entries[1].name, "Bild");
  assert.equal(result.entries[2].name.length, 120);
  assert.equal(result.entries[2].kind, "Datei");
  assert.doesNotMatch(JSON.stringify(result), /private\/folder|sensitive-reference/);
});

test("sorting prefers large known files, combined queries and direction filters only inspect local metadata", () => {
  const inventory = buildNexusMediaInventory(
    [
      message("small", {
        attachment_name: "Grüße klein.jpg",
        attachment_size: 100,
      }),
      message("big", {
        attachment_name: "Grüße groß.jpg",
        attachment_size: 3000,
      }),
      message("unknown", {
        attachment_name: "Grüße Foto.jpg",
        attachment_size: null,
        user_id: "account-b",
      }),
    ],
    owner,
    target,
  );
  assert.deepEqual(
    filterNexusMedia(inventory.entries, "all", "grusse bild").map((m) => m.id),
    ["big", "small", "unknown"],
  );
  assert.deepEqual(
    filterNexusMedia(inventory.entries, "sent", "gross").map((m) => m.id),
    ["big"],
  );
  assert.deepEqual(
    filterNexusMedia(inventory.entries, "received", "").map((m) => m.id),
    ["unknown"],
  );
});

test("the visible panel is tied to the account and chat and never deletes or fetches attachments", () => {
  const shell = readFileSync(
    new URL("../src/components/chat/LocalChatShell.tsx", import.meta.url),
    "utf8",
  );
  const panel = readFileSync(
    new URL("../src/components/chat/NexusMediaInventory.tsx", import.meta.url),
    "utf8",
  );
  assert.match(shell, /mediaScope === scrollScope && conversationReady/);
  assert.match(
    shell,
    /<NexusMediaInventory\s+key=\{scrollScope\}\s+messages=\{messages\}\s+owner=\{userId\}\s+target=\{active\}/,
  );
  assert.match(
    shell,
    /sameNexusConversation\(activeRef.current, active\) &&\s*messages.some\(\(message\) => message.id === id\)/,
  );
  assert.match(
    readFileSync(new URL("../src/components/chat/NexusChatInfo.tsx", import.meta.url), "utf8"),
    /name="Nexus Cleaner: Medien & Speicher"/,
  );
  assert.match(panel, /höchstens 200 aus der Cloud/);
  assert.match(panel, /Es wird hier nichts automatisch gelöscht/);
  assert.match(panel, /entry.own && \([\s\S]+onClick=\{\(\) => onDeleteMessage\(entry.id\)\}/);
  assert.match(panel, /disabled=\{deletionBusy\}/);
  assert.doesNotMatch(panel, /deleteChatMessage|supabase|fetch\(|localStorage|attachment_url/);
  assert.match(panel, /max-h-\[45dvh\] shrink-0 overflow-y-auto/);
});

test("large and unknown size filters combine with direction and search; the threshold is inclusive", () => {
  const result = buildNexusMediaInventory(
    [
      message("below", { attachment_size: 1 * 1024 ** 2 - 1 }),
      message("exact", { attachment_size: 1 * 1024 ** 2 }),
      message("above", {
        attachment_size: 7 * 1024 ** 2,
        user_id: "account-b",
      }),
      message("unknown", { attachment_size: null }),
    ],
    owner,
    target,
  );
  const ids = (
    filter: "all" | "sent" | "received",
    query: string,
    size: "all" | "large" | "unknown",
  ) => filterNexusMedia(result.entries, filter, query, size).map((entry) => entry.id);
  assert.deepEqual(ids("all", "", "large"), ["above", "exact"]);
  assert.deepEqual(ids("sent", "", "large"), ["exact"]);
  assert.deepEqual(ids("received", "above", "large"), ["above"]);
  assert.deepEqual(ids("all", "", "unknown"), ["unknown"]);
  assert.deepEqual(ids("received", "", "unknown"), []);
  assert.deepEqual(ids("all", "below", "large"), []);
  const panel = readFileSync(
    new URL("../src/components/chat/NexusMediaInventory.tsx", import.meta.url),
    "utf8",
  );
  assert.match(panel, /aria-label="Dateigröße filtern"/);
  assert.match(panel, /<option value="large">Ab 1 MiB<\/option>/);
  assert.match(panel, /<option value="unknown">Größe unbekannt<\/option>/);
});

test("visible reset clears all three filters and returns focus to search without changing chat data", () => {
  const panel = readFileSync(
    new URL("../src/components/chat/NexusMediaInventory.tsx", import.meta.url),
    "utf8",
  );
  assert.match(
    panel,
    /function resetFilters\(\) \{\s*setFilter\("all"\);\s*setSizeFilter\("all"\);\s*setQuery\(""\);\s*searchRef.current\?\.focus\(\);\s*\}/,
  );
  assert.match(panel, /ref=\{searchRef\}/);
  assert.match(panel, /filtersActive && \([\s\S]+Filter zurücksetzen/);
  assert.match(panel, /Keine Anhänge passen zu den aktuellen Filtern\./);
  assert.match(panel, /In den geladenen Nachrichten sind keine Anhänge\./);
});
