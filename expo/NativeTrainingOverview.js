import React, { useEffect, useRef, useState } from "react";
import { TextInput, useWindowDimensions } from "react-native";
import { View, Text, Pressable, LinearGradient, useTheme } from "./Theme";
import Home from "lucide-react-native/icons/house";
import Play from "lucide-react-native/icons/play";
import { MiraMark } from "./Art";
import { Figure } from "./Figure";
import { Workout } from "./Workout";
import { Daily } from "./Sections";
import { db } from "./client";
import { nativeDockStops, nativeTrainingPlanInk } from "./app-icon-colors";
import {
  parseTrainingGoal,
  stepTrainingGoal,
  readNativeTrainingOverview,
  saveNativeTrainingGoal,
} from "./native-training-overview";

const row = { flexDirection: "row", alignItems: "center", gap: 8 };
const center = { alignItems: "center", justifyContent: "center" };
const blue = "#85d9f9";
const bold = { fontWeight: "700" };
const muted = { color: "#b9b9b9", fontSize: 13, lineHeight: 19 };

export function NativeTrainingOverviewHeader({ home, mira }) {
  const { light } = useTheme();
  const fg = light ? "#171717" : "#fafafa";
  return (
    <View
      style={{
        ...row,
        width: "100%",
        maxWidth: 1152,
        alignSelf: "center",
        paddingHorizontal: 30,
        minHeight: 62,
        paddingVertical: 6,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Zur Alo-Startseite"
        onPress={home}
        style={{
          ...center,
          width: 44,
          height: 44,
          borderRadius: 22,
          backgroundColor: light ? "#ededed" : "#171717",
        }}
      >
        <Home color={fg} size={19} />
      </Pressable>
      <View style={{ flex: 1, minWidth: 0, alignItems: "center", gap: 3 }}>
        <Text accessibilityRole="header" style={{ fontSize: 23, ...bold, color: fg }}>
          Training
        </Text>
        <Text style={{ color: light ? "#555" : "#b9b9b9", fontSize: 13, textAlign: "center" }}>
          Dein Tag und dein Gym
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Mira öffnen"
        onPress={mira}
        style={{ ...center, width: 44, height: 44 }}
      >
        <MiraMark size={24} />
      </Pressable>
    </View>
  );
}

function Section({ number, children }) {
  return (
    <View style={{ ...row, gap: 11 }}>
      <View
        style={{
          ...center,
          width: 29,
          height: 29,
          borderRadius: 10,
          borderWidth: 1,
          borderColor: "#38505a",
          backgroundColor: "#1d2b31",
        }}
      >
        <Text style={{ ...bold, color: blue, fontSize: 12 }}>{number}</Text>
      </View>
      <Text accessibilityRole="header" style={{ fontSize: 20, ...bold, flex: 1 }}>
        {children}
      </Text>
    </View>
  );
}
function PlanButton({ title, onPress, disabled, selected, ink, light, primary, icon }) {
  return (
    <Pressable
      originalColors
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!disabled, ...(selected === undefined ? {} : { selected }) }}
      disabled={disabled}
      onPress={onPress}
      style={{
        ...center,
        flex: primary ? undefined : 1,
        minWidth: 0,
        minHeight: primary ? 54 : 44,
        opacity: disabled ? 0.55 : 1,
        borderRadius: primary ? 30 : 14,
        padding: 8,
        flexDirection: "row",
        gap: 6,
        backgroundColor: primary || selected ? ink : "transparent",
      }}
    >
      {icon && <Play color={light ? "#fff" : "#111"} size={18} />}
      <Text
        originalColors
        style={{
          color: primary || selected ? (light ? "#fff" : "#111") : ink,
          ...bold,
          fontSize: primary ? 16 : 13,
          textAlign: "center",
        }}
      >
        {title}
      </Text>
    </Pressable>
  );
}
export function NativeTrainingOverview({
  uid,
  account,
  refresh,
  current,
  go,
  history = [],
  historyStatus,
  onSaved,
  reloadHistory,
}) {
  const { light } = useTheme();
  const { width, fontScale = 1 } = useWindowDimensions();
  const [snapshot, setSnapshot] = useState(null);
  const [status, report] = useState("loading");
  const [attempt, retry] = useState(0);
  const [mode, choose] = useState("nose");
  const [editing, edit] = useState(null);
  const [saving, busy] = useState(false);
  const [goalMessage, setGoalMessage] = useState("");
  const [workout, startWorkout] = useState(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const alive = useRef(false),
    generation = useRef(0),
    locked = useRef(false);
  const active = () => alive.current && account?.owner === uid && account.current() && current();
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      generation.current++;
    };
  }, []);
  useEffect(() => {
    const n = ++generation.current;
    const valid = () => active() && generation.current === n;
    setSnapshot(null);
    report("loading");
    void readNativeTrainingOverview(db, uid, valid).then((result) => {
      if (!valid()) return;
      if (result.status === "ready") {
        setSnapshot(result.value);
        report("ready");
      } else report("unavailable");
    });
    return () => {
      generation.current++;
    };
  }, [uid, account, refresh, attempt]);
  async function saveGoal() {
    if (!active() || locked.current || !editing) return;
    const next = parseTrainingGoal(editing.value);
    if (next === null) {
      setGoalMessage("Bitte ein Tagesziel von 5 bis 500 eingeben.");
      return;
    }
    locked.current = true;
    busy(true);
    setGoalMessage("");
    try {
      const result = await saveNativeTrainingGoal(db, uid, active, editing.base, next);
      if (!active()) return;
      if (result.status === "saved") {
        edit(null);
        setGoalMessage("Tagesziel im Konto gespeichert.");
        retry((n) => n + 1);
        onSaved();
      } else {
        setGoalMessage(
          result.status === "conflict"
            ? "Das Tagesziel wurde geändert. Bitte neu laden."
            : "Speicherung nicht bestätigt. Bitte neu laden.",
        );
        edit(null);
        retry((n) => n + 1);
      }
    } finally {
      locked.current = false;
      if (active()) busy(false);
    }
  }
  if (account?.owner !== uid || !account.current() || !current()) return null;
  const planInk = nativeTrainingPlanInk(light);
  const planText = { color: planInk, fontSize: 14, textAlign: "center" };
  const date = new Date().toLocaleDateString("de-DE", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const plan = snapshot?.plan;
  const repPct = snapshot ? Math.min(1, snapshot.done / snapshot.goal) * 100 : 0;
  return (
    <View style={{ gap: 17 }}>
      <View style={{ gap: 11 }}>
        <View
          style={{
            ...row,
            alignSelf: "flex-start",
            paddingHorizontal: 11,
            paddingVertical: 7,
            borderWidth: 1,
            borderColor: "#49636f",
            borderRadius: 20,
            backgroundColor: light ? "#dcebf0" : "#1d2b31",
          }}
        >
          <View
            style={{
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: light ? "#257487" : blue,
            }}
          />
          <Text
            style={{ ...bold, color: light ? "#257487" : blue, fontSize: 14, letterSpacing: 0.5 }}
          >
            {date}
          </Text>
        </View>
        <Text
          accessibilityRole="header"
          style={{ fontSize: Math.min(28, width * 0.074), fontWeight: "800", letterSpacing: -0.65 }}
        >
          Heute trainieren
        </Text>
      </View>
      <Section number="01">Dein Plan heute</Section>
      <LinearGradient
        originalColors
        colors={nativeDockStops("Training", light)}
        start={{ x: 0.12, y: 0 }}
        end={{ x: 0.88, y: 1 }}
        style={{ borderRadius: 28, padding: 20, gap: 15, overflow: "hidden" }}
      >
        <View style={{ ...center, marginTop: 16 }}>
          <Figure
            id="pushup"
            previewVisible={false}
            width={Math.min(176, width - 95)}
            height={104}
            color={planInk}
          />
        </View>
        <Text
          originalColors
          accessibilityRole="header"
          style={{
            color: planInk,
            fontSize: Math.min(30, width * 0.077),
            fontWeight: "800",
            letterSpacing: -0.75,
            textAlign: "center",
            lineHeight: Math.min(34, width * 0.088),
          }}
        >
          {plan?.headline ??
            (status === "loading"
              ? "Dein Plan wird geladen …"
              : "Dein Trainingsstand ist gerade nicht verfügbar")}
        </Text>
        {snapshot ? (
          <>
            <View
              accessible
              accessibilityLabel={snapshot.done + " von " + snapshot.goal + " Liegestützen heute"}
              accessibilityRole="progressbar"
              accessibilityValue={{
                min: 0,
                max: snapshot.goal,
                now: Math.min(snapshot.done, snapshot.goal),
              }}
              style={{
                borderRadius: 12,
                height: 12,
                overflow: "hidden",
                backgroundColor: planInk + "30",
              }}
            >
              <View
                style={{
                  borderRadius: 12,
                  height: 12,
                  width: repPct + "%",
                  backgroundColor: planInk,
                }}
              />
            </View>
            <Text originalColors style={planText}>
              <Text originalColors style={{ ...bold, color: planInk }}>
                {snapshot.done}
              </Text>{" "}
              heute geschafft
            </Text>
            <View style={{ ...row, flexWrap: "wrap", justifyContent: "center" }}>
              <Text originalColors style={planText}>
                Tagesziel:{" "}
                <Text originalColors style={{ ...bold, color: planInk }}>
                  {snapshot.goal}
                </Text>{" "}
                Liegestütze
              </Text>
              {!editing && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Tagesziel ändern"
                  disabled={saving}
                  onPress={() => {
                    edit({ base: snapshot.goal, value: String(snapshot.goal) });
                    setGoalMessage("");
                  }}
                  style={{ minHeight: 44, justifyContent: "center" }}
                >
                  <Text
                    originalColors
                    style={{ ...planText, ...bold, textDecorationLine: "underline" }}
                  >
                    Ändern
                  </Text>
                </Pressable>
              )}
            </View>
            {editing && (
              <View style={{ gap: 7 }}>
                <View style={row}>
                  <PlanButton
                    title="−"
                    onPress={() =>
                      edit({
                        ...editing,
                        value: String(
                          stepTrainingGoal(parseTrainingGoal(editing.value) ?? editing.base, -1),
                        ),
                      })
                    }
                    disabled={saving}
                    ink={planInk}
                    light={light}
                  />
                  <TextInput
                    accessibilityLabel="Liegestütze pro Tag"
                    value={editing.value}
                    maxLength={4}
                    keyboardType="number-pad"
                    editable={!saving}
                    onChangeText={(value) => edit({ ...editing, value })}
                    style={{
                      flex: 2,
                      minHeight: 44,
                      borderRadius: 12,
                      backgroundColor: planInk + "20",
                      color: planInk,
                      padding: 8,
                      textAlign: "center",
                      fontSize: 17,
                    }}
                  />
                  <PlanButton
                    title="+"
                    onPress={() =>
                      edit({
                        ...editing,
                        value: String(
                          stepTrainingGoal(parseTrainingGoal(editing.value) ?? editing.base, 1),
                        ),
                      })
                    }
                    disabled={saving}
                    ink={planInk}
                    light={light}
                  />
                </View>
                <View style={row}>
                  <PlanButton
                    title="Speichern"
                    onPress={saveGoal}
                    disabled={saving}
                    selected
                    ink={planInk}
                    light={light}
                  />
                  <PlanButton
                    title="Abbrechen"
                    onPress={() => edit(null)}
                    disabled={saving}
                    ink={planInk}
                    light={light}
                  />
                </View>
              </View>
            )}

            <View style={{ ...row, justifyContent: "space-around", flexWrap: "wrap" }}>
              {[
                ["Sätze", plan.sets],
                ["Wiederholungen", plan.reps],
                ["Pause", plan.rest_s + " s"],
              ].map(([label, value]) => (
                <View key={label} style={{ ...center, minWidth: 62 }}>
                  <Text originalColors style={{ ...bold, color: planInk, fontSize: 23 }}>
                    {value}
                  </Text>
                  <Text originalColors style={{ ...planText, fontSize: 11 }}>
                    {label}
                  </Text>
                </View>
              ))}
            </View>
            <View style={{ ...row, backgroundColor: planInk + "20", borderRadius: 18, padding: 4 }}>
              {[
                ["nose", "Nase"],
                ["manual", "Manuell"],
                ["camera", "Kamera"],
              ].map(([id, label]) => (
                <PlanButton
                  key={id}
                  title={label}
                  selected={mode === id}
                  disabled={id === "camera" || !snapshot.exercise}
                  onPress={() => choose(id)}
                  ink={planInk}
                  light={light}
                />
              ))}
            </View>
            <Text originalColors style={{ ...planText, fontSize: 12 }}>
              Kamerazählung in Android noch nicht verfügbar.
            </Text>
            <PlanButton
              primary
              icon
              title={plan.recoveryDay ? "Leichte Einheit starten" : "Training starten"}
              disabled={!snapshot.exercise || saving || !!editing}
              onPress={() => {
                if (active() && snapshot?.exercise)
                  startWorkout({
                    exercise: snapshot.exercise,
                    plan: {
                      sets: plan.sets,
                      reps: plan.reps,
                      rest: plan.rest_s,
                      mode: mode === "manual" ? "manual" : "touch",
                    },
                  });
              }}
              ink={planInk}
              light={light}
            />
            <Text originalColors style={{ ...planText, fontSize: 12 }}>
              {plan.readinessNote}
            </Text>
          </>
        ) : status === "unavailable" ? (
          <PlanButton
            primary
            title="Erneut versuchen"
            onPress={() => retry((n) => n + 1)}
            ink={planInk}
            light={light}
          />
        ) : null}
        {!!goalMessage && (
          <Text originalColors accessibilityLiveRegion="polite" style={planText}>
            {goalMessage}
          </Text>
        )}
      </LinearGradient>
      <Section number="02">Finde deinen Fokus</Section>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {[
          ["Übungen", "Alle Übungen"],
          ["Programme", "Programme"],
          ["Calisthenics", "Calisthenics"],
          ["Health", "Gesundheit"],
          ["Coach", "Coach"],
        ].map(([route, label]) => (
          <Pressable
            key={route}
            accessibilityRole="button"
            accessibilityLabel={label}
            onPress={() => {
              if (active()) go(route);
            }}
            style={{
              flexBasis: fontScale > 1.3 ? "100%" : "47%",
              flexGrow: 1,
              minHeight: 54,
              borderRadius: 16,
              padding: 12,
              backgroundColor: "#181818",
              justifyContent: "center",
            }}
          >
            <Text style={{ fontWeight: "600", fontSize: 14 }}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <Daily uid={uid} refresh={refresh} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Trainingsverlauf"
        accessibilityState={{ expanded: historyOpen }}
        onPress={() => setHistoryOpen((v) => !v)}
        style={{
          minHeight: 48,
          borderRadius: 15,
          backgroundColor: "#181818",
          padding: 13,
          justifyContent: "center",
        }}
      >
        <Text style={{ ...bold }}>Trainingsverlauf {historyOpen ? "▴" : "▾"}</Text>
      </Pressable>
      {historyOpen && (
        <View style={{ gap: 8 }}>
          <Pressable
            accessibilityRole="button"
            onPress={reloadHistory}
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <Text style={{ color: "#b9daff" }}>Aktualisieren</Text>
          </Pressable>
          {!!historyStatus && <Text style={muted}>{historyStatus}</Text>}
          {history.map((item, i) => (
            <View
              key={i}
              style={{ backgroundColor: "#181818", borderRadius: 14, padding: 12, gap: 3 }}
            >
              <Text style={{ ...bold }}>{item.exercises?.name ?? "Übung"}</Text>
              <Text style={muted}>
                {item.created_at?.slice(0, 10)} · {item.count} Wiederholungen
              </Text>
            </View>
          ))}
        </View>
      )}
      {!!workout && (
        <Workout
          uid={uid}
          exercise={workout.exercise}
          initialPlan={workout.plan}
          close={() => startWorkout(null)}
          saved={() => {
            if (active()) {
              retry((n) => n + 1);
              onSaved();
            }
          }}
        />
      )}
    </View>
  );
}
