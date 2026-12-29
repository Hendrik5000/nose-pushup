import { useCallback, useEffect, useRef, useState } from "react";
import { addFix, breakTrack, emptyTrack, MAX_ACCURACY_M, type RunTrack } from "@/lib/run-track";
import { readRunDraft, writeRunDraft } from "@/lib/run-draft";

export type RunPhase = "idle" | "running" | "paused";
type Gps = { ready: boolean; accuracy: number | null; problem: string | null };

const NO_GPS: Gps = { ready: false, accuracy: null, problem: null };
const DENIED =
  "Alo darf deinen Standort nicht nutzen. Erlaube den Standort für Alo in den Einstellungen deines Browsers oder Handys.";
/** How often an open run is written to the device. */
const KEEP_EVERY_MS = 5_000;

/**
 * Records a run: position, time and distance. An open run is kept on the device. Whoever leaves
 * the page or loses it finds the run paused when they come back.
 */
export function useRunRecorder(userId: string) {
  const [kept] = useState(() => readRunDraft(userId));
  const [phase, setPhase] = useState<RunPhase>(kept ? "paused" : "idle");
  const [resumed, setResumed] = useState(Boolean(kept));
  const [goal, setGoalState] = useState(kept?.goal ?? 0);
  const [elapsed, setElapsed] = useState(kept?.elapsed ?? 0);
  const [gps, setGps] = useState<Gps>(NO_GPS);
  const [track, setTrack] = useState<RunTrack>(() =>
    kept
      ? breakTrack({ ...emptyTrack(), points: kept.points, distance: kept.distance })
      : emptyTrack(),
  );

  /** What the callbacks of the device need at once, not only after the next render. */
  const live = useRef({
    phase: phase as RunPhase,
    track,
    goal,
    startedAt: kept?.startedAt ?? 0,
    /** Time run before the current stretch. */
    before: kept?.elapsed ?? 0,
    since: 0,
    keptAt: 0,
  });
  const watch = useRef<number | null>(null);

  // An open run that is too old to go on with must not leave its route on the device.
  useEffect(() => {
    if (!kept) writeRunDraft(userId, null);
  }, [kept, userId]);

  const elapsedNow = useCallback(() => {
    const { phase: now, before, since } = live.current;
    return now === "running" ? before + Math.max(0, Date.now() - since) : before;
  }, []);

  const keep = useCallback(() => {
    const { phase: now, track: current, startedAt, goal: aim } = live.current;
    if (now === "idle") return;
    live.current.keptAt = Date.now();
    writeRunDraft(userId, {
      startedAt,
      elapsed: elapsedNow(),
      distance: current.distance,
      points: current.points,
      goal: aim,
    });
  }, [userId, elapsedNow]);

  const enter = useCallback((next: RunPhase) => {
    live.current.phase = next;
    setPhase(next);
  }, []);
  const show = useCallback((next: RunTrack) => {
    if (next === live.current.track) return;
    live.current.track = next;
    setTrack(next);
  }, []);
  const stopGps = useCallback(() => {
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
    watch.current = null;
  }, []);

  const pause = useCallback(() => {
    if (live.current.phase !== "running") return;
    live.current.before = elapsedNow();
    stopGps();
    show(breakTrack(live.current.track));
    enter("paused");
    setElapsed(live.current.before);
    setGps(NO_GPS);
    keep();
  }, [elapsedNow, enter, keep, show, stopGps]);

  /** Starts the clock and the positions, for a new run and after a break. */
  const go = useCallback(() => {
    setGps(NO_GPS);
    setResumed(false);
    live.current.since = Date.now();
    enter("running");
    watch.current = navigator.geolocation.watchPosition(
      ({ coords: { latitude, longitude, accuracy } }) => {
        if (live.current.phase !== "running") return;
        const usable = accuracy <= MAX_ACCURACY_M;
        setGps((last) => ({ ready: last.ready || usable, accuracy, problem: null }));
        const fix = { lat: latitude, lon: longitude, accuracy, t: Date.now() };
        show(addFix(live.current.track, fix, elapsedNow()));
        if (Date.now() - live.current.keptAt > KEEP_EVERY_MS) keep();
      },
      ({ code }) => {
        // 1: not allowed. Anything else may pass, and the clock goes on.
        if (code !== 1) return;
        if (live.current.track.points.length) pause();
        else {
          stopGps();
          enter("idle");
          setElapsed(0);
          live.current.before = 0;
          writeRunDraft(userId, null);
        }
        setGps({ ...NO_GPS, problem: DENIED });
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 },
    );
    keep();
  }, [elapsedNow, enter, keep, pause, show, stopGps, userId]);

  const start = useCallback(() => {
    if (live.current.phase !== "idle") return;
    if (!("geolocation" in navigator)) {
      setGps({ ...NO_GPS, problem: "Dein Gerät kann seinen Standort nicht bestimmen." });
      return;
    }
    show(emptyTrack());
    setElapsed(0);
    Object.assign(live.current, { startedAt: Date.now(), before: 0 });
    go();
  }, [go, show]);

  const togglePause = useCallback(() => {
    if (live.current.phase === "running") pause();
    else if (live.current.phase === "paused") go();
  }, [go, pause]);

  /** Ends the run and hands over what was measured. */
  const stop = useCallback(() => {
    const result = {
      startedAt: live.current.startedAt,
      elapsed: elapsedNow(),
      distance: live.current.track.distance,
      points: live.current.track.points,
    };
    stopGps();
    enter("idle");
    live.current.before = 0;
    show(emptyTrack());
    setElapsed(0);
    setResumed(false);
    setGps(NO_GPS);
    writeRunDraft(userId, null);
    return result;
  }, [elapsedNow, enter, show, stopGps, userId]);

  const setGoal = useCallback(
    (km: number) => {
      live.current.goal = km;
      setGoalState(km);
      keep();
    },
    [keep],
  );

  useEffect(() => {
    if (phase !== "running") return;
    const id = window.setInterval(() => setElapsed(elapsedNow()), 500);
    return () => window.clearInterval(id);
  }, [phase, elapsedNow]);

  // A locked screen stops the positions, so it stays on as long as the run goes on.
  const [awake, setAwake] = useState(false);
  useEffect(() => {
    if (phase !== "running" || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let over = false;
    const hold = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const got = await navigator.wakeLock.request("screen");
        if (over) return void got.release();
        lock = got;
        setAwake(true);
      } catch {
        // Low battery or switched off by the device.
        setAwake(false);
      }
    };
    void hold();
    document.addEventListener("visibilitychange", hold);
    return () => {
      over = true;
      document.removeEventListener("visibilitychange", hold);
      setAwake(false);
      void lock?.release().catch(() => undefined);
    };
  }, [phase]);

  // Before the page goes away for good, by reload or by leaving it.
  useEffect(() => {
    window.addEventListener("pagehide", keep);
    return () => {
      window.removeEventListener("pagehide", keep);
      if (live.current.phase === "running") {
        live.current.before = elapsedNow();
        live.current.phase = "paused";
        keep();
      }
      stopGps();
    };
  }, [elapsedNow, keep, stopGps]);

  return { phase, resumed, track, elapsed, gps, awake, goal, setGoal, start, togglePause, stop };
}
