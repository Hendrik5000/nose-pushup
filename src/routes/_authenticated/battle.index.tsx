import { EmojiIcon } from "@/components/alo/EmojiIcon";
import { describeFailure } from "@/lib/failure-text";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { LoadProblem } from "@/components/alo/LoadProblem";
import { rowsOrThrow, usePageData } from "@/lib/page-data";
import { supabase } from "@/integrations/supabase/client";
import { AloHomeLink } from "@/components/AloHomeLink";
import { AppPageHeader } from "@/components/alo/AppPageHeader";
import { BattleFriendInvitationPanel } from "@/components/BattleFriendInvitationPanel";
import { SportPageIntro, SportSectionLabel } from "@/components/SportPageIntro";
import { Crosshair, Swords, Trophy } from "lucide-react";
import {
  createBattle,
  joinBattle,
  findMatch,
  leaveQueue,
  modeDefaults,
  type BattleMode,
} from "@/lib/battle.functions";

export const Route = createFileRoute("/_authenticated/battle/")({
  head: () => ({
    meta: [
      { title: "Wettkampf — Alo" },
      { name: "description", content: "1v1 Push-Up Duell in Echtzeit — fordere Freunde heraus." },
    ],
  }),
  component: BattleLobby,
});

type BattleRow = {
  id: string;
  code: string;
  status: string;
  host_id: string;
  host_count: number;
  guest_count: number;
  is_bot: boolean;
  duration_s: number;
  winner_id: string | null;
  created_at: string;
};

async function readBattleRecord(userId: string) {
  const [battles, profile] = await Promise.all([
    supabase
      .from("battles")
      .select(
        "id, code, status, host_id, host_count, guest_count, is_bot, duration_s, winner_id, created_at",
      )
      .or(`host_id.eq.${userId},guest_id.eq.${userId}`)
      .in("status", ["finished", "active"])
      .order("created_at", { ascending: false })
      .limit(5)
      .then(rowsOrThrow),
    supabase
      .from("profiles")
      .select("battle_wins, battle_losses, battle_rating")
      .eq("id", userId)
      .maybeSingle()
      .then(rowsOrThrow),
  ]);
  return {
    history: (battles ?? []) as BattleRow[],
    wins: profile?.battle_wins ?? 0,
    losses: profile?.battle_losses ?? 0,
    rating: profile?.battle_rating ?? 1000,
  };
}

