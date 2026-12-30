import { createFileRoute, Link, useNavigate, useParams } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Swords } from "lucide-react";
import { AppPageHeader } from "@/components/alo/AppPageHeader";
import { LoadProblem, LoadWaiting } from "@/components/alo/LoadProblem";
import { Fight, FightResult, WaitingRoom, type Fighter } from "@/components/compete/BattleArena";
import { createBattle, finishBattle, startBattle } from "@/lib/battle.functions";
import { battleCountdown, clockOffset } from "@/lib/battle-clock";
import { readServerTime } from "@/lib/battle-clock.functions";
import { battleResult } from "@/lib/battle-result";
import { battleFormat } from "@/lib/battle-view";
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

  const { user } = Route.useRouteContext();
  const userId = user.id;
  const [battle, setBattle] = useState<Battle | null>(null);
  const [problem, setProblem] = useState<null | "missing" | "failed">(null);
  const [people, setPeople] = useState<Record<string, Fighter>>({});
  const [offline, setOffline] = useState(false);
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

  // The battle itself, and what both have done so far: a page that was closed goes on from there.
  const shown = useRef(id);
  const load = useCallback(async () => {
    const { data, error: failure } = await supabase
      .from("battles")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (shown.current !== id) return;
    // An address that is no battle number at all is answered with this code.
    if (failure) return setProblem(failure.code === "22P02" ? "missing" : "failed");
    if (!data) return setProblem("missing");
    const row = data as Battle;
    setProblem(null);
    setBattle(row);
    if (row.status !== "active") return;
    const done = async (person: string | null) => {
      if (!person) return 0;
      const { count } = await supabase
        .from("battle_reps")
        .select("id", { count: "exact", head: true })
        .eq("battle_id", row.id)
        .eq("user_id", person);
      return count ?? 0;
    };
    const host = userId === row.host_id;
    const [mine, theirs] = await Promise.all([
      done(host ? row.host_id : row.guest_id),
      row.is_bot ? 0 : done(host ? row.guest_id : row.host_id),
    ]);
    if (shown.current !== id) return;
    setMyCount((before) => Math.max(before, mine));
    if (row.is_bot) return;
    oppCountRef.current = Math.max(oppCountRef.current, theirs);
    setOppCount(oppCountRef.current);
  }, [id, userId]);
  useEffect(() => {
    shown.current = id;
    setBattle(null);
    setProblem(null);
    setMyCount(0);
    setOppCount(0);
    finishedRef.current = false;
    oppCountRef.current = 0;
    void load();
    // A phone that was asleep has missed what happened in between.
    const back = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [id, load]);

  const opponentId = battle ? (iAmHost ? battle.guest_id : battle.host_id) : null;
  useEffect(() => {
    let current = true;
    void supabase
      .from("public_profiles")
      .select("id, display_name, avatar_url")
      .in("id", opponentId ? [userId, opponentId] : [userId])
      .then(({ data }) => {
        if (!current || !data) return;
        const known: Record<string, Fighter> = {};
        for (const { id: person, display_name, avatar_url } of data)
          if (person && display_name?.trim())
            known[person] = { id: person, name: display_name.trim(), picture: avatar_url };
        setPeople(known);
      });
    return () => {
      current = false;
    };
  }, [userId, opponentId]);

  // Realtime: battle row + rep broadcast
  useEffect(() => {
    if (!battle?.id) return;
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
      // Somebody may have joined or started between reading and listening.
      .subscribe((state) => {
        if (state === "SUBSCRIBED") void load();
      });
    channelRef.current = ch;
    return () => {
      supabase.removeChannel(ch);
      channelRef.current = null;
    };
  }, [id, userId, battle?.id, load]);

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
    if (!(iAmHost || iAmGuest)) return;
    void supabase
      .rpc("battle_action", { p_id: battle.id, p_action: "tap" })
      .then(({ data, error }) => {
        // An answer with a code comes from the server: two taps too close to each other, for example.
        setOffline(!!error && !error.code);
        if (error || !data) return;
        const counts = data as { host_count: number; guest_count: number };
        const next = iAmHost ? counts.host_count : counts.guest_count;
        setMyCount((previous) => Math.max(previous, next));
        feedbackRep(next);
        // The last repetition ends the match on the server; the news of it may get lost.
        if (battle.mode === "first_to" && battle.target_reps && next >= battle.target_reps)
          void load();
        channelRef.current?.send({
          type: "broadcast",
          event: "rep",
          payload: { user_id: userId, count: next },
        });
      });
  }, [battle, countdown, userId, iAmHost, iAmGuest, load]);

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

  const [starting, setStarting] = useState(false);
  const doStart = async () => {
    if (starting) return;
    setStarting(true);
    setError(null);
    try {
      await start({ data: { id } });
      await load();
    } catch {
      setError("Das Battle konnte nicht gestartet werden. Versuche es noch einmal.");
    } finally {
      setStarting(false);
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

  if (!battle || battle.status === "cancelled") {
    const gone = problem === "missing" || battle;
    return (
      <main className="alo-battle-detail-page">
        <AppPageHeader title="Battle" />
        {gone ? (
          <div className="arena-card arena-gone">
            <Swords aria-hidden="true" />
            <p role="status">
              {battle
                ? "Dieses Battle wurde abgebrochen."
                : "Dieses Battle gibt es nicht, oder du bist nicht dabei."}
            </p>
            <Link to="/battle">Neues Battle</Link>
          </div>
        ) : problem ? (
          <LoadProblem onRetry={() => void load()}>
            Das Battle konnte nicht geladen werden.
          </LoadProblem>
        ) : (
          <LoadWaiting onRetry={() => void load()} shape="cards" count={2}>
            Battle wird geladen …
          </LoadWaiting>
        )}
      </main>
    );
  }

  const me: Fighter = people[userId] ?? { id: userId, name: "Du" };
  const opponent: Fighter | null = battle.is_bot
    ? { id: "bot", name: "Alo-Bot", bot: true }
    : opponentId
      ? (people[opponentId] ?? { id: opponentId, name: "Dein Gegner" })
      : null;
  const target = battle.mode === "first_to" && battle.target_reps ? battle.target_reps : null;
  const format = battleFormat(battle);

  if (battle.status === "waiting")
    return (
      <main className="alo-battle-detail-page">
        <AppPageHeader title="Warteraum" />
        <WaitingRoom
          me={me}
          opponent={opponent}
          format={format}
          code={battle.code}
          host={!!iAmHost}
          starting={starting}
          error={error}
          onStart={() => void doStart()}
        />
      </main>
    );

  if (battle.status === "finished") {
    const mine = iAmHost ? battle.host_count : battle.guest_count;
    return (
      <main className="alo-battle-detail-page">
        <AppPageHeader title="Ergebnis" />
        <FightResult
          me={me}
          opponent={opponent}
          outcome={battleResult(battle, userId)}
          mine={mine}
          theirs={iAmHost ? battle.guest_count : battle.host_count}
          format={format}
          perMinute={target ? null : Math.round((mine / battle.duration_s) * 60)}
          rematching={rematching}
          error={error}
          onRematch={() => void doRematch()}
        />
      </main>
    );
  }

  return (
    <main className="alo-battle-detail-page">
      <AppPageHeader title={format} />
      <Fight
        me={me}
        opponent={opponent}
        mine={myCount}
        theirs={oppCount}
        countdown={countdown}
        seconds={Math.min(battle.duration_s, Math.ceil(remaining / 1000))}
        duration={battle.duration_s}
        target={target}
        playing={!!(iAmHost || iAmGuest)}
        finishing={finishing}
        offline={offline}
        onTap={tap}
      />
    </main>
  );
}
