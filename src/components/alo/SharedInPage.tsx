import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronRight, Hash, Link2, ListTodo, Archive } from "lucide-react";
import { toast } from "sonner";
import { AppPageHeader } from "@/components/alo/AppPageHeader";
import { MiraMark } from "@/components/mira/MiraMark";
import { initials } from "@/components/chat/types";
import { getAloOwner, listAlo, putAlo, removeAlo, type AloRecord } from "@/lib/alo-store";
import { saveAloSharedCopy } from "@/lib/alo-share-copy";
import { getDraft, saveDraft } from "@/lib/chat-extras";
import { detectChatMode, loadChatStore, loadRoomsForUser } from "@/lib/chat-backend";
import { handoffToMira, readMiraDraft } from "@/lib/mira-handoff";
import { handoffMiraTextToNexus } from "@/lib/mira-nexus-draft";
import { nexusHue } from "@/lib/nexus-bubbles";
import { loadCloudDms } from "@/lib/nexus-cloud";
import {
  SHARED_IN_LIMIT,
  clearSharedIn,
  keepSharedIn,
  readSharedIn,
  sharedInHost,
  sharedInMessage,
  sharedInTask,
  type SharedIn,
} from "@/lib/shared-in";
import { offerUndo } from "@/lib/undo";
import "./shared-in.css";

type Chat = { kind: "room" | "dm"; id: string; name: string };

async function chatsOf(userId: string): Promise<Chat[]> {
  const cloud = (await detectChatMode()) === "supabase";
  const [dms, rooms] = await Promise.all([
    cloud ? loadCloudDms().catch(() => []) : loadChatStore(userId).dms,
    loadRoomsForUser(userId).catch(() => []),
  ]);
  return [
    ...[...dms]
      .sort((a, b) => b.last_message_at.localeCompare(a.last_message_at))
      .map((dm) => ({ kind: "dm" as const, id: dm.id, name: dm.other_name || "Freund" })),
    ...rooms.map((room) => ({ kind: "room" as const, id: room.id, name: room.name })),
  ];
}

const STEPS = [
  "Öffne in einer anderen App, was du behalten willst.",
  "Tippe dort auf „Teilen“ und wähle Alo.",
  "Hier entscheidest du, wohin es kommt.",
];

