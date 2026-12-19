import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { NexusConversationActions } from "@/components/chat/NexusConversationActions";

export const Route = createFileRoute("/qa-nexus-actions")({ component: NexusFixture });

function NexusFixture() {
  const [favorite, setFavorite] = useState(false);
  const [muted, setMuted] = useState(false);
  const [searchOpen, setSearch] = useState(false);
  const [exportClicked, setExportClicked] = useState(false);
  const [mobile, setMobile] = useState(false);
  const actions = (
    <NexusConversationActions
      room={{
        favorite,
        muted,
        onFavorite: () => setFavorite(!favorite),
        onMute: () => setMuted(!muted),
      }}
      searchOpen={searchOpen}
      onSearch={() => setSearch(!searchOpen)}
      onExport={() => setExportClicked(true)}
    />
  );
  return (
    <main className="mx-auto max-w-2xl p-4">
      <h1 className="text-xl font-semibold">Nexus Testansicht</h1>
      <p>Nur Beispielzustände, keine echten Chats oder Kontodaten.</p>
      <button
        type="button"
        className="my-4 rounded-full border p-2"
        onClick={() => setMobile(!mobile)}
      >
        {mobile ? "Desktop-Layout zeigen" : "Mobiles Menü zeigen"}
      </button>
      <div className="alo-tablet-nexus">
        {mobile ? (
          <details className="community-conversation-menu" open>
            <summary>Chataktionen</summary>
            <div className="community-conversation-actions">{actions}</div>
          </details>
        ) : (
          <header className="flex items-center justify-between gap-2 rounded-xl border p-2">
            <h2 className="min-w-0 truncate">Beispielraum</h2>
            <div className="flex items-center gap-1">{actions}</div>
          </header>
        )}
      </div>
      {searchOpen && <p role="status">Suche geöffnet</p>}
      {exportClicked && <p role="status">Export nur im Test ausgelöst; keine Daten exportiert</p>}
    </main>
  );
}
