import { View, Text, Pressable, TextInput, ScrollView, SafeAreaView } from "./Theme";
import React, { useEffect, useRef, useState } from "react";
import { Modal, Alert, AppState, NativeModules, DeviceEventEmitter } from "react-native";

import Svg, { Circle } from "react-native-svg";
import * as vault from "expo-secure-store";
import { randomUUID } from "expo-crypto";
import { db } from "./client";
import { countingMode, beginCounting, countWorkout } from "./native-counting";
import { getConfig } from "./exercises";
import { Figure } from "./Figure";
import {
  createWorkoutSession,
  startWorkoutSet,
  finishWorkoutSet,
  pauseWorkout,
  extendWorkoutRest,
  summarizeWorkout,
  validateWorkoutSearch,
  correctCompletedWorkoutSet,
} from "./workout-session";
import { formatRest } from "./rest-timer";
import { NativeLiveRestTimer } from "./NativeLiveRestTimer";
import { nativeLiveRestKey, pauseWorkoutForBackground } from "./native-workout-live-rest";
import { NativeWorkoutHealthExport } from "./NativeWorkoutHealthExport";
import {
  beginNativeWorkoutInterval,
  trackNativeWorkoutInterval,
  restoreNativeWorkoutInterval,
  nativeWorkoutWindow,
} from "./native-workout-interval";
export const accent = "#b9daff";
export const copy = { fontSize: 16, color: "white" };
export const row = { flexDirection: "row", alignItems: "center", gap: 10 };
export function Button({ title, onPress, primary = false, disabled = false }) {
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        opacity: disabled ? 0.4 : pressed ? 0.7 : 1,
        backgroundColor: primary ? accent : "#242529",
        borderRadius: 28,
        minHeight: 48,
        paddingHorizontal: 17,
        justifyContent: "center",
        alignItems: "center",
      })}
    >
      <Text style={{ fontWeight: "600", color: primary ? "#101824" : "white", fontSize: 15 }}>
        {title}
      </Text>
    </Pressable>
  );
}
export function useClock(on) {
  const [now, set] = useState(Date.now);
  useEffect(() => {
    if (!on) return;
    set(Date.now());
    const t = setInterval(() => set(Date.now()), 250);
    return () => clearInterval(t);
  }, [on]);
  return now;
}
function NumberBox({ title, value, change }) {
  return (
    <View style={{ flex: 1, gap: 6 }}>
      <Text style={{ ...copy, fontSize: 13, color: "#bbb" }}>{title}</Text>
      <TextInput
        accessibilityLabel={title}
        inputMode="numeric"
        maxLength={4}
        value={value}
        onChangeText={(x) => change(x.replace(/[^0-9]/g, ""))}
        style={{
          ...copy,
          backgroundColor: "#1e2025",
          height: 48,
          borderRadius: 14,
          textAlign: "center",
        }}
      />
    </View>
  );
}
const draftWrites = new Map();
function enqueue(key, value) {
  const prior = draftWrites.get(key) || Promise.resolve();
  const next = prior
    .catch(() => {})
    .then(() =>
      value ? vault.setItemAsync(key, JSON.stringify(value)) : vault.deleteItemAsync(key),
    );
  draftWrites.set(key, next);
  const done = () => {
    if (draftWrites.get(key) === next) draftWrites.delete(key);
  };
  next.then(done, done);
  return next;
}
export function Workout({ exercise, uid, close, saved, initialPlan }) {
  const key =
    "workout." + uid + "." + encodeURIComponent(exercise.id).replace(/[^a-zA-Z0-9_.-]/g, "_");
  const hold = exercise.unit === "seconds";
  const available = countingMode(exercise);
  const sensor = available === "motion_vertical" || available === "combo";
  const [choice, choose] = useState(
    initialPlan?.mode === "manual" || initialPlan?.mode === available
      ? initialPlan.mode
      : sensor
        ? "manual"
        : available,
  );
  const automaticLabel = {
    timer: "Stoppuhr",
    touch: "Nase",
    motion_vertical: "Sensor",
    combo: "Nase und Sprung",
  }[available];
  const [countdown, countDown] = useState(null);
  const [session, S] = useState(null),
    [sets, N] = useState(String(initialPlan?.sets ?? 1)),
    [target, T] = useState(String(initialPlan ? Math.min(initialPlan.reps, 100) : hold ? 30 : 10)),
    [rest, R] = useState(String(initialPlan?.rest ?? 60));
  const [ready, L] = useState(false),
    [busy, B] = useState(false),
    [rpe, E] = useState(null),
    [pending, P] = useState(null);
  const lock = useRef(false),
    cleared = useRef(false),
    liveRest = useRef(null);
  const mode = session ? (session.mode === available ? available : "manual") : choice;
  const automatic = mode !== "manual";
  const modeLabel = automatic ? automaticLabel : "Manuell";
  const phase = session?.phase;
  function advance(event) {
    const tick = performance.now(),
      wall = Date.now();
    S((current) =>
      trackNativeWorkoutInterval(current, countWorkout(current, exercise, event, tick, wall), wall),
    );
  }
  useEffect(() => {
    if (phase !== "active" || !sensor || !automatic) return;
    const token = randomUUID();
    let live = true;
    const subscription = DeviceEventEmitter.addListener("AloWorkoutCycle", (value) => {
      if (live && value === token && AppState.currentState === "active") advance("motion");
    });
    async function listen() {
      try {
        const ok = await NativeModules.AloWorkoutMotion.start(
          token,
          getConfig(exercise.id).motionThreshold ?? 3,
        );
        if (ok) return;
      } catch {}
      if (!live) return;
      const wall = Date.now();
      S((s) =>
        s && s.phase === "active"
          ? trackNativeWorkoutInterval(s, { ...pauseWorkout(s, wall), mode: "manual" }, wall)
          : s,
      );
      Alert.alert(
        "Bewegungssensor nicht verfügbar",
        "Das Training ist pausiert. Du kannst manuell fortsetzen.",
      );
    }
    listen();
    return () => {
      live = false;
      subscription.remove();
      try {
        NativeModules.AloWorkoutMotion.stop(token);
      } catch {}
    };
  }, [phase, sensor, automatic, exercise.id]);
  useEffect(() => {
    if (phase !== "active" || mode !== "timer") return;
    const clock = setInterval(() => advance("timer"), 100);
    return () => clearInterval(clock);
  }, [phase, mode, exercise]);
  useEffect(() => {
    if (countdown === null) return;
    const timer = setTimeout(() => {
      if (countdown > 1) countDown(countdown - 1);
      else {
        countDown(null);
        if (AppState.currentState === "active") start();
      }
    }, 1000);
    return () => clearTimeout(timer);
  }, [countdown]);
  const now = useClock(phase === "active" || phase === "rest");
  const summary = session && summarizeWorkout(session, now);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        await draftWrites.get(key);
        const raw = await vault.getItemAsync(key);
        if (!alive) return;
        if (raw) {
          const data = JSON.parse(raw);
          const restored = restoreNativeWorkoutInterval(data.session, data.time, Date.now());
          S(pauseWorkout(restored, data.time));
          P(data.pending);
          E(data.rpe);
        }
        L(true);
      } catch {
        if (alive) Alert.alert("Trainingsentwurf konnte nicht gelesen werden.");
      }
    })();
    const listener = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        countDown(null);
        const wall = Date.now();
        S((s) =>
          s
            ? trackNativeWorkoutInterval(
                s,
                pauseWorkoutForBackground(
                  s,
                  wall,
                  liveRest.current?.ownerKey === key ? liveRest.current.restKey : null,
                ),
                wall,
              )
            : null,
        );
      }
    });
    return () => {
      alive = false;
      listener.remove();
    };
  }, [key]);
  useEffect(() => {
    if (!ready || !session || cleared.current) return;
    enqueue(key, { session, pending, rpe, time: Date.now() }).catch(() =>
      Alert.alert("Trainingsentwurf konnte nicht gespeichert werden."),
    );
  }, [session, ready, pending, rpe]);
  function start() {
    const plan = validateWorkoutSearch({ sets, reps: target, rest_s: rest });
    if (!plan.sets || !plan.reps || plan.rest_s === undefined)
      return Alert.alert(
        "Plan prüfen",
        "1–20 Sätze, 1–100 pro Satz, maximal 1.000 insgesamt und 0–600 Sekunden Pause.",
      );
    if (automatic && countdown === null) {
      countDown(3);
      return;
    }
    const wall = Date.now();
    const session = startWorkoutSet(
      createWorkoutSession(
        { sets: plan.sets, reps: plan.reps, restSeconds: plan.rest_s, title: exercise.name },
        wall,
        randomUUID(),
      ),
      wall,
    );
    S(beginCounting(beginNativeWorkoutInterval(session, wall), mode, performance.now()));
  }
  function leave() {
    if (lock.current) return;
    if (!session) return close();
    const wall = Date.now();
    const paused = trackNativeWorkoutInterval(session, pauseWorkout(session, wall), wall);
    S(paused);
    enqueue(key, { session: paused, pending, rpe, time: Date.now() }).then(close, () =>
      Alert.alert("Entwurf konnte nicht gesichert werden."),
    );
  }
  async function remove() {
    cleared.current = true;
    try {
      await enqueue(key, null);
      close();
    } catch {
      cleared.current = false;
      Alert.alert("Entwurf konnte nicht entfernt werden.");
    }
  }
  async function save() {
    if (
      lock.current ||
      phase !== "completed" ||
      summary.actualReps < 1 ||
      summary.actualReps > 1000
    )
      return;
    lock.current = true;
    B(true);
    const payload = pending || {
      id: session.id,
      user_id: uid,
      exercise_id: exercise.id,
      count: summary.actualReps,
      duration_ms: summary.actualDurationMs,
      rpe,
      form_score: null,
      clean_reps: null,
      created_at: new Date().toISOString(),
    };
    try {
      P(payload);
      await enqueue(key, { session, pending: payload, rpe, time: Date.now() });
      const { data } = await db.auth.getSession();
      if (
        data.session?.user.id !== uid ||
        payload.user_id !== uid ||
        payload.exercise_id !== exercise.id
      )
        throw Error();
      const { error } = await db.from("workouts").insert(payload);
      if (error) {
        const found = await db
          .from("workouts")
          .select("id,count,exercise_id")
          .eq("id", payload.id)
          .eq("user_id", uid)
          .maybeSingle();
        if (
          found.error ||
          found.data?.count !== payload.count ||
          found.data?.exercise_id !== exercise.id
        )
          throw error;
      }
      await remove();
      saved();
    } catch {
      Alert.alert(
        "Speichern nicht bestätigt",
        "Der Entwurf bleibt erhalten. Erneut versuchen verwendet dieselbe Trainings-ID.",
      );
    } finally {
      lock.current = false;
      B(false);
    }
  }
  const resting = phase === "rest",
    finished = phase === "completed";
  const liveRestKey = nativeLiveRestKey(session, now);
  const recordedWindow = nativeWorkoutWindow(session);
  const dateTime = (ms) =>
    new Date(ms).toLocaleString("de-DE", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  const number = resting
    ? Math.max(0, Math.ceil((session.restEndsAt - now) / 1000))
    : finished
      ? summary.actualReps
      : session?.currentReps;
  const fraction = session
    ? Math.min(
        1,
        finished ? 1 : number / Math.max(1, resting ? session.plan.restSeconds : session.plan.reps),
      )
    : 0;
  return (
    <Modal visible animationType="slide" onRequestClose={leave}>
      <SafeAreaView style={{ flex: 1, backgroundColor: "#000" }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 20, gap: 18 }}
        >
          <View style={{ ...row, justifyContent: "space-between" }}>
            <Button title="Zurück" onPress={leave} disabled={busy} />
            <Text style={{ ...copy, color: accent }}>
              {session ? formatRest(Math.floor(summary.actualDurationMs / 1000)) : modeLabel}
            </Text>
          </View>
          <Text style={{ ...copy, fontSize: 28, fontWeight: "700", letterSpacing: -1 }}>
            {exercise.name}
          </Text>
          {countdown !== null ? (
            <View style={{ alignItems: "center", gap: 18 }}>
              <Figure id={exercise.id} width={205} moving />
              <Text
                accessibilityLiveRegion="polite"
                style={{ ...copy, fontSize: 38, fontWeight: "700" }}
              >
                Los in {countdown}
              </Text>
              <Button title="Abbrechen" onPress={() => countDown(null)} />
            </View>
          ) : !session ? (
            <>
              <View style={{ alignItems: "center", padding: 20 }}>
                <Figure id={exercise.id} width={205} />
              </View>
              <Text style={{ ...copy, lineHeight: 23, color: "#c4c6cc" }}>
                {automatic ? getConfig(exercise.id).idleHint : exercise.description}
              </Text>
              {sensor && (
                <Text style={{ ...copy, fontSize: 13, color: "#bbb" }}>
                  Sensor im Test · Das Handy muss sich mitbewegen. Prüfe die Anzahl vor dem
                  Speichern.
                </Text>
              )}
              {available !== "manual" && (
                <View style={{ ...row, justifyContent: "center", flexWrap: "wrap" }}>
                  <Button
                    title={automaticLabel}
                    primary={automatic}
                    onPress={() => choose(available)}
                  />
                  <Button title="Manuell" primary={!automatic} onPress={() => choose("manual")} />
                </View>
              )}
              <View style={row}>
                <NumberBox title="Sätze" value={sets} change={N} />
                <NumberBox title={hold ? "Sekunden" : "Wdh."} value={target} change={T} />
                <NumberBox title="Pause (s)" value={rest} change={R} />
              </View>
              <Button title="Training starten" primary disabled={!ready} onPress={start} />
            </>
          ) : (
            <>
              <View style={{ alignItems: "center", gap: 10 }}>
                <Text style={{ ...copy, color: accent }}>
                  {finished
                    ? "Training abgeschlossen"
                    : resting
                      ? "Satzpause"
                      : "Satz " + session.currentSet + " von " + session.plan.sets}
                </Text>
                {phase === "active" && !number && <Figure id={exercise.id} moving width={114} />}
                <Pressable
                  accessibilityLabel={modeLabel + " · Zähler " + number}
                  disabled={phase !== "active" || mode === "timer" || mode === "motion_vertical"}
                  onPressIn={
                    mode === "touch" || mode === "combo" ? () => advance("touch") : undefined
                  }
                  onPress={
                    automatic
                      ? undefined
                      : () =>
                          S((s) =>
                            summarizeWorkout(s).actualReps < 1000
                              ? { ...s, currentReps: s.currentReps + 1 }
                              : s,
                          )
                  }
                  style={{
                    width: 218,
                    height: 218,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Svg width={218} height={218} style={{ position: "absolute" }}>
                    <Circle
                      cx={109}
                      cy={109}
                      r={98}
                      stroke="#20252c"
                      strokeWidth={12}
                      fill="none"
                    />
                    <Circle
                      cx={109}
                      cy={109}
                      r={98}
                      stroke={accent}
                      strokeWidth={12}
                      fill="none"
                      strokeLinecap="round"
                      strokeDasharray={[616, 616]}
                      strokeDashoffset={616 * (1 - fraction)}
                      rotation={-90}
                      origin="109,109"
                    />
                  </Svg>
                  <Text style={{ ...copy, fontSize: 54, fontWeight: "700" }}>
                    {resting ? formatRest(number) : number}
                  </Text>
                  <Text style={{ ...copy, color: "#bbb" }}>
                    {resting
                      ? "Pause"
                      : (finished ? "Gesamt" : "Ziel " + session.plan.reps) +
                        " · " +
                        (hold ? "Sek." : "Wdh.")}
                  </Text>
                </Pressable>
              </View>
              {phase === "paused" && sensor && automatic && (
                <Button
                  title="Manuell weiterzählen"
                  onPress={() => S((s) => ({ ...s, mode: "manual" }))}
                />
              )}
              {phase === "active" && (
                <>
                  {automatic && (
                    <Text style={{ ...copy, color: accent, textAlign: "center" }}>
                      {getConfig(exercise.id).activeHint}
                    </Text>
                  )}
                  <View style={{ ...row, justifyContent: "center" }}>
                    <Button
                      title="−1"
                      onPress={() =>
                        S((s) => ({ ...s, currentReps: Math.max(0, s.currentReps - 1) }))
                      }
                    />
                    {!automatic && (
                      <NumberBox
                        title={hold ? "Sekunden eintragen" : "Wiederholungen"}
                        value={number ? String(number) : ""}
                        change={(x) =>
                          S((s) => ({
                            ...s,
                            currentReps: Math.min(
                              Number(x),
                              1000 - s.setReps.reduce((a, b) => a + b, 0),
                            ),
                          }))
                        }
                      />
                    )}
                    <Button
                      title="Pause"
                      onPress={() => {
                        const wall = Date.now();
                        S((s) =>
                          s ? trackNativeWorkoutInterval(s, pauseWorkout(s, wall), wall) : s,
                        );
                      }}
                    />
                  </View>
                  <Button
                    title="Satz abschließen"
                    primary
                    disabled={!number}
                    onPress={() => {
                      const wall = Date.now();
                      S((s) =>
                        s ? trackNativeWorkoutInterval(s, finishWorkoutSet(s, wall), wall) : s,
                      );
                    }}
                  />
                </>
              )}
              {resting && (
                <Button title="+30 Sekunden" onPress={() => S(extendWorkoutRest(session))} />
              )}
              {liveRestKey && (
                <NativeLiveRestTimer
                  key={key + ":" + liveRestKey}
                  deadline={session.restEndsAt}
                  onLiveIntent={(enabled) => {
                    if (enabled) liveRest.current = { ownerKey: key, restKey: liveRestKey };
                    else if (
                      liveRest.current?.ownerKey === key &&
                      liveRest.current.restKey === liveRestKey
                    )
                      liveRest.current = null;
                  }}
                />
              )}
              {(resting || phase === "paused") && (
                <Button
                  title={resting ? "Nächster Satz" : "Fortsetzen"}
                  primary
                  onPress={() => {
                    const wall = Date.now(),
                      tick = performance.now();
                    S((s) =>
                      s
                        ? trackNativeWorkoutInterval(
                            s,
                            beginCounting(startWorkoutSet(s, wall), mode, tick),
                            wall,
                          )
                        : s,
                    );
                  }}
                />
              )}
              {session.setReps.map((v, i) => (
                <View key={i} style={row}>
                  <Text style={{ ...copy, flex: 1 }}>
                    Satz {i + 1} · {v}
                  </Text>
                  <Button
                    title="−"
                    disabled={!!pending || v <= 1}
                    onPress={() => S(correctCompletedWorkoutSet(session, i, v - 1))}
                  />
                  <Button
                    title="+"
                    disabled={!!pending || summary.actualReps >= 1000 || (automatic && !finished)}
                    onPress={() => S(correctCompletedWorkoutSet(session, i, v + 1))}
                  />
                </View>
              ))}
              {finished && (
                <>
                  {recordedWindow && (
                    <View style={{ gap: 4 }}>
                      <Text style={{ ...copy, color: "#bbb", fontSize: 13 }}>
                        Trainingszeitfenster · inklusive Pausen
                      </Text>
                      <Text style={copy}>Beginn · {dateTime(recordedWindow.startMs)}</Text>
                      <Text style={copy}>Ende · {dateTime(recordedWindow.endMs)}</Text>
                    </View>
                  )}
                  <NativeWorkoutHealthExport
                    key={uid + ":" + session.id}
                    uid={uid}
                    session={session}
                    disabled={busy || !!pending}
                  />
                  <Text style={copy}>Wie anstrengend war es? · {rpe ?? "Optional"}</Text>
                  <View style={{ ...row, flexWrap: "wrap" }}>
                    {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                      <Button
                        title={String(n)}
                        key={n}
                        disabled={!!pending}
                        primary={rpe === n}
                        onPress={() => E(n === rpe ? null : n)}
                      />
                    ))}
                  </View>
                  <Button
                    title={
                      busy ? "Speichert …" : pending ? "Erneut versuchen" : "Training speichern"
                    }
                    primary
                    disabled={busy}
                    onPress={save}
                  />
                </>
              )}
              <Button
                title="Entwurf verwerfen"
                disabled={busy}
                onPress={() =>
                  Alert.alert(
                    "Lokalen Entwurf verwerfen?",
                    "Bereits gespeicherte Einheiten bleiben erhalten.",
                    [
                      { text: "Abbrechen" },
                      { text: "Verwerfen", style: "destructive", onPress: remove },
                    ],
                  )
                }
              />
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
