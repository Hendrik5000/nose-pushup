import React, { useEffect, useRef, useState } from "react";
import { AppState, NativeModules, useWindowDimensions } from "react-native";
import Svg, { Circle } from "react-native-svg";
import Medal from "lucide-react-native/icons/medal";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import { Text, View, TextInput, Pressable, LinearGradient, useTheme } from "./Theme";
import { oneRepMax, loadsFor, platesFor, rampFor, PLATES, WARMUPS } from "./training-tools";
import { liftNamed, RANKS, strengthRank } from "./strength-rank";
import { nativeStrengthMedalColor } from "./app-icon-colors";
import { formatStudioText, studioTextStats, STUDIO_TEXT_FORMATS } from "./studio-text";
import { useLocal } from "./MarketBlocks";

const row = { flexDirection: "row", alignItems: "center", gap: 8 };
const title = { fontSize: 15, fontWeight: "600", color: "white" };
const sub = { fontSize: 13, lineHeight: 19, color: "#bbb" };
const field = {
  minHeight: 48,
  borderWidth: 1,
  borderColor: "#ffffff24",
  borderRadius: 14,
  paddingHorizontal: 14,
  color: "white",
  fontSize: 16,
};
const fmt = (n, d = 2) => n.toLocaleString("de-DE", { maximumFractionDigits: d });
const parse = (input, min, max, integer = false) => {
  if (typeof input !== "string" || !/^\d+(?:[.,]\d{1,2})?$/.test(input.trim())) return null;
  const n = Number(input.trim().replace(",", "."));
  return Number.isFinite(n) && n >= min && n <= max && (!integer || Number.isInteger(n)) ? n : null;
};
export function ToolButton({
  Icon,
  label,
  accessibilityLabel,
  labelSize,
  onPress,
  disabled,
  main = false,
  selected = false,
  tone,
}) {
  const { light } = useTheme();
  return (
    <Pressable
      originalColors={main || selected}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled, selected: !!selected }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: main ? 52 : 44,
        ...(Icon ? { flexDirection: "row", gap: 8, flexWrap: "wrap", flexShrink: 1 } : {}),
        minWidth: 44,
        borderRadius: main ? 18 : 14,
        justifyContent: "center",
        alignItems: "center",
        paddingHorizontal: main ? 20 : 14,
        paddingVertical: 8,
        backgroundColor: main ? (light ? "#161616" : "#fafafa") : selected ? tone.ink : "#242424",
        opacity: disabled ? 0.45 : pressed ? 0.5 : 1,
      })}
    >
      {Icon && (
        <Icon
          size={20}
          color={main ? (light ? "white" : "#101010") : light ? "#101010" : "white"}
        />
      )}
      <Text
        originalColors={main || selected}
        style={{
          ...title,
          ...(Number.isFinite(labelSize) && { fontSize: labelSize }),
          textAlign: "center",
          color: main
            ? light
              ? "#fff"
              : "#101010"
            : selected
              ? light
                ? "#fff"
                : "#101010"
              : "white",
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
function Label({ children }) {
  return <Text style={title}>{children}</Text>;
}
export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  step,
  tone,
  integer = false,
  unit,
}) {
  const { fontScale = 1 } = useWindowDimensions();
  const parsed = parse(value, min, max, integer);
  function shift(n) {
    onChange(String(Math.min(max, Math.max(min, (parsed ?? min) + n * step))));
  }
  return (
    <View style={{ gap: 6, minWidth: 0, flex: 1 }}>
      <Label>{label}</Label>
      <View
        originalColors
        style={{ ...row, gap: 4, padding: 4, borderRadius: 18, backgroundColor: tone.soft }}
      >
        <ToolButton
          label="−"
          accessibilityLabel={label + " verringern"}
          onPress={() => shift(-1)}
          disabled={parsed !== null && parsed <= min}
          tone={tone}
        />
        <View style={{ flex: 1, minWidth: 0, ...row, gap: 4, justifyContent: "center" }}>
          <TextInput
            accessibilityLabel={label}
            inputMode={integer ? "numeric" : "decimal"}
            value={value}
            onChangeText={onChange}
            maxLength={8}
            style={{
              minWidth: 26,
              width: Math.min(140, Math.max(34, value.length * 14 + 12) * fontScale),
              maxWidth: "100%",
              flexShrink: 1,
              minHeight: 44,
              color: "white",
              textAlign: "center",
              fontSize: 22,
              fontWeight: "700",
              fontVariant: ["tabular-nums"],
            }}
          />
          {!!unit && <Text style={sub}>{unit}</Text>}
        </View>
        <ToolButton
          label="+"
          accessibilityLabel={label + " erhöhen"}
          onPress={() => shift(1)}
          disabled={parsed !== null && parsed >= max}
          tone={tone}
        />
      </View>
    </View>
  );
}
export function Choice({ label, items, value, change, tone }) {
  return (
    <View style={{ gap: 8 }}>
      <Label>{label}</Label>
      <View style={{ ...row, flexWrap: "wrap" }}>
        {items.map(([id, text]) => (
          <ToolButton
            key={id}
            label={text}
            selected={id === value}
            tone={tone}
            onPress={() => change(id)}
          />
        ))}
      </View>
    </View>
  );
}
function Big({ value, label, tone }) {
  const { width } = useWindowDimensions();
  return (
    <LinearGradient
      originalColors
      colors={tone.result}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{
        gap: 4,
        paddingVertical: 18,
        paddingHorizontal: 12,
        borderRadius: 24,
        alignItems: "center",
      }}
    >
      <Text
        accessibilityLiveRegion="polite"
        style={{
          ...title,
          fontSize: Math.min(44, Math.max(32, width * 0.11)),
          fontWeight: "700",
          fontVariant: ["tabular-nums"],
        }}
      >
        {value}
      </Text>
      <Text style={{ ...sub, textAlign: "center" }}>{label}</Text>
    </LinearGradient>
  );
}
function Steps({ sets }) {
  const { fontScale = 1, width } = useWindowDimensions();
  const [measured, measure] = useState(0);
  const available = measured || width - 40;
  const cols = Math.max(
    1,
    Math.min(sets.length, Math.floor((available + 8) / (Math.max(58, 58 * fontScale) + 8))),
  );
  const rows = [];
  for (let i = 0; i < sets.length; i += cols) rows.push(sets.slice(i, i + cols));
  return (
    <View onLayout={(e) => measure(e.nativeEvent.layout.width)} style={{ gap: 8 }}>
      {rows.map((items) => (
        <View key={items[0].reps} style={{ ...row, alignItems: "stretch" }}>
          {items.map(({ kg, reps }) => (
            <View
              key={String(kg) + ":" + reps}
              style={{
                flex: 1,
                minWidth: 0,
                borderRadius: 16,
                backgroundColor: "#ffffff0d",
                paddingVertical: 10,
                paddingHorizontal: 4,
                alignItems: "center",
              }}
            >
              <Text style={{ ...title, fontSize: 17, fontVariant: ["tabular-nums"] }}>
                {fmt(kg, 1)}
              </Text>
              <Text style={{ ...sub, fontSize: 12, textAlign: "center" }}>{reps} Wdh.</Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}
const maxLiftNames = ["Bankdrücken", "Kniebeuge", "Kreuzheben", "Schulterdrücken", "Klimmzug"];
function StrengthComparison({ exercise, kg, count, tone, body, setBody, comparing, compare }) {
  const { light } = useTheme();
  const lift = liftNamed(exercise);
  if (!lift) return null;
  if (!comparing)
    return (
      <ToolButton
        label="Mit deinem Körpergewicht vergleichen"
        onPress={() => compare(true)}
        tone={tone}
      />
    );
  const parsed = parse(body, 25, 300);
  const extra = lift.id === "pullup" && parsed !== null ? parsed : 0;
  const estimate = oneRepMax(Math.min(1000, kg + extra), count);
  const rank =
    parsed !== null && estimate !== null ? strengthRank(lift.id, estimate, parsed) : null;
  const medal = rank ? nativeStrengthMedalColor(rank.level, light) : tone.ink;
  return (
    <View
      style={{ borderWidth: 1, borderColor: "#ffffff24", borderRadius: 22, padding: 16, gap: 12 }}
    >
      {rank && (
        <>
          <View style={{ ...row, gap: 12 }}>
            <Medal color={medal} size={34} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text
                accessibilityLiveRegion="polite"
                style={{ ...title, fontSize: 20, fontWeight: "700" }}
              >
                {rank.rank}
              </Text>
              <Text style={sub}>
                {rank.next === null
                  ? "Höher geht es hier nicht."
                  : RANKS[rank.level + 1] + " ab etwa " + fmt(rank.next - extra) + " kg"}
              </Text>
            </View>
          </View>
          <View
            style={{ height: 8, borderRadius: 4, backgroundColor: "#ffffff1a", overflow: "hidden" }}
          >
            <View
              originalColors
              style={{
                height: 8,
                borderRadius: 4,
                width: rank.way * 100 + "%",
                backgroundColor: medal,
              }}
            />
          </View>
        </>
      )}
      <NumberField
        label="Dein Körpergewicht"
        unit="kg"
        value={body}
        onChange={setBody}
        min={25}
        max={300}
        step={1}
        tone={tone}
      />
      {parsed === null ? (
        <Text style={sub}>Bitte dein tatsächliches Körpergewicht eingeben (25–300 kg).</Text>
      ) : (
        !rank && <Text style={sub}>Für diese Schätzung ist kein Kraft-Rang berechenbar.</Text>
      )}
      <Text style={sub}>
        Ein grober Richtwert im Verhältnis zu deinem Körper, nur für dich. Keine XP-Vergabe. Eingabe
        wird nicht gespeichert.
        {lift.id === "pullup" && " Als Trainingsgewicht zählt hier, was du zusätzlich trägst."}
      </Text>
    </View>
  );
}
export function StrengthPanel({ tone }) {
  const { width, fontScale = 1 } = useWindowDimensions();
  const [weight, w] = useState("60"),
    [reps, r] = useState("5"),
    [exercise, setExercise] = useState(maxLiftNames[0]),
    [choosing, choose] = useState(false),
    [comparing, compare] = useState(false),
    [body, setBody] = useState("");
  const kg = parse(weight, 1, 1000),
    count = parse(reps, 1, 12, true);
  const estimate = kg !== null && count !== null ? oneRepMax(kg, count) : null;
  // The actual Web sheet's usable width is outer width minus 40. Two 176 px fields
  // plus a 14 px gap need 366 px; on 390 dp they must stack.
  const stacked = Math.min(width, 480) - 40 < 366 || fontScale > 1.2;
  return (
    <View style={{ gap: 18 }}>
      <View style={{ gap: 6 }}>
        <Label>Übung</Label>
        <View
          style={{
            ...row,
            borderWidth: 1,
            borderColor: "#ffffff24",
            borderRadius: 14,
            paddingLeft: 14,
            minHeight: 48,
          }}
        >
          <TextInput
            accessibilityLabel="Übung"
            value={exercise}
            onChangeText={setExercise}
            maxLength={60}
            style={{ flex: 1, minWidth: 0, minHeight: 48, color: "white", fontSize: 16 }}
          />
          <Pressable
            accessibilityLabel="Übung auswählen"
            accessibilityRole="button"
            accessibilityState={{ expanded: choosing }}
            onPress={() => choose(!choosing)}
            style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
          >
            <ChevronDown size={20} color={tone.ink} />
          </Pressable>
        </View>
        {choosing &&
          maxLiftNames.map((name) => (
            <ToolButton
              key={name}
              label={name}
              selected={exercise === name}
              tone={tone}
              onPress={() => {
                setExercise(name);
                choose(false);
              }}
            />
          ))}
      </View>
      <View style={stacked ? { gap: 14 } : { ...row, gap: 14, alignItems: "stretch" }}>
        <NumberField
          label="Gewicht"
          unit="kg"
          value={weight}
          onChange={w}
          min={1}
          max={1000}
          step={2.5}
          tone={tone}
        />
        <NumberField
          label="Wiederholungen"
          value={reps}
          onChange={r}
          min={1}
          max={12}
          step={1}
          integer
          tone={tone}
        />
      </View>
      {estimate === null ? (
        <Text accessibilityLiveRegion="polite" style={sub}>
          Bitte 1–1.000 kg und 1–12 Wiederholungen eingeben.
        </Text>
      ) : (
        <>
          <Big
            tone={tone}
            value={fmt(Math.round(estimate * 2) / 2) + " kg"}
            label="geschätztes Maximum für eine Wiederholung"
          />
          <Steps sets={loadsFor(estimate).slice(1)} />
          <StrengthComparison
            {...{ exercise, kg, count, tone, body, setBody, comparing, compare }}
          />
        </>
      )}
      <Text style={sub}>
        Epley-Schätzung, kein tatsächlich gemessener Bestwert. Die Schätzung wird bei vielen
        Wiederholungen ungenau. Keine XP-Vergabe.
      </Text>
      <Text style={sub}>
        Teilfunktion: Gespeicherte Sätze und Verlauf aus dem Web fehlen in diesem Werkzeug noch.
      </Text>
    </View>
  );
}
const PLATE_BARS = [
  ["20", "20 kg"],
  ["15", "15 kg"],
  ["10", "10 kg"],
  ["0", "Ohne Stange"],
];
const validPlates = (v) =>
  Array.isArray(v) &&
  v.length > 0 &&
  v.every((n) => PLATES.includes(n)) &&
  new Set(v).size === v.length;
export function PlatesPanel({ tone, uid, current }) {
  const { light } = useTheme();
  const [target, setTarget] = useState("60"),
    [bar, setBar] = useState("20");
  const [mine, save, ready] = useLocal("tools.plates." + uid, [...PLATES], validPlates);
  const currentMine = useRef(mine);
  currentMine.current = mine;
  const kg = parse(target, 1, 1000),
    result = kg !== null ? platesFor(kg, Number(bar), mine) : null;
  const ramp = kg !== null ? rampFor(kg, Number(bar)) : [];
  function toggle(n) {
    if (!current() || !ready) return;
    const previous = currentMine.current;
    const next = previous.includes(n) ? previous.filter((x) => x !== n) : [...previous, n];
    if (next.length) {
      currentMine.current = next;
      save(next);
    }
  }
  const counted = result
    ? [...new Set(result.side)]
        .map((n) => result.side.filter((x) => x === n).length + " × " + fmt(n) + " kg")
        .join(", ")
    : "";
  return (
    <View style={{ gap: 18 }}>
      <NumberField
        label="Zielgewicht"
        value={target}
        onChange={setTarget}
        min={1}
        max={1000}
        step={2.5}
        unit="kg"
        tone={tone}
      />
      <Choice label="Stange" items={PLATE_BARS} value={bar} change={setBar} tone={tone} />
      {result ? (
        <>
          <View
            accessible
            accessibilityLabel={
              result.side.length ? `Auf jede Seite: ${counted}` : "Keine Scheiben nötig"
            }
            style={{
              ...row,
              flexWrap: "wrap",
              justifyContent: "center",
              gap: 5,
              padding: 10,
              borderRadius: 16,
              backgroundColor: "#ffffff0d",
            }}
          >
            {result.side.map((plate, index) => (
              <View
                key={index}
                originalColors
                style={{
                  height: 32 + plate * 1.6,
                  minWidth: 23,
                  maxWidth: 35,
                  borderRadius: 7,
                  backgroundColor: tone.ink,
                  justifyContent: "center",
                  alignItems: "center",
                }}
              >
                <Text
                  originalColors
                  style={{ fontWeight: "600", color: light ? "#fff" : "#101010", fontSize: 11 }}
                >
                  {fmt(plate)}
                </Text>
              </View>
            ))}
            {!result.side.length && <Text style={sub}>Keine Scheiben nötig</Text>}
          </View>
          <Text accessibilityLiveRegion="polite" style={title}>
            {result.side.length ? "Auf jede Seite: " + counted : "Die Stange allein reicht."}
            {result.rest > 0
              ? ` Mit deinen Scheiben geht ${fmt(result.total)} kg, es fehlen ${fmt(result.rest)} kg.`
              : ""}
          </Text>
        </>
      ) : (
        <Text style={sub}>
          {kg === null
            ? "Bitte ein gültiges Zielgewicht eingeben."
            : "Das Ziel ist leichter als die Stange."}
        </Text>
      )}
      {!!ramp.length && (
        <View style={{ gap: 8 }}>
          <Label>Vorher zum Aufwärmen</Label>
          <Steps sets={ramp} />
        </View>
      )}
      <Label>Deine Scheiben</Label>
      <View style={{ ...row, flexWrap: "wrap" }}>
        {PLATES.map((plate) => (
          <ToolButton
            key={plate}
            label={fmt(plate) + " kg"}
            selected={mine.includes(plate)}
            disabled={!ready || (mine.length === 1 && mine[0] === plate)}
            onPress={() => toggle(plate)}
            tone={tone}
          />
        ))}
      </View>
      <Text style={sub}>Scheibenauswahl auf diesem Gerät gespeichert.</Text>
    </View>
  );
}

export function WarmupPanel({ tone, current }) {
  const [id, setId] = useState("pushup"),
    [index, setIndex] = useState(-1),
    [left, setLeft] = useState(0),
    [running, setRunning] = useState(false);
  const deadline = useRef(0),
    generation = useRef(0),
    state = useRef({ index, left, running });
  state.current = { index, left, running };
  const moves = WARMUPS[id].moves,
    move = moves[index],
    over = index >= moves.length;
  function go(next) {
    if (!current()) return;
    const seconds = moves[next]?.seconds ?? 0;
    generation.current++;
    state.current = { index: next, left: seconds, running: !!moves[next] };
    deadline.current = Date.now() + seconds * 1000;
    setIndex(next);
    setLeft(seconds);
    setRunning(!!moves[next]);
  }
  function pause() {
    if (!state.current.running) return;
    const remaining = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
    generation.current++;
    state.current = { ...state.current, left: remaining, running: false };
    setLeft(remaining);
    setRunning(false);
  }
  function resume() {
    if (!current()) return;
    if (state.current.left <= 0) {
      go(index + 1);
      return;
    }
    generation.current++;
    deadline.current = Date.now() + state.current.left * 1000;
    state.current = { ...state.current, running: true };
    setRunning(true);
  }
  useEffect(() => {
    if (!running) return;
    const issued = generation.current;
    const tick = () => {
      if (!current() || issued !== generation.current || !state.current.running) return;
      const remaining = Math.ceil((deadline.current - Date.now()) / 1000);
      if (remaining <= 0) {
        go(index + 1);
        return;
      }
      setLeft(remaining);
    };
    const timer = setInterval(tick, 200);
    return () => clearInterval(timer);
  }, [running, index, id]);
  useEffect(() => {
    const listener = AppState.addEventListener("change", (next) => {
      if (next !== "active" && state.current.running) pause();
    });
    return () => listener.remove();
  }, []);
  const ratio = move ? Math.min(1, Math.max(0, left / move.seconds)) : 0;
  return (
    <View style={{ gap: 18 }}>
      <Choice
        label="Übung"
        items={Object.entries(WARMUPS).map(([k, v]) => [k, v.name])}
        value={id}
        tone={tone}
        change={(next) => {
          if (!current()) return;
          generation.current++;
          state.current = { index: -1, left: 0, running: false };
          setId(next);
          setIndex(-1);
          setLeft(0);
          setRunning(false);
        }}
      />
      {move ? (
        <View style={{ gap: 8, alignItems: "center" }}>
          <View style={{ width: 132, height: 132, alignItems: "center", justifyContent: "center" }}>
            <Svg width={132} height={132} viewBox="0 0 132 132">
              <Circle cx={66} cy={66} r={59} fill="none" stroke={tone.soft} strokeWidth={8} />
              <Circle
                cx={66}
                cy={66}
                r={59}
                fill="none"
                stroke={tone.ink}
                strokeWidth={8}
                strokeLinecap="round"
                strokeDasharray={String(2 * Math.PI * 59)}
                strokeDashoffset={(1 - ratio) * 2 * Math.PI * 59}
                rotation="-90"
                origin="66,66"
              />
            </Svg>
            <Text
              style={{
                position: "absolute",
                ...title,
                fontSize: 36,
                fontVariant: ["tabular-nums"],
              }}
            >
              {left}
            </Text>
          </View>
          <Text accessibilityRole="header" style={{ ...title, fontSize: 19 }}>
            {move.name}
          </Text>
          <Text style={{ ...sub, textAlign: "center" }}>{move.how}</Text>
        </View>
      ) : (
        <Big
          tone={tone}
          value={
            over
              ? "Fertig"
              : Math.round(moves.reduce((sum, m) => sum + m.seconds, 0) / 60) + " Minuten"
          }
          label={over ? "Du bist warm. Viel Erfolg beim Training!" : moves.length + " Bewegungen"}
        />
      )}
      <View style={{ ...row, flexWrap: "wrap", justifyContent: "center" }}>
        {move && <ToolButton label="Von vorn" onPress={() => go(0)} tone={tone} />}
        <ToolButton
          label={running ? "Pause" : move ? "Weiter" : over ? "Noch einmal" : "Los"}
          onPress={() => (running ? pause() : move ? resume() : go(0))}
          main
          tone={tone}
        />
        {move && <ToolButton label="Nächste Bewegung" onPress={() => go(index + 1)} tone={tone} />}
      </View>
      {moves.map((m, i) => (
        <View
          key={m.name}
          style={{
            ...row,
            minHeight: 56,
            borderBottomWidth: 1,
            borderColor: "#ffffff24",
            justifyContent: "space-between",
            opacity: i < index ? 0.55 : 1,
          }}
        >
          <Text style={{ ...title, flex: 1, color: i === index ? tone.ink : "white" }}>
            {m.name}
          </Text>
          <Text style={sub}>{m.seconds} s</Text>
        </View>
      ))}
    </View>
  );
}

export function ClipboardPanel({ tone, current }) {
  const [text, setText] = useState(""),
    [receipt, report] = useState(""),
    [busy, setBusy] = useState(false);
  const latest = useRef(text);
  latest.current = text;
  const active = useRef(true),
    lock = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const stats = studioTextStats(text),
    supported = typeof NativeModules.AloTextPicker?.copyMiraAnswer === "function";
  async function copy() {
    if (
      !current() ||
      !active.current ||
      lock.current ||
      busy ||
      !supported ||
      !text ||
      text.includes("\0")
    )
      return;
    lock.current = true;
    setBusy(true);
    report("");
    try {
      const ok = await NativeModules.AloTextPicker.copyMiraAnswer(text);
      if (active.current && current() && latest.current === text)
        report(ok === true ? "Kopiert." : "Kopieren fehlgeschlagen.");
    } catch {
      if (active.current && current() && latest.current === text)
        report("Kopieren fehlgeschlagen.");
    } finally {
      lock.current = false;
      if (active.current && current()) setBusy(false);
    }
  }
  function change(value) {
    setText(value.slice(0, 8000));
    report("");
  }
  return (
    <View style={{ gap: 18 }}>
      <Label>Text einfügen</Label>
      <TextInput
        accessibilityLabel="Text einfügen"
        multiline
        autoCorrect={false}
        autoCapitalize="none"
        maxLength={8000}
        value={text}
        onChangeText={change}
        style={{ ...field, minHeight: 150, textAlignVertical: "top", paddingVertical: 12 }}
      />
      <Text style={sub}>
        {fmt(stats.words, 0)} {stats.words === 1 ? "Wort" : "Wörter"} · {fmt(stats.characters, 0)}{" "}
        Zeichen
      </Text>
      <View style={{ ...row, flexWrap: "wrap" }}>
        {STUDIO_TEXT_FORMATS.map(({ id, label }) => (
          <ToolButton
            key={id}
            label={label}
            disabled={!text || busy}
            onPress={() => {
              if (!current()) return;
              const output = formatStudioText(text, id);
              if (output.length <= 8000) change(output);
              else report("Ergebnis zu lang.");
            }}
            tone={tone}
          />
        ))}
      </View>
      <View style={{ ...row, flexWrap: "wrap" }}>
        <ToolButton
          label="Kopieren"
          disabled={!text || busy || !supported || text.includes("\0")}
          onPress={copy}
          main
          tone={tone}
        />
        <ToolButton
          label="Sofort löschen"
          disabled={!text || busy}
          onPress={() => change("")}
          tone={tone}
        />
      </View>
      {!!receipt && (
        <Text accessibilityLiveRegion="polite" style={sub}>
          {receipt}
        </Text>
      )}
      {!supported && <Text style={sub}>System-Zwischenablage nicht verfügbar.</Text>}
      <Text style={sub}>
        Maximal 8.000 Zeichen. Beim Schließen wird der Text verworfen. Alo liest die Zwischenablage
        nicht automatisch.
      </Text>
    </View>
  );
}
