import { EmojiIcon } from "@/components/alo/EmojiIcon";
import { createFileRoute, Link, useNavigate, useParams } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { SportPageIntro, SportSectionLabel } from "@/components/SportPageIntro";
import { AloHomeLink } from "@/components/AloHomeLink";
import { Bot, RotateCcw, Swords, Trophy } from "lucide-react";
import { createBattle, finishBattle, startBattle } from "@/lib/battle.functions";
import { battleCountdown, clockOffset } from "@/lib/battle-clock";
import { readServerTime } from "@/lib/battle-clock.functions";
import { celebrate } from "@/lib/alo-alive";
import { feedbackRep, feedbackWin, feedbackLose, feedbackSuccess } from "@/lib/feedback";

export const Route = createFileRoute("/_authenticated/battle/$id")({
  head: () => ({
    meta: [{ title: "Wettkampf — Alo" }],
  }),
  component: BattleArena,
});

type Battle = {
  id: string;
  code: string;
  host_id: string;
  guest_id: string | null;
  status: "waiting" | "active" | "finished" | "cancelled";
  duration_s: number;
  started_at: string | null;
  ends_at: string | null;
  host_count: number;
  guest_count: number;
  winner_id: string | null;
  is_bot: boolean;
  mode?: string;
  target_reps?: number;
};

