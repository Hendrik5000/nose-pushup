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
import {
  BattleFormats,
  BattleRecord,
  BattleSearch,
  BattleSign,
} from "@/components/compete/BattleParts";
import { battleResult, OUTCOME_LABEL } from "@/lib/battle-result";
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
  // A shared link brings the code of a battle along.
  validateSearch: (search: Record<string, unknown>): { code?: string } => {
    const raw = search.code;
    const code =
      typeof raw === "string"
        ? raw.toUpperCase()
        : typeof raw === "number" && Number.isSafeInteger(raw)
          ? String(raw)
          : "";
    // Named even when it is none, or the router would hand on what stands in the address.
    return { code: /^[A-Z0-9]{4,8}$/.test(code) ? code : undefined };
  },
  component: BattleLobby,
});

type BattleRow = {
  id: string;
  code: string;
  status: string;
  host_id: string;
  guest_id: string | null;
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
        "id, code, status, host_id, guest_id, host_count, guest_count, is_bot, duration_s, winner_id, created_at",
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
  const history = (battles ?? []) as BattleRow[];
  const opponent = (b: BattleRow) => (b.host_id === userId ? b.guest_id : b.host_id);
  // A name that cannot be read costs the row its name, not the page its battles.
  const { data: people } = await supabase
    .from("public_profiles")
    .select("id, display_name")
    .in("id", [...new Set(history.flatMap((b) => opponent(b) ?? []))]);
  const names = new Map(people?.map((p) => [p.id, p.display_name?.trim()]));
  return {
    history: history.map((b) => ({
      ...b,
      against: b.is_bot ? "Alo-Bot" : names.get(opponent(b)) || "",
    })),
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

  const { code: invited } = Route.useSearch();
  const [code, setCode] = useState(invited ?? "");
  useEffect(() => {
    setCode(invited ?? "");
  }, [invited]);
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

  const joinSection = (
    <section className="mt-6 rounded-3xl border border-border bg-card/60 p-5 backdrop-blur">
      <h2 className="text-base font-semibold">
        {invited ? "Du wurdest zum Battle eingeladen" : "Battle beitreten"}
      </h2>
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
  );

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
      />

      {invited && joinSection}
      <BattleRecord record={record ?? null} />
      {recordFailed && (
        <LoadProblem onRetry={() => void reload()}>
          Deine Bilanz konnte nicht geladen werden.
        </LoadProblem>
      )}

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

          <BattleFormats mode={mode} onChange={setMode} />

          {mode === "timed" && (
            <div className="battle-times" role="group" aria-label="Dauer">
              {[30, 60, 120].map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={duration === d}
                  onClick={() => setDuration(d)}
                >
                  {d}s
                </button>
              ))}
            </div>
          )}

          {searching ? (
            <BattleSearch onStop={() => void handleMatchmaking()} />
          ) : (
            <button
              type="button"
              onClick={() => void handleMatchmaking()}
              disabled={busy !== null}
              className="battle-start"
            >
              <Crosshair aria-hidden="true" /> Gegner suchen
            </button>
          )}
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
      {!invited && joinSection}

      {history.length > 0 && (
        <>
          <div className="sport-only mt-7">
            <SportSectionLabel number="03">Zuletzt im Ring</SportSectionLabel>
          </div>
          <section data-studio-detail="duels" className="mt-6 battle-history">
            <h2 className="mb-2 text-base font-semibold">Letzte Battles</h2>
            <ul data-rise>
              {history.map((b) => (
                <li key={b.id}>
                  <Link to="/battle/$id" params={{ id: b.id }}>
                    <BattleSign result={battleResult(b, user.id)} />
                    <span>
                      <strong>{OUTCOME_LABEL[battleResult(b, user.id)]}</strong>
                      <small>
                        {b.against && `gegen ${b.against} · `}
                        {new Date(b.created_at).toLocaleDateString("de-DE", {
                          day: "numeric",
                          month: "short",
                        })}
                      </small>
                    </span>
                    <strong className="tabular-nums">
                      {b.host_id === user.id
                        ? `${b.host_count} : ${b.guest_count}`
                        : `${b.guest_count} : ${b.host_count}`}
                    </strong>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </main>
  );
}
