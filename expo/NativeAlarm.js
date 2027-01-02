import React, { useEffect, useRef, useState } from "react";
import { Alert, PanResponder, useWindowDimensions } from "react-native";
import Svg, { Path } from "react-native-svg";
import * as vault from "expo-secure-store";
import Bell from "lucide-react-native/icons/bell";
import Moon from "lucide-react-native/icons/moon";
import { View, Text, Pressable, LinearGradient, useTheme } from "./Theme";
import {
  ALARM_WEEK,
  ALARM_DAY_SETS,
  sameAlarmDays,
  describeAlarmDays,
  bedtimeFor,
  getNextAlarmDate,
  untilAlarm,
  alarmSky,
  isValidAlarmTime,
} from "./alarm-time";
import {
  DEFAULT_NATIVE_ALARM,
  validNativeAlarmDraft,
  sameNativeAlarmDraft,
  alarmDraftWithDay,
  changeAlarmClock,
  alarmWheelDelta,
  handoffSystemAlarm,
} from "./native-alarm";
import { nativeSystemAlarmBridge } from "./native-system-alarm-bridge";

const colors = {
  night: ["#0a1130", "#2b2a63"],
  dawn: ["#3b2566", "#b34a3c"],
  day: ["#0b4f94", "#1b74ad"],
  dusk: ["#2f1b55", "#9c3a56"],
};
const title = { color: "white", fontSize: 16, fontWeight: "600" };
const muted = { color: "#b9b9b9", fontSize: 13, lineHeight: 19 };
const pad = (number) => String(number).padStart(2, "0");

function ClockWheel({ label, unit, value, count, onStep, disabled }) {
  const { width, fontScale = 1 } = useWindowDimensions();
  const selectedSize = Math.min(72, Math.max(48, width * 0.17)) / Math.max(1, fontScale / 1.3);
  // Adjacent buttons and TalkBack actions remain available alongside the wheel gesture.
  const live = useRef({ onStep, disabled, fontScale });
  live.current = { onStep, disabled, fontScale };
  const wheel = useRef(null),
    gestureValid = useRef(false);
  if (!wheel.current) {
    wheel.current = PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) =>
        !live.current.disabled &&
        g.numberActiveTouches === 1 &&
        alarmWheelDelta(g.dx, g.dy, live.current.fontScale) !== 0,
      onPanResponderGrant: (_, g) => {
        gestureValid.current = g.numberActiveTouches === 1;
      },
      onPanResponderMove: (_, g) => {
        if (g.numberActiveTouches !== 1) gestureValid.current = false;
      },
      onPanResponderRelease: (_, g) => {
        const accepted = gestureValid.current;
        gestureValid.current = false;
        if (!accepted || live.current.disabled) return;
        const delta = alarmWheelDelta(g.dx, g.dy, live.current.fontScale);
        if (delta) live.current.onStep(delta);
      },
      onPanResponderTerminationRequest: () => true,
      onPanResponderTerminate: () => {
        gestureValid.current = false;
      },
    });
  }
  function step(delta) {
    if (!disabled) onStep(delta);
  }
  return (
    <View
      testID={"alarm-wheel-" + label}
      {...wheel.current.panHandlers}
      style={{ flex: 1, maxWidth: 120, alignItems: "center", gap: 0, minWidth: 0 }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label + " zurück"}
        disabled={disabled}
        onPress={() => step(-1)}
        style={{
          height: 48,
          minWidth: 64,
          justifyContent: "center",
          alignItems: "center",
          overflow: "hidden",
        }}
      >
        <Text
          originalColors
          style={{
            color: "#ffffff50",
            fontSize: selectedSize * 0.76,
            fontWeight: "600",
            fontVariant: ["tabular-nums"],
          }}
        >
          {pad((value + count - 1) % count)}
        </Text>
      </Pressable>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityHint={unit + " · durch Wischen oder die Tasten einstellen"}
        accessibilityValue={{ min: 0, max: count - 1, now: value, text: pad(value) }}
        accessibilityState={{ disabled }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={({ nativeEvent }) => {
          if (nativeEvent.actionName === "increment") step(1);
          if (nativeEvent.actionName === "decrement") step(-1);
        }}
      >
        <Text
          originalColors
          style={{
            color: "white",
            fontSize: selectedSize,
            fontWeight: "700",
            lineHeight: selectedSize * 1.12,
            letterSpacing: -selectedSize * 0.04,
            textShadowColor: "#00000066",
            textShadowRadius: 8,
            fontVariant: ["tabular-nums"],
          }}
        >
          {pad(value)}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label + " weiter"}
        disabled={disabled}
        onPress={() => step(1)}
        style={{
          height: 48,
          minWidth: 64,
          justifyContent: "center",
          alignItems: "center",
          overflow: "hidden",
        }}
      >
        <Text
          originalColors
          style={{
            color: "#ffffff50",
            fontSize: selectedSize * 0.76,
            fontWeight: "600",
            fontVariant: ["tabular-nums"],
          }}
        >
          {pad((value + 1) % count)}
        </Text>
      </Pressable>
    </View>
  );
}

