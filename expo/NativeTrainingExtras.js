import Hand from "lucide-react-native/icons/hand";
import Play from "lucide-react-native/icons/play";
import Pause from "lucide-react-native/icons/pause";
import RotateCw from "lucide-react-native/icons/rotate-cw";
import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  AppState,
  DeviceEventEmitter,
  Easing,
  NativeModules,
  useWindowDimensions,
} from "react-native";
import { randomUUID, getRandomBytes } from "expo-crypto";
import Svg, { G, Path, Circle, Text as SvgText } from "react-native-svg";
import { View, Text, useTheme } from "./Theme";
import { NumberField, Choice, ToolButton } from "./NativeToolPanels";
import { BPM, clampBpm, tapBpm } from "./training-tools";
import { useLocal } from "./MarketBlocks";
import { db } from "./client";
import { nativeExerciseLibraryData } from "./native-exercise-library";
import { wheelFields, wheelTurn, wheelLevelFor, WHEEL_LEVELS, fieldText } from "./workout-wheel";
import { nativeWheelColor } from "./app-icon-colors";
import { Workout } from "./Workout";

const hint = { color: "#bbb", fontSize: 13, lineHeight: 19 };
const heading = { color: "white", fontSize: 18, fontWeight: "700", textAlign: "center" };
const meters = [
  ["1", "Ohne Betonung"],
  ["2", "2er"],
  ["3", "3er"],
  ["4", "4er"],
  ["6", "6er"],
];
const validTempo = (n) => Number.isInteger(n) && n >= BPM.min && n <= BPM.max;

function TempoRange({ bpm, change, tone }) {
  const width = useRef(0);
  function drag(e) {
    if (width.current <= 20) return;
    const fraction = (e.nativeEvent.locationX - 10) / (width.current - 20);
    change(String(clampBpm(BPM.min + fraction * (BPM.max - BPM.min))));
  }
  const progress = ((bpm - BPM.min) / (BPM.max - BPM.min)) * 100 + "%";
  return (
    <View
      accessible
      accessibilityLabel="Tempo"
      accessibilityRole="adjustable"
      accessibilityValue={{ min: BPM.min, max: BPM.max, now: bpm }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) =>
        change(String(clampBpm(bpm + (e.nativeEvent.actionName === "increment" ? 1 : -1))))
      }
      onLayout={(e) => {
        width.current = e.nativeEvent.layout.width;
      }}
      onStartShouldSetResponder={() => true}
      onResponderGrant={drag}
      onResponderMove={drag}
      onResponderTerminationRequest={() => false}
      style={{ height: 44, justifyContent: "center", paddingHorizontal: 10 }}
    >
      <View
        originalColors
        pointerEvents="none"
        style={{ height: 6, borderRadius: 3, backgroundColor: tone.soft }}
      >
        <View
          originalColors
          style={{ height: 6, width: progress, borderRadius: 3, backgroundColor: tone.ink }}
        />
        <View
          originalColors
          style={{
            position: "absolute",
            left: progress,
            marginLeft: -10,
            top: -7,
            width: 20,
            height: 20,
            borderRadius: 10,
            backgroundColor: tone.ink,
          }}
        />
      </View>
    </View>
  );
}

