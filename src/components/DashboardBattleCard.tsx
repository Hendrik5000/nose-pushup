// Alo 1.266: Battle-Statistik — echte Duell-Daten direkt auf dem Dashboard.
// Dieselben echten Quellen wie die Battle-Übersicht und die Battle-Liga:
// Bilanz/Rating aus "profiles", Begegnungen aus "battles", eigene Reps aus
// "battle_reps", Gegnernamen ehrlich aus "public_profiles". Keine erfundenen
// Werte: Was nicht ladbar ist, wird benannt statt geschätzt.

import { LoadPlace } from "@/components/alo/LoadProblem";
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { rowsOrThrow } from "@/lib/page-data";
import { Swords } from "lucide-react";
import { BattleRecord, BattleSign } from "@/components/compete/BattleParts";
import { PersonAvatar } from "@/components/compete/PersonAvatar";
import { battleResult } from "@/lib/battle-result";
import { RemoteOpenButton } from "@/components/alo/RemoteOpenButton";

type BattleRow = {
  id: string;
  mode: string;
  status: string;
  host_id: string;
  guest_id: string | null;
  host_count: number;
  guest_count: number;
  winner_id: string | null;
  is_bot: boolean;
  created_at: string;
};

type RepRow = { count: number | null };

type LoadState = "loading" | "ready" | "error";

// Dieselben Labels wie auf der Battle-Übersicht — keine zweite Wahrheit.
const MODE_LABELS: Record<string, string> = {
  timed: "Zeitduell",
  first_to: "Erster auf 30",
  sprint: "60s Sprint",
  endurance: "Ausdauer 5 Min",
};

const SHOWN_BATTLES = 3;
const REPS_LIMIT = 200;
const BATTLES_LIMIT = 12;

function modeLabel(mode: string): string {
  return MODE_LABELS[mode] ?? mode;
}

