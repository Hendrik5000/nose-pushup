import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Check, Clipboard, LoaderCircle, Swords, UserRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  createDartsDuelRoom,
  joinDartsDuelRoom,
  leaveDartsDuelRoom,
  readDartsDuelRoom,
  submitDartsDuelVisit,
} from "@/lib/darts-duel.functions";
import { normalizeDartsDuelCode, toDartsDuelMatch, type DartsDuelRoom } from "@/lib/darts-duel";
import { averageDartsVisit, DARTS_START_SCORE } from "@/lib/darts-match";
import { formatDecimal } from "@/lib/format-number";
import { DartsDistanceStage } from "@/components/DartsDistanceStage";
import type { BoardMarker } from "@/components/DartsBoard";
import type { DartsXpClaimResult } from "@/lib/darts-xp.functions";

type RecordedDart = BoardMarker & { score: number };
type XpFeedback = DartsXpClaimResult["status"] | "checking" | "failed" | null;

type Props = {
  userId: string;
  xpFeedback: XpFeedback;
  onFinish: (won: boolean) => void;
  onExit: () => void;
};

export function DartsOnlineDuel({ userId, xpFeedback, onFinish, onExit }: Props) {
  const createRoom = useServerFn(createDartsDuelRoom);
  const joinRoom = useServerFn(joinDartsDuelRoom);
  const readRoom = useServerFn(readDartsDuelRoom);
  const submitVisit = useServerFn(submitDartsDuelVisit);
  const leaveRoom = useServerFn(leaveDartsDuelRoom);

  const [room, setRoom] = useState<DartsDuelRoom | null>(null);
  const [shareCode, setShareCode] = useState<string | null>(null);
  const [joinCode, setJoinCode] = useState("");
  const [pendingDarts, setPendingDarts] = useState<RecordedDart[]>([]);
  const [busy, setBusy] = useState(false);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const roomVersion = useRef<number | null>(null);
  const reportedFinish = useRef<string | null>(null);

  const refreshRoom = useCallback(
    async (roomId: string) => {
      const next = await readRoom({ data: { roomId } });
      setRoom((current) => (current?.id === roomId ? next : current));
      return next;
    },
    [readRoom],
  );

  useEffect(() => {
    if (!room) {
      roomVersion.current = null;
      return;
    }
    if (room.lastVisit?.userId === userId && roomVersion.current !== room.version) {
      setPendingDarts([]);
    }
    roomVersion.current = room.version;
  }, [room, userId]);

  useEffect(() => {
    if (!room?.id) {
      setRealtimeConnected(false);
      return;
    }
    let active = true;
    const roomId = room.id;
    const channel = supabase
      .channel(`darts-duel:${roomId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "darts_duel_rooms",
          filter: `id=eq.${roomId}`,
        },
        () => {
          void refreshRoom(roomId).catch(() => undefined);
        },
      )
      .subscribe((status) => {
        if (active) setRealtimeConnected(status === "SUBSCRIBED");
      });
    void refreshRoom(roomId).catch(() => undefined);
    return () => {
      active = false;
      setRealtimeConnected(false);
      void supabase.removeChannel(channel);
    };
  }, [refreshRoom, room?.id]);

  useEffect(() => {
    if (!room?.id || realtimeConnected) return;
    const roomId = room.id;
    const timer = window.setInterval(() => {
      void refreshRoom(roomId).catch(() => undefined);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [realtimeConnected, refreshRoom, room?.id]);

  useEffect(() => {
    if (room?.status !== "finished" || reportedFinish.current === room.id) return;
    reportedFinish.current = room.id;
    onFinish(room.winnerId === userId);
  }, [onFinish, room, userId]);

  const openRoom = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await createRoom();
      setShareCode(result.code);
      setRoom(result.room);
      setPendingDarts([]);
      setCopied(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Die Lobby konnte nicht geöffnet werden.");
    } finally {
      setBusy(false);
    }
  };

  const enterRoom = async () => {
    const code = normalizeDartsDuelCode(joinCode);
    if (!code) {
      setError("Gib den achtstelligen Code aus Buchstaben A–F und Ziffern ein.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const joined = await joinRoom({ data: { code } });
      setRoom(joined);
      setShareCode(null);
      setPendingDarts([]);
      setCopied(false);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Der Lobby-Code konnte nicht eingelöst werden.",
      );
    } finally {
      setBusy(false);
    }
  };

  const copyCode = async () => {
    if (!shareCode || !navigator.clipboard?.writeText) {
      setError("Der Code konnte nicht kopiert werden. Teile ihn direkt: " + (shareCode ?? ""));
      return;
    }
    try {
      await navigator.clipboard.writeText(shareCode);
      setCopied(true);
      setError("");
    } catch {
      setError("Kopieren nicht möglich. Teile den Code direkt: " + shareCode);
    }
  };

  const exitRoom = async () => {
    if (room && (room.status === "waiting" || room.status === "active")) {
      setBusy(true);
      try {
        await leaveRoom({ data: { roomId: room.id } });
      } catch {
        // Returning to the training mode remains available if the lobby is offline.
      } finally {
        setBusy(false);
      }
    }
    setRoom(null);
    setShareCode(null);
    setPendingDarts([]);
    setError("");
    onExit();
  };

  const match = room ? toDartsDuelMatch(room, userId) : null;
  const myTurn = room?.status === "active" && room.turnUserId === userId;
  const opponentLabel = room?.hostId === userId ? "Gegner" : "Gegner";

  const recordDart = async (dart: RecordedDart) => {
    if (!room || !myTurn || busy) return;
    const nextDarts = [...pendingDarts, dart];
    if (nextDarts.length < 3) {
      setPendingDarts(nextDarts);
      return;
    }

    setPendingDarts(nextDarts);
    setBusy(true);
    setError("");
    const submittedVersion = room.version;
    try {
      const nextRoom = await submitVisit({
        data: {
          roomId: room.id,
          expectedVersion: submittedVersion,
          darts: nextDarts.map(({ score }) => score) as [number, number, number],
        },
      });
      setRoom(nextRoom);
      setPendingDarts([]);
    } catch (cause) {
      try {
        const current = await readRoom({ data: { roomId: room.id } });
        setRoom(current);
        if (current.version !== submittedVersion || current.turnUserId !== userId) {
          setPendingDarts([]);
        }
      } catch {
        // Keep the local throws visible so a transient connection issue does not erase them.
      }
      setError(
        cause instanceof Error ? cause.message : "Der Wurf konnte nicht synchronisiert werden.",
      );
    } finally {
      setBusy(false);
    }
  };

  const undoLastDart = () => setPendingDarts((current) => current.slice(0, -1));

  return (
    <main className="alo-darts-game w-full min-w-0 px-3 pb-10 pt-4 text-foreground sm:px-6 sm:pt-8">
      <nav className="mb-5">
        <button
          type="button"
          onClick={() => void exitRoom()}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-medium text-muted-foreground transition hover:bg-card hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Zurück zum KI-Training
        </button>
      </nav>

      <section className="overflow-hidden rounded-3xl border border-border bg-card/70 shadow-sm">
        <header className="border-b border-border p-4 sm:p-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">
            Alo · Online-Duell
          </p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Dart-1v1</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Zwei Admins spielen live 301. Der Spielstand und jeder Zug werden serverseitig geprüft.
          </p>
        </header>

        {!room ? (
          <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-6">
            <section className="rounded-2xl border border-border bg-background/50 p-4">
              <h2 className="flex items-center gap-2 text-base font-semibold">
                <Swords className="h-5 w-5 text-primary" aria-hidden="true" /> Lobby eröffnen
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Erzeuge einen Einmal-Code und teile ihn mit einem zweiten Admin.
              </p>
              <button
                type="button"
                onClick={() => void openRoom()}
                disabled={busy}
                className="mt-4 min-h-12 w-full rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground disabled:opacity-60"
              >
                {busy ? "Lobby wird geöffnet …" : "Neue Lobby öffnen"}
              </button>
            </section>
            <section className="rounded-2xl border border-border bg-background/50 p-4">
              <h2 className="flex items-center gap-2 text-base font-semibold">
                <UserRound className="h-5 w-5 text-primary" aria-hidden="true" /> Mit Code beitreten
              </h2>
              <label htmlFor="darts-duel-code" className="mt-2 block text-sm text-muted-foreground">
                Achtstelliger Lobby-Code
              </label>
              <input
                id="darts-duel-code"
                type="text"
                inputMode="text"
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                maxLength={8}
                value={joinCode}
                onChange={(event) => setJoinCode(event.target.value.toUpperCase())}
                onKeyDown={(event) => {
                  if (event.key === "Enter") void enterRoom();
                }}
                aria-describedby="darts-duel-code-help"
                className="mt-3 min-h-12 w-full rounded-xl border border-border bg-background px-4 text-center font-mono text-xl font-bold uppercase tracking-[0.2em] outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                placeholder="12AB34CD"
              />
              <p id="darts-duel-code-help" className="mt-2 text-xs text-muted-foreground">
                Der Code wird nach dem Beitritt sofort ungültig.
              </p>
              <button
                type="button"
                onClick={() => void enterRoom()}
                disabled={busy}
                className="mt-3 min-h-12 w-full rounded-xl border border-border bg-card px-4 text-sm font-semibold disabled:opacity-60"
              >
                Beitreten
              </button>
            </section>
          </div>
        ) : room.status === "waiting" ? (
          <section className="p-5 text-center sm:p-8">
            <p role="status" className="text-sm font-semibold text-primary">
              Warte auf den zweiten Spieler
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              Teile diesen Code mit einem anderen Admin. Er kann nur einmal eingelöst werden.
            </p>
            <div className="mt-5 inline-flex max-w-full items-center rounded-2xl border border-primary/30 bg-primary/5 px-5 py-4 font-mono text-3xl font-bold tracking-[0.18em] sm:text-4xl">
              {shareCode ?? "Code nur beim Öffnen sichtbar"}
            </div>
            {shareCode && (
              <button
                type="button"
                onClick={() => void copyCode()}
                className="mx-auto mt-3 flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold"
              >
                {copied ? (
                  <Check className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Clipboard className="h-4 w-4" aria-hidden="true" />
                )}
                {copied ? "Code kopiert" : "Code kopieren"}
              </button>
            )}
            <p className="mt-4 text-xs text-muted-foreground">
              Die Lobby läuft nach 15 Minuten ab. Verbindung:{" "}
              {realtimeConnected ? "live" : "wird hergestellt …"}
            </p>
          </section>
        ) : room.status === "active" && match ? (
          <div className="p-4 sm:p-6">
            <div className="grid grid-cols-2 gap-2 sm:gap-3">
              <ScoreCard
                label="Du"
                remaining={match.playerRemaining}
                visits={match.playerVisits}
                active={myTurn}
              />
              <ScoreCard
                label={opponentLabel}
                remaining={match.aiRemaining}
                visits={match.aiVisits}
                active={room.turnUserId !== userId}
              />
            </div>
            <div
              role="status"
              aria-live="polite"
              aria-atomic="true"
              className="mt-4 rounded-2xl border border-border bg-background/50 p-4 text-sm"
            >
              {myTurn ? (
                <p>
                  Du bist dran. Wurf {pendingDarts.length + 1} von 3: stelle seitliche Ausrichtung,
                  Höhe und Wurfkraft für diesen Dart ein.
                </p>
              ) : (
                <p>Der Gegner wirft gerade. Der Spielstand wird live synchronisiert.</p>
              )}
              {room.lastVisit && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Letzte Aufnahme: {room.lastVisit.userId === userId ? "Du" : "Gegner"} warf{" "}
                  {room.lastVisit.darts.join(" + ")} = {room.lastVisit.points}
                  {room.lastVisit.bust
                    ? " · Bust, der Punktestand bleibt gleich"
                    : ` · noch ${room.lastVisit.after}`}
                </p>
              )}
              <p className="mt-2 text-xs text-muted-foreground">
                Verbindung: {realtimeConnected ? "live" : "Synchronisierung läuft …"}
              </p>
            </div>

            {myTurn && (
              <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(15rem,0.7fr)] lg:items-start">
                <div>
                  {busy ? (
                    <div className="grid min-h-40 place-items-center rounded-2xl border border-border bg-background/40 text-sm text-muted-foreground">
                      <span className="inline-flex items-center gap-2">
                        <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                        Zug wird synchronisiert …
                      </span>
                    </div>
                  ) : (
                    <DartsDistanceStage throws={pendingDarts} onThrow={recordDart} />
                  )}
                  <p className="mx-auto mt-2 max-w-[420px] text-center text-xs text-muted-foreground">
                    Jeder Dart wird einzeln aus 3 m geworfen. Stelle Ausrichtung, Höhe und Kraft vor
                    jedem Wurf passend ein.
                  </p>
                </div>
                <div>
                  <p className="text-sm font-semibold">
                    Deine Aufnahme · {pendingDarts.length}/3 Würfe
                  </p>
                  <ol
                    aria-label="Treffer dieser Aufnahme"
                    aria-live="polite"
                    className="mt-2 grid grid-cols-3 gap-2"
                  >
                    {Array.from({ length: 3 }, (_, index) => (
                      <li
                        key={index}
                        className="min-h-12 rounded-xl border border-border bg-background/60 px-2 py-2 text-center text-xs font-semibold tabular-nums"
                      >
                        {pendingDarts[index]?.label ?? `Wurf ${index + 1}`}
                      </li>
                    ))}
                  </ol>
                  <button
                    type="button"
                    disabled={!pendingDarts.length || busy}
                    onClick={undoLastDart}
                    className="mt-2 min-h-10 rounded-xl border border-border px-3 text-sm font-medium transition hover:border-primary/50 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    Letzten Wurf zurücknehmen
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : room.status === "finished" && match ? (
          <section className="p-5 sm:p-8">
            <p role="status" className="text-center text-xl font-bold">
              {room.winnerId === userId ? "Du hast gewonnen!" : "Der Gegner gewinnt."}
            </p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <ScoreCard
                label="Du"
                remaining={match.playerRemaining}
                visits={match.playerVisits}
                active={false}
              />
              <ScoreCard
                label={opponentLabel}
                remaining={match.aiRemaining}
                visits={match.aiVisits}
                active={false}
              />
            </div>
            {room.winnerId === userId && (
              <p className="mt-4 text-center text-sm text-muted-foreground">
                {xpFeedback === "checking"
                  ? "Dein +20-XP-Bonus wird geprüft …"
                  : xpFeedback === "awarded"
                    ? "20 XP wurden gutgeschrieben."
                    : xpFeedback === "cooldown"
                      ? "Für einen Dart-Sieg wurden in den letzten 24 Stunden bereits XP gutgeschrieben."
                      : xpFeedback === "unavailable"
                        ? "Der XP-Bonus ist vorbereitet; die Funktion ist noch nicht aktiviert."
                        : xpFeedback === "failed"
                          ? "Der XP-Bonus konnte nicht gutgeschrieben werden."
                          : "Der Sieg wurde serverseitig bestätigt."}
              </p>
            )}
          </section>
        ) : (
          <section className="p-5 text-center sm:p-8">
            <p role="status" className="text-sm font-semibold">
              {room.status === "expired"
                ? "Diese Lobby ist abgelaufen."
                : "Das Duell wurde beendet."}
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              Öffne eine neue Lobby oder kehre zum KI-Training zurück.
            </p>
          </section>
        )}

        {error && (
          <p
            role="alert"
            className="mx-4 mb-4 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive sm:mx-6"
          >
            {error}
          </p>
        )}
        {room &&
          room.status !== "finished" &&
          room.status !== "cancelled" &&
          room.status !== "expired" && (
            <button
              type="button"
              onClick={() => void exitRoom()}
              disabled={busy}
              className="mx-4 mb-5 min-h-11 rounded-xl border border-border px-4 text-sm font-semibold disabled:opacity-60 sm:mx-6"
            >
              Duell verlassen
            </button>
          )}
      </section>
      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
        Das Online-Duell ist nur für Admin-Konten sichtbar. Jeder Zug wird vom Server auf
        Zugreihenfolge, legale Dartwerte, Bust und das exakte Finish geprüft.
      </p>
    </main>
  );
}

function ScoreCard({
  label,
  remaining,
  visits,
  active,
}: {
  label: string;
  remaining: number;
  visits: readonly number[];
  active: boolean;
}) {
  return (
    <section
      aria-label={`${label}: ${remaining} Punkte verbleibend`}
      className={`min-w-0 rounded-2xl border p-3 transition sm:p-4 ${
        active ? "border-primary/50 bg-primary/5 shadow-sm" : "border-border bg-background/40"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-1">
        <span className="inline-flex items-center gap-2 text-sm font-semibold">
          <UserRound className="h-4 w-4 text-primary" aria-hidden="true" /> {label}
        </span>
        {active && (
          <span className="rounded-full bg-primary/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-primary">
            Am Zug
          </span>
        )}
      </div>
      <p className="mt-2 text-4xl font-bold tabular-nums tracking-tight sm:text-6xl">{remaining}</p>
      <progress
        className="mt-2 block h-1.5 w-full accent-foreground"
        max={DARTS_START_SCORE}
        value={DARTS_START_SCORE - remaining}
        aria-label={`${label}: erzielte Punkte bis zum Ziel`}
      />
      <p className="mt-2 text-xs text-muted-foreground">
        {visits.length} Aufnahmen · Ø {formatDecimal(averageDartsVisit(visits))} Punkte
      </p>
    </section>
  );
}
