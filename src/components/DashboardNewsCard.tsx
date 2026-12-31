// Alo 1.263: News & Aktivität — echtes Postfach als Dashboard-News-Quelle.
// Es werden ausschließlich echte postfach_items gelesen (Alo-Update-Meldungen,
// Battle-/Freundschafts-Aktivität, verpasste Anrufe) und mit denselben
// Beschreibungen wie im Postfach angezeigt. Keine erfundenen Schlagzeilen.

import { LoadPlace } from "@/components/alo/LoadProblem";
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { RemoteOpenButton } from "@/components/alo/RemoteOpenButton";
import { Newspaper } from "lucide-react";
import { PersonAvatar } from "@/components/compete/PersonAvatar";
import { supabase } from "@/integrations/supabase/client";
import {
  describePostfachItem,
  isExpired,
  isUnread,
  parsePostfachItems,
  type PostfachItem,
} from "@/lib/friends/postfach";

const NEWS_LIMIT = 12;
const NEWS_SHOWN = 5;

type LoadState = "loading" | "ready" | "unavailable";

const KIND_BADGE: Record<PostfachItem["kind"], string> = {
  friend_request: "Freundschaft",
  friend_accepted: "Freundschaft",
  battle_invitation: "Battle",
  battle_accepted: "Battle",
  missed_call: "Anruf",
  feature_release: "News",
};

export function DashboardNewsCard({ userId }: { userId: string }) {
  const [state, setState] = useState<LoadState>("loading");
  const [items, setItems] = useState<PostfachItem[]>([]);

  useEffect(() => {
    let active = true;
    setState("loading");
    (async () => {
      try {
        const { data, error } = await supabase
          .from("postfach_items")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(NEWS_LIMIT);
        if (!active) return;
        if (error) {
          setState("unavailable");
          return;
        }
        const parsed = parsePostfachItems(data).filter(
          (item) => !isExpired(item) && !(item.readAt && item.resolvedAt),
        );
        setItems(parsed);
        setState("ready");
      } catch {
        if (active) setState("unavailable");
      }
    })();
    return () => {
      active = false;
    };
  }, [userId]);

  const shown = items.slice(0, NEWS_SHOWN);
  const unread = items.filter((item) => isUnread(item)).length;

  return (
    <section
      className="rounded-3xl border border-border bg-card/60 p-4"
      aria-label="News und Aktivität aus deinem Postfach"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="inline-flex items-center gap-2 text-sm font-semibold">
          <Newspaper aria-hidden="true" className="size-4" />
          News &amp; Aktivität
        </h2>
        <div className="flex shrink-0 items-center gap-1.5">
          <RemoteOpenButton route="/postfach" />
          {unread > 0 ? (
            <span className="inline-flex min-h-6 items-center rounded-full bg-primary px-2 py-1 text-xs font-semibold tabular-nums text-primary-foreground">
              {unread} neu
            </span>
          ) : (
            <span className="text-xs tabular-nums text-muted-foreground">alles gelesen</span>
          )}
        </div>
      </div>

      {state === "loading" && <LoadPlace count={2}>Lade Postfach…</LoadPlace>}
      {state === "unavailable" && (
        <p role="status" className="mt-3 text-sm text-muted-foreground">
          Postfach gerade nicht erreichbar — bitte später erneut öffnen.
        </p>
      )}
      {state === "ready" && shown.length === 0 && (
        <p className="mt-3 text-sm text-muted-foreground">
          Keine offenen Nachrichten. Neue Alo-Features (News) und Aktivitäten von Freunden
          erscheinen hier automatisch.
        </p>
      )}

      {state === "ready" && shown.length > 0 && (
        <ul className="mt-3 flex flex-col gap-2">
          {shown.map((item) => {
            const { title, body } = describePostfachItem(item);
            return (
              <li
                key={item.id}
                className="flex items-start gap-3 rounded-2xl bg-background/40 p-2.5"
              >
                <PersonAvatar
                  id={item.fromUserId ?? item.fromName}
                  name={item.fromName}
                  picture={item.fromAvatarUrl}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                    <span className="max-w-full flex-1 basis-32 break-words text-sm font-semibold">
                      {isUnread(item) && (
                        <span
                          role="img"
                          aria-label="ungelesen"
                          className="mr-1 inline-block size-2 rounded-full bg-primary align-middle"
                        />
                      )}
                      {title}
                    </span>
                    <span className="shrink-0 rounded-full border border-border/70 px-2 py-0.5 text-xs text-muted-foreground">
                      {KIND_BADGE[item.kind]}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">{body}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Link
        to="/postfach"
        className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-border px-4 text-sm font-semibold transition hover:bg-accent active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        Postfach öffnen
      </Link>
    </section>
  );
}
