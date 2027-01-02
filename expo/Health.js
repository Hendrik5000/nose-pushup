import { NativeRecovery } from "./NativeRecovery";
import { buildSleepWeek, sleepChartScale, sleepDebtHours } from "./sleep-week";
import { Modal } from "react-native";
import { SafeAreaView, useTheme } from "./Theme";
import ArrowLeft from "lucide-react-native/icons/arrow-left";
import Home from "lucide-react-native/icons/house";
import { useLocal } from "./MarketBlocks";
import { WATCH_BRANDS } from "./watch-brands";
import { watchPreview, saveWatchPreview } from "./native-watch-import";
import { formatWatchImportResult } from "./watch-file";
import { NativeHealthExtra } from "./NativeHealthExtra";
import { Text, View, ScrollView, TextInput, Pressable, LinearGradient, Tint } from "./Theme";
import React, { useEffect, useRef, useState, useId } from "react";
import {
  AccessibilityInfo,
  AppState,
  Animated,
  Easing,
  useWindowDimensions,
  Linking,
  Alert,
} from "react-native";
import Svg, { G, Path, Circle, ClipPath, Defs } from "react-native-svg";

import * as vault from "expo-secure-store";
import Scale from "lucide-react-native/icons/scale";
import Pulse from "lucide-react-native/icons/heart-pulse";
import Steps from "lucide-react-native/icons/footprints";
import Moon from "lucide-react-native/icons/moon";
import Flame from "lucide-react-native/icons/flame";
import Fitness from "lucide-react-native/icons/dumbbell";
import Watch from "lucide-react-native/icons/watch";
import Plus from "lucide-react-native/icons/plus";
import Minus from "lucide-react-native/icons/minus";
import Left from "lucide-react-native/icons/chevron-left";
import Right from "lucide-react-native/icons/chevron-right";
import { db } from "./client";
import {
  healthGoal,
  healthWeek,
  healthWeeksBack,
  healthDayText,
  healthSource,
  measuredHealthValue,
  averageMeasuredHealthValue,
  formatDecimal,
  formatPlain,
  HEALTH_MEASURES,
  localDay,
  loadHealth,
  saveHealth,
  HealthEntryInputError,
} from "./health-data";

const row = { flexDirection: "row", alignItems: "center", gap: 8 };
const center = { justifyContent: "center", alignItems: "center" };
const ink = { color: "#f8f8f8", fontWeight: "600", fontSize: 15 };
const sub = { color: "#c1c4cb", fontSize: 13, lineHeight: 19 };
const heading = { ...ink, fontWeight: "700", fontSize: 20, letterSpacing: -0.6 };
const panel = { borderRadius: 24, backgroundColor: "#19191b", padding: 16, gap: 12 };
const field = {
  ...ink,
  minHeight: 46,
  backgroundColor: "#080809",
  borderRadius: 12,
  paddingHorizontal: 12,
};
const blue = "#badcff";
const colors = ["#338ced", "#00a888", "#f29a58"];
const dateText = (day, options = { day: "numeric", month: "short" }) =>
  new Date(day + "T12:00:00").toLocaleDateString("de-DE", options);