function AlarmSky({ time }) {
  const sky = alarmSky(time);
  return (
    <LinearGradient
      originalColors
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      colors={colors[sky.light]}
      start={{ x: 0.1, y: 0 }}
      end={{ x: 0.8, y: 1 }}
      style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
    >
      {sky.light === "night" &&
        Array.from({ length: 14 }, (_, i) => (
          <View
            key={i}
            originalColors
            style={{
              position: "absolute",
              width: i % 3 === 0 ? 2 : 1,
              height: i % 3 === 0 ? 2 : 1,
              borderRadius: 2,
              backgroundColor: "#fff",
              opacity: 0.65,
              top: 7 + ((i * 19) % 46) + "%",
              left: 4 + ((i * 23) % 92) + "%",
            }}
          />
        ))}
      <View
        originalColors
        style={{
          position: "absolute",
          left: sky.x + "%",
          top: sky.y + "%",
          width: 44,
          height: 44,
          borderRadius: 22,
          transform: [{ translateX: -22 }, { translateY: -22 }],
          backgroundColor: sky.sun ? "#ffc64a" : "#f4f1e4",
        }}
      />
      <Svg
        width="100%"
        height="34%"
        viewBox="0 0 400 90"
        preserveAspectRatio="none"
        style={{ position: "absolute", bottom: 0 }}
      >
        <Path d="M0 62Q70 18 150 48T290 40T400 52V90H0Z" fill="#05070f" opacity={0.3} />
        <Path d="M0 78Q90 44 190 68T400 60V90H0Z" fill="#05070f" opacity={0.45} />
      </Svg>
      <View
        originalColors
        pointerEvents="none"
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          left: 0,
          right: 0,
          backgroundColor: "#0000002b",
        }}
      />
    </LinearGradient>
  );
}

