import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { test } from "node:test";
import { writeRecords, type AloRecord } from "../src/lib/alo-store";

import {
  getMiraMarketplaceDraft,
  listMiraMarketplaceDrafts,
  miraMarketplaceDraftRecordId,
  removeMiraMarketplaceDraft,
  resolveMiraMarketplaceDraftSelection,
} from "../src/lib/mira-marketplace-drafts";

test("mira marketplace draft listing stays honest without a user", () => {
  assert.deepEqual(listMiraMarketplaceDrafts(""), []);
  removeMiraMarketplaceDraft("", "session-1");
  removeMiraMarketplaceDraft("user-1", "  ");
  assert.equal(miraMarketplaceDraftRecordId("session-1"), "mira-marketplace-draft:session-1");
});

test("the drafts panel lists persisted drafts and stays creator-only", () => {
  const root = process.cwd();
  const panel = readFileSync(
    resolve(root, "src/components/mira/MiraMarketplaceDraftsPanel.tsx"),
    "utf8",
  );
  assert.match(panel, /Meine App-Entwürfe/);
  assert.match(panel, /listMiraMarketplaceDrafts/);
  assert.match(panel, /removeMiraMarketplaceDraft/);
  assert.match(panel, /onOpenDraft/);
  assert.match(panel, /onOpenDraft\(draft\.draftId, draft\.sessionId\)/);
  assert.match(panel, /removeMiraMarketplaceDraft\(userId, draftId\)/);
  assert.match(panel, /shareDraft\(\{\s*sessionId:\s*draftId/);
  assert.match(panel, /Noch keine App-Entwürfe\./);
  assert.match(panel, /nur für dich sichtbar/);
  assert.match(panel, /admin-geprüft/);
  assert.match(panel, /endgültig löschen/);
  assert.match(panel, /window\.addEventListener\(ALO_EVENT, refreshDrafts\)/);
  assert.match(panel, /window\.addEventListener\(ALO_REMOTE_EVENT, refreshDrafts\)/);
  assert.match(panel, /window\.addEventListener\("storage", refreshDrafts\)/);
  assert.match(panel, /flex flex-wrap items-center gap-2/);
  assert.match(panel, /min-h-11 min-w-11[\s\S]*focus-visible:ring-2/);
});

test("the Mira page embeds the drafts overview next to the chat history", () => {
  const root = process.cwd();
  const page = readFileSync(resolve(root, "src/components/mira/SuperAiPage.tsx"), "utf8");
  assert.match(page, /MiraMarketplaceDraftsPanel/);
  assert.match(page, /sessionsOpen && userId && \(/);
  assert.match(
    page,
    /onOpenDraft=\{\(draftId, sessionId\) => switchSession\(sessionId, draftId\)\}/,
  );
});

test("draft listing validates manifests and skips broken records", () => {
  const lib = readFileSync(resolve(process.cwd(), "src/lib/mira-marketplace-drafts.ts"), "utf8");
  assert.match(lib, /validateMarketplaceAuthoredManifest/);
  assert.match(lib, /target === "mira-marketplace"/);
  assert.match(lib, /catch \{\s*return null;\s*\}/);
  assert.match(lib, /b\.updatedAt\.localeCompare\(a\.updatedAt\)/);
});

function manifest(name: string) {
  return {
    schemaVersion: 1,
    name,
    description: `Lokaler Entwurf ${name}.`,
    icon: "mira",
    blocks: [
      { type: "paragraph", text: `Inhalt ${name}.` },
      { type: "action", label: "Programme", actionId: "route:/programs" },
    ],
  };
}

function draftRecord({
  draftId,
  sessionId,
  name,
  legacy = false,
}: {
  draftId?: string;
  sessionId: string;
  name: string;
  legacy?: boolean;
}): AloRecord {
  return {
    id: miraMarketplaceDraftRecordId(draftId ?? sessionId),
    kind: "draft",
    body: {
      target: "mira-marketplace",
      ...(legacy ? {} : { draftId }),
      sessionId,
      targetApp: null,
      manifest: manifest(name),
      providerLabel: "Testanbieter",
    },
    updatedAt: "2026-12-06T07:00:00.000Z",
    revision: 0,
    dirty: false,
    deleted: false,
  };
}

function withMemoryStorage(run: () => void) {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const values = new Map<string, string>();
  const fakeWindow = Object.assign(new EventTarget(), {
    localStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    },
  });
  Object.defineProperty(globalThis, "window", { configurable: true, value: fakeWindow });
  try {
    run();
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
    else Reflect.deleteProperty(globalThis, "window");
  }
}

test("multiple Mira app drafts in one chat keep independent identities and targeted deletion", () => {
  withMemoryStorage(() => {
    const sourceChatId = "mira-chat-shared";
    const firstDraft = draftRecord({
      draftId: "mira-draft-one",
      sessionId: sourceChatId,
      name: "Gewohnheiten",
    });
    const secondDraft = draftRecord({
      draftId: "mira-draft-two",
      sessionId: sourceChatId,
      name: "Budget",
    });
    writeRecords("user-1", [firstDraft, secondDraft], true);

    assert.deepEqual(
      listMiraMarketplaceDrafts("user-1")
        .map((draft) => draft.draftId)
        .sort(),
      ["mira-draft-one", "mira-draft-two"],
    );
    const listedDrafts = listMiraMarketplaceDrafts("user-1");
    assert.equal(resolveMiraMarketplaceDraftSelection(listedDrafts, "missing-draft"), null);
    assert.equal(
      resolveMiraMarketplaceDraftSelection(listedDrafts, "mira-draft-two")?.draftId,
      "mira-draft-two",
    );
    assert.equal(
      resolveMiraMarketplaceDraftSelection(listedDrafts, null)?.draftId,
      listedDrafts[0]?.draftId,
    );
    assert.equal(
      getMiraMarketplaceDraft("user-1", "mira-draft-one")?.manifest.name,
      "Gewohnheiten",
    );
    assert.equal(getMiraMarketplaceDraft("user-1", "mira-draft-two")?.manifest.name, "Budget");
    assert.deepEqual(listMiraMarketplaceDrafts("user-2"), [], "Drafts bleiben kontogetrennt");

    removeMiraMarketplaceDraft("user-1", "mira-draft-one");
    assert.equal(getMiraMarketplaceDraft("user-1", "mira-draft-one"), null);
    assert.equal(getMiraMarketplaceDraft("user-1", "mira-draft-two")?.manifest.name, "Budget");
    assert.deepEqual(
      listMiraMarketplaceDrafts("user-1").map((draft) => draft.draftId),
      ["mira-draft-two"],
    );
  });
});

test("legacy Mira drafts without draftId remain readable through their source session ID", () => {
  withMemoryStorage(() => {
    const legacyDraft = draftRecord({
      sessionId: "legacy-mira-chat",
      name: "Alte App",
      legacy: true,
    });
    writeRecords("user-1", [legacyDraft], true);

    assert.deepEqual(
      listMiraMarketplaceDrafts("user-1").map(({ draftId, sessionId }) => ({ draftId, sessionId })),
      [{ draftId: "legacy-mira-chat", sessionId: "legacy-mira-chat" }],
    );
    assert.equal(getMiraMarketplaceDraft("user-1", "legacy-mira-chat")?.manifest.name, "Alte App");
  });
});