export function MetronomePanel({ uid, current, tone }) {
  const { sound } = useTheme();
  const [bpm, save, ready] = useLocal("tools.metronome." + uid, 90, validTempo);
  const [draft, edit] = useState(null),
    [meter, setMeter] = useState("4"),
    [beat, show] = useState(null),
    [error, fail] = useState(false);
  const taps = useRef([]),
    active = useRef(null),
    guard = useRef(current);
  guard.current = current;
  function stop() {
    const key = active.current;
    active.current = null;
    if (key) NativeModules.AloMetronome.stop(key);
  }
  function halt() {
    stop();
    show(null);
  }
  useEffect(() => {
    const tick = DeviceEventEmitter.addListener("AloMetronomeBeat", (event) => {
      if (event.key !== active.current) return;
      if (!guard.current()) return stop();
      if (event.beat < 0) {
        halt();
        fail(true);
      } else show(event.beat);
    });
    const state = AppState.addEventListener("change", (s) => {
      if (s !== "active") halt();
    });
    return () => {
      tick.remove();
      state.remove();
      stop();
    };
  }, []);
  useEffect(() => {
    if (active.current) NativeModules.AloMetronome.configure(active.current, bpm, Number(meter));
  }, [meter, bpm]);
  async function toggle() {
    if (active.current) return halt();
    if (!current() || draft !== null || !ready) return;
    const key = randomUUID();
    active.current = key;
    show(0);
    fail(false);
    try {
      await NativeModules.AloMetronome.start(key, bpm, Number(meter));
    } catch {
      if (active.current === key) {
        active.current = null;
        show(null);
        fail(true);
      }
    }
  }
  function change(value) {
    if (!current()) return;
    if (!/^\d+$/.test(value) || !validTempo(Number(value))) {
      edit(value);
      return;
    }
    edit(null);
    save(Number(value));
  }
  function tap() {
    taps.current = [...taps.current.slice(-6), performance.now()];
    const value = tapBpm(taps.current);
    if (value) change(String(clampBpm(value)));
  }
  if (!ready) return <Text style={hint}>Tempo wird geladen …</Text>;
  return (
    <View style={{ gap: 14 }}>
      <View
        style={{
          flexDirection: "row",
          gap: 14,
          justifyContent: "center",
          alignItems: "center",
          height: 58,
        }}
      >
        {Array.from({ length: Number(meter) }, (_, i) => {
          const size = 30;
          return (
            <View
              originalColors
              key={i}
              style={{
                width: size,
                transform: [{ scale: i === beat ? 1.25 : 1 }],
                height: size,
                borderRadius: 16,
                backgroundColor: i === beat ? tone.ink : tone.soft,
              }}
            />
          );
        })}
      </View>
      <View style={{ flexDirection: "row" }}>
        <NumberField
          label="Schläge pro Minute"
          value={draft ?? String(bpm)}
          onChange={change}
          {...BPM}
          step={1}
          integer
          tone={tone}
        />
      </View>
      {draft !== null && <Text style={hint}>Bitte 30 bis 240 BPM eingeben.</Text>}
      <TempoRange bpm={bpm} change={change} tone={tone} />
      <Choice tone={tone} label="Takt" items={meters} value={meter} change={setMeter} />
      <View style={{ flexDirection: "row", gap: 8 }}>
        <ToolButton Icon={Hand} label="Tippen" tone={tone} onPress={tap} />
        <ToolButton
          Icon={beat === null ? Play : Pause}
          label={beat === null ? "Start" : "Stopp"}
          main
          tone={tone}
          disabled={beat === null && draft !== null}
          onPress={toggle}
        />
      </View>
      {error && (
        <Text accessibilityRole="alert" style={hint}>
          Der Ton ließ sich nicht starten.
        </Text>
      )}
      {sound && <Text style={hint}>„Tippen“ übernimmt das Tempo, in dem du drückst.</Text>}
      {!sound && (
        <Text style={hint}>
          Töne sind in Alo ausgeschaltet. Das Metronom klickt trotzdem, sobald du startest.
        </Text>
      )}
    </View>
  );
}

function point(degrees) {
  const radians = ((degrees - 90) * Math.PI) / 180;
  return [100 * Math.cos(radians), 100 * Math.sin(radians)].join(" ");
}

