import { DesignView } from "@/components/DesignView";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { saveOrQueue } from "@/lib/offline-queue";
import { AloHomeLink } from "@/components/AloHomeLink";
import { SportPageIntro, SportSectionLabel } from "@/components/SportPageIntro";
import { Activity, Footprints, MapPin, Pause, Play, Square } from "lucide-react";

export const Route = createFileRoute("/_authenticated/run")({
  head: () => ({
    meta: [
      { title: "Lauf aufzeichnen — Alo" },
      {
        name: "description",
        content:
          "Zeichne deine Läufe per GPS auf: Distanz, Tempo, Dauer und Kalorien in einer Ansicht.",
      },
      { property: "og:title", content: "Lauf aufzeichnen — Alo" },
      { property: "og:description", content: "GPS-Lauftracking mit Distanz, Tempo und Kalorien." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: RunPage,
});

type Point = { lat: number; lon: number; t: number };
type RunRow = {
  id: string;
  distance_m: number;
  duration_ms: number;
  calories: number;
  created_at: string;
};

/** Haversine distance in metres between two GPS points. */
function haversine(a: Point, b: Point): number {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const la1 = (a.lat * Math.PI) / 180;
  const la2 = (b.lat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Simple exponential moving average smoother for GPS coordinates. */
function ema(prev: number, next: number, alpha = 0.3): number {
  return alpha * next + (1 - alpha) * prev;
}

function fmtTime(ms: number) {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return (h > 0 ? `${h}:` : "") + `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

function RunPage() {
  const [target, setTarget] = useState(0);
  const [active, setActive] = useState(false);
  const [paused, setPaused] = useState(false);
  const [distance, setDistance] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [gpsFix, setGpsFix] = useState(false);
  const [runs, setRuns] = useState<RunRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [weight, setWeight] = useState<number>(75);

  const points = useRef<Point[]>([]);
  const smoothed = useRef<{ lat: number; lon: number } | null>(null);
  const watchId = useRef<number | null>(null);
  const startTs = useRef<number>(0);
  const accumulated = useRef<number>(0);
  const pausedRef = useRef(false);
  const lastPointTs = useRef<number>(0);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  const loadRuns = async () => {
    const { data } = await supabase
      .from("runs")
      .select("id, distance_m, duration_ms, calories, created_at")
      .order("created_at", { ascending: false })
      .limit(10);
    setRuns((data ?? []) as RunRow[]);
  };

  useEffect(() => {
    void loadRuns();
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return;
      const { data: p } = await supabase
        .from("profiles")
        .select("weight_kg")
        .eq("id", u.user.id)
        .maybeSingle();
      if (p?.weight_kg) setWeight(Number(p.weight_kg));
    })();
  }, []);

  useEffect(() => {
    if (!active || paused) return;
    const id = window.setInterval(() => {
      setElapsed(accumulated.current + (Date.now() - startTs.current));
    }, 500);
    return () => window.clearInterval(id);
  }, [active, paused]);

  const start = () => {
    if (!("geolocation" in navigator)) {
      setGpsError("Dein Gerät unterstützt kein GPS.");
      return;
    }
    setGpsError(null);
    setGpsFix(false);
    points.current = [];
    smoothed.current = null;
    lastPointTs.current = 0;
    setDistance(0);
    setElapsed(0);
    accumulated.current = 0;
    startTs.current = Date.now();
    setActive(true);
    setPaused(false);

    watchId.current = navigator.geolocation.watchPosition(
      (pos) => {
        const acc = pos.coords.accuracy;
        setAccuracy(acc);

        // ── Quality gates ──────────────────────────────────────────────
        // 1. Skip low-accuracy readings (>25 m is too noisy for short segments)
        if (acc > 25) return;
        setGpsFix(true);

        if (pausedRef.current) return;

        const now = Date.now();
        // 2. Minimum 3 s between accepted points (avoids GPS oscillation noise)
        if (now - lastPointTs.current < 3000) return;

        // 3. Smooth coordinates with EMA to reduce GPS jitter
        const rawLat = pos.coords.latitude;
        const rawLon = pos.coords.longitude;
        if (!smoothed.current) {
          smoothed.current = { lat: rawLat, lon: rawLon };
        } else {
          smoothed.current = {
            lat: ema(smoothed.current.lat, rawLat),
            lon: ema(smoothed.current.lon, rawLon),
          };
        }

        const p: Point = { lat: smoothed.current.lat, lon: smoothed.current.lon, t: now };
        const last = points.current[points.current.length - 1];

        if (last) {
          const d = haversine(last, p);
          const dtSec = (now - last.t) / 1000;

          // 4. Implied speed sanity check: skip if > 10 m/s (~36 km/h, generous for sprinting)
          //    and skip if < 0.5 m (pure noise / standing still)
          const impliedSpeed = dtSec > 0 ? d / dtSec : 0;
          if (d < 0.5) return; // standing still / noise
          if (impliedSpeed > 10) return; // GPS jump — teleportation

          // 5. Double-check with device speed if available (more accurate than calculated)
          const deviceSpeed = pos.coords.speed; // m/s, null if unavailable
          if (deviceSpeed !== null && deviceSpeed > 10) return;

          setDistance((x) => x + d);
        }

        points.current.push(p);
        lastPointTs.current = now;
      },
      (err) => setGpsError(err.message || "GPS-Zugriff verweigert."),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
    );
  };

  const togglePause = () => {
    if (paused) {
      startTs.current = Date.now();
      setPaused(false);
    } else {
      accumulated.current += Date.now() - startTs.current;
      setPaused(true);
    }
  };

  const stopWatch = () => {
    if (watchId.current !== null) {
      navigator.geolocation.clearWatch(watchId.current);
      watchId.current = null;
    }
  };

  useEffect(() => stopWatch, []);

  const finish = async () => {
    stopWatch();
    const total = paused
      ? accumulated.current
      : accumulated.current + (Date.now() - startTs.current);
    setActive(false);
    setPaused(false);
    if (distance < 10) {
      setElapsed(total);
      return;
    }
    setSaving(true);
    const { data: u } = await supabase.auth.getUser();
    if (u.user) {
      const km = distance / 1000;
      const calories = Math.round(km * weight * 1.036);
      await saveOrQueue("runs", {
        user_id: u.user.id,
        distance_m: Math.round(distance),
        duration_ms: Math.round(total),
        calories,
        path: points.current.slice(-500),
      });
      await loadRuns();
    }
    setSaving(false);
    setDistance(0);
    setElapsed(0);
    setGpsFix(false);
  };

  const km = distance / 1000;
  const paceMinPerKm = km > 0.02 ? elapsed / 60000 / km : 0;
  const kcal = Math.round(km * weight * 1.036);

  const distanceGoal = (
    <div className="fit-goal">
      <div role="group" aria-label="Distanzziel">
        {[0, 3, 5, 10].map((n) => (
          <button type="button" key={n} aria-pressed={target === n} onClick={() => setTarget(n)}>
            {n ? n + " km" : "Frei"}
          </button>
        ))}
      </div>
      {target > 0 && (
        <>
          <progress aria-label="Distanzfortschritt" value={Math.min(target, km)} max={target} />
          <p>
            {km >= target
              ? "Ziel erreicht"
              : "Noch " +
                (target - km).toLocaleString("de-DE", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                }) +
                " km"}
          </p>
        </>
      )}
    </div>
  );
  return (
    <>
      <DesignView variant="sport">
        <main className="sport-only alo-run-page mx-auto flex min-h-[100dvh] w-full max-w-2xl flex-col gap-7 px-5 py-6 sm:px-8">
          <SportPageIntro
            eyebrow="ENDURANCE · OUTDOOR"
            title="Dein Lauf. Dein Tempo."
            description="GPS-gestütztes Training mit Echtzeitdistanz, Pace und sauberem Laufprotokoll."
          >
            <AloHomeLink />
            <span
              className={`inline-flex items-center gap-2 rounded-2xl border px-4 py-3 text-xs font-semibold uppercase tracking-[0.12em] ${active ? "border-primary/40 bg-primary/10 text-primary" : "border-border bg-card/50 text-muted-foreground"}`}
            >
              <span
                className={`h-2 w-2 rounded-full ${active ? (gpsFix ? "bg-primary" : "animate-pulse bg-yellow-400") : "bg-muted-foreground/50"}`}
              />
              {active ? (gpsFix ? "GPS bereit" : "GPS sucht") : "Bereit"}
            </span>
          </SportPageIntro>
          <section
            id="run-console"
            data-nav-target="run-console"
            className="sport-focus-card rounded-[2rem] border border-border bg-card/70 p-5 text-center sm:p-8"
          >
            <SportSectionLabel number="01">Laufkonsole</SportSectionLabel>
            <div className="mt-6 rounded-3xl border border-primary/20 bg-gradient-to-b from-primary/10 to-transparent px-5 py-8">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">
                <Footprints size={15} /> Distanz
              </div>
              <div className="mt-2 font-display text-7xl font-bold tabular-nums tracking-tight sm:text-8xl">
                {km.toFixed(2)}
                <span className="ml-2 text-xl font-semibold text-muted-foreground">km</span>
              </div>
            </div>
            {distanceGoal}
            <div className="run-stat-grid mt-4 grid grid-cols-3 gap-3">
              <Metric label="Zeit" value={fmtTime(elapsed)} />
              <Metric
                label="Pace"
                value={
                  paceMinPerKm > 0
                    ? `${Math.floor(paceMinPerKm)}:${String(Math.round((paceMinPerKm % 1) * 60)).padStart(2, "0")}`
                    : "—"
                }
                unit="/km"
              />
              <Metric label="Energie" value={String(kcal)} unit="kcal" />
            </div>
            {gpsError && (
              <p role="alert" data-studio-detail="gps" className="mt-4 text-sm text-destructive">
                {gpsError}
              </p>
            )}
            {active && (
              <div className="mt-4 flex items-center justify-center gap-2 text-xs text-muted-foreground">
                <MapPin size={15} />
                {gpsFix
                  ? accuracy !== null
                    ? `GPS-Genauigkeit ±${Math.round(accuracy)} m`
                    : "GPS bereit"
                  : "GPS-Signal wird gesucht …"}
              </div>
            )}
            {!active ? (
              <button
                onClick={start}
                disabled={saving}
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-primary px-4 py-5 text-base font-bold text-primary-foreground disabled:opacity-60"
              >
                <Play size={18} />
                {saving ? "Speichere …" : "Lauf starten"}
              </button>
            ) : (
              <div className="mt-6 grid grid-cols-2 gap-3">
                <button
                  onClick={togglePause}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-border bg-secondary px-4 py-4 text-sm font-bold"
                >
                  {paused ? <Play size={17} /> : <Pause size={17} />}
                  {paused ? "Fortsetzen" : "Pause"}
                </button>
                <button
                  onClick={finish}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-accent px-4 py-4 text-sm font-bold text-accent-foreground"
                >
                  <Square size={16} />
                  Beenden
                </button>
              </div>
            )}
          </section>
          {active && !gpsFix && !gpsError && (
            <div className="rounded-2xl border border-yellow-500/30 bg-yellow-500/8 p-4 text-center text-sm text-yellow-400">
              Warte auf GPS-Signal. Geh ins Freie, um die Genauigkeit zu verbessern.
            </div>
          )}
          <section id="run-history" data-nav-target="run-history" className="space-y-4">
            <SportSectionLabel number="02">Deine letzten Läufe</SportSectionLabel>
            {runs.length === 0 ? (
              <p className="rounded-3xl border border-border bg-card/50 p-6 text-sm text-muted-foreground">
                Noch kein Lauf aufgezeichnet.
              </p>
            ) : (
              <ul className="space-y-3">
                {runs.map((r) => (
                  <li
                    key={r.id}
                    className="flex items-center justify-between gap-4 rounded-3xl border border-border bg-card/50 p-5"
                  >
                    <div className="flex items-center gap-4">
                      <span className="grid h-11 w-11 place-items-center rounded-2xl bg-primary/10 text-primary">
                        <Activity size={21} />
                      </span>
                      <div>
                        <div className="text-lg font-bold tabular-nums">
                          {(r.distance_m / 1000).toFixed(2)} km
                        </div>
                        <div className="mt-1 text-xs text-muted-foreground">
                          {new Date(r.created_at).toLocaleString("de-DE")}
                        </div>
                      </div>
                    </div>
                    <div className="text-right text-sm text-muted-foreground">
                      <div className="font-semibold tabular-nums text-foreground">
                        {fmtTime(r.duration_ms)}
                      </div>
                      <div className="mt-1 tabular-nums">{r.calories} kcal</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </main>
      </DesignView>
      <DesignView variant="classic">
        <main className="classic-only alo-run-page mx-auto flex min-h-[100dvh] w-full max-w-md flex-col px-5 pt-6">
          <header className="flex items-center justify-between">
            <AloHomeLink className="px-2 text-[10px]" />
            <span className="text-xs uppercase tracking-[0.25em] text-muted-foreground">
              Laufen
            </span>
            <span className="w-12" />
          </header>

          <section
            id="run-console-classic"
            data-nav-target="run-console"
            className="mt-6 rounded-3xl border border-border bg-card/60 p-6 text-center backdrop-blur"
          >
            <div className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground">
              Distanz
            </div>
            <div className="mt-1 font-display text-6xl font-bold tabular-nums">
              {km.toFixed(2)}
              <span className="ml-1 text-lg font-medium text-muted-foreground">km</span>
            </div>

            {distanceGoal}
            <div className="mt-5 grid grid-cols-3 gap-3">
              <Metric label="Zeit" value={fmtTime(elapsed)} />
              <Metric
                label="Pace"
                value={
                  paceMinPerKm > 0
                    ? `${Math.floor(paceMinPerKm)}:${String(Math.round((paceMinPerKm % 1) * 60)).padStart(2, "0")}`
                    : "—"
                }
                unit="/km"
              />
              <Metric label="Kcal" value={String(kcal)} />
            </div>

            {gpsError && (
              <p role="alert" data-studio-detail="gps" className="mt-4 text-xs text-destructive">
                {gpsError}
              </p>
            )}

            {active && (
              <div className="mt-3 flex items-center justify-center gap-2">
                <div
                  className={`h-2 w-2 rounded-full ${gpsFix ? "bg-green-500" : "bg-yellow-400 animate-pulse"}`}
                />
                <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                  {gpsFix
                    ? accuracy !== null
                      ? `GPS ±${Math.round(accuracy)} m`
                      : "GPS bereit"
                    : "GPS wird gesucht…"}
                </p>
              </div>
            )}

            {!active ? (
              <button
                onClick={start}
                disabled={saving}
                className="mt-5 w-full rounded-2xl bg-primary px-4 py-4 text-base font-semibold text-primary-foreground transition active:scale-[0.98] disabled:opacity-60"
              >
                {saving ? "Speichere…" : "Lauf starten"}
              </button>
            ) : (
              <div className="mt-5 grid grid-cols-2 gap-3">
                <button
                  onClick={togglePause}
                  className="rounded-2xl border border-border bg-secondary px-4 py-4 text-sm font-semibold transition active:scale-[0.98]"
                >
                  {paused ? "Fortsetzen" : "Pause"}
                </button>
                <button
                  onClick={finish}
                  className="rounded-2xl bg-accent px-4 py-4 text-sm font-semibold text-accent-foreground transition active:scale-[0.98]"
                >
                  Beenden
                </button>
              </div>
            )}
          </section>

          {/* GPS quality hint — shown before first fix */}
          {active && !gpsFix && !gpsError && (
            <div className="mt-3 rounded-2xl border border-yellow-500/30 bg-yellow-500/8 p-3 text-center text-xs text-yellow-400">
              Warte auf GPS-Signal… Geh ins Freie für bessere Genauigkeit.
            </div>
          )}

          <section id="run-history-classic" data-nav-target="run-history" className="mt-6">
            <h2 className="mb-3 text-sm font-medium uppercase tracking-[0.2em] text-muted-foreground">
              Letzte Läufe
            </h2>
            {runs.length === 0 ? (
              <p className="rounded-2xl border border-border bg-card/40 p-4 text-sm text-muted-foreground">
                Noch kein Lauf aufgezeichnet.
              </p>
            ) : (
              <ul className="space-y-2">
                {runs.map((r) => (
                  <li
                    key={r.id}
                    className="flex items-center justify-between rounded-2xl border border-border bg-card/40 px-4 py-3"
                  >
                    <div>
                      <div className="text-base font-semibold tabular-nums">
                        {(r.distance_m / 1000).toFixed(2)} km
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {new Date(r.created_at).toLocaleString("de-DE")}
                      </div>
                    </div>
                    <div className="text-right text-xs text-muted-foreground">
                      <div className="tabular-nums">{fmtTime(r.duration_ms)}</div>
                      <div className="tabular-nums">{r.calories} kcal</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </main>
      </DesignView>
    </>
  );
}

function Metric({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="run-metric rounded-2xl border border-border bg-background/40 px-2 py-3">
      <div className="run-metric-label text-[9px] uppercase tracking-[0.2em] text-muted-foreground">
        {label}
      </div>
      <div className="run-metric-value mt-1 text-lg font-semibold tabular-nums">
        {value}
        {unit && <span className="text-[10px] text-muted-foreground">{unit}</span>}
      </div>
    </div>
  );
}