export function DashboardBattleCard({ userId }: { userId: string }) {
  const [state, setState] = useState<LoadState>("loading");
  const [record, setRecord] = useState<{
    wins: number | null;
    losses: number | null;
    rating: number | null;
  } | null>(null);
  const [battles, setBattles] = useState<BattleRow[]>([]);
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const [repTotal, setRepTotal] = useState<number | null>(null);
  const [repsTruncated, setRepsTruncated] = useState(false);

  useEffect(() => {
    let active = true;
    setState("loading");
    void (async () => {
      try {
        const [p, bs, reps] = await Promise.all([
          supabase
            .from("profiles")
            .select("battle_wins, battle_losses, battle_rating")
            .eq("id", userId)
            .maybeSingle()
            .then(rowsOrThrow),
          supabase
            .from("battles")
            .select(
              "id, mode, status, host_id, guest_id, host_count, guest_count, winner_id, is_bot, created_at",
            )
            .or(`host_id.eq.${userId},guest_id.eq.${userId}`)
            .in("status", ["active", "finished"])
            .order("created_at", { ascending: false })
            .limit(BATTLES_LIMIT)
            .then(rowsOrThrow),
          supabase
            .from("battle_reps")
            .select("count, created_at")
            .eq("user_id", userId)
            .order("created_at", { ascending: false })
            .limit(REPS_LIMIT)
            .then(rowsOrThrow),
        ]);
        if (!active) return;

        const profile = p as {
          battle_wins: number | null;
          battle_losses: number | null;
          battle_rating: number | null;
        } | null;
        setRecord(
          profile
            ? {
                wins: profile.battle_wins ?? null,
                losses: profile.battle_losses ?? null,
                rating: profile.battle_rating ?? null,
              }
            : null,
        );

        const rows = ((bs ?? []) as unknown as BattleRow[]).filter((b) => !b.is_bot || b.guest_id);
        setBattles(rows);

        const repRows = (reps ?? []) as unknown as RepRow[];
        setRepTotal(
          repRows.reduce((sum, r) => sum + (typeof r.count === "number" ? r.count : 0), 0),
        );
        setRepsTruncated(repRows.length >= REPS_LIMIT);

        // Gegnernamen ehrlich aus dem öffentlichen Profil laden (wie in der Battle-Liga).
        const opponentIds = [
          ...new Set(
            rows
              .filter((b) => !b.is_bot && b.guest_id)
              .map((b) => (b.host_id === userId ? b.guest_id : b.host_id))
              .filter((id): id is string => !!id),
          ),
        ];
        if (opponentIds.length) {
          const { data: ps } = await supabase
            .from("public_profiles" as never)
            .select("id, display_name")
            .in("id" as never, opponentIds);
          if (!active) return;
          const map = new Map<string, string>();
          for (const row of (ps ?? []) as unknown as Array<{
            id: string;
            display_name: string | null;
          }>) {
            map.set(row.id, row.display_name ?? "Unbekannt");
          }
          setNames(map);
        }
        if (!active) return;
        setState("ready");
      } catch {
        if (active) setState("error");
      }
    })();
    return () => {
      active = false;
    };
  }, [userId]);

  const activeBattles = battles.filter((b) => b.status === "active");
  const finishedBattles = battles.filter((b) => b.status === "finished");
  const shown = finishedBattles.slice(0, SHOWN_BATTLES);
  const known =
    record && record.wins !== null && record.losses !== null && record.rating !== null
      ? { wins: record.wins, losses: record.losses, rating: record.rating }
      : null;

  return (
    <section
      className="rounded-3xl border border-border bg-card/60 p-4"
      aria-label="Battle-Statistik mit deiner Duell-Bilanz"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="inline-flex items-center gap-2 text-sm font-semibold">
          <Swords aria-hidden="true" className="size-4" />
          Battles
        </h2>
        <div className="flex shrink-0 items-center gap-1.5">
          <RemoteOpenButton route="/battle" />
        </div>
      </div>

      {state === "loading" && <LoadPlace shape="values">Lade Battle-Daten…</LoadPlace>}
      {state === "error" && (
        <p role="status" className="mt-3 text-sm text-muted-foreground">
          Battles derzeit nicht erreichbar — bitte später erneut öffnen.
        </p>
      )}
      {state === "ready" && battles.length === 0 && (
        <p className="mt-3 text-sm text-muted-foreground">
          Noch keine Battles — starte ein Duell über die Battle-Übersicht oder tritt der Battle-Liga
          bei.
        </p>
      )}

      {known && <BattleRecord record={known} />}

      {state === "ready" && battles.length > 0 && (
        <div className="mt-3 flex flex-col gap-2">
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-full border border-border/70 bg-background/40 px-2 py-0.5 tabular-nums">
              {activeBattles.length} aktiv
            </span>
            <span className="rounded-full border border-border/70 bg-background/40 px-2 py-0.5 tabular-nums">
              {finishedBattles.length} beendet
            </span>
            {repTotal !== null && repTotal > 0 && (
              <span className="rounded-full border border-border/70 bg-background/40 px-2 py-0.5 tabular-nums">
                {repTotal} eigene Reps
              </span>
            )}
          </div>

          {shown.length > 0 && (
            <ul className="flex flex-col gap-2">
              {shown.map((b) => {
                const result =
                  b.winner_id === null
                    ? "Unentschieden"
                    : b.winner_id === userId
                      ? "Sieg"
                      : "Niederlage";
                const resultClass =
                  b.winner_id === userId
                    ? "font-semibold tabular-nums text-primary"
                    : b.winner_id === null
                      ? "tabular-nums text-muted-foreground"
                      : "font-semibold tabular-nums text-destructive";
                const opponent = b.is_bot
                  ? "Bot-Gegner"
                  : (b.host_id === userId ? b.guest_id : b.host_id) !== null
                    ? (names.get((b.host_id === userId ? b.guest_id : b.host_id) as string) ??
                      "Unbekannt")
                    : "—";
                return (
                  <li key={b.id} className="dash-row rounded-2xl bg-background/40 p-2.5">
                    <PersonAvatar
                      id={(b.host_id === userId ? b.guest_id : b.host_id) ?? b.id}
                      name={opponent}
                    />
                    <span className="min-w-0">
                      <span className="block break-words text-sm font-semibold">{opponent}</span>
                      <span className="flex flex-wrap text-xs text-muted-foreground">
                        <span className="mr-2">{modeLabel(b.mode)}</span>
                        <span className={resultClass}>{result}</span>
                      </span>
                    </span>
                    <BattleSign result={battleResult(b, userId)} />
                  </li>
                );
              })}
            </ul>
          )}

          {repTotal !== null && repTotal > 0 && (
            <p className="text-[11px] text-muted-foreground">
              Eigene Reps = Summe der letzten bis zu {REPS_LIMIT} Rep-Meldungen
              {repsTruncated ? " (ältere nicht mitgezählt)" : ""}.
            </p>
          )}
          {repsTruncated && (repTotal === null || repTotal === 0) && (
            <p className="text-[11px] text-muted-foreground">
              Rep-Meldungen liegen vor, konnten aber nicht vollständig gezählt werden.
            </p>
          )}
        </div>
      )}

      <div className="mt-3 flex gap-2">
        <Link
          to="/battle"
          data-main=""
          className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-border px-3 text-sm font-semibold transition hover:bg-accent active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          Duell starten
        </Link>
        <Link
          to="/battle-league"
          className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-border px-3 text-sm font-semibold transition hover:bg-accent active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          Battle-Liga
        </Link>
      </div>
      <p className="mt-1 text-[11px] text-muted-foreground">
        Bilanz aus deinem Profil, Begegnungen aus den echten Battles, Gegnernamen aus öffentlichen
        Profilen (letzte bis zu {BATTLES_LIMIT} Battles).
      </p>
    </section>
  );
}