function BattleLobby() {
  const navigate = useNavigate();
  const create = useServerFn(createBattle);
  const join = useServerFn(joinBattle);
  const match = useServerFn(findMatch);
  const dequeue = useServerFn(leaveQueue);

  const [code, setCode] = useState("");
  const [duration, setDuration] = useState(60);
  const [busy, setBusy] = useState<null | "create" | "bot" | "join" | "match">(null);
  const [mode, setMode] = useState<BattleMode>("timed");
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<{ at: "start" | "join"; text: string } | null>(null);
  const { user } = Route.useRouteContext();
  const {
    data: record,
    failed: recordFailed,
    reload,
  } = usePageData(user.id, () => readBattleRecord(user.id), "battle-record");
  const history = record?.history ?? [];
  // A dash as long as the numbers are unknown, never a zero.
  const { wins, losses, rating } = record ?? { wins: "–", losses: "–", rating: "–" };

  const showError = (at: "start" | "join", e: unknown) =>
    setError({
      at,
      text: describeFailure(e, "Das hat nicht geklappt. Bitte versuche es noch einmal."),
    });
  const errorAt = (at: "start" | "join") =>
    error?.at === at && (
      <p
        role="alert"
        className="mt-3 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-xs text-[var(--danger-text)]"
      >
        {error.text}
      </p>
    );

  const handleCreate = async (bot = false) => {
    setBusy(bot ? "bot" : "create");
    setError(null);
    try {
      const defaults = modeDefaults(mode);
      const res = await create({
        data: {
          duration_s: mode === "timed" ? duration : defaults.duration_s,
          is_bot: bot,
          mode,
          target_reps: defaults.target_reps,
        },
      });
      navigate({ to: "/battle/$id", params: { id: res.id } });
    } catch (e) {
      showError("start", e);
      setBusy(null);
    }
  };

  // Zufalls-Matchmaking: pollt die Warteschlange, bis ein Gegner gefunden ist.
  useEffect(() => {
    if (!searching) return;
    let stop = false;
    const tick = async () => {
      if (stop) return;
      try {
        const res = await match({
          data: { mode, duration_s: mode === "timed" ? duration : modeDefaults(mode).duration_s },
        });
        if (res.matched && res.id) {
          setSearching(false);
          navigate({ to: "/battle/$id", params: { id: res.id } });
          return;
        }
        const { data: q } = await supabase
          .from("battle_queue" as never)
          .select("battle_id")
          .eq("user_id", user.id)
          .maybeSingle();
        const bid = (q as unknown as { battle_id: string | null } | null)?.battle_id;
        if (bid) {
          setSearching(false);
          navigate({ to: "/battle/$id", params: { id: bid } });
        }
      } catch {
        /* weiter versuchen */
      }
    };
    void tick();
    const t = setInterval(() => void tick(), 3000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [searching, mode, duration, match, navigate, user.id]);

  const handleMatchmaking = async () => {
    if (searching) {
      setSearching(false);
      await dequeue({});
      return;
    }
    setError(null);
    setSearching(true);
  };

  const handleJoin = async () => {
    setBusy("join");
    setError(null);
    try {
      const res = await join({ data: { code } });
      navigate({ to: "/battle/$id", params: { id: res.id } });
    } catch (e) {
      showError("join", e);
      setBusy(null);
    }
  };

  return (
    <main className="mx-auto flex min-h-[100dvh] w-full max-w-md flex-col px-5 pt-6 pb-10 alo-battle-page">
      <AppPageHeader
        className="classic-only"
        title="Wettkampf"
        actions={
          <Link
            to="/battle-league"
            className="alo-page-header-button"
            aria-label="Battle-Liga öffnen"
            title="Battle-Liga"
          >
            <Trophy size={18} aria-hidden="true" />
          </Link>
        }
      />

      <header className="sport-only mb-5 flex items-center justify-between">
        <AloHomeLink className="px-2 text-xs" />
        <span className="flex items-center gap-2 text-xs font-semibold">
          <Swords className="h-4 w-4 text-primary" /> Arena
        </span>
        <Link
          to="/battle-league"
          className="flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary"
        >
          <Trophy className="h-3.5 w-3.5" /> Liga
        </Link>
      </header>
      <SportPageIntro
        eyebrow="Wettkampf · 1 gegen 1"
        title="Liegestütz-Duell"
        description="Wähle dein Format, fordere einen Gegner heraus oder trainiere gegen einen Bot."
      >
        <div className="flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-3 py-2 text-sm font-semibold text-primary">
          <Swords className="h-4 w-4" /> Battle-Rating {rating}
        </div>
      </SportPageIntro>

      <BattleFriendInvitationPanel
        mode={mode}
        durationS={mode === "timed" ? duration : modeDefaults(mode).duration_s}
        targetReps={modeDefaults(mode).target_reps}
        onOpenBattle={(battleId) => navigate({ to: "/battle/$id", params: { id: battleId } })}
      >
        <div className="sport-only mt-7">
          <SportSectionLabel number="01">Wettkampfmodus</SportSectionLabel>
        </div>
        <section className="mt-6 rounded-3xl border border-primary/30 bg-gradient-to-br from-primary/15 via-card/70 to-card/60 p-5 backdrop-blur">
          <div className="s3-kicker">Live · 1 gegen 1</div>
          <h2 className="classic-only mt-1 text-2xl font-bold tracking-tight">Liegestütz-Duell</h2>

          <div className="mt-4 grid grid-cols-2 gap-2">
            {(
              [
                { id: "timed", label: "Zeitduell", hint: "Mehr Wdh." },
                { id: "first_to", label: "Zuerst 30", hint: "Tempo zählt" },
                { id: "sprint", label: "60s Sprint", hint: "Vollgas" },
                { id: "endurance", label: "Ausdauer 5 Min", hint: "Bis zum Ende" },
              ] as Array<{ id: BattleMode; label: string; hint: string }>
            ).map((m) => (
              <button
                key={m.id}
                aria-pressed={mode === m.id}
                data-format={m.id}
                onClick={() => setMode(m.id)}
                className={`rounded-2xl border px-2 py-3 text-left transition min-[360px]:px-3 ${
                  mode === m.id ? "border-primary bg-primary/20" : "border-border bg-secondary/60"
                }`}
              >
                <div className="text-sm font-semibold">{m.label}</div>
                <div className="text-xs text-muted-foreground">{m.hint}</div>
              </button>
            ))}
          </div>

          {mode === "timed" && (
            <div className="mt-4 flex flex-wrap gap-2">
              {[30, 60, 120].map((d) => (
                <button
                  key={d}
                  aria-pressed={duration === d}
                  onClick={() => setDuration(d)}
                  className={`flex-1 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                    duration === d
                      ? "border-primary bg-primary/20 text-foreground"
                      : "border-border bg-secondary/60 text-muted-foreground"
                  }`}
                >
                  {d}s
                </button>
              ))}
            </div>
          )}

          <button
            onClick={handleMatchmaking}
            disabled={busy !== null}
            className="mt-4 flex w-full items-center justify-center rounded-2xl bg-primary px-4 py-4 text-base font-semibold text-primary-foreground transition active:scale-[0.98] disabled:opacity-50"
          >
            {searching ? (
              "Suche Gegner… (abbrechen)"
            ) : (
              <>
                <EmojiIcon value="🎯" className="h-4 w-4 classic-only mr-2" />
                <Crosshair className="sport-only mr-2 inline h-4 w-4" /> Gegner suchen
              </>
            )}
          </button>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              onClick={() => handleCreate(false)}
              disabled={busy !== null}
              className="min-h-12 flex-1 rounded-2xl border border-border bg-secondary/60 px-3 text-sm font-semibold text-foreground disabled:opacity-50"
            >
              {busy === "create" ? "Erstelle…" : "Code erstellen"}
            </button>
            <button
              onClick={() => handleCreate(true)}
              disabled={busy !== null}
              className="min-h-12 flex-1 rounded-2xl border border-border bg-secondary/60 px-3 text-sm font-semibold text-foreground disabled:opacity-50"
            >
              {busy === "bot" ? "Erstelle…" : "Gegen Bot"}
            </button>
          </div>
          {errorAt("start")}
        </section>
      </BattleFriendInvitationPanel>

      <div className="sport-only mt-7">
        <SportSectionLabel number="02">Direkte Herausforderung</SportSectionLabel>
      </div>
      <section className="mt-6 rounded-3xl border border-border bg-card/60 p-5 backdrop-blur">
        <h2 className="text-base font-semibold">Battle beitreten</h2>
        <div className="battle-join-row mt-3 flex flex-wrap gap-2">
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            aria-label="Beitritts-Code"
            placeholder="Code"
            maxLength={8}
            className="min-h-12 min-w-0 flex-[1_1_5rem] rounded-xl border border-border bg-background/60 px-4 py-3 font-mono text-base tracking-[0.2em] uppercase text-foreground placeholder:text-muted-foreground/60 focus:border-primary focus:outline-none"
          />
          <button
            onClick={handleJoin}
            disabled={busy !== null || code.length < 4}
            className="rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50"
          >
            {busy === "join" ? "…" : "Beitreten"}
          </button>
        </div>
        {errorAt("join")}
      </section>

      <div className="sport-only mt-7">
        <SportSectionLabel number="03">Deine Bilanz</SportSectionLabel>
      </div>
      <dl data-studio-detail="bots" className="battle-record mt-6">
        {(
          [
            ["Siege", wins],
            ["Niederlagen", losses],
            ["Wertung", rating],
          ] as const
        ).map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {recordFailed && (
        <LoadProblem onRetry={() => void reload()}>
          Deine Bilanz konnte nicht geladen werden.
        </LoadProblem>
      )}

      {history.length > 0 && (
        <>
          <div className="sport-only mt-7">
            <SportSectionLabel number="04">Zuletzt im Ring</SportSectionLabel>
          </div>
          <section data-studio-detail="duels" className="mt-6 battle-history">
            <h2 className="mb-2 text-base font-semibold">Letzte Battles</h2>
            <ul data-rise>
              {history.map((b) => (
                <li key={b.id}>
                  <span>
                    <strong>
                      {b.status !== "finished"
                        ? "Läuft"
                        : b.winner_id === user.id
                          ? "Sieg"
                          : b.winner_id
                            ? "Niederlage"
                            : "Beendet"}
                    </strong>
                    <small>
                      {new Date(b.created_at).toLocaleDateString("de-DE", {
                        day: "numeric",
                        month: "short",
                      })}
                      {b.is_bot && " · Bot"} · {b.code}
                    </small>
                  </span>
                  <strong className="tabular-nums">
                    {b.host_id === user.id
                      ? `${b.host_count} : ${b.guest_count}`
                      : `${b.guest_count} : ${b.host_count}`}
                  </strong>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </main>
  );
}
