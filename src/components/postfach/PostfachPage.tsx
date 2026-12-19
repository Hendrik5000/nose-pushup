import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { AloHomeLink } from "@/components/AloHomeLink";
import { FriendCodeCard } from "@/components/friends/FriendCodeCard";
import { useCalls } from "@/components/calls/CallProvider";
import { usePostfach } from "./PostfachProvider";
import {
  describePostfachItem,
  describeResolution,
  isActionable,
  isExpired,
  type PostfachItem,
} from "@/lib/friends/postfach";
import { openCloudDm } from "@/lib/nexus-cloud";

function formatWhen(iso: string): string {
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return "";
  return new Date(time).toLocaleString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function PostfachPage() {
  const postfach = usePostfach();
  const [callsOnly, setCallsOnly] = useState(false);
  const calls = useCalls();
  const navigate = useNavigate();
  const [busy, setBusy] = useState<string | null>(null);

  const open = useMemo(() => postfach.items.filter((item) => isActionable(item)), [postfach.items]);
  const rest = useMemo(
    () => postfach.items.filter((item) => !isActionable(item)),
    [postfach.items],
  );

  // Information items count as read once the Postfach was opened. Open invitations stay unread.
  const unreadInfoIds = rest
    .filter(
      (item) => !item.readAt && item.kind !== "friend_request" && item.kind !== "battle_invitation",
    )
    .map((item) => item.id);
  const unreadKey = unreadInfoIds.join(",");
  useEffect(() => {
    if (!unreadKey) return;
    const timer = window.setTimeout(() => void postfach.markRead(unreadKey.split(",")), 1500);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unreadKey]);

  const run = async (item: PostfachItem, action: () => Promise<string>) => {
    if (busy) return;
    setBusy(item.id);
    try {
      const message = await action();
      if (message) toast(message);
    } finally {
      setBusy(null);
    }
  };

  const chat = async (item: PostfachItem) => {
    if (!item.fromUserId) return;
    try {
      const id = await openCloudDm(item.fromUserId);
      await navigate({ to: "/chat", search: { dm: id } });
    } catch {
      toast("Die Direktnachricht konnte nicht geöffnet werden.");
    }
  };

  const header = (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold">Postfach</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Einladungen, Anrufe und Neuigkeiten zu Alo-Funktionen.
        </p>
      </div>
      <nav aria-label="Postfach-Navigation" className="flex flex-wrap items-center gap-2">
        <AloHomeLink />
        <Link
          to="/profile"
          className="inline-flex min-h-11 shrink-0 items-center rounded-full border border-border px-3 py-2 text-xs uppercase tracking-[0.2em] text-muted-foreground hover:text-foreground"
        >
          Freunde
        </Link>
      </nav>
    </header>
  );

  if (postfach.isGuest) {
    return (
      <main className="alo-postfach-page mx-auto w-full max-w-2xl px-4 pb-28 pt-6">
        {header}
        <PostfachGuestOverview />
      </main>
    );
  }

  return (
    <main className="alo-postfach-page mx-auto w-full max-w-2xl px-4 pb-28 pt-6">
      {header}

      {!postfach.available && !postfach.loading && (
        <p
          role="status"
          className="mt-6 rounded-2xl border border-border bg-card/40 p-4 text-sm text-muted-foreground"
        >
          Das Postfach ist für dieses Konto noch nicht verfügbar. Es braucht ein registriertes Konto
          und die Server-Einrichtung der Freunde-Funktion.
        </p>
      )}

      <section aria-labelledby="postfach-open" className="mt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="postfach-open"
            className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground"
          >
            Offen {open.length > 0 && `(${open.length})`}
          </h2>
          {open.some((item) => !item.readAt) && (
            <button
              type="button"
              onClick={() =>
                void postfach
                  .markRead(open.filter((item) => !item.readAt).map((item) => item.id))
                  .then(() => toast.success("Alle offenen Einträge als gelesen markiert."))
              }
              className="text-xs font-semibold text-primary hover:underline"
            >
              Alle als gelesen markieren
            </button>
          )}
        </div>
        <Link
          to="/settings/$category"
          params={{ category: "notifications" }}
          className="mt-2 inline-block text-xs text-muted-foreground underline hover:text-foreground"
        >
          Benachrichtigungseinstellungen öffnen
        </Link>
        <div className="mt-3 space-y-2">
          {postfach.loading && <p className="text-xs text-muted-foreground">Lade…</p>}
          {!postfach.loading && open.length === 0 && (
            <p className="rounded-2xl border border-border bg-card/40 p-4 text-center text-xs text-muted-foreground">
              Keine offenen Einladungen.
            </p>
          )}
          {open.map((item) => (
            <ItemCard key={item.id} item={item}>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() =>
                    void run(item, () =>
                      item.kind === "friend_request"
                        ? postfach.respondFriend(item, true)
                        : postfach.respondBattle(item, true),
                    )
                  }
                  className="min-h-11 rounded-xl bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-50"
                >
                  Annehmen
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() =>
                    void run(item, () =>
                      item.kind === "friend_request"
                        ? postfach.respondFriend(item, false)
                        : postfach.respondBattle(item, false),
                    )
                  }
                  className="min-h-11 rounded-xl border border-border px-3 text-xs font-semibold disabled:opacity-50"
                >
                  Ablehnen
                </button>
              </div>
            </ItemCard>
          ))}
        </div>
      </section>

      <section aria-labelledby="postfach-history" className="mt-8">
        <div className="flex items-center justify-between gap-2">
          <h2
            id="postfach-history"
            className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground"
          >
            Verlauf
          </h2>
          {rest.length > 0 && (
            <button
              type="button"
              onClick={() => void postfach.remove(rest.map((item) => item.id))}
              className="inline-flex min-h-11 items-center rounded-full border border-border px-3 py-2 text-[10px] uppercase tracking-[0.2em] text-muted-foreground hover:text-destructive"
            >
              Verlauf leeren
            </button>
          )}
        </div>
        {rest.some((item) => item.kind === "missed_call") && (
          <button
            type="button"
            className="social-chip"
            aria-pressed={callsOnly}
            onClick={() => setCallsOnly(!callsOnly)}
          >
            Nur verpasste Anrufe
          </button>
        )}{" "}
        <div className="mt-3 space-y-2">
          {!postfach.loading && rest.length === 0 && (
            <p className="rounded-2xl border border-border bg-card/40 p-4 text-center text-xs text-muted-foreground">
              Noch nichts im Verlauf.
            </p>
          )}
          {rest
            .filter(
              (item) =>
                !callsOnly ||
                !rest.some((entry) => entry.kind === "missed_call") ||
                item.kind === "missed_call",
            )
            .map((item) => (
              <ItemCard key={item.id} item={item}>
                <div className="mt-2 flex flex-wrap gap-2">
                  {item.kind === "battle_accepted" && !item.resolvedAt && item.battleId && (
                    <SmallButton
                      disabled={busy !== null}
                      onClick={() => void run(item, () => postfach.openBattle(item))}
                    >
                      Warteraum öffnen
                    </SmallButton>
                  )}
                  {item.kind === "missed_call" && item.fromUserId && calls.supported && (
                    <SmallButton
                      disabled={calls.inCall}
                      onClick={() =>
                        void calls.startCall(
                          {
                            id: item.fromUserId!,
                            name: item.fromName,
                            avatarUrl: item.fromAvatarUrl,
                          },
                          item.callKind ?? "audio",
                        )
                      }
                    >
                      Zurückrufen
                    </SmallButton>
                  )}
                  {(item.kind === "friend_accepted" || item.kind === "missed_call") &&
                    item.fromUserId && (
                      <SmallButton onClick={() => void chat(item)}>Nachricht schreiben</SmallButton>
                    )}
                  <SmallButton danger onClick={() => void postfach.remove([item.id])}>
                    Löschen
                  </SmallButton>
                </div>
              </ItemCard>
            ))}
        </div>
      </section>

      <section aria-labelledby="postfach-add" className="mt-8">
        <h2
          id="postfach-add"
          className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground"
        >
          Freunde hinzufügen
        </h2>
        <div className="mt-3">
          <FriendCodeCard />
        </div>
      </section>
    </main>
  );
}

