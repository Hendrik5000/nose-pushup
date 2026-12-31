// Alo 1.264: Nexus-Vorschau — ungelesene Nachrichten aus den Favoriten-Räumen
// direkt auf dem Dashboard. Dieselben echten Daten und dieselbe Logik wie der
// Alo-Arbeitsbereich (loadChatPrefs → Favoriten → loadMessages →
// aggregateUnread). Keine erfundenen Vorschauen: Der Text kommt aus der
// tatsächlich letzten Nachricht des Raums.

import { LoadPlace } from "@/components/alo/LoadProblem";
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { MessagesSquare } from "lucide-react";
import { PersonAvatar } from "@/components/compete/PersonAvatar";
import { RemoteOpenButton } from "@/components/alo/RemoteOpenButton";
import { aggregateUnread, loadChatPrefs } from "@/lib/chat-extras";
import { loadMessages, loadRoomsForUser, type LocalRoom } from "@/lib/chat-backend";

type NexusPreview = {
  room: LocalRoom;
  unread: number;
  preview: string;
  lastAt: string | null;
};

type LoadState = "loading" | "ready" | "error";

const PREVIEW_MAX = 90;
const SHOWN_ROOMS = 4;

function previewOf(content: string | undefined): string {
  const text = (content ?? "").replace(/\s+/g, " ").trim();
  if (!text) return "Noch keine Nachrichten";
  return text.length > PREVIEW_MAX ? `${text.slice(0, PREVIEW_MAX - 1)}…` : text;
}

export function DashboardNexusCard({ userId }: { userId: string }) {
  const [state, setState] = useState<LoadState>("loading");
  const [previews, setPreviews] = useState<NexusPreview[]>([]);
  const [totalUnread, setTotalUnread] = useState(0);
  const [favoritesMissing, setFavoritesMissing] = useState(false);

  useEffect(() => {
    let active = true;
    setState("loading");
    setTotalUnread(0);
    void (async () => {
      try {
        const prefs = loadChatPrefs(userId);
        const rooms = (await loadRoomsForUser(userId)).filter((room) =>
          prefs.favoriteRoomIds.includes(room.id),
        );
        if (!active) return;
        if (rooms.length === 0) {
          setFavoritesMissing(true);
          setPreviews([]);
          setTotalUnread(0);
          setState("ready");
          return;
        }
        const results = await Promise.all(
          rooms.map(async (room) => {
            const { messages, available } = await loadMessages(userId, {
              kind: "room",
              id: room.id,
            });
            if (!available) throw new Error("Raum derzeit nicht verfügbar");
            return { room, messages };
          }),
        );
        if (!active) return;
        const aggregated = aggregateUnread(
          prefs,
          results.map((entry) => ({
            room: entry.room,
            kind: "room" as const,
            id: entry.room.id,
            messages: entry.messages,
          })),
          userId,
        );
        const unreadCount = aggregated.targets.reduce((sum, target) => sum + target.unread, 0);
        setTotalUnread(unreadCount);
        setPreviews(
          aggregated.targets
            .map((target) => ({
              room: target.room,
              unread: target.unread,
              preview: previewOf(target.messages.at(-1)?.content),
              lastAt: target.messages.at(-1)?.created_at ?? null,
            }))
            .slice(0, SHOWN_ROOMS),
        );
        setFavoritesMissing(false);
        setState("ready");
      } catch {
        if (active) {
          setFavoritesMissing(false);
          setState("error");
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [userId]);

  return (
    <section
      className="rounded-3xl border border-border bg-card/60 p-4"
      aria-label="Nexus-Vorschau deiner Favoriten-Räume"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="inline-flex items-center gap-2 text-sm font-semibold">
          <MessagesSquare aria-hidden="true" className="size-4" />
          Nexus
        </h2>
        <div className="flex shrink-0 items-center gap-1.5">
          <RemoteOpenButton route="/chat" />
          <span className="text-xs tabular-nums text-muted-foreground">
            {state === "ready" && totalUnread > 0
              ? `${totalUnread} ungelesen`
              : state === "ready"
                ? "alles gelesen"
                : ""}
          </span>
        </div>
      </div>

      {state === "loading" && <LoadPlace count={2}>Lade Favoriten-Räume…</LoadPlace>}
      {state === "error" && (
        <p role="status" className="mt-3 text-sm text-muted-foreground">
          Nexus derzeit nicht erreichbar — bitte später erneut öffnen.
        </p>
      )}
      {state === "ready" && favoritesMissing && (
        <p className="mt-3 text-sm text-muted-foreground">
          Noch keine Favoriten-Räume. Markiere in Nexus Räume als Favoriten, dann erscheinen hier
          deine ungelesenen Nachrichten.
        </p>
      )}
      {state === "ready" && !favoritesMissing && previews.length === 0 && (
        <p className="mt-3 text-sm text-muted-foreground">
          Keine ungelesenen Nachrichten in deinen Favoriten-Räumen.
        </p>
      )}

      {state === "ready" && previews.length > 0 && (
        <ul className="mt-3 flex flex-col gap-2">
          {previews.map((entry) => (
            <li
              key={entry.room.id}
              className="flex items-center gap-3 rounded-2xl bg-background/40 p-2.5"
            >
              <PersonAvatar id={entry.room.id} name={entry.room.name} />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold">{entry.room.name}</span>
                  {entry.unread > 0 && (
                    <span className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold tabular-nums text-primary-foreground">
                      {entry.unread} neu
                    </span>
                  )}
                </div>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">{entry.preview}</p>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Link
        to="/chat"
        className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-border px-4 text-sm font-semibold transition hover:bg-accent active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        Nexus öffnen
      </Link>
      <p className="mt-1 text-[11px] text-muted-foreground">
        Ungelesen-Zählung bezieht sich auf die letzten bis zu 200 Nachrichten pro Raum (wie im
        Arbeitsbereich).
      </p>
    </section>
  );
}
