import "@/alo-season-compact.css";
import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AloHomeLink } from "@/components/AloHomeLink";
import { ShareCard } from "@/components/ShareCard";
import { Coins, Medal, ShoppingBag, Trophy } from "lucide-react";

export const Route = createFileRoute("/_authenticated/season")({
  head: () => ({
    meta: [
      { title: "Saison & Belohnungen — Alo" },
      {
        name: "description",
        content:
          "Sammle Saisonpunkte, steige von Bronze bis Elite auf und tausche Münzen gegen Themes, Rahmen und Serien-Schutz.",
      },
      { property: "og:title", content: "Saison & Belohnungen — Alo" },
      {
        property: "og:description",
        content: "Liga-Aufstieg von Bronze bis Elite und Belohnungen im Münz-Shop.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SeasonPage,
});

type Season = { id: string; name: string; starts_on: string; ends_on: string };
type Score = { user_id: string; points: number; league: string };
type ShopItem = {
  id: string;
  name: string;
  description: string;
  kind: string;
  icon: string;
  cost: number;
};

const LEAGUES = [
  { id: "bronze", label: "Bronze", icon: "🥉", min: 0 },
  { id: "silver", label: "Silber", icon: "🥈", min: 500 },
  { id: "gold", label: "Gold", icon: "🥇", min: 1500 },
  { id: "elite", label: "Elite", icon: "💎", min: 3000 },
];

function SeasonPage() {
  const [affordable, setAffordable] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [season, setSeason] = useState<Season | null>(null);
  const [scores, setScores] = useState<Score[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [coins, setCoins] = useState(0);
  const [items, setItems] = useState<ShopItem[]>([]);
  const [owned, setOwned] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [rewardsOpen, setRewardsOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setLoadError(false);
    setNeedsSignIn(false);
    try {
      const session = await supabase.auth.getUser();
      if (session.error) throw session.error;
      const u = session.data;
      if (!u.user) {
        setNeedsSignIn(true);
        return;
      }
      setUserId(u.user.id);
      const today = new Date().toISOString().slice(0, 10);

      const results = await Promise.all([
        supabase
          .from("seasons")
          .select("id, name, starts_on, ends_on")
          .eq("active", true)
          .lte("starts_on", today)
          .gte("ends_on", today)
          .order("starts_on", { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase.from("shop_items").select("*").order("sort_order"),
        supabase.from("profiles").select("coins").eq("id", u.user.id).maybeSingle(),
        supabase.from("user_items").select("item_id").eq("user_id", u.user.id),
      ]);

      if (results.some((result) => result.error)) throw new Error("Season data unavailable");
      const [{ data: s }, { data: shop }, { data: prof }, { data: mine }] = results;
      setScores([]);
      setNames({});
      setSeason((s ?? null) as Season | null);
      setItems((shop ?? []) as ShopItem[]);
      setCoins(((prof as { coins?: number } | null)?.coins ?? 0) as number);
      setOwned((mine ?? []).map((r) => r.item_id as string));

      if (s) {
        const { data: sc, error: scoresError } = await supabase
          .from("season_scores")
          .select("user_id, points, league")
          .eq("season_id", s.id)
          .order("points", { ascending: false })
          .limit(50);
        if (scoresError) throw scoresError;
        const rows = (sc ?? []) as Score[];
        setScores(rows);
        if (rows.length > 0) {
          const { data: profs } = await supabase
            .from("profiles")
            .select("id, display_name")
            .in(
              "id",
              rows.map((r) => r.user_id),
            );
          const map: Record<string, string> = {};
          for (const p of profs ?? []) map[p.id as string] = (p.display_name as string) ?? "Athlet";
          setNames(map);
        }
      }
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const buy = async (item: ShopItem) => {
    if (busy) return;
    setBusy(item.id);
    setHint(null);
    try {
      const { error } = await (
        supabase.rpc as unknown as (
          fn: string,
          args: Record<string, unknown>,
        ) => Promise<{ error: { message: string } | null }>
      )("purchase_shop_item", { _item_id: item.id });
      if (error) {
        setHint(error.message.includes("Münzen") ? "Nicht genug Münzen" : "Kauf nicht möglich");
      } else {
        setHint(`${item.name} freigeschaltet`);
        await load(true);
      }
    } catch {
      setHint("Freischalten gerade nicht möglich.");
    } finally {
      setBusy(null);
    }
  };

  const myScore = scores.find((s) => s.user_id === userId);
  const myPoints = myScore?.points ?? 0;
  const myLeagueIdx = Math.max(
    0,
    LEAGUES.findIndex((l) => l.id === (myScore?.league ?? "bronze")),
  );
  const nextLeague = LEAGUES[myLeagueIdx + 1];
  const myRank = scores.findIndex((s) => s.user_id === userId) + 1;
  const daysLeft = season
    ? Math.max(0, Math.ceil((new Date(season.ends_on).getTime() - Date.now()) / 86400000))
    : 0;

  return (
    <main
      className="alo-season-page alo-season-compact"
      data-alo-menu-surface="true"
      aria-labelledby="season-title"
    >
      <header className="alo-season-header">
        <div>
          <h1 id="season-title">Saison &amp; Belohnungen</h1>
          <p>{!loading && !loadError && season ? season.name : "Training und Liga"}</p>
        </div>
        <AloHomeLink />
      </header>
      {loading && (
        <div className="mt-6 rounded-2xl border border-border bg-card/40 p-6 text-center text-sm text-muted-foreground">
          Lade…
        </div>
      )}

      {!loading && loadError && (
        <div className="alo-season-status">
          <p role="alert">Saison-Daten konnten nicht geladen werden.</p>
          <button type="button" onClick={() => void load()}>
            Erneut versuchen
          </button>
        </div>
      )}
      {!loading && needsSignIn && <p>Melde dich an, um deinen Saisonstand zu sehen.</p>}
      {!loading && !loadError && !needsSignIn && !season && (
        <div className="mt-6 rounded-2xl border border-border bg-card/40 p-6 text-center text-sm text-muted-foreground">
          Gerade läuft keine Saison.
        </div>
      )}

      {!loading && !loadError && !needsSignIn && season && (
        <>
          {/* Eigener Stand */}
          <section className="alo-season-progress">
            <div className="flex items-center gap-4">
              <span className="classic-only text-5xl">{LEAGUES[myLeagueIdx]?.icon}</span>
              <Medal className="sport-only h-10 w-10 text-primary" />
              <div className="min-w-0 flex-1">
                <div className="text-lg font-bold">
                  {myScore ? `${LEAGUES[myLeagueIdx]?.label}-Liga` : "Dein Saisonstand"}
                </div>
                <div className="text-xs text-muted-foreground">
                  {myScore
                    ? `${myPoints.toLocaleString("de-DE")} Punkte · Platz ${myRank}`
                    : "Noch keine Platzierung"}{" "}
                  ·{" "}
                  <span className="whitespace-nowrap">
                    noch {daysLeft} {daysLeft === 1 ? "Tag" : "Tage"}
                  </span>
                </div>
              </div>
              <div className="rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                <>
                  <span className="classic-only">🪙 </span>
                  <Coins className="sport-only mr-1 inline h-3.5 w-3.5" />
                  {coins}
                </>
              </div>
            </div>
            <a
              className="alo-season-open-shop"
              href="#social-rewards"
              onClick={() => setRewardsOpen(true)}
            >
              Belohnungen ansehen
            </a>
            {myScore && nextLeague && (
              <>
                <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{
                      width: `${Math.min(100, (myPoints / nextLeague.min) * 100)}%`,
                    }}
                  />
                </div>
                <div className="mt-1 text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                  Noch {Math.max(0, nextLeague.min - myPoints).toLocaleString("de-DE")} Punkte bis{" "}
                  {nextLeague.label}
                </div>
              </>
            )}

            {myScore && (
              <details className="alo-season-fold alo-season-share">
                <summary>Saisonstand teilen</summary>
                <ShareCard
                  label="Saison-Stand teilen"
                  stats={{
                    title: season.name,
                    headline: `${myPoints.toLocaleString("de-DE")} Punkte`,
                    subline: `${LEAGUES[myLeagueIdx]?.label}-Liga`,
                    rows: [
                      { label: "Platz", value: myRank > 0 ? `#${myRank}` : "—" },
                      { label: "Liga", value: LEAGUES[myLeagueIdx]?.label ?? "Bronze" },
                      { label: "Tage übrig", value: `${daysLeft}` },
                    ],
                  }}
                />
              </details>
            )}
          </section>

          {scores.length > 0 && (
            <details className="alo-season-fold">
              <summary>Saison-Podium</summary>
              <ol className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {scores.slice(0, 3).map((s, i) => (
                  <li
                    key={s.user_id}
                    className={`rounded-2xl border p-4 ${s.user_id === userId ? "border-primary/50 bg-primary/10" : "border-border bg-card/60"}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground">
                        Platz {i + 1}
                      </span>
                      <Trophy className="h-5 w-5 text-primary" />
                    </div>
                    <div
                      className="mt-4 truncate text-base font-bold"
                      title={names[s.user_id] ?? "Athlet"}
                    >
                      {names[s.user_id] ?? "Athlet"}
                      {s.user_id === userId ? " · Du" : ""}
                    </div>
                    <div className="mt-1 text-sm font-semibold tabular-nums text-primary">
                      {s.points.toLocaleString("de-DE")} Punkte
                    </div>
                  </li>
                ))}
              </ol>
            </details>
          )}
          {/* Rangliste */}
          <details className="alo-season-fold">
            <summary>Saison-Rangliste ({scores.length})</summary>
            <div className="space-y-2">
              {scores.length === 0 && (
                <div className="rounded-2xl border border-border bg-card/40 p-4 text-center text-sm text-muted-foreground">
                  Noch keine Punkte. Trainiere und eröffne die Saison.
                </div>
              )}
              {scores.map((s, i) => (
                <div
                  key={s.user_id}
                  data-self={s.user_id === userId}
                  className={`flex items-center gap-3 rounded-2xl border p-3 ${
                    s.user_id === userId
                      ? "border-primary/40 bg-primary/10"
                      : "border-border bg-card/50"
                  }`}
                >
                  <span className="w-6 text-sm font-bold tabular-nums text-muted-foreground">
                    {i + 1}
                  </span>
                  <span className="classic-only text-lg">
                    {LEAGUES.find((l) => l.id === s.league)?.icon ?? "🥉"}
                  </span>
                  <Medal className="sport-only h-4 w-4 text-primary" />
                  <span
                    className="min-w-0 flex-1 truncate text-sm font-medium"
                    title={names[s.user_id] ?? "Athlet"}
                  >
                    {names[s.user_id] ?? "Athlet"}
                  </span>
                  <span className="text-sm font-semibold tabular-nums">
                    {s.points.toLocaleString("de-DE")}
                  </span>
                </div>
              ))}
            </div>
          </details>

          {/* Shop */}
          <details
            id="social-rewards"
            className="alo-season-fold"
            open={rewardsOpen}
            onToggle={(event) => setRewardsOpen(event.currentTarget.open)}
          >
            <summary>Belohnungs-Shop · {coins} Münzen</summary>
            <div className="social-budget">
              <strong>{coins} Münzen</strong>
              <button
                className="social-chip"
                type="button"
                aria-pressed={affordable}
                onClick={() => setAffordable(!affordable)}
              >
                Nur bezahlbare
              </button>
            </div>
            {affordable &&
              !items.some(
                (item) =>
                  item.cost <= coins && (!owned.includes(item.id) || item.kind === "streak_freeze"),
              ) && (
                <p role="status">Aktuell gibt es für dein Guthaben keine weiteren Belohnungen.</p>
              )}{" "}
            {hint && <p className="mb-2 text-center text-xs text-muted-foreground">{hint}</p>}
            <div className="space-y-2">
              {items.map((item) => {
                const has = owned.includes(item.id) && item.kind !== "streak_freeze";
                if (affordable && (has || coins < item.cost)) return null;
                return (
                  <div
                    key={item.id}
                    data-owned={has}
                    className="flex items-center gap-3 rounded-2xl border border-border bg-card/50 p-3"
                  >
                    <span className="classic-only text-2xl">{item.icon}</span>
                    <ShoppingBag className="sport-only h-6 w-6 text-primary" />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold">{item.name}</div>
                      {!has && coins < item.cost && (
                        <small className="block text-muted-foreground">
                          Noch {item.cost - coins} Münzen
                        </small>
                      )}
                      <div className="break-words text-[11px] leading-relaxed text-muted-foreground">
                        {item.description}
                      </div>
                    </div>
                    <button
                      onClick={() => buy(item)}
                      disabled={has || busy !== null || coins < item.cost}
                      className="shrink-0 rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-40"
                    >
                      {has ? (
                        "Aktiv"
                      ) : busy === item.id ? (
                        "…"
                      ) : (
                        <>
                          <span className="classic-only">🪙 </span>
                          <Coins className="sport-only mr-1 inline h-3.5 w-3.5" />
                          {item.cost}
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-center text-[11px] text-muted-foreground">
              Münzen bekommst du automatisch für jedes Training.
            </p>
          </details>
        </>
      )}
    </main>
  );
}