/** Nothing was handed over yet: how it is done, and a field for what is already copied. */
function Nothing({ onText }: { onText: (text: string) => void }) {
  const [text, setText] = useState("");
  return (
    <>
      <div className="shared-in-scene" aria-hidden="true">
        <span className="shared-in-page">
          <i />
          <i />
          <i />
        </span>
        <span className="shared-in-alo">
          <MiraMark />
        </span>
      </div>
      <h2>Texte und Links zu Alo schicken</h2>
      <ol className="shared-in-steps">
        {STEPS.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <form
        className="shared-in-form"
        onSubmit={(event) => {
          event.preventDefault();
          onText(text);
        }}
      >
        <label htmlFor="shared-in-paste">Schon kopiert? Hier einfügen</label>
        <textarea
          id="shared-in-paste"
          rows={2}
          value={text}
          maxLength={SHARED_IN_LIMIT}
          onChange={(event) => setText(event.target.value)}
          placeholder="Text oder Link"
        />
        <button type="submit" disabled={!text.trim()}>
          Weiter
        </button>
      </form>
    </>
  );
}

/** What another app handed over. Every way on only fills in a draft or saves privately. */
export function SharedInPage({ userId }: { userId: string }) {
  const navigate = useNavigate();
  const [shared, setShared] = useState<SharedIn | null>(null);
  const [chats, setChats] = useState<Chat[] | null>(null);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    setShared(readSharedIn(userId));
    setChats(null);
    let here = true;
    void chatsOf(userId)
      .catch(() => [])
      .then((found) => here && setChats(found));
    return () => {
      here = false;
    };
  }, [userId]);

  if (!shared)
    return (
      <main className="shared-in">
        <AppPageHeader title="Geteilt" />
        <Nothing onText={(text) => setShared(keepSharedIn(userId, text))} />
      </main>
    );

  const message = sharedInMessage(shared);
  const host = sharedInHost(shared);
  const attempt = (step: () => void) => {
    try {
      if (getAloOwner() !== userId) throw new Error("Konto gewechselt.");
      step();
      clearSharedIn();
      setShared(null);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Das hat nicht geklappt.");
    }
  };
  const toMira = () =>
    attempt(() => {
      handoffToMira({
        userId,
        sessionId: "",
        expectedDraft: readMiraDraft(""),
        text: message,
        choice: "new",
      });
      void navigate({ to: "/ai" });
    });
  const keep = (saved: string, record: AloRecord) => {
    setShared(null);
    const expected = JSON.stringify(record.body);
    offerUndo(saved, () => {
      const current = listAlo(record.kind, userId).find((row) => row.id === record.id);
      if (!current) return;
      if (current.conflict || JSON.stringify(current.body) !== expected)
        throw new Error("Dieser Eintrag wurde inzwischen geändert.");
      removeAlo(record.id, userId);
    });
    void navigate({ to: "/ai" });
  };
  const toTask = () =>
    attempt(() => {
      const { text } = shared;
      const task = { title: sharedInTask(shared), text, done: false, due: "", source: "Geteilt" };
      keep("Als Aufgabe gespeichert.", putAlo("task", task, undefined, userId));
    });
  const toCopy = () =>
    attempt(() => {
      const row = saveAloSharedCopy({
        userId,
        title: shared.title,
        text: shared.text,
        source: "Geteilt",
        requestId: crypto.randomUUID(),
      });
      keep("In der Schnellablage gespeichert.", row);
    });
  const toChat = (chat: Chat) =>
    attempt(() => {
      const before = getDraft(userId, chat.kind, chat.id);
      if (chat.kind === "room") {
        handoffMiraTextToNexus({
          userId,
          roomId: chat.id,
          availableRoomIds: [chat.id],
          text: message,
          expectedDraft: before,
          choice: "append",
        });
        void navigate({ to: "/chat" });
      } else {
        saveDraft(userId, "dm", chat.id, before.trim() ? `${before}\n\n${message}` : message);
        void navigate({ to: "/chat", search: { dm: chat.id } });
      }
      toast("Der Text steht im Entwurf. Du schickst ihn selbst ab.");
    });

  return (
    <main className="shared-in">
      <AppPageHeader title="Geteilt" />
      <blockquote className="shared-in-text">
        {!shared.text.startsWith(shared.title) && <strong>{shared.title}</strong>}
        <p>{shared.text}</p>
        {host && (
          <footer>
            <Link2 aria-hidden="true" />
            {host}
          </footer>
        )}
      </blockquote>
      {shared.cut && (
        <p className="shared-in-hint">
          Der Text war sehr lang. Übernommen werden die ersten 20.000 Zeichen.
        </p>
      )}
      {problem && (
        <p className="shared-in-hint" role="alert">
          {problem}
        </p>
      )}
      <h2>Wohin damit?</h2>
      <ul className="shared-in-ways" data-tiles="">
        <li>
          <button type="button" onClick={toMira}>
            <span className="shared-in-icon" data-way="mira" aria-hidden="true">
              <MiraMark />
            </span>
            Mit Mira besprechen
            <ChevronRight aria-hidden="true" />
          </button>
        </li>
        <li>
          <button type="button" onClick={toTask}>
            <span className="shared-in-icon" data-way="task" aria-hidden="true">
              <ListTodo />
            </span>
            Als Aufgabe merken
            <ChevronRight aria-hidden="true" />
          </button>
        </li>
        <li>
          <button type="button" onClick={toCopy}>
            <span className="shared-in-icon" data-way="copy" aria-hidden="true">
              <Archive />
            </span>
            In die Schnellablage
            <ChevronRight aria-hidden="true" />
          </button>
        </li>
      </ul>
      <h2>In einen Chat</h2>
      {!chats ? (
        <p className="shared-in-hint" role="status">
          Chats werden geladen …
        </p>
      ) : !chats.length ? (
        <p className="shared-in-hint">
          Noch keine Chats. <Link to="/chat">Nexus öffnen</Link>
        </p>
      ) : (
        <ul className="shared-in-ways">
          {chats.map((chat) => (
            <li key={`${chat.kind}:${chat.id}`}>
              <button type="button" onClick={() => toChat(chat)}>
                <span
                  className="shared-in-icon"
                  data-way="chat"
                  aria-hidden="true"
                  style={{ "--hue": nexusHue(chat.id) } as React.CSSProperties}
                >
                  {chat.kind === "room" ? <Hash /> : initials(chat.name)}
                </span>
                {chat.name}
                <ChevronRight aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