const dayName = (day) => dateText(day, { weekday: "long", day: "numeric", month: "long" });
function Button({ label, Icon, action, active = false, disabled = false, only = false, style }) {
  const color = active ? "#111" : "#f8f8f8";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected: active }}
      disabled={disabled}
      onPress={action}
      style={({ pressed }) => [
        {
          ...row,
          ...center,
          minHeight: 44,
          minWidth: 44,
          paddingHorizontal: 6,
          borderRadius: 14,
          backgroundColor: active ? blue : "#000a",
          opacity: disabled ? 0.38 : pressed ? 0.6 : 1,
        },
        style,
      ]}
    >
      {Icon && <Tint icon={Icon} color={color} size={19} />}
      {!only && (
        <Text style={{ ...ink, color, textAlign: "center", flexShrink: 1, fontSize: 14 }}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}
function useProgress(key) {
  const [progress, set] = useState(1);
  useEffect(() => {
    let alive = true,
      animation;
    const v = new Animated.Value(0);
    const listener = v.addListener(({ value }) => {
      if (alive) set(value);
    });
    function motion(still) {
      if (!alive) return;
      animation?.stop();
      if (still) {
        set(1);
        return;
      }
      v.setValue(0);
      animation = Animated.timing(v, {
        toValue: 1,
        duration: 1100,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: false,
      });
      animation.start();
    }
    AccessibilityInfo.isReduceMotionEnabled()
      .then(motion)
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", motion);
    return () => {
      alive = false;
      sub.remove();
      animation?.stop();
      v.removeListener(listener);
    };
  }, [key]);
  return progress;
}
function Rings({ entry, goal }) {
  const { width } = useWindowDimensions();
  const size = width >= 416 ? 152 : Math.min(120, Math.max(92, width * 0.27));
  const progress = useProgress(entry.day);
  const ratios = [entry.steps / goal, entry.sleep_min / 480];
  return (
    <View
      style={{
        ...row,
        gap: width >= 416 ? 32 : Math.max(14, width * 0.04),
        marginTop: 14,
        marginBottom: 6,
      }}
    >
      <Svg width={size} height={size} viewBox="0 0 100 100">
        {[42, 29].map((r, i) => {
          const length = 2 * Math.PI * r;
          return (
            <G key={i} transform="rotate(-90 50 50)" fill="none" stroke={colors[i]} strokeWidth={9}>
              <Circle cx={50} cy={50} r={r} strokeOpacity={0.2} />
              {ratios[i] > 0 && progress > 0 && (
                <Circle
                  cx={50}
                  cy={50}
                  r={r}
                  strokeLinecap="round"
                  strokeDasharray={[length * Math.min(1, ratios[i]) * progress, length]}
                />
              )}
            </G>
          );
        })}
      </Svg>
      <View style={{ flex: 1, gap: 10 }}>
        {[Steps, Moon, Flame].map((Icon, i) => {
          const v = measuredHealthValue([entry.steps, entry.sleep_min, entry.active_kcal][i]);
          const val = v
            ? i === 1
              ? formatDecimal((v * progress) / 60) + " h"
              : formatPlain(Math.round(v * progress)) + (i === 2 ? " kcal" : "")
            : "—";
          return (
            <View key={i}>
              <View style={{ ...row, gap: 5 }}>
                <Tint icon={Icon} size={15} color={colors[i]} />
                <Text style={{ ...sub, flexShrink: 1 }}>
                  {["Schritte", "Schlaf", "Aktive Energie"][i]}
                </Text>
              </View>
              <Text style={{ ...heading, fontSize: 19 }}>{val}</Text>
              {(!v || i < 2) && (
                <Text style={{ ...sub, fontSize: 12 }}>
                  {v
                    ? Math.round(ratios[i] * 100) + " % von " + (i ? "8 h" : formatPlain(goal))
                    : "Nicht erfasst"}
                </Text>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}
const glassPath = "M6 4h36l-4 48a5 5 0 0 1-5 4.6H15A5 5 0 0 1 10 52Z";
function Glass({ water }) {
  const id = "glass" + useId().replace(/\W/g, "");
  const t = useProgress(water);
  const y = (1 - Math.min(1, water / 2500)) * 54 + 2;
  return (
    <Svg width={30} height={38} viewBox="0 0 48 60">
      <Defs>
        <ClipPath id={id}>
          <Path d={glassPath} />
        </ClipPath>
      </Defs>
      <G clipPath={"url(#" + id + ")"}>
        <Path
          transform={"translate(" + (t - 1) * 32 + " " + y + ")"}
          d="M-48 4q12-6 24 0t24 0 24 0 24 0 24 0 24 0V64H-48Z"
          fill="#338ced"
        />
      </G>
      {water > 0 && t < 1 && <Circle cx={24} cy={6 + t * y} r={2.6} fill="#338ced" />}
      <Path d={glassPath} stroke="#bcbec4" strokeWidth={1.8} fill="none" />
    </Svg>
  );
}
const feelings = ["Schwer", "Mäßig", "Okay", "Gut", "Top"];
function Quick({ uid, day, minutes }) {
  const [values, set] = useState(null),
    [failed, fail] = useState(false),
    [undo, offer] = useState(0);
  const key = "health.quick." + uid + "." + day;
  const ref = useRef(null),
    queue = useRef(Promise.resolve());
  useEffect(() => {
    let live = true;
    vault
      .getItemAsync(key)
      .then((raw) => {
        const v = raw ? JSON.parse(raw) : { water: 0, mood: null, sleep: null };
        if (
          !Number.isFinite(v?.water) ||
          v.water < 0 ||
          (v.sleep != null && !Number.isFinite(v.sleep))
        )
          throw Error();
        if (live) {
          ref.current = v;
          set(v);
        }
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
    };
  }, [key]);
  function write(patch) {
    const next = { ...ref.current, ...patch };
    ref.current = next;
    set(next);
    queue.current = queue.current
      .then(() => vault.setItemAsync(key, JSON.stringify(next)))
      .then(() => fail(false))
      .catch(() => fail(true));
  }
  if (!values)
    return failed ? (
      <Text style={sub}>Die lokalen Einträge konnten nicht gelesen werden.</Text>
    ) : null;
  const { water, mood, sleep } = values;
  const hours = sleep ?? (minutes ? Math.round(minutes / 15) / 4 : null);
  const half = {
    ...panel,
    backgroundColor: "transparent",
    padding: 12,
    flex: 1,
    justifyContent: "space-between",
  };
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <LinearGradient style={half} colors={["#093954", "#0b1c28"]}>
          <View>
            <View style={{ ...row, justifyContent: "space-between", gap: 0 }}>
              <Text style={{ ...heading, flexShrink: 1, fontSize: 18 }}>
                {formatDecimal(water / 1000, 2)} l
              </Text>
              <Glass water={water} />
            </View>
            <Text style={sub}>von 2,5 l Wasser</Text>
          </View>
          <View style={row}>
            {[250, 500].map((ml) => (
              <Button
                key={ml}
                style={{ flex: 1, paddingHorizontal: 0 }}
                label={"+" + ml}
                action={() => {
                  write({ water: ref.current.water + ml });
                  offer(ml);
                }}
              />
            ))}
          </View>
        </LinearGradient>
        <LinearGradient style={half} colors={["#30294d", "#1c192b"]}>
          <View>
            <Text style={heading}>{hours === null ? "—" : formatPlain(hours) + " h"}</Text>
            <Text style={sub}>
              {hours === null
                ? "Schlaf letzte Nacht"
                : sleep == null
                  ? "Schlaf, gemessen"
                  : "Schlaf"}
            </Text>
          </View>
          <View style={row}>
            <Button
              style={{ flex: 1 }}
              label="Eine halbe Stunde weniger Schlaf"
              only
              Icon={Minus}
              action={() => write({ sleep: Math.max(0.5, (hours ?? 8) - 0.5) })}
            />
            <Button
              style={{ flex: 1 }}
              label={
                hours === null ? "8 Stunden Schlaf eintragen" : "Eine halbe Stunde mehr Schlaf"
              }
              only
              Icon={Plus}
              action={() => write({ sleep: hours === null ? 8 : Math.min(24, hours + 0.5) })}
            />
          </View>
        </LinearGradient>
      </View>
      {!!undo && (
        <Button
          label={undo + " ml Wasser rückgängig machen"}
          action={() => {
            write({ water: Math.max(0, water - undo) });
            offer(0);
          }}
        />
      )}
      <LinearGradient
        style={{ ...panel, backgroundColor: "transparent" }}
        colors={["#423317", "#241f13"]}
      >
        <Text style={{ ...ink, fontSize: 16 }}>{feelings[mood] || "Wie fühlst du dich?"}</Text>
        <View style={row}>
          {["😫", "😕", "😐", "🙂", "🔥"].map((face, i) => (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel={feelings[i]}
              accessibilityState={{ selected: mood === i }}
              onPress={() => write({ mood: mood === i ? null : i })}
              style={{
                ...center,
                flex: 1,
                minHeight: 44,
                borderRadius: 14,
                backgroundColor: mood === i ? blue : "#000b",
              }}
            >
              <Text style={{ fontSize: 21 }}>{face}</Text>
            </Pressable>
          ))}
        </View>
      </LinearGradient>
      {failed && (
        <Text accessibilityRole="alert" style={sub}>
          Das ließ sich auf diesem Gerät nicht speichern.
        </Text>
      )}
    </View>
  );
}
const blank = { steps: "", kcal: "", sleepHours: "", weight: "" };
const pretty = (day) => day.split("-").reverse().join(".");
function Entry({ uid, day, update }) {
  const [date, change] = useState(pretty(day)),
    [draft, edit] = useState(blank),
    [message, notify] = useState(""),
    [busy, setBusy] = useState(false);
  const lock = useRef(false);
  async function store() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    notify("");
    try {
      const { entry, profileSaved } = await saveHealth(db, uid, date, draft);
      edit(blank);
      update(entry);
      notify(
        profileSaved
          ? "Gesundheitsdaten gespeichert ✓"
          : "Tageswerte gespeichert. Das Profilgewicht konnte nicht aktualisiert werden.",
      );
    } catch (error) {
      notify(
        error instanceof HealthEntryInputError
          ? error.message
          : "Speichern nicht bestätigt. Bitte aktualisiere den Verlauf und prüfe die Verbindung.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <View style={panel}>
      <Text style={sub}>Ein gespeicherter Gewichtswert aktualisiert auch dein Profil.</Text>
      <View style={{ ...row, flexWrap: "wrap", rowGap: 14 }}>
        {[
          ["day", "Datum", "TT.MM.JJJJ"],
          ["steps", "Schritte", "8000"],
          ["kcal", "Aktive kcal", "450"],
          ["sleepHours", "Schlaf (h)", "7,5"],
          ["weight", "Gewicht (kg)", "78"],
        ].map(([key, title, example]) => (
          <View key={key} style={{ width: key === "day" ? "100%" : "48%", gap: 5 }}>
            <Text style={sub}>{title}</Text>
            <TextInput
              style={field}
              accessibilityLabel={title}
              editable={!busy}
              value={key === "day" ? date : draft[key]}
              placeholder={example}
              placeholderTextColor="#949494"
              maxLength={10}
              keyboardType={key === "day" ? "default" : "decimal-pad"}
              onChangeText={(value) => {
                notify("");
                if (key === "day") change(value);
                else edit({ ...draft, [key]: value });
              }}
            />
          </View>
        ))}
      </View>
      {!!message && (
        <Text accessibilityLiveRegion="polite" style={sub}>
          {message}
        </Text>
      )}
      <Button label={busy ? "Speichert …" : "Speichern"} active disabled={busy} action={store} />
    </View>
  );
}
function History({ entries, day, goal, initial = "steps" }) {
  const [measure, pick] = useState(initial),
    [back, move] = useState(0),
    [chosen, select] = useState(null),
    [limit, show] = useState(0);
  const week = healthWeek(entries, day, back),
    { of, text, unit } = HEALTH_MEASURES[measure];
  const values = week.map(({ entry }) => (entry ? of(entry) : 0));
  const max = Math.max(healthGoal(measure, goal) || 0, ...values) || 1;
  const { average, count } = averageMeasuredHealthValue(values);
  const current =
    week.find((d) => d.day === chosen) ||
    [...week].reverse().find((d) => d.entry && of(d.entry) > 0) ||
    week[6];
  const describe = (v) => (v > 0 ? text(v) + " " + unit : "Nicht erfasst");
  const keys = Object.keys(HEALTH_MEASURES);
  return (
    <View style={panel}>
      <View style={row}>
        <View style={{ flex: 1 }}>
          <Text style={heading}>Verlauf</Text>
          <Text style={sub}>
            {back ? dateText(week[0].day) + " bis " + dateText(week[6].day) : "Letzte 7 Tage"}
          </Text>
        </View>
        <Button
          Icon={Left}
          only
          label="Eine Woche früher"
          disabled={back >= healthWeeksBack(entries, day)}
          action={() => {
            move(back + 1);
            select(null);
          }}
        />
        <Button
          Icon={Right}
          only
          label="Eine Woche später"
          disabled={!back}
          action={() => {
            move(back - 1);
            select(null);
          }}
        />
      </View>
      <View style={row}>
        {keys.map((k) => (
          <Button
            style={{ flex: 1, paddingHorizontal: 1 }}
            key={k}
            label={HEALTH_MEASURES[k].label}
            active={measure === k}
            action={() => {
              pick(k);
              select(null);
            }}
          />
        ))}
      </View>
      <View>
        <Text style={sub}>{dayName(current.day)}</Text>
        <Text style={heading}>{describe(current.entry ? of(current.entry) : 0)}</Text>
        {!!current.entry && (
          <Text style={sub}>
            {[healthDayText(current.entry, measure), healthSource(current.entry.source)]
              .filter(Boolean)
              .join(" · ")}
          </Text>
        )}
      </View>
      <View style={{ ...row, gap: 3 }}>
        {week.map(({ day: d }, i) => (
          <Pressable
            key={d}
            accessibilityRole="button"
            accessibilityState={{ selected: current.day === d }}
            accessibilityLabel={dayName(d) + ", " + describe(values[i])}
            onPress={() => select(d)}
            style={{
              flex: 1,
              alignItems: "center",
              paddingVertical: 6,
              gap: 5,
              borderRadius: 12,
              backgroundColor: current.day === d ? "#ffffff1c" : "transparent",
            }}
          >
            <View
              style={{
                height: 104,
                backgroundColor: "#ffffff08",
                width: "55%",
                borderRadius: 8,
                justifyContent: "flex-end",
              }}
            >
              <View
                style={{
                  borderRadius: 8,
                  height: values[i] > 0 ? Math.max(4, (104 * values[i]) / max) : 0,
                  backgroundColor: colors[keys.indexOf(measure)],
                }}
              />
            </View>
            <Text style={sub}>{dateText(d, { weekday: "short" }).slice(0, 2)}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={sub}>
        {count
          ? "Im Schnitt " +
            text(average) +
            " " +
            unit +
            " an " +
            count +
            (count === 1 ? " Tag" : " Tagen")
          : "In dieser Woche ist dazu nichts erfasst."}
      </Text>
      {entries.length > 0 && (
        <Button
          label={
            limit
              ? "Liste schließen"
              : entries.length === 1
                ? "Den Tag als Liste"
                : "Alle " + entries.length + " Tage als Liste"
          }
          action={() => show(limit ? 0 : 30)}
        />
      )}
      {entries.slice(0, limit).map((entry) => (
        <View
          key={entry.day}
          style={{ paddingVertical: 6, borderTopWidth: 1, borderColor: "#ffffff1a" }}
        >
          <Text style={ink}>
            {pretty(entry.day)} {healthSource(entry.source)}
          </Text>
          <Text style={sub}>{healthDayText(entry) || "Nicht erfasst"}</Text>
        </View>
      ))}
      {limit > 0 && entries.length > limit && (
        <Button label="Weitere Tage" action={() => show(limit + 30)} />
      )}
    </View>
  );
}
function Weight({ entries }) {
  const data = entries
    .filter((d) => d.weight_kg > 0)
    .slice(0, 14)
    .reverse();
  if (data.length < 2)
    return (
      <View style={panel}>
        <Text style={sub}>Gewichtstrend: mindestens 2 Einträge nötig (Health / manuell).</Text>
      </View>
    );
  const weights = data.map((d) => d.weight_kg),
    min = Math.min(...weights),
    max = Math.max(...weights),
    last = weights.at(-1),
    delta = last - weights[0];
  return (
    <View style={panel}>
      <View style={row}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={sub}>Gewichtstrend</Text>
          <Text style={heading}>{formatDecimal(last)} kg</Text>
          <Text style={sub}>
            {delta > 0 ? "+" : delta === 0 ? "±" : ""}
            {formatDecimal(delta)} kg im Zeitraum
          </Text>
        </View>
        <Tint icon={Scale} size={28} color={ink.color} />
      </View>
      <View style={{ ...row, alignItems: "flex-end", gap: 4, height: 64 }}>
        {data.map((d) => (
          <View
            key={d.day}
            accessible
            accessibilityLabel={pretty(d.day) + ", " + formatDecimal(d.weight_kg) + " kg"}
            style={{
              flex: 1,
              height: max === min ? 32 : Math.max(5, (64 * (d.weight_kg - min)) / (max - min)),
              backgroundColor: blue,
              borderRadius: 4,
            }}
          />
        ))}
      </View>
    </View>
  );
}
function Goal({ goal, save }) {
  const [value, type] = useState(String(goal));
  return (
    <View style={panel}>
      <Text style={heading}>Schrittziel</Text>
      <View style={row}>
        <TextInput
          style={{ ...field, flex: 1 }}
          accessibilityLabel="Schritte pro Tag"
          value={value}
          onChangeText={type}
          keyboardType="number-pad"
          maxLength={5}
        />
        <Button
          active
          label="Speichern"
          action={() => {
            if (!/^\d+$/.test(value) || +value < 1000 || +value > 50000)
              return Alert.alert("Bitte 1.000 bis 50.000 Schritte eingeben.");
            save(+value);
          }}
        />
      </View>
      <Text style={sub}>{formatPlain(goal)} Schritte pro Tag</Text>
    </View>
  );
}
const tabs = [
  ["Heute", Pulse],
  ["Aktivität", Steps],
  ["Schlaf", Moon],
  ["Fitness", Fitness],
  ["Quellen", Watch],
];
export function SleepGoal({ steps, goal, save }) {
  const measured = measuredHealthValue(steps);
  const progress = useProgress(measured);
  const now = Math.min(measured ?? 0, goal);
  return (
    <View style={panel}>
      <View style={row}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ ...sub, fontSize: 12 }}>Schritt-Ziel</Text>
          <Text style={{ ...heading, fontWeight: "600" }}>
            {measured === null
              ? "Noch nicht erfasst"
              : formatPlain(Math.round(measured * progress)) + " / " + formatPlain(goal)}
          </Text>
        </View>
        <Tint icon={Steps} color={ink.color} size={28} />
      </View>
      {measured === null ? (
        <Text style={sub}>Ziel-Fortschritt unbekannt</Text>
      ) : (
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Tagesfortschritt zum Schritt-Ziel"
          accessibilityValue={{ min: 0, max: goal, now }}
          style={{ height: 8, backgroundColor: "#ffffff14", borderRadius: 4 }}
        >
          <View
            style={{
              height: 8,
              borderRadius: 4,
              backgroundColor: "#34d399",
              width: ((100 * now) / goal) * progress + "%",
            }}
          />
        </View>
      )}
      <View style={row}>
        {[6000, 8000, 10000, 12000].map((g) => (
          <Pressable
            key={g}
            accessibilityRole="button"
            accessibilityLabel={g + " Schritte als Ziel"}
            accessibilityState={{ selected: g === goal }}
            onPress={() => save(g)}
            style={{
              ...center,
              flex: 1,
              borderRadius: 8,
              borderWidth: 1,
              borderColor: g === goal ? blue : "#ffffff25",
              backgroundColor: g === goal ? "#badcff26" : "transparent",
              minHeight: 30,
            }}
          >
            <Text style={{ ...ink, fontSize: 10 }}>{g / 1000}k</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function SleepOverview({ day, week, openEntry, children }) {
  const { width } = useWindowDimensions();
  const measured = week.filter((x) => measuredHealthValue(x.sleep_min) !== null);
  const minutes = measured.map((x) => x.sleep_min);
  const mean = averageMeasuredHealthValue(minutes).average;
  const count = minutes.length;
  const debt = sleepDebtHours(minutes);
  const log = Object.fromEntries(
    measured.map((x) => [
      x.day,
      { date: x.day, hours: Math.round(x.sleep_min / 6) / 10, quality: null },
    ]),
  );
  const days = buildSleepWeek(log, new Date(day + "T12:00:00"));
  const scale = sleepChartScale(days);
  const progress = useProgress(day + ":" + minutes.join(","));
  const small = { ...sub, fontSize: 12, lineHeight: 17 };
  const tick = {
    ...ink,
    fontWeight: "400",
    fontVariant: ["tabular-nums"],
    fontSize: Math.min(12, Math.max(9, width * 0.027)),
  };
  const caption = { ...sub, fontSize: 11, lineHeight: 15 };
  return (
    <>
      <LinearGradient
        colors={["#272139", "#19191b"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.64, y: 0.3 }}
        style={{
          ...panel,
          ...row,
          gap: 14,
          paddingHorizontal: 18,
          borderWidth: 1,
          borderColor: "#a78bfa40",
          borderRadius: 20,
          minHeight: 107,
          flexWrap: "wrap",
        }}
      >
        <View
          style={{
            ...center,
            width: 43,
            height: 43,
            borderRadius: 22,
            backgroundColor: "#a78bfa2e",
          }}
        >
          <Tint icon={Moon} color="#a78bfa" size={19} />
        </View>
        <View style={{ flexGrow: 1, flexBasis: 108, gap: 2 }}>
          <Text style={{ ...sub, fontWeight: "600" }}>Erholung</Text>
          <Text style={{ ...heading, fontSize: 16 }}>Schlaf</Text>
          <Text style={small}>
            {mean === null
              ? "Noch keine Schlafdaten erfasst"
              : "Ø " +
                formatDecimal(mean / 60) +
                " h · " +
                count +
                (count === 1 ? " Nacht" : " Nächte") +
                " erfasst"}
          </Text>
          {mean === null && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Schlaf erfassen"
              onPress={openEntry}
              style={{ minHeight: 44, justifyContent: "center" }}
            >
              <Text style={{ ...ink, fontSize: 12 }}>Schlaf erfassen</Text>
            </Pressable>
          )}
        </View>
        {mean !== null && (
          <Text style={{ ...heading, fontSize: 22, fontVariant: ["tabular-nums"] }}>
            {formatDecimal(mean / 60)}
            <Text style={sub}> h</Text>
          </Text>
        )}
      </LinearGradient>
      {children}
      <View style={{ ...panel, gap: 0 }}>
        <View style={row}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={small}>Schlafschuld</Text>
            <Text style={{ ...heading, fontWeight: "600" }}>
              {count ? formatDecimal(debt) + " h" : "Noch keine Schlafdaten"}
            </Text>
            <Text style={small}>
              {!count
                ? "Erfasse oder synchronisiere deinen Schlaf für eine Einschätzung."
                : debt < 2
                  ? "Im grünen Bereich (Ziel 8 h/Nacht)."
                  : "Aufholen mit einer längeren Nacht oder Power-Nap."}
            </Text>
            {!!count && (
              <Text style={small}>
                {"Basis: " + count + " erfasste Nächte · fehlende Nächte nicht bewertet."}
              </Text>
            )}
          </View>
          <Tint icon={Moon} color={sub.color} size={28} />
        </View>
        {!!count && (
          <View style={{ marginTop: 12, paddingTop: 12, paddingBottom: 4 }}>
            <View style={{ ...row, justifyContent: "space-between", flexWrap: "wrap", rowGap: 4 }}>
              <Text style={{ ...ink, fontSize: 13 }}>Schlafdauer</Text>
              <Text style={caption}>{count + " von 7 Tagen · Skala 0–" + scale + " h"}</Text>
            </View>
            <View style={{ ...row, gap: 4, marginTop: 10 }}>
              {days.map(({ date, label, fullLabel, hours }) => {
                const value =
                  hours === null
                    ? "—"
                    : hours.toLocaleString("de-DE", { maximumFractionDigits: 2 }) + " h";
                return (
                  <View
                    key={date}
                    accessible
                    accessibilityLabel={
                      fullLabel + ": " + (hours === null ? "Keine Dauer eingetragen" : value)
                    }
                    style={{ flex: 1, alignItems: "center", gap: 5 }}
                  >
                    <Text adjustsFontSizeToFit numberOfLines={1} style={tick}>
                      {value}
                    </Text>
                    <View
                      style={{
                        height: 72,
                        width: "100%",
                        maxWidth: 28,
                        backgroundColor: "#ffffff12",
                        borderRadius: 6,
                        overflow: "hidden",
                        justifyContent: "flex-end",
                        alignItems: "center",
                      }}
                    >
                      {hours === null ? (
                        <View
                          style={{
                            width: "70%",
                            marginBottom: 5,
                            borderBottomWidth: 1,
                            borderStyle: "dashed",
                            borderColor: ink.color,
                            opacity: 0.45,
                          }}
                        />
                      ) : (
                        <View
                          style={{
                            width: "100%",
                            backgroundColor: ink.color,
                            opacity: 0.8,
                            borderTopLeftRadius: 5,
                            borderTopRightRadius: 5,
                            height: Math.max(2, ((72 * hours) / scale) * progress),
                          }}
                        />
                      )}
                    </View>
                    <Text
                      adjustsFontSizeToFit
                      numberOfLines={1}
                      style={{ ...tick, color: sub.color }}
                    >
                      {label}
                    </Text>
                  </View>
                );
              })}
            </View>
            <Text style={{ ...caption, marginTop: 8 }}>— = keine Dauer eingetragen.</Text>
          </View>
        )}
      </View>
    </>
  );
}

export function Health({ uid, go, account, settingsOnly = false }) {
  const [tab, pick] = useState(0),
    [entries, set] = useState([]),
    [status, info] = useState("Deine Werte werden geladen …"),
    [day, today] = useState(localDay()),
    [form, toggle] = useState(false),
    [goal, changeGoal] = useState(8000);
  const { width } = useWindowDimensions();
  const seq = useRef(0),
    live = useRef(true);
  const savingGoal = useRef(false),
    goalVersion = useRef(0);
  const goalKey = "health.goal." + uid;
  async function reload() {
    const n = ++seq.current;
    const active = () => live.current && seq.current === n;
    try {
      const next = await loadHealth(db, uid, active);
      if (active()) {
        set(next);
        info("");
      }
    } catch {
      if (active()) info("Der Verlauf konnte nicht geladen werden.");
    }
  }
  useEffect(() => {
    live.current = true;
    const version = ++goalVersion.current;
    vault
      .getItemAsync(goalKey)
      .then((value) => {
        if (
          live.current &&
          version === goalVersion.current &&
          account?.current() &&
          Number(value) >= 1000 &&
          Number(value) <= 50000
        )
          changeGoal(Number(value));
      })
      .catch(() => {});
    reload();
    function check() {
      today(localDay());
      reload();
    }
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") check();
    });
    const timer = setInterval(() => today(localDay()), 30000);
    const channel = db
      .channel("health-" + uid)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "health_entries", filter: "user_id=eq." + uid },
        reload,
      )
      .subscribe();
    return () => {
      live.current = false;
      seq.current++;
      clearInterval(timer);
      sub.remove();
      db.removeChannel(channel);
    };
  }, [uid]);
  const entry = entries.find((x) => x.day === day);
  const measured = entry && [entry.steps, entry.sleep_min, entry.active_kcal].some((v) => v > 0);
  const week = healthWeek(entries, day, 0)
    .map((x) => x.entry)
    .filter(Boolean);
  const steps = averageMeasuredHealthValue(week.map((x) => x.steps)).average;
  const nights = week.map((x) => x.sleep_min).filter((v) => v > 0);
  const sleep = averageMeasuredHealthValue(nights).average;

  async function saveGoal(value) {
    if (!live.current || !account?.current() || account.owner !== uid || savingGoal.current) return;
    savingGoal.current = true;
    goalVersion.current++;
    try {
      await vault.setItemAsync(goalKey, String(value));
      if (live.current && account.current()) changeGoal(value);
    } catch {
      if (live.current && account.current())
        Alert.alert("Schrittziel konnte nicht gespeichert werden.");
    } finally {
      savingGoal.current = false;
    }
  }
  const quick = <Quick uid={uid} key={day} day={day} minutes={entry?.sleep_min} />;
  const manual = (
    <View style={{ gap: 8 }}>
      <Button
        label="Werte manuell erfassen"
        Icon={form ? Minus : Plus}
        action={() => toggle(!form)}
        style={{ backgroundColor: "#19191b" }}
      />
      {form && (
        <Entry
          uid={uid}
          key={day}
          day={day}
          update={(item) => {
            if (!live.current) return;
            set((old) =>
              [item, ...old.filter((x) => x.day !== item.day)].sort((a, b) =>
                b.day.localeCompare(a.day),
              ),
            );
            reload();
          }}
        />
      )}
    </View>
  );
  const sources = (
    <>
      <Connect
        uid={uid}
        account={account}
        day={day}
        key={uid + ":" + (account?.epoch ?? "none") + ":" + day}
        entry={entry}
        compactHeader={settingsOnly}
        update={(item) => {
          set((old) =>
            [item, ...old.filter((x) => x.day !== item.day)].sort((a, b) =>
              b.day.localeCompare(a.day),
            ),
          );
          reload();
        }}
      />
      <NativeHealthExtra
        key={uid + ":" + (account?.epoch ?? "none") + ":" + day}
        uid={uid}
        account={account}
        day={day}
      />
    </>
  );
  if (settingsOnly)
    return (
      <View style={{ gap: 16 }}>
        <View style={{ ...row, gap: 14 }}>
          <Tint icon={Pulse} color="#badcff" size={22} />
          <View style={{ flex: 1 }}>
            <Text style={ink}>Health Connect</Text>
            <Text style={sub}>Zugriff, manuelle Werte und automatische Aktualisierung</Text>
          </View>
        </View>
        {sources}
        {manual}
        <WatchPreferences uid={uid} account={account} refresh={reload} />
      </View>
    );
  const titleSize = Math.min(32, Math.max(24, width * 0.07));
  return (
    <View style={{ gap: 18, width: "100%", maxWidth: 736, alignSelf: "center" }}>
      <View style={{ ...row, gap: 3 }}>
        {tabs.map(([label, Icon], i) => (
          <Pressable
            key={label}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === i }}
            onPress={() => pick(i)}
            style={{
              ...center,
              flex: 1,
              minHeight: 58,
              gap: 5,
              borderRadius: 15,
              backgroundColor: tab === i ? "#263748" : "#111",
            }}
          >
            <Tint icon={Icon} color={tab === i ? blue : "#ddd"} size={19} />
            <Text
              adjustsFontSizeToFit
              numberOfLines={1}
              style={{ ...ink, fontSize: width < 360 ? 10 : 11, color: tab === i ? blue : "#ccc" }}
            >
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
      {!!status && (
        <Text accessibilityLiveRegion="polite" style={sub}>
          {status}
        </Text>
      )}
      {tab === 0 && (
        <>
          <LinearGradient
            colors={["#183d42", "#142229"]}
            start={{ x: 0.2, y: 0 }}
            end={{ x: 0.8, y: 1 }}
            style={{ padding: 20, borderRadius: 28, gap: 4 }}
          >
            <Text style={{ ...ink, fontSize: 14 }}>{dayName(day)}</Text>
            <Text
              style={{
                ...heading,
                fontSize: titleSize,
                lineHeight: titleSize * 1.15,
                fontWeight: "800",
                letterSpacing: -titleSize * 0.035,
              }}
            >
              {measured ? "Dein Tag" : "Wie geht es dir heute?"}
            </Text>
            {measured ? (
              <Rings entry={entry} goal={goal} />
            ) : (
              !status && (
                <Text
                  style={{ ...sub, fontSize: 16, lineHeight: 24, marginTop: 6, color: "#edfaff" }}
                >
                  {entry
                    ? "Für heute gibt es einen Eintrag, aber noch keine Werte für Schritte, Schlaf oder aktive Energie."
                    : "Für heute ist noch nichts erfasst. Verbinde deine Uhr oder trage Schritte, Schlaf und Energie selbst ein."}
                </Text>
              )
            )}
            <View style={{ ...row, flexWrap: "wrap", marginTop: 12 }}>
              <Button
                label="Werte erfassen"
                Icon={Plus}
                active
                style={{ flexGrow: 1, borderRadius: 24, backgroundColor: "#e3f7f5", minHeight: 46 }}
                action={() => toggle(true)}
              />
              <Button
                label="Uhr verbinden"
                Icon={Watch}
                style={{
                  flexGrow: 1,
                  borderRadius: 24,
                  backgroundColor: "#ffffff1f",
                  minHeight: 46,
                }}
                action={() => pick(4)}
              />
            </View>
          </LinearGradient>
          {form && manual}
          {quick}
          {!form && manual}
          <History entries={entries} day={day} goal={goal} />
        </>
      )}
      {tab === 1 && (
        <>
          <View style={panel}>
            <Text style={heading}>Aktivität</Text>
            <Text style={sub}>Letzte 7 Tage</Text>
            <Text style={ink}>Ø Schritte · {steps ? formatPlain(Math.round(steps)) : "—"}</Text>
            <Text style={ink}>Ø Schlaf · {sleep ? formatDecimal(sleep / 60) + " h" : "—"}</Text>
            <Text style={ink}>
              Aktive Energie heute ·{" "}
              {entry?.active_kcal ? formatPlain(entry.active_kcal) + " kcal" : "—"}
            </Text>
          </View>
          <Goal key={goal} goal={goal} save={saveGoal} />
          <Weight entries={entries} />
          <History entries={entries} day={day} goal={goal} />
        </>
      )}
      {tab === 2 && (
        <>
          <SleepOverview
            day={day}
            week={week}
            openEntry={() => {
              toggle(true);
              pick(0);
            }}
          >
            <SleepGoal steps={entry?.steps} goal={goal} save={saveGoal} />
          </SleepOverview>
          <Weight entries={entries} />
          <History entries={entries} day={day} goal={goal} initial="sleep" />
        </>
      )}
      {tab === 3 && (
        <>
          <Text style={heading}>Fitness & Erholung</Text>
          <NativeRecovery
            key={uid + ":" + account?.epoch + ":" + day}
            uid={uid}
            account={account}
            day={day}
          />
          {quick}
          <Button label="Training" Icon={Fitness} active action={() => go("Training")} />
          <Button label="Programme" action={() => go("Programme")} />
          <Weight entries={entries} />
        </>
      )}
      {tab === 4 && (
        <>
          <Text style={heading}>Datenquellen verbinden</Text>
          {sources}
          <View style={panel}>
            <Text style={heading}>Datenquellen</Text>
            {[...new Set(entries.map((e) => healthSource(e.source) || "Manuell"))].map((source) => {
              const latest = entries.find((e) => (healthSource(e.source) || "Manuell") === source);
              return (
                <Text key={source} style={ink}>
                  {source} · {pretty(latest.day)}
                </Text>
              );
            })}
            {!entries.length && !status && <Text style={sub}>Keine Einträge</Text>}
          </View>
          {manual}
          <WatchPreferences uid={uid} account={account} refresh={reload} />
        </>
      )}
      <Button label="Aktualisieren" action={reload} />
    </View>
  );
}

import { Platform, NativeModules, PermissionsAndroid } from "react-native";
import { saveImport } from "./health-data";
import { BASE_HEALTH, readBaseHealth } from "./health-base-scope";
import { healthPreviewPermissionState } from "./health-preview-permissions";

export function Connect({ uid, account, day, entry, update, compactHeader = false }) {
  const [preview, set] = useState(null),
    [selected, select] = useState([]),
    [chosen, choose] = useState([]),
    [status, info] = useState(""),
    [busy, wait] = useState(false);
  const live = useRef(true),
    lock = useRef(false),
    lease = useRef({ account, uid, day }),
    chosenRef = useRef(chosen),
    selectedRef = useRef(selected),
    previewRef = useRef(preview);
  lease.current = { account, uid, day };
  const valid = () =>
    live.current &&
    account?.owner === uid &&
    lease.current.uid === uid &&
    lease.current.day === day &&
    lease.current.account?.owner === uid &&
    lease.current.account.epoch === account.epoch &&
    localDay() === day &&
    account.current() &&
    lease.current.account.current();
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  useEffect(() => {
    const listener = AppState.addEventListener("change", (state) => {
      const snapshot = previewRef.current;
      if (state !== "active" || !snapshot || !valid()) return;
      const current = () => valid() && previewRef.current === snapshot;
      verifyPreviewPermissions(snapshot, current).then((result) => {
        if (result === "denied" && current()) revokePreview();
      });
    });
    return () => listener.remove();
  }, [uid, day, account?.epoch]);
  const available =
    Platform.OS === "android" &&
    Platform.Version >= 34 &&
    typeof NativeModules.AloHealth?.readSelectedToday === "function";
  function setPreview(next) {
    previewRef.current = next;
    set(next);
  }
  function setSelected(next) {
    selectedRef.current = next;
    select(next);
  }
  function clearPreview() {
    setPreview(null);
    setSelected([]);
  }
  function revokePreview() {
    clearPreview();
    info("Leserechte fehlen oder wurden entzogen. Bitte die Werte erneut auswählen und laden.");
  }
  function verifyPreviewPermissions(data, current) {
    return healthPreviewPermissionState(
      BASE_HEALTH.filter((m) => Object.hasOwn(data, m.key)).map((m) => m.id),
      current,
      (name) => PermissionsAndroid.check(name),
    );
  }
  async function run(task) {
    if (!valid() || lock.current) return;
    lock.current = true;
    wait(true);
    info("");
    try {
      await task();
    } catch (err) {
      if (valid())
        info(
          err instanceof HealthEntryInputError
            ? err.message
            : "Vorgang nicht bestätigt. Bitte prüfe die Berechtigungen und die Verbindung.",
        );
    } finally {
      lock.current = false;
      if (valid()) wait(false);
    }
  }
  async function load() {
    if (!valid() || chosenRef.current !== chosen || !chosen.length) return;
    clearPreview();
    const result = await readBaseHealth({
      ids: chosen,
      day,
      current: () => valid() && chosenRef.current === chosen,
      permissions: (names) => PermissionsAndroid.requestMultiple(names),
      read: (ids) => NativeModules.AloHealth.readSelectedToday(ids),
    });
    if (!valid() || chosenRef.current !== chosen || result.status === "stale") return;
    if (result.status === "denied") return info("Keine Leserechte erteilt.");
    if (result.status === "changedDay")
      return info("Der Tag hat sich geändert. Bitte erneut laden.");
    if (result.status === "failed") return info("Health Connect konnte nicht gelesen werden.");
    if (!result.preview) return info("Heute sind keine freigegebenen Messwerte verfügbar.");
    const data = result.preview;
    const current = () => valid() && chosenRef.current === chosen;
    const grant = await verifyPreviewPermissions(data, current);
    if (!current()) return;
    if (grant !== "granted") return revokePreview();
    setPreview(data);
    setSelected(
      BASE_HEALTH.filter((m) => data[m.key] > 0 && !(entry?.[m.key] > 0)).map((m) => m.key),
    );
    if (result.partial) info("Nicht alle ausgewählten Messwerte waren freigegeben oder verfügbar.");
  }
  async function save() {
    const current = () =>
      valid() &&
      AppState.currentState === "active" &&
      previewRef.current === preview &&
      selectedRef.current === selected;
    if (!preview || !selected.length || !current()) return;
    const grant = await verifyPreviewPermissions(preview, current);
    if (!current()) return;
    if (grant !== "granted") return revokePreview();
    const saved = await saveImport(db, uid, preview, selected, current);
    if (!current()) return;
    update(saved);
    clearPreview();
    info("Gesundheitsdaten gespeichert ✓");
  }
  if (!valid()) return null;
  return (
    <View style={panel}>
      {!compactHeader && <Text style={heading}>Health Connect</Text>}
      <Text style={sub}>
        {available
          ? "Wähle, welche heutigen Werte Alo jetzt auf deinem Gerät lesen darf. Nur ausdrücklich ausgewählte Vorschauwerte werden beim Speichern an dein Alo-Konto übertragen."
          : "Der direkte Import benötigt Android 14 oder neuer und eine unterstützte App-Version. Bereits im Konto gespeicherte Messungen sind im Verlauf sichtbar."}
      </Text>
      {available && (
        <>
          {BASE_HEALTH.map((m) => (
            <Button
              key={m.id}
              label={m.label + " lesen"}
              active={chosen.includes(m.id)}
              disabled={busy}
              action={() => {
                if (!valid() || lock.current) return;
                const old = chosenRef.current;
                const next = old.includes(m.id) ? old.filter((x) => x !== m.id) : [...old, m.id];
                chosenRef.current = next;
                choose(next);
                clearPreview();
                info("");
              }}
            />
          ))}
          <Button
            active
            label="Ausgewählte heutige Werte laden"
            disabled={busy || !chosen.length}
            action={() => run(load)}
          />
        </>
      )}
      {!!preview && (
        <>
          <Text style={ink}>Vorschau · {pretty(preview.day)}</Text>
          <Text style={sub}>
            Ausgewählte Werte ersetzen die entsprechenden Messungen für diesen Tag. Die Datenquelle
            wechselt zu Health Connect.
          </Text>
          {BASE_HEALTH.filter((m) => Number.isFinite(preview[m.key])).map((m) => {
            const k = m.key;
            const on = selected.includes(k);
            return (
              <Button
                key={k}
                disabled={busy}
                active={on}
                label={
                  (on ? "✓ " : "") +
                  m.label +
                  " · " +
                  formatPlain(preview[k]) +
                  (entry?.[k] > 0 ? " (bisher " + formatPlain(entry[k]) + ")" : "")
                }
                action={() => {
                  if (!valid() || lock.current || previewRef.current !== preview) return;
                  const old = selectedRef.current;
                  setSelected(old.includes(k) ? old.filter((x) => x !== k) : [...old, k]);
                }}
              />
            );
          })}
          <Button
            active
            disabled={busy || !selected.length}
            label="Im Alo-Konto speichern"
            action={() => run(save)}
          />
          <Button
            label="Abbrechen"
            disabled={busy}
            action={() => {
              if (valid() && !lock.current) clearPreview();
            }}
          />
        </>
      )}
      {!!status && (
        <Text accessibilityLiveRegion="polite" style={sub}>
          {status}
        </Text>
      )}
      <Button
        label="Health Connect öffnen"
        action={async () => {
          if (!valid() || lock.current) return;
          clearPreview();
          info("");
          try {
            await Linking.sendIntent("android.health.connect.action.HEALTH_HOME_SETTINGS");
          } catch {
            if (valid()) Alert.alert("Health Connect ist auf diesem Gerät nicht verfügbar.");
          }
        }}
      />
    </View>
  );
}

export function WatchPreferences({ uid, account, refresh }) {
  const [saved, save, ready] = useLocal(
    "health.watch." + uid,
    [],
    (list) =>
      Array.isArray(list) &&
      list.length <= 5 &&
      new Set(list).size === list.length &&
      list.every((id) => WATCH_BRANDS.some((item) => item.id === id)),
  );
  const [selection, select] = useState(null);
  const brand = selection ?? saved[0] ?? "galaxy";
  const primary = WATCH_BRANDS.find((b) => b.id === saved[0]);
  const current = () => ready && account?.owner === uid && account.current();
  return (
    <View style={{ gap: 12 }}>
      <View style={{ ...row, gap: 14 }}>
        <Tint icon={Watch} color="#badcff" size={22} />
        <View style={{ flex: 1 }}>
          <Text style={ink}>Smartwatch</Text>
          <Text style={sub}>Daten über Health Connect oder manuell übernehmen</Text>
        </View>
      </View>
      <View style={panel}>
        <Text style={ink}>{primary?.label ?? "Keine Uhr hinterlegt"}</Text>
        {primary && <Text style={sub}>{primary.hint}</Text>}
        <View style={{ ...row, flexWrap: "wrap" }}>
          {WATCH_BRANDS.map((b) => (
            <Button
              key={b.id}
              label={b.label}
              active={brand === b.id}
              disabled={!ready}
              style={{ borderRadius: 22, minWidth: "30%", flexGrow: 1 }}
              action={() => {
                if (current()) select(b.id);
              }}
            />
          ))}
        </View>
        <Button
          label={primary ? "Gerät aktualisieren" : "Uhr merken"}
          active
          disabled={!ready}
          action={() => {
            if (current()) save([brand, ...saved.filter((id) => id !== brand)].slice(0, 5));
          }}
        />
        {primary && (
          <Button
            label="Gerät entfernen"
            action={() => {
              if (current()) {
                save(saved.slice(1));
                select(null);
              }
            }}
          />
        )}
        <Text style={sub}>
          Die Auswahl bleibt auf diesem Gerät. Sie koppelt keine Uhr per Bluetooth. Gib die Werte in
          der Begleit-App für Health Connect frei und lade sie oben.
        </Text>
        <WatchFileImport
          key={uid + ":" + account?.epoch}
          uid={uid}
          account={account}
          refresh={refresh}
        />
      </View>
    </View>
  );
}
export function NativeHealthSettings({ uid, account, close, home }) {
  const { light } = useTheme();
  const { width } = useWindowDimensions();
  return (
    <Modal visible animationType="none" onRequestClose={close}>
      <SafeAreaView originalColors style={{ flex: 1, backgroundColor: light ? "white" : "black" }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            gap: 20,
            paddingHorizontal: width < 640 ? 16 : 32,
            paddingTop: 20,
            paddingBottom: 112,
          }}
        >
          <View style={row}>
            <Button
              label="Zurück zu Apps"
              Icon={ArrowLeft}
              only
              action={close}
              style={{ borderRadius: 22 }}
            />
            <View style={{ flex: 1 }}>
              <Text accessibilityRole="header" style={{ ...heading, textAlign: "center" }}>
                Alo Health
              </Text>
              <Text style={{ ...sub, textAlign: "center" }}>
                Health Connect und Smartwatch-Verbindungen.
              </Text>
            </View>
            <Button
              label="Startseite"
              Icon={Home}
              only
              action={home}
              style={{ borderRadius: 22 }}
            />
          </View>
          <Health uid={uid} account={account} settingsOnly />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

export function WatchFileImport({ uid, account, refresh }) {
  const [preview, setPreview] = useState(null),
    [busy, setBusy] = useState(false),
    [message, report] = useState("");
  const live = useRef(false),
    lock = useRef(false),
    latest = useRef(null);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      latest.current = null;
    };
  }, []);
  const current = () => live.current && account?.owner === uid && account.current();
  function change(next) {
    latest.current = next;
    setPreview(next);
  }
  async function pick() {
    if (!current() || lock.current) return;
    lock.current = true;
    setBusy(true);
    report("");
    change(null);
    try {
      const text = await NativeModules.AloTextPicker.pick();
      if (text != null && current()) change(watchPreview(text));
    } catch {
      if (current())
        report(
          "Bitte eine gültige CSV- oder JSON-Datei bis 128 KB wählen. Prüfe Datum, doppelte Tage und Messwerte.",
        );
    } finally {
      lock.current = false;
      if (current()) setBusy(false);
    }
  }
  async function save() {
    if (!current() || lock.current || !preview || latest.current !== preview) return;
    lock.current = true;
    setBusy(true);
    report("");
    try {
      const result = await saveWatchPreview(db, uid, preview.rows, current);
      if (!current()) return;
      change(result.failed.length ? { rows: result.failed, omitted: 0 } : null);
      report(
        result.failed.length
          ? result.imported.length +
              " gespeichert. " +
              result.failed.length +
              " nicht bestätigt. Nur diese Tage stehen noch in der Vorschau."
          : formatWatchImportResult(result),
      );
      if (result.imported.length) refresh?.();
    } catch {
      if (current()) report("Import nicht bestätigt. Prüfe dein Konto und die Verbindung.");
    } finally {
      lock.current = false;
      if (current()) setBusy(false);
    }
  }
  return (
    <View style={{ gap: 10 }}>
      <Button label="Datei importieren" action={pick} disabled={busy} />
      <Text style={sub}>
        CSV mit Datum und Schritten oder JSON mit Schritten, aktiven kcal und Schlaf. Ohne Datum
        gilt heute.
      </Text>
      {preview && (
        <>
          <Text style={ink}>
            Vorschau · {preview.rows.length === 1 ? "1 Tag" : preview.rows.length + " Tage"}
          </Text>
          {preview.omitted > 0 && (
            <Text style={sub}>
              Nur die ersten 31 Tage werden übernommen. Weitere {preview.omitted} bleiben
              unberücksichtigt.
            </Text>
          )}
          {preview.rows.map((r) => (
            <View key={r.day} style={{ gap: 3 }}>
              <Text style={ink}>{r.day.split("-").reverse().join(".")}</Text>
              <Text style={sub}>
                {[
                  r.steps != null && formatPlain(r.steps) + " Schritte",
                  r.active_kcal != null && formatPlain(r.active_kcal) + " kcal",
                  r.sleep_min != null && formatPlain(r.sleep_min) + " Min. Schlaf",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
            </View>
          ))}
          <Text style={sub}>
            Beim Speichern werden die angezeigten Werte an dein Alo-Konto übertragen. Sie ersetzen
            vorhandene Werte derselben Art am jeweiligen Tag.
          </Text>
          <Button active label="Im Alo-Konto speichern" action={save} disabled={busy} />
          <Button
            label="Verwerfen"
            disabled={busy}
            action={() => {
              if (current() && !lock.current) {
                change(null);
                report("");
              }
            }}
          />
        </>
      )}
      {!!message && (
        <Text accessibilityLiveRegion="polite" style={sub}>
          {message}
        </Text>
      )}
    </View>
  );
}