function AlarmButton({ label, disabled, onPress, main = false }) {
  const { light } = useTheme();
  return (
    <Pressable
      originalColors
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 52,
        borderRadius: 26,
        paddingHorizontal: 16,
        paddingVertical: 8,
        justifyContent: "center",
        alignItems: "center",
        flexGrow: 1,
        backgroundColor: main ? (light ? "#00677d" : "#9bddff") : light ? "#ededed" : "#222",
        opacity: disabled ? 0.45 : pressed ? 0.7 : 1,
      })}
    >
      <Text
        originalColors
        style={{
          color: main ? (light ? "#fff" : "#06191f") : light ? "#151515" : "white",
          fontSize: 15,
          fontWeight: "600",
          textAlign: "center",
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function NativeAlarmView({
  draft,
  saved,
  ready,
  busy,
  supported,
  now,
  status,
  onStep,
  onDay,
  onDays,
  onSave,
  onDiscard,
  onConfirm,
  onManage,
}) {
  const { light } = useTheme();
  const { width, fontScale = 1 } = useWindowDimensions();
  const [hour, minute] = draft.time.split(":").map(Number);
  const next = getNextAlarmDate(draft.time, now, draft.days);
  const changed = !sameNativeAlarmDraft(draft, saved ?? DEFAULT_NATIVE_ALARM);
  const pendingSave = !saved || changed;
  const valid = validNativeAlarmDraft(draft);
  const disabled = !ready || busy;
  const accent = light ? "#00677d" : "#9bddff";
  function dayButton(label, selected, press, dayLabel, chip = false) {
    return (
      <Pressable
        key={dayLabel ?? label}
        originalColors
        accessibilityRole="button"
        accessibilityLabel={dayLabel ?? label}
        accessibilityState={{ selected, disabled }}
        disabled={disabled}
        onPress={press}
        style={{
          minHeight: chip ? 44 : 48,
          borderRadius: chip ? 22 : 16,
          paddingHorizontal: chip ? 14 : 0,
          ...(chip ? {} : { flex: 1, minWidth: fontScale > 1.3 ? 44 : 0 }),
          borderWidth: 2,
          borderColor: selected ? accent : "transparent",
          backgroundColor: selected
            ? light
              ? "#d8edf2"
              : "#163543"
            : light
              ? "#f0f0f0"
              : "#202020",
          alignItems: "center",
          justifyContent: "center",
          opacity: disabled ? 0.55 : 1,
        }}
      >
        <Text
          originalColors
          style={{
            color: light ? "#171717" : "#fff",
            fontSize: 15,
            fontWeight: "600",
            textAlign: "center",
          }}
        >
          {label}
        </Text>
      </Pressable>
    );
  }
  return (
    <View
      style={{
        gap: 12,
        width: "100%",
        maxWidth: width >= 1024 ? 736 : undefined,
        alignSelf: "center",
      }}
    >
      <Text style={{ ...muted, textAlign: "center" }}>Nur auf diesem Gerät</Text>
      <View
        style={{
          minHeight: 244,
          borderRadius: 28,
          padding: 16,
          overflow: "hidden",
          justifyContent: "center",
        }}
      >
        <AlarmSky time={draft.time} />
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center" }}>
          <ClockWheel
            label="Stunde"
            unit="Uhr"
            value={hour}
            count={24}
            onStep={(d) => onStep(0, d)}
            disabled={disabled}
          />
          <Text originalColors style={{ fontSize: 48, fontWeight: "700", color: "white" }}>
            :
          </Text>
          <ClockWheel
            label="Minute"
            unit={minute === 1 ? "Minute" : "Minuten"}
            value={minute}
            count={60}
            onStep={(d) => onStep(1, d)}
            disabled={disabled}
          />
        </View>
        <Text
          accessibilityLabel={"Weckzeit " + draft.time + " Uhr"}
          accessibilityHint={next ? "Vorschau: " + untilAlarm(next, now) : "Noch kein Tag gewählt"}
          originalColors
          style={{ color: "white", fontSize: 15, fontWeight: "600", textAlign: "center" }}
        >
          {next ? "Vorschau: " + untilAlarm(next, now) : "Noch kein Tag gewählt"}
        </Text>
      </View>
      <Text accessibilityRole="header" style={title}>
        An diesen Tagen
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
        {ALARM_WEEK.map(({ day, short, name }) =>
          dayButton(short, draft.days.includes(day), () => onDay(day), name),
        )}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {ALARM_DAY_SETS.map((set) =>
          dayButton(
            set.name,
            sameAlarmDays(set.days, draft.days),
            () => onDays([...set.days]),
            null,
            true,
          ),
        )}
      </View>
      <Text style={muted}>
        {next
          ? "Nächste mögliche Weckzeit: " +
            next.toLocaleString("de-DE", { weekday: "long", hour: "2-digit", minute: "2-digit" })
          : "Wähle mindestens einen Tag."}
      </Text>
      <View
        style={{
          flexDirection: width < 420 || fontScale > 1.3 ? "column" : "row",
          flexWrap: "wrap",
          gap: 8,
        }}
      >
        <AlarmButton
          label="Entwurf speichern"
          main
          disabled={disabled || !valid || !pendingSave}
          onPress={onSave}
        />
        {changed && (
          <AlarmButton label="Änderungen verwerfen" disabled={disabled} onPress={onDiscard} />
        )}
      </View>
      <Text style={muted}>
        {saved
          ? "Gespeicherter Entwurf: " + describeAlarmDays(saved.days) + " " + saved.time + " Uhr"
          : "Noch kein Entwurf gespeichert."}
      </Text>
      <View style={{ gap: 8 }}>
        <AlarmButton
          label="Wecker in Android erstellen"
          main
          disabled={disabled || !valid || !supported}
          onPress={onConfirm}
        />
        <AlarmButton
          label="Android-Wecker verwalten"
          disabled={disabled || !supported}
          onPress={onManage}
        />
        <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
          <Bell size={20} color={accent} />
          <Text style={{ ...muted, flex: 1 }}>
            Die Android-Uhr entscheidet über Aktivierung, Weckton, Snooze und Hintergrundzustellung.
            Alo liest diese nicht aus und zeigt keinen unbestätigten Wecker als aktiv.
          </Text>
        </View>
        {!supported && (
          <Text style={muted}>Android-Uhr-Übergabe auf diesem Gerät nicht verfügbar.</Text>
        )}
        {!!status && (
          <Text accessibilityLiveRegion="polite" style={muted}>
            {status}
          </Text>
        )}
      </View>
      <View
        style={{
          flexDirection: "row",
          gap: 12,
          alignItems: "center",
          padding: 14,
          backgroundColor: "#191919",
          borderRadius: 20,
        }}
      >
        <Moon size={20} color={accent} />
        <Text style={{ ...title, fontSize: 14, flex: 1 }}>
          Für 8 Stunden Schlaf geht es um {bedtimeFor(draft.time)} Uhr ins Bett.
        </Text>
      </View>
    </View>
  );
}

export function NativeAlarm({ uid, account, initialTime }) {
  const [draft, setDraft] = useState(DEFAULT_NATIVE_ALARM);
  const [saved, setSaved] = useState(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, report] = useState("");
  const [now, setNow] = useState(() => new Date());
  const life = useRef(false),
    lock = useRef(false),
    prompt = useRef(null);
  const latest = useRef({ uid, account, draft });
  latest.current = { uid, account, draft };
  const key = "alarm-draft." + uid;
  const bridge = nativeSystemAlarmBridge();
  const currentOwner = () =>
    life.current &&
    latest.current.uid === uid &&
    latest.current.account?.owner === uid &&
    latest.current.account?.current() === true;
  const isCurrent = (snapshot) =>
    currentOwner() && sameNativeAlarmDraft(latest.current.draft, snapshot);

  useEffect(() => {
    life.current = true;
    let active = true;
    setReady(false);
    report("");
    setSaved(null);
    setDraft(DEFAULT_NATIVE_ALARM);
    const prefill = isValidAlarmTime(initialTime) ? initialTime : null;
    if (!currentOwner())
      return () => {
        life.current = false;
      };
    vault
      .getItemAsync(key)
      .then((raw) => {
        if (!active || !currentOwner()) return;
        if (raw !== null && raw !== undefined) {
          const value = JSON.parse(raw);
          if (!validNativeAlarmDraft(value)) throw Error("Invalid private draft");
          setDraft(prefill ? { ...value, time: prefill } : value);
          setSaved(value);
        }
        if (!raw && prefill) setDraft({ ...DEFAULT_NATIVE_ALARM, time: prefill });
        if (prefill)
          report(
            "Weckzeit aus Spotlight übernommen. Nur ein Entwurf, nichts automatisch gespeichert oder aktiviert.",
          );
        setReady(true);
      })
      .catch(() => {
        if (active && currentOwner())
          report("Geräteentwurf nicht lesbar. Vorhandene Daten bleiben unverändert.");
      });
    const timer = setInterval(() => {
      if (active && currentOwner()) setNow(new Date());
    }, 15000);
    return () => {
      active = false;
      life.current = false;
      prompt.current = null;
      clearInterval(timer);
    };
  }, [key, account?.epoch, initialTime]);

  function change(update) {
    if (!ready || !currentOwner() || lock.current || prompt.current) return;
    report("");
    setDraft(update);
  }
  async function save() {
    const snapshot = draft;
    if (
      !ready ||
      !validNativeAlarmDraft(snapshot) ||
      !isCurrent(snapshot) ||
      lock.current ||
      prompt.current
    )
      return;
    lock.current = true;
    setBusy(true);
    try {
      await vault.setItemAsync(key, JSON.stringify(snapshot));
      const raw = await vault.getItemAsync(key);
      const value = raw ? JSON.parse(raw) : null;
      if (!isCurrent(snapshot)) return;
      if (!sameNativeAlarmDraft(snapshot, value)) {
        report("Speichern nicht bestätigt.");
        return;
      }
      setSaved(snapshot);
      report("Entwurf auf diesem Gerät gespeichert. Noch kein Android-Wecker bestätigt.");
    } catch {
      if (isCurrent(snapshot)) report("Entwurf konnte nicht gespeichert werden.");
    } finally {
      lock.current = false;
      if (currentOwner()) setBusy(false);
    }
  }
  function confirm() {
    const snapshot = draft;
    if (
      !ready ||
      !bridge ||
      !validNativeAlarmDraft(snapshot) ||
      !isCurrent(snapshot) ||
      lock.current ||
      prompt.current
    )
      return;
    const token = {};
    prompt.current = token;
    const dismiss = () => {
      if (prompt.current === token) prompt.current = null;
    };
    Alert.alert(
      "Android-Wecker erstellen?",
      describeAlarmDays(snapshot.days) +
        " um " +
        snapshot.time +
        " Uhr. Die Android-Uhr kann dabei einen Wecker direkt anlegen. Prüfe Zeit, Tage und Aktivierung dort; bei erneutem Anlegen können Duplikate entstehen.",
      [
        { text: "Abbrechen", style: "cancel", onPress: dismiss },
        {
          text: "Android-Uhr öffnen",
          onPress: async () => {
            if (prompt.current !== token) return;
            dismiss();
            if (!isCurrent(snapshot) || lock.current) return;
            lock.current = true;
            setBusy(true);
            try {
              const result = await handoffSystemAlarm({
                draft: snapshot,
                owner: uid,
                current: () => isCurrent(snapshot),
                identity: async () => (currentOwner() ? uid : null),
                bridge,
              });
              if (isCurrent(snapshot))
                report(
                  result === "opened"
                    ? "Android-Uhr geöffnet. Prüfe dort, ob der Wecker aktiv ist."
                    : "Übergabe nicht bestätigt. Kein aktiver Wecker wird hier angenommen.",
                );
            } finally {
              lock.current = false;
              if (currentOwner()) setBusy(false);
            }
          },
        },
      ],
      { cancelable: true, onDismiss: dismiss },
    );
  }
  async function manage() {
    if (
      !ready ||
      !bridge ||
      !currentOwner() ||
      !bridge.foreground() ||
      lock.current ||
      prompt.current
    )
      return;
    lock.current = true;
    setBusy(true);
    try {
      if ((await bridge.openList()) !== true && currentOwner())
        report("Android-Weckerliste konnte nicht geöffnet werden.");
    } catch {
      if (currentOwner()) report("Android-Weckerliste konnte nicht geöffnet werden.");
    } finally {
      lock.current = false;
      if (currentOwner()) setBusy(false);
    }
  }
  return (
    <NativeAlarmView
      draft={draft}
      saved={saved}
      ready={ready}
      busy={busy}
      supported={!!bridge}
      now={now}
      status={status}
      onStep={(position, delta) =>
        change((previous) => changeAlarmClock(previous, position, delta))
      }
      onDay={(day) => change((previous) => alarmDraftWithDay(previous, day))}
      onDays={(days) => change((previous) => ({ ...previous, days }))}
      onSave={save}
      onDiscard={() => change(saved ?? DEFAULT_NATIVE_ALARM)}
      onConfirm={confirm}
      onManage={manage}
    />
  );
}
