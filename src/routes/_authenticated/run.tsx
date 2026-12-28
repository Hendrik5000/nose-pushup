import "@/alo-run-compact.css";
import { DesignView } from "@/components/DesignView";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { LoadProblem, LoadWaiting } from "@/components/alo/LoadProblem";
import { saveOrQueue } from "@/lib/offline-queue";
import { AppPageHeader } from "@/components/alo/AppPageHeader";
import { Footprints, MapPin, Pause, Play, Square } from "lucide-react";
import { formatDecimal } from "@/lib/format-number";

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

/** A finished run that could not be saved, neither online nor on the device. */
type UnsavedRun = Record<string, unknown> & { id: string; distance_m: number };

function RunPage() {
  // Known without asking the server: a run mostly ends outdoors, often without a connection.
  const { user } = Route.useRouteContext();
  const [target, setTarget] = useState(0);
  const [active, setActive] = useState(false);
  const [paused, setPaused] = useState(false);
  const [distance, setDistance] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [gpsFix, setGpsFix] = useState(false);
  const [runs, setRuns] = useState<RunRow[]>([]);
  const [runsLoading, setRunsLoading] = useState(true);
  const [runsError, setRunsError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [unsavedRun, setUnsavedRun] = useState<UnsavedRun | null>(null);
  const [saveNote, setSaveNote] = useState<string | null>(null);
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

  // While a run is being recorded the dock is away, so a stray tap cannot end it.
  useEffect(() => {
    if (!active) return;
    document.documentElement.dataset.aloRunning = "true";
    return () => {
      delete document.documentElement.dataset.aloRunning;
    };
  }, [active]);

  const loadRuns = async () => {
    setRunsLoading(true);
    setRunsError(false);
    try {
      const { data, error } = await supabase
        .from("runs")
        .select("id, distance_m, duration_ms, calories, created_at")
        .order("created_at", { ascending: false })
        .limit(10);
      if (error) throw error;
      setRuns((data ?? []) as RunRow[]);
    } catch {
      setRunsError(true);
    } finally {
      setRunsLoading(false);
    }
  };

  useEffect(() => {
    void loadRuns();
    (async () => {
      const { data: p } = await supabase
        .from("profiles")
        .select("weight_kg")
        .eq("id", user.id)
        .maybeSingle();
      if (p?.weight_kg) setWeight(Number(p.weight_kg));
    })();
  }, [user.id]);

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
    setSaveNote(null);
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

  const saveRun = async (run: UnsavedRun) => {
    setSaving(true);
    setSaveNote(null);
    const { queued, error } = await saveOrQueue("runs", run);
    setUnsavedRun(error ? run : null);
    if (!error)
      setSaveNote(
        queued
          ? "Auf diesem Gerät gespeichert. Alo überträgt den Lauf, sobald die Verbindung wieder da ist."
          : "Lauf gespeichert.",
      );
    setSaving(false);
    if (!error && !queued) void loadRuns();
  };

  const finish = async () => {
    stopWatch();
    const total = paused
      ? accumulated.current
      : accumulated.current + (Date.now() - startTs.current);
    setActive(false);
    setPaused(false);
    if (distance < 10) {
      setElapsed(total);
      setSaveNote("Unter 10 Metern speichert Alo keinen Lauf.");
      return;
    }
    const km = distance / 1000;
    const run: UnsavedRun = {
      // Fixed from the start, so another attempt cannot save the same run twice.
      id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
      user_id: user.id,
      distance_m: Math.round(distance),
      duration_ms: Math.round(total),
      calories: Math.round(km * weight * 1.036),
      path: points.current.slice(-500),
    };
    setDistance(0);
    setElapsed(0);
    setGpsFix(false);
    await saveRun(run);
  };

  /** Says what became of the last run; a run that is still open can be saved again. */
  const saveStatus =
    unsavedRun && !saving ? (
      <LoadProblem onRetry={() => void saveRun(unsavedRun)}>
        Dein Lauf über {formatDecimal(unsavedRun.distance_m / 1000, 2)} km ist noch nicht
        gespeichert. Lass diese Seite offen und versuche es erneut.
      </LoadProblem>
    ) : (
      <p role="status" className="alo-run-saved text-sm text-muted-foreground">
        {saveNote}
      </p>
    );

  const km = distance / 1000;
  const paceMinPerKm = km > 0.02 ? elapsed / 60000 / km : 0;
  const kcal = Math.round(km * weight * 1.036);

  const distanceGoal = (
    <details
      className="alo-run-disclosure alo-run-goal"
      open={active && target > 0 ? true : undefined}
    >
      <summary>
        Distanzziel <span>{target > 0 ? target + " km" : "Frei"}</span>
      </summary>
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
        {active && target === 0 && <p>Kein Distanzziel gesetzt.</p>}
      </div>
    </details>
  );

  const runHistory = (id: string) => (
    <details id={id} data-nav-target="run-history" className="alo-run-disclosure alo-run-history">
      <summary>
        Letzte Läufe{" "}
        <span>{runsLoading ? "Lädt…" : runsError ? "Nicht verfügbar" : runs.length}</span>
      </summary>
      <div className="alo-run-history-body">
        {runsLoading && (
          <LoadWaiting onRetry={() => void loadRuns()}>Läufe werden geladen …</LoadWaiting>
        )}
        {runsError && (
          <LoadProblem onRetry={() => void loadRuns()}>
            Deine Läufe konnten nicht geladen werden.
          </LoadProblem>
        )}
        {!runsLoading && !runsError && runs.length === 0 && <p>Noch kein Lauf aufgezeichnet.</p>}
        {runs.length > 0 && (
          <ul data-rise>
            {runs.map((r) => (
              <li key={r.id}>
                <span>
                  <strong>{formatDecimal(r.distance_m / 1000, 2)} km</strong>
                  <small>{new Date(r.created_at).toLocaleString("de-DE")}</small>
                </span>
                <span>
                  <strong>{fmtTime(r.duration_ms)}</strong>
                  <small>{r.calories} kcal</small>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
  const runHeader = (
    <AppPageHeader
      title="Laufen"
      actions={
        <span className="alo-run-status" data-active={active || undefined}>
          {active ? (gpsFix ? "GPS bereit" : "GPS sucht") : "Bereit"}
        </span>
      }
    />
  );

  return (
    <>
      <DesignView variant="sport">
        <main className="sport-only alo-run-page mx-auto flex min-h-[100dvh] w-full max-w-2xl flex-col gap-7 px-5 py-6 sm:px-8">
          {runHeader}
          <section
            id="run-console"
            data-nav-target="run-console"
            aria-label="Laufkonsole"
            className="alo-run-console sport-focus-card text-center"
          >
            <div className="alo-run-distance">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                <Footprints size={15} /> Distanz
              </div>
              <div className="alo-run-distance-number font-display font-bold tabular-nums tracking-tight">
                {formatDecimal(km, 2)}
                <span className="ml-2 text-xl font-semibold text-muted-foreground">km</span>
              </div>
            </div>
            <div className="run-stat-grid mt-3 grid grid-cols-3 gap-2">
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
            {saveStatus}
            {distanceGoal}
          </section>
          {active && !gpsFix && !gpsError && (
            <div className="rounded-2xl border border-yellow-500/30 bg-yellow-500/8 p-4 text-center text-sm text-yellow-400">
              Warte auf GPS-Signal. Geh ins Freie, um die Genauigkeit zu verbessern.
            </div>
          )}
          {runHistory("run-history")}
        </main>
      </DesignView>
      <DesignView variant="classic">
        <main className="classic-only alo-run-page mx-auto flex min-h-[100dvh] w-full max-w-md flex-col px-5 pt-6">
          {runHeader}

          <section
            id="run-console-classic"
            data-nav-target="run-console"
            aria-label="Laufkonsole"
            className="alo-run-console mt-4 text-center"
          >
            <div className="text-xs text-muted-foreground">Distanz</div>
            <div className="alo-run-distance-number font-display font-bold tabular-nums">
              {formatDecimal(km, 2)}
              <span className="ml-1 text-lg font-medium text-muted-foreground">km</span>
            </div>

            <div className="run-stat-grid mt-3 grid grid-cols-3 gap-2">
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
                <p className="text-xs text-muted-foreground">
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
            {saveStatus}
            {distanceGoal}
          </section>

          {/* GPS quality hint — shown before first fix */}
          {active && !gpsFix && !gpsError && (
            <div className="mt-3 rounded-2xl border border-yellow-500/30 bg-yellow-500/8 p-3 text-center text-xs text-yellow-400">
              Warte auf GPS-Signal… Geh ins Freie für bessere Genauigkeit.
            </div>
          )}

          {runHistory("run-history-classic")}
        </main>
      </DesignView>
    </>
  );
}

function Metric({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="run-metric rounded-2xl border border-border bg-background/40 px-2 py-3">
      <div className="run-metric-label text-xs text-muted-foreground">{label}</div>
      <div className="run-metric-value mt-1 text-lg font-semibold tabular-nums">
        {value}
        {unit && <span className="text-[10px] text-muted-foreground">{unit}</span>}
      </div>
    </div>
  );
}
