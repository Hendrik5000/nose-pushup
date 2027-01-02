import React, { useEffect, useRef, useState } from "react";
import Svg, { Defs, RadialGradient, Stop, G, Ellipse, Rect } from "react-native-svg";
import { PanResponder, useWindowDimensions, View as RawView } from "react-native";
import { View, Text, Pressable, useTheme } from "./Theme";
import { ToolButton } from "./NativeToolPanels";
import { db } from "./client";
import { BEST_VIEW, bodyFrom } from "./body-model";
import { agoText, EXERCISE_FOR, MUSCLE_IDS, MUSCLES } from "./muscles";
import { historyExercise } from "./workout-history";
import { muscleColor, muscleSkin, readNativeMuscles } from "./native-muscles";
const idle = { status: "idle", states: null },
  note = { fontSize: 13, lineHeight: 19, color: "#bbb" };
const norm = (a) => ((a % 360) + 360) % 360;
export function NativeMuscleResult({ tone, states, openExercises }) {
  const { light } = useTheme(),
    [angle, setAngle] = useState(24),
    [chosen, select] = useState(null);
  const { height } = useWindowDimensions();
  const latestAngle = useRef(angle),
    startAngle = useRef(angle),
    pan = useRef(null);
  latestAngle.current = angle;
  if (!pan.current)
    pan.current = PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) =>
        Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderGrant: () => {
        startAngle.current = latestAngle.current;
      },
      onPanResponderMove: (_, g) => setAngle(norm(startAngle.current + g.dx * 0.9)),
      onPanResponderTerminationRequest: () => true,
    });
  const waiting = [...MUSCLE_IDS].sort(
    (a, b) => (states[b].days ?? 999) - (states[a].days ?? 999),
  )[0];
  const shown = chosen ?? waiting;
  function choose(id, turn) {
    select(id);
    if (turn) setAngle(BEST_VIEW[id]);
  }
  const facing =
    Math.cos((angle * Math.PI) / 180) > 0.5
      ? "von vorn"
      : Math.cos((angle * Math.PI) / 180) < -0.5
        ? "von hinten"
        : "von der Seite";
  return (
    <View style={{ gap: 14 }}>
      <View
        originalColors
        style={{
          borderRadius: 24,
          position: "relative",
          overflow: "hidden",
          alignItems: "center",
          paddingVertical: 8,
          gap: 6,
        }}
      >
        <RawView
          pointerEvents="none"
          style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }}
        >
          <Svg width="100%" height="100%">
            <Defs>
              <RadialGradient id="muscle-stage-glow" cx="50%" cy="45%" rx="60%" ry="55%">
                <Stop offset="0" stopColor={tone.soft} />
                <Stop offset="1" stopColor={tone.soft} stopOpacity="0" />
              </RadialGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#muscle-stage-glow)" />
          </Svg>
        </RawView>
        <RawView {...pan.current.panHandlers} style={{ width: "100%", maxWidth: 240 }}>
          <Svg
            width="100%"
            height={Math.min(368, Math.max(180, Math.round(height * 0.46)))}
            viewBox="-46 -4 92 192"
            accessibilityLabel={MUSCLE_IDS.map(
              (id) => MUSCLES[id] + " " + agoText(states[id].days),
            ).join(", ")}
          >
            <Defs>
              <RadialGradient id="muscle-light" cx="36%" cy="26%" r="85%">
                <Stop offset="0" stopColor="#fff" stopOpacity="0.55" />
                <Stop offset="0.45" stopColor="#fff" stopOpacity="0" />
                <Stop offset="1" stopColor="#000" stopOpacity="0.38" />
              </RadialGradient>
            </Defs>
            <Ellipse cx={0} cy={182} rx={26} ry={3.4} fill={light ? "#0000001f" : "#ffffff1f"} />
            {bodyFrom(angle).map(({ key, muscle, x, y, rx, ry }) => (
              <G key={key}>
                <Ellipse
                  cx={x}
                  cy={y}
                  rx={rx}
                  ry={ry}
                  fill={muscle ? muscleColor(states[muscle].heat, light) : muscleSkin(light)}
                  stroke={muscle && muscle === chosen ? (light ? "#111" : "#fff") : "none"}
                  strokeWidth={1.1}
                  onPress={muscle ? () => choose(muscle, false) : undefined}
                />
                <Ellipse
                  cx={x}
                  cy={y}
                  rx={rx}
                  ry={ry}
                  fill="url(#muscle-light)"
                  pointerEvents="none"
                />
              </G>
            ))}
          </Svg>
        </RawView>
        <Text style={{ ...note, color: light ? "#222" : "#ddd" }}>{facing}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 6 }}>
          <ToolButton
            label="Links drehen"
            tone={tone}
            onPress={() => setAngle((a) => norm(a - 45))}
          />
          <ToolButton
            label="Rechts drehen"
            tone={tone}
            onPress={() => setAngle((a) => norm(a + 45))}
          />
        </View>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {MUSCLE_IDS.map((id) => (
          <Pressable
            key={id}
            originalColors={chosen === id}
            accessibilityRole="button"
            accessibilityLabel={MUSCLES[id] + " · " + agoText(states[id].days)}
            accessibilityState={{ selected: chosen === id }}
            onPress={() => choose(id, true)}
            style={{
              minHeight: 44,
              paddingHorizontal: 14,
              borderRadius: 999,
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              backgroundColor: chosen === id ? tone.ink : "#242424",
            }}
          >
            <RawView
              pointerEvents="none"
              style={{
                width: 12,
                height: 12,
                borderRadius: 6,
                backgroundColor: muscleColor(states[id].heat, light),
              }}
            />
            <Text
              originalColors={chosen === id}
              style={{
                fontSize: 14,
                color: chosen === id ? (light ? "#fff" : "#151515") : "#fafafa",
              }}
            >
              {MUSCLES[id]}
            </Text>
          </Pressable>
        ))}
      </View>
      <Text accessibilityRole="header" style={{ fontWeight: "700", fontSize: 18 }}>
        {MUSCLES[shown]}
      </Text>
      <Text>
        {chosen ? "Zuletzt: " : "Wartet am längsten: "}
        {agoText(states[shown].days)}
        {states[shown].week > 0
          ? ", " + states[shown].week + "-mal in den letzten sieben Tagen"
          : ""}
        .
      </Text>
      <Text style={note}>Übungsvorschlag: {historyExercise(EXERCISE_FOR[shown]).name}</Text>
      {openExercises && (
        <ToolButton
          main
          label={historyExercise(EXERCISE_FOR[shown]).name + " in Übungen öffnen"}
          tone={tone}
          onPress={() => openExercises(EXERCISE_FOR[shown])}
        />
      )}
      <Text style={note}>
        Je kräftiger die Farbe, desto kürzer ist das Training her. Gezeigt wird, was deine
        gespeicherten Übungen vor allem fordern, keine Messung.
      </Text>
    </View>
  );
}
export function NativeMuscles({ uid, current, tone, database = db, openExercises }) {
  const [state, setState] = useState(idle);
  const token = useRef(null),
    lease = useRef({ uid, current });
  lease.current = { uid, current };
  const expected = token.current,
    valid = () =>
      expected !== null &&
      token.current === expected &&
      lease.current.uid === uid &&
      expected.database === database &&
      current() &&
      lease.current.current();
  useEffect(() => {
    const run = { uid, database, busy: false };
    token.current = run;
    setState({ ...idle });
    return () => {
      if (token.current === run) token.current = null;
    };
  }, [uid, database]);
  async function read() {
    if (!valid() || expected.busy) return;
    const issued = current,
      guard = () => valid() && issued();
    expected.busy = true;
    setState({ status: "loading", states: null });
    try {
      const loaded = await readNativeMuscles(database, uid, guard);
      if (guard()) setState(loaded);
    } finally {
      expected.busy = false;
    }
  }
  if (!valid() || expected.uid !== uid) return null;
  return (
    <View style={{ gap: 14 }}>
      {state.status === "ready" ? (
        <NativeMuscleResult {...{ tone, states: state.states, openExercises }} />
      ) : (
        <Text accessibilityLiveRegion="polite">
          {
            {
              idle: "Sieh, welche Muskeln du in den letzten 35 Tagen trainiert hast.",
              loading: "Trainings werden gelesen …",
              guest: "Ein eigenes Alo-Konto ist erforderlich.",
              failed: "Deine Trainings sind gerade nicht vollständig lesbar.",
              stale: "Deine Trainings sind gerade nicht vollständig lesbar.",
            }[state.status]
          }
        </Text>
      )}
      <ToolButton
        main
        label={
          state.status === "ready"
            ? "Neu laden"
            : state.status === "failed"
              ? "Erneut versuchen"
              : "Meine Trainings laden"
        }
        disabled={state.status === "loading"}
        tone={tone}
        onPress={read}
      />
      <Text style={note}>
        Nur gespeicherte Trainingseinträge deines eigenen Alo-Kontos, 35 Tage. Es werden keine
        Gesundheitsdaten geschrieben.
      </Text>
    </View>
  );
}