function BattleArena() {
  const { id } = useParams({ from: "/_authenticated/battle/$id" });
  const navigate = useNavigate();
  const start = useServerFn(startBattle);
  const finish = useServerFn(finishBattle);
  const create = useServerFn(createBattle);
  const serverTime = useServerFn(readServerTime);

  const [userId, setUserId] = useState<string | null>(null);
  const [battle, setBattle] = useState<Battle | null>(null);
  const [myCount, setMyCount] = useState(0);
  const [oppCount, setOppCount] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [error, setError] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);

  const oppCountRef = useRef(0);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const finishedRef = useRef(false);

  const iAmHost = battle && userId === battle.host_id;
  const iAmGuest = battle && userId === battle.guest_id;

  // Load user + battle
  useEffect(() => {
    (async () => {
      const { data: auth } = await supabase.auth.getSession();
      if (auth.session) setUserId(auth.session.user.id);
      const { data: b } = await supabase.from("battles").select("*").eq("id", id).maybeSingle();
      if (b) {
        const row = b as Battle;
        setBattle(row);
        setMyCount(0);
        setOppCount(0);
        finishedRef.current = false;
        oppCountRef.current = 0;
      }
    })();
  }, [id]);

  // Realtime: battle row + rep broadcast
  useEffect(() => {
    if (!userId || !battle) return;
    const ch = supabase
      .channel(`battle:${id}`, { config: { broadcast: { self: false } } })
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "battles", filter: `id=eq.${id}` },
        (payload) => {
          const next = payload.new as Battle;
          setBattle(next);
        },
      )
      .on("broadcast", { event: "rep" }, (payload) => {
        const p = payload.payload as { user_id: string; count: number };
        if (p.user_id !== userId) {
          oppCountRef.current = Math.max(oppCountRef.current, p.count);
          setOppCount(oppCountRef.current);
        }
      })
      .subscribe();
    channelRef.current = ch;
    return () => {
      supabase.removeChannel(ch);
      channelRef.current = null;
    };
  }, [id, userId, battle?.id]);

  // The device's own clock may be wrong; until the answer is there it has to do.
  const ahead = useRef(0);
  useEffect(() => {
    let current = true;
    const asked = Date.now();
    serverTime()
      .then((time) => {
        if (current) ahead.current = clockOffset(asked, time, Date.now());
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [serverTime]);

  // Timer
  useEffect(() => {
    if (battle?.status !== "active") return;
    const tick = () => setNow(Date.now() + ahead.current);
    tick();
    const t = setInterval(tick, 200);
    return () => clearInterval(t);
  }, [battle?.status]);

  // Both devices count from the start the server has set, not from when the news arrived.
  const countdown =
    battle?.status === "active" && battle.started_at
      ? battleCountdown(now - Date.parse(battle.started_at))
      : null;

  // Mirror the database clock schedule. Broadcasts never settle a match.
  const botCount =
    battle?.is_bot && battle.started_at
      ? Math.max(0, Math.floor((now - Date.parse(battle.started_at) - 3200) / 1650))
      : 0;
  useEffect(() => {
    if (battle?.is_bot && battle.status === "active") setOppCount(botCount);
  }, [battle?.is_bot, battle?.status, botCount]);

  const remaining = battle?.ends_at
    ? Math.max(0, +new Date(battle.ends_at) - now)
    : battle?.duration_s
      ? battle.duration_s * 1000
      : 0;

  useEffect(() => {
    if (!battle || battle.status !== "active" || finishedRef.current) return;
    const botDone =
      battle.mode === "first_to" && !!battle.target_reps && botCount >= battle.target_reps;
    if (remaining > 0 && !botDone) return;
    finishedRef.current = true;
    setFinishing(true);
    finish({ data: { id: battle.id } })
      .then(async () => {
        const { data } = await supabase.from("battles").select("*").eq("id", battle.id).single();
        if (data) setBattle(data as Battle);
      })
      .catch(() => {
        setTimeout(() => {
          finishedRef.current = false;
        }, 1500);
      })
      .finally(() => setFinishing(false));
  }, [remaining, battle, botCount, finish, now]);

  const tap = useCallback(() => {
    if (!battle || battle.status !== "active" || countdown !== null) return;
    if (!userId || !(iAmHost || iAmGuest)) return;
    void supabase
      .rpc("battle_action", { p_id: battle.id, p_action: "tap" })
      .then(({ data, error }) => {
        if (error || !data) return;
        const counts = data as { host_count: number; guest_count: number };
        const next = iAmHost ? counts.host_count : counts.guest_count;
        setMyCount((previous) => Math.max(previous, next));
        feedbackRep(next);
        channelRef.current?.send({
          type: "broadcast",
          event: "rep",
          payload: { user_id: userId, count: next },
        });
      });
  }, [battle, countdown, userId, iAmHost, iAmGuest]);

  // Ergebnis-Sound genau einmal pro Battle. Eine Revanche läuft in derselben Ansicht weiter.
  const resultPlayed = useRef<string | null>(null);
  useEffect(() => {
    if (!battle || battle.status !== "finished" || resultPlayed.current === battle.id) return;
    resultPlayed.current = battle.id;
    if (battle.winner_id && battle.winner_id === userId) {
      feedbackWin();
      celebrate();
    } else if (battle.winner_id) feedbackLose();
    else feedbackSuccess();
  }, [battle, userId]);

  const doStart = async () => {
    setError(null);
    try {
      await start({ data: { id } });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Fehler");
    }
  };

  const [rematching, setRematching] = useState(false);
  const doRematch = async () => {
    if (!battle || rematching) return;
    setRematching(true);
    setError(null);
    try {
      const res = await create({
        data: {
          duration_s: battle.duration_s,
          is_bot: battle.is_bot,
          mode: battle.mode ?? "timed",
          target_reps: battle.target_reps ?? 0,
          rematch_of: battle.id,
        },
      });
      await navigate({ to: "/battle/$id", params: { id: res.id } });
    } catch {
      setError("Die Revanche konnte nicht gestartet werden. Prüfe deine Verbindung.");
    } finally {
      setRematching(false);
    }
  };

  if (!battle) {
    return (
      <main className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 text-sm text-muted-foreground">
        <AloHomeLink />
        <span>Lade Battle…</span>
      </main>
    );
  }

  const seconds = Math.ceil(remaining / 1000);
  const opponentReady = battle.is_bot || !!battle.guest_id;
  const meIsHostOrGuest = iAmHost || iAmGuest;

  // WAITING screen
  if (battle.status === "waiting") {
    const shareUrl = typeof window !== "undefined" ? `${window.location.origin}/battle` : "";
    return (
      <main
        data-studio-detail="waiting"
        className="mx-auto flex min-h-[100dvh] w-full max-w-md flex-col px-5 pt-6 pb-10 alo-battle-detail-page"
      >
        <header className="classic-only flex items-center justify-between">
          <Link to="/battle" className="text-sm text-muted-foreground">
            ← Lobby
          </Link>
          <span className="text-sm font-medium">Warteraum</span>
          <AloHomeLink className="px-2 text-[10px]" />
        </header>
        <div className="sport-only mt-7">
          <SportPageIntro
            eyebrow="Wettkampf · Warteraum"
            title="Bereit zum Start"
            description="Teile den Code mit deinem Gegner und starte das Duell, sobald alle bereit sind."
          >
            <AloHomeLink />
            <div className="flex items-center gap-2 text-sm font-semibold text-primary">
              <Swords className="h-4 w-4" /> {battle.is_bot ? <Bot className="h-4 w-4" /> : null}{" "}
              {battle.is_bot ? "Bot-Match" : "Live-Battle"}
            </div>
          </SportPageIntro>
        </div>
        <section className="mt-8 rounded-3xl border border-primary/40 bg-gradient-to-br from-primary/15 to-card/60 p-6 text-center backdrop-blur">
          <p className="mb-3 text-sm" role="status">
            {battle.is_bot ? "Alo-Bot" : opponentReady ? "Spieler beigetreten" : "Gegner gesucht"} ·{" "}
            {battle.mode === "first_to"
              ? "Ziel " + battle.target_reps + " Wiederholungen"
              : (battle.mode === "sprint"
                  ? "Sprint"
                  : battle.mode === "endurance"
                    ? "Ausdauer"
                    : "Zeitduell") +
                " · " +
                battle.duration_s +
                " s"}{" "}
            · {opponentReady ? "Start möglich" : "Warten"}
          </p>
          <div className="text-xs text-primary">Battle Code</div>
          <div className="mt-3 flex justify-center">
            <span className="inline-block pl-[0.35em] font-mono text-6xl font-bold tracking-[0.35em] tabular-nums">
              {battle.code}
            </span>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            {battle.is_bot ? (
              "Bot bereit. Du kannst jederzeit starten."
            ) : opponentReady ? (
              <>
                <span className="classic-only">Gegner ist da!</span>
                <span className="sport-only inline-flex items-center gap-2">
                  Gegner ist da <Trophy className="h-4 w-4" />
                </span>
              </>
            ) : (
              "Teile den Code mit einem Freund oder öffne die Lobby auf einem zweiten Gerät."
            )}
          </p>
          <div className="mt-2 text-xs text-muted-foreground">{shareUrl}</div>

          {iAmHost && (
            <button
              onClick={doStart}
              disabled={!opponentReady}
              className="mt-6 w-full rounded-2xl bg-primary px-4 py-4 text-base font-semibold text-primary-foreground transition active:scale-[0.98] disabled:opacity-40"
            >
              {opponentReady ? "Battle starten" : "Warte auf Gegner…"}
            </button>
          )}
          {!iAmHost && <div className="mt-6 text-sm text-muted-foreground">Warten auf Host…</div>}
          {error && (
            <div className="mt-3 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
              {error}
            </div>
          )}
        </section>
      </main>
    );
  }

  // FINISHED screen
  if (battle.status === "finished") {
    const iWon = battle.winner_id && battle.winner_id === userId;
    const draw = !battle.winner_id;
    const myFinal = iAmHost ? battle.host_count : battle.guest_count;
    const oppFinal = iAmHost ? battle.guest_count : battle.host_count;
    const lead = Math.abs(myFinal - oppFinal);
    const repetitions = lead === 1 ? "eine Wiederholung" : `${lead} Wiederholungen`;
    const comparison = !lead
      ? "Ihr habt gleich viele Wiederholungen geschafft."
      : myFinal > oppFinal
        ? `Du hast ${repetitions} mehr geschafft.`
        : `Dir ${lead === 1 ? "hat" : "haben"} ${repetitions} gefehlt.`;
    return (
      <main
        data-studio-detail="result"
        className="mx-auto flex min-h-[100dvh] w-full max-w-md flex-col items-center px-5 pt-8 pb-10 alo-battle-detail-page"
      >
        <EmojiIcon value={draw ? "🤝" : iWon ? "🏆" : "💪"} className="classic-only h-14 w-14" />
        <div className="sport-only mt-5 rounded-full border border-primary/30 bg-primary/10 p-4 text-primary">
          <Trophy className="h-10 w-10" />
        </div>
        <div className="sport-only mt-4 w-full">
          <SportPageIntro
            eyebrow="Wettkampf · Ergebnis"
            title={draw ? "Unentschieden" : iWon ? "Sieg errungen" : "Starker Einsatz"}
            description={comparison}
          />
        </div>
        <h1 className="classic-only mt-4 text-3xl font-bold">
          {draw ? "Unentschieden!" : iWon ? "Sieg!" : "Niederlage"}
        </h1>
        <p className="classic-only mt-1 text-center text-sm text-muted-foreground">{comparison}</p>
        <div className="mt-8 grid w-full grid-cols-2 gap-3">
          <div className="rounded-2xl border border-primary/40 bg-primary/10 p-4 text-center">
            <div className="text-xs text-muted-foreground">Du</div>
            <div className="mt-1 text-4xl font-bold tabular-nums text-primary">{myFinal}</div>
          </div>
          <div className="rounded-2xl border border-border bg-card/60 p-4 text-center">
            <div className="text-xs text-muted-foreground">{battle.is_bot ? "Bot" : "Gegner"}</div>
            <div className="mt-1 text-4xl font-bold tabular-nums">{oppFinal}</div>
          </div>
        </div>
        <div className="s3-balance mt-4 w-full" aria-hidden="true">
          <div
            data-fill
            style={{
              width: `${myFinal + oppFinal ? (100 * myFinal) / (myFinal + oppFinal) : 50}%`,
            }}
          />
        </div>
        {error && (
          <p role="alert" className="mt-4 text-center text-sm text-[var(--danger-text)]">
            {error}
          </p>
        )}
        <button
          type="button"
          onClick={() => void doRematch()}
          disabled={rematching}
          className="mt-8 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-primary px-4 py-4 text-base font-semibold text-primary-foreground disabled:opacity-60"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          {rematching ? "Wird vorbereitet …" : "Revanche"}
        </button>
        <Link
          to="/battle"
          className="mt-2 w-full rounded-2xl border border-border bg-secondary/60 px-4 py-3 text-center text-sm font-medium"
        >
          Neues Battle
        </Link>
        <button
          onClick={() => navigate({ to: "/" })}
          className="mt-2 w-full rounded-2xl border border-border bg-secondary/60 px-4 py-3 text-sm font-medium"
        >
          Zum Dashboard
        </button>
      </main>
    );
  }

  // ACTIVE screen
  const meLabel = iAmHost ? "Du (Host)" : "Du (Gast)";
  const oppLabel = battle.is_bot ? "Bot" : iAmHost ? "Gast" : "Host";
  const total = Math.max(myCount + oppCount, 1);
  const myPct = (myCount / total) * 100;

  return (
    <main
      className="relative mx-auto flex min-h-[100dvh] w-full max-w-md flex-col px-5 pt-6 pb-4 alo-battle-detail-page"
      onPointerDown={tap}
    >
      <header className="classic-only flex items-center justify-between">
        <span className="text-sm font-medium">
          {battle.mode === "first_to"
            ? `Erster auf ${battle.target_reps ?? 30}`
            : battle.mode === "sprint"
              ? "60s Sprint"
              : battle.mode === "endurance"
                ? "Ausdauer"
                : "Battle"}
        </span>
        <div className="flex items-center gap-1">
          <AloHomeLink className="px-2 text-[10px]" />
          <div className="rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-sm font-semibold tabular-nums text-primary">
            {seconds}s
          </div>
        </div>
      </header>

      <div className="sport-only mt-4 flex justify-end">
        <AloHomeLink className="px-2 text-[10px]" />
      </div>
      <div className="sport-only mt-7">
        <SportSectionLabel number="01">Live-Stand</SportSectionLabel>
      </div>
      <section aria-label="Live-Stand" className="s3-duel mt-6 grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-primary/40 bg-primary/10 p-4 text-center">
          <div className="text-xs text-muted-foreground">{meLabel}</div>
          <div className="mt-1 text-5xl font-bold tabular-nums text-primary">{myCount}</div>
        </div>
        <div className="rounded-2xl border border-border bg-card/60 p-4 text-center">
          <div className="text-xs text-muted-foreground">
            <span className="classic-only">{oppLabel}</span>
            <span className="sport-only inline-flex items-center gap-1">
              {battle.is_bot && <Bot className="h-3 w-3" />}
              {oppLabel}
            </span>
          </div>
          <div className="mt-1 text-5xl font-bold tabular-nums">{oppCount}</div>
        </div>
        <div className="s3-balance col-span-2" aria-hidden="true">
          <div
            data-fill
            style={{
              width: `${myCount + oppCount ? (100 * myCount) / (myCount + oppCount) : 50}%`,
            }}
          />
        </div>
      </section>

      <div className="sport-only mt-5">
        <SportSectionLabel number="02">Tempo & Wiederholungen</SportSectionLabel>
      </div>
      <div className="mt-3 h-3 w-full overflow-hidden rounded-full border border-border bg-secondary">
        <div className="h-full bg-primary transition-all" style={{ width: `${myPct}%` }} />
      </div>

      <div className="mt-6 flex flex-1 select-none items-center justify-center rounded-[2rem] border border-border bg-card/50 backdrop-blur">
        {countdown !== null ? (
          <div className="text-center">
            <div className="text-xs text-muted-foreground">Los in</div>
            <div className="mt-2 text-8xl font-bold tabular-nums text-primary">
              {countdown === 0 ? "GO!" : countdown}
            </div>
          </div>
        ) : (
          <div className="text-center">
            <div className="text-xs text-muted-foreground">Tippe mit der Nase</div>
            <div className="mt-2 font-display text-[8rem] leading-none font-bold tabular-nums">
              {myCount}
            </div>
            {finishing && (
              <div className="mt-2 text-xs text-muted-foreground">Werte Ergebnis aus…</div>
            )}
          </div>
        )}
      </div>

      {!meIsHostOrGuest && (
        <div className="mt-3 text-center text-xs text-muted-foreground">
          Du bist Zuschauer — nur Teilnehmer können zählen.
        </div>
      )}
    </main>
  );
}