export function WheelPanel({ uid, current, tone, reduceMotion, close }) {
  const { width } = useWindowDimensions(),
    { light } = useTheme();
  const size = Math.min(320, width - 76),
    ink = light ? "#111" : "#fff",
    bg = light ? "#fff" : "#111";
  const [library, setLibrary] = useState(null),
    [level, choose] = useState("easy"),
    [winner, setWinner] = useState(null),
    [moving, move] = useState(false),
    [training, train] = useState(false);
  const [angle] = useState(() => new Animated.Value(0));
  const rotation = useRef(0),
    spinning = useRef(false),
    guard = useRef(current);
  guard.current = current;
  useEffect(() => {
    let alive = true;
    async function read() {
      if (!guard.current()) return;
      let data = { exercises: [], bests: null };
      try {
        const [catalog, profile] = await Promise.all([
          db
            .from("exercises")
            .select("id,name,description,unit,detection_type")
            .order("sort_order"),
          db.from("profiles").select("personal_bests,best_count").eq("id", uid).maybeSingle(),
        ]);
        data = nativeExerciseLibraryData(catalog, profile, { data: [] });
        if (data.bests)
          data.bests.pushup = Math.max(data.bests.pushup ?? 0, profile.data.best_count ?? 0);
      } catch {}
      if (alive && guard.current()) {
        choose(wheelLevelFor(data.bests?.pushup));
        setLibrary(data);
      }
    }
    read();
    return () => {
      alive = false;
      spinning.current = false;
      angle.stopAnimation();
    };
  }, [uid, angle]);
  const fields = wheelFields(level, library?.bests ?? {}),
    step = 360 / fields.length;
  const result = fields[winner],
    exercise = library?.exercises.find((e) => e.id === result?.exercise && e.unit === result.unit);
  function spin() {
    if (!library || spinning.current || !current()) return;
    spinning.current = true;
    const index = getRandomBytes(1)[0] % fields.length;
    const end = wheelTurn(rotation.current, index, fields.length, reduceMotion ? 0 : 5);
    setWinner(null);
    move(true);
    function done({ finished }) {
      if (!spinning.current || !guard.current()) return;
      spinning.current = false;
      move(false);
      rotation.current = finished ? end % 360 : rotation.current;
      angle.setValue(rotation.current);
      if (finished) setWinner(index);
    }
    if (reduceMotion) done({ finished: true });
    else
      Animated.timing(angle, {
        toValue: end,
        duration: 3600,
        easing: Easing.bezier(0.12, 0.72, 0.1, 1),
        useNativeDriver: true,
      }).start(done);
  }
  if (!library) return <Text style={hint}>Bestwerte werden geladen …</Text>;
  return (
    <View style={{ gap: 14 }}>
      <Choice
        label="Wie schwer?"
        tone={tone}
        value={level}
        items={WHEEL_LEVELS}
        change={(v) => {
          if (!spinning.current) {
            choose(v);
            setWinner(null);
          }
        }}
      />
      <View style={{ width: size, height: size, alignSelf: "center" }}>
        <Animated.View
          style={{
            transform: [
              {
                rotate: angle.interpolate({
                  inputRange: [0, 360],
                  outputRange: ["0deg", "360deg"],
                }),
              },
            ],
          }}
        >
          <Svg width={size} height={size} viewBox="-104 -104 208 208">
            {fields.map((f, i) => (
              <G key={i}>
                <Path
                  d={"M0 0 L" + point(i * step) + " A100 100 0 0 1 " + point((i + 1) * step) + " Z"}
                  fill={nativeWheelColor(i, light, winner === i)}
                  stroke={bg}
                  strokeWidth={1}
                />
                <SvgText
                  x={94}
                  y={0}
                  transform={"rotate(" + ((i + 0.5) * step - 90) + ")"}
                  textAnchor="end"
                  alignmentBaseline="central"
                  fontWeight="700"
                  fontSize={10.5}
                  fill={ink}
                >
                  {f.name}
                </SvgText>
              </G>
            ))}
            <Circle r={100} fill="none" stroke={ink} strokeWidth={3} />
            <Circle r={15} fill={bg} stroke={ink} strokeWidth={3} />
          </Svg>
        </Animated.View>
        <View
          originalColors
          style={{
            position: "absolute",
            top: -4,
            alignSelf: "center",
            borderLeftWidth: 13,
            borderRightWidth: 13,
            borderTopWidth: 24,
            borderColor: "transparent",
            borderTopColor: ink,
          }}
        />
      </View>
      <Text accessibilityLiveRegion="polite" style={heading}>
        {moving ? "Es dreht sich …" : (result?.name ?? "Was machst du heute?")}
      </Text>
      {result && (
        <Text style={{ ...hint, textAlign: "center" }}>
          {fieldText(result)}
          {result.sets > 1 ? " · " + result.rest + " Sekunden Pause" : ""}
        </Text>
      )}
      {result?.reps > 100 && (
        <Text style={hint}>Im Training sind maximal 100 pro Satz möglich.</Text>
      )}
      {result &&
        (exercise ? (
          <ToolButton
            label="Los geht’s"
            main
            tone={tone}
            onPress={() => {
              if (current()) train(true);
            }}
          />
        ) : (
          <Text style={hint}>Diese Übung ist derzeit nicht verfügbar.</Text>
        ))}
      <ToolButton
        Icon={RotateCw}
        label={result ? "Noch einmal drehen" : "Drehen"}
        tone={tone}
        main={!result}
        disabled={moving}
        onPress={spin}
      />
      {!library.bests && (
        <Text style={hint}>Bestwerte nicht verfügbar. Das Rad nutzt Richtwerte.</Text>
      )}
      <Text style={hint}>
        Die Zahlen richten sich nach deinen bekannten Bestwerten. Ohne Bestwert sind sie Richtwerte.
        Mach weniger, wenn sich etwas nicht gut anfühlt.
      </Text>
      {training && exercise && (
        <Workout
          uid={uid}
          exercise={exercise}
          initialPlan={result}
          close={() => train(false)}
          saved={close}
        />
      )}
    </View>
  );
}