function PostfachGuestOverview() {
  const guestSections = [
    { id: "postfach-open", label: "Offen", description: "Freundschafts- und Battle-Einladungen" },
    {
      id: "postfach-history",
      label: "Verlauf",
      description: "Verpasste Anrufe und frühere Einladungen",
    },
    {
      id: "postfach-add",
      label: "Freunde",
      description: "Freundescodes teilen und Einladungen senden",
    },
  ];
  return (
    <div data-postfach-guest className="mx-auto mt-6 w-full max-w-xl">
      <div className="rounded-2xl border border-border bg-card px-4 py-4 sm:px-5">
        <h2 className="text-base font-semibold">Postfach für dein Alo-Konto</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          Im Gastmodus kannst du das Postfach ansehen. Zum Empfangen und Senden von Einladungen
          brauchst du ein registriertes Konto.
        </p>
        <Link
          to="/settings/$category"
          params={{ category: "profile" }}
          className="mt-3 inline-flex min-h-11 items-center rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          Zum Konto
        </Link>
      </div>
      <ul className="mt-5 divide-y divide-border" aria-label="Funktionen mit Konto">
        {guestSections.map(({ id, label, description }) => (
          <li id={id} key={id} className="scroll-mt-5 px-2 py-3">
            <h2 className="text-sm font-semibold">{label}</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ItemCard({ item, children }: { item: PostfachItem; children?: React.ReactNode }) {
  const { title, body } = describePostfachItem(item);
  const resolution = describeResolution(item);
  const expired = item.kind === "battle_invitation" && isExpired(item) && !item.resolvedAt;
  const unread = !item.readAt && !item.resolvedAt;
  return (
    <article
      data-unread={unread}
      data-kind={item.kind}
      className="rounded-2xl border border-border bg-card/40 p-3.5"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-secondary text-sm font-semibold">
          {item.fromAvatarUrl ? (
            <img
              loading="lazy"
              decoding="async"
              src={item.fromAvatarUrl}
              alt=""
              className="h-full w-full object-cover"
            />
          ) : (
            item.fromName.slice(0, 1).toUpperCase()
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-start gap-2">
            <h3 className="min-w-0 flex-1 break-words [overflow-wrap:anywhere] text-sm font-semibold">
              {title}
            </h3>
            {unread && (
              <span
                className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary"
                role="img"
                aria-label="Neu"
              />
            )}
          </div>
          <p className="mt-0.5 text-sm text-muted-foreground [overflow-wrap:anywhere]">{body}</p>
          <p className="mt-1 text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            {formatWhen(item.createdAt)}
            {(resolution || expired) && ` · ${expired ? "Abgelaufen" : resolution}`}
          </p>
        </div>
      </div>
      {children}
    </article>
  );
}

function SmallButton({
  children,
  onClick,
  disabled,
  danger,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`min-h-11 rounded-full border px-3 py-2 text-[10px] uppercase tracking-[0.2em] disabled:opacity-50 ${
        danger
          ? "border-border text-muted-foreground hover:text-destructive"
          : "border-primary/40 text-primary hover:bg-primary/10"
      }`}
    >
      {children}
    </button>
  );
}
