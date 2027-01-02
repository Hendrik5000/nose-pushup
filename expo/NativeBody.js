import React, { useEffect, useRef, useState } from "react";
import { AppState, Keyboard, useWindowDimensions } from "react-native";
import { randomUUID } from "expo-crypto";
import * as vault from "expo-secure-store";
import Svg, { Circle, Path } from "react-native-svg";
import Minus from "lucide-react-native/icons/minus";
import Plus from "lucide-react-native/icons/plus";
import X from "lucide-react-native/icons/x";
import { Text, TextInput, Pressable, View, Tint, useTheme } from "./Theme";
import { ToolButton } from "./NativeToolPanels";
import {
  BODY_PARTS,
  BODY_MAX_ROWS,
  bodyToday,
  parseBodyValue,
  stepBodyValue,
  bodyTrend,
  closestBodyPoint,
  createBodyStore,
} from "./native-body";

export const bodyStore = createBodyStore(vault);
const label = { color: "#fafafa", fontSize: 14, fontWeight: "600" };
const note = { color: "#bbb", fontSize: 13, lineHeight: 19.5 };
// Minimum widths calibrated against the real Web 390px comparison (#42).
// Let longer accessibility-scaled text grow or wrap rather than clipping it.
const bodyChipWidths = Object.freeze({
  Bauch: 86,
  Brust: 78,
  Hüfte: 78,
  Oberarm: 102,
  Oberschenkel: 140,
  Wade: 76,
  Schultern: 112,
});
export const bodyChipMinWidth = (part, scale = 1) =>
  Math.round(
    (Object.hasOwn(bodyChipWidths, part) ? bodyChipWidths[part] : 44) *
      Math.max(1, Math.min(1.25, Number.isFinite(scale) ? scale : 1)),
  );
const fmt = (value) => value.toLocaleString("de-DE", { maximumFractionDigits: 2 });
const cm = (value) => value.toLocaleString("de-DE", { maximumFractionDigits: 1 }) + " cm";
const shortDate = (day, year = false) =>
  new Date(day + "T12:00:00").toLocaleDateString("de-DE", {
    day: "numeric",
    month: "short",
    ...(year ? { year: "numeric" } : {}),
  });

export function BodyTrend({ rows, part, tone, current }) {
  const points = bodyTrend(rows, part),
    [chosen, setChosen] = useState(null),
    [width, setWidth] = useState(0);
  const { light } = useTheme();
  if (points.length < 2 || !current()) return null;
  const active = Math.min(chosen ?? points.length - 1, points.length - 1),
    point = points[active];
  const choose = (i) => {
    if (current()) setChosen(i);
  };
  return (
    <View style={{ gap: 6 }}>
      <View
        style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 6 }}
      >
        <Text style={label}>{part}</Text>
        <Text style={label} accessibilityLiveRegion="polite">
          {cm(point.cm)} <Text style={note}>{shortDate(point.day)}</Text>
        </Text>
      </View>
      <Pressable
        accessibilityRole="image"
        accessibilityLabel={
          part +
          ": von " +
          cm(points[0].cm) +
          " am " +
          shortDate(points[0].day) +
          " auf " +
          cm(points[points.length - 1].cm) +
          " am " +
          shortDate(points[points.length - 1].day)
        }
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        onPress={({ nativeEvent }) => {
          if (width > 0) {
            const next = closestBodyPoint(points, (nativeEvent.locationX / width) * 320);
            if (next !== null) choose(next);
          }
        }}
      >
        <View pointerEvents="none" style={{ width: "100%", aspectRatio: 320 / 132 }}>
          <Svg width="100%" height="100%" viewBox="0 0 320 132">
            <Path d="M0 131H320" stroke={light ? "#00000024" : "#ffffff24"} strokeWidth={1} />
            <Path
              d={points
                .map(({ x, y }, i) => (i ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1))
                .join("")}
              fill="none"
              stroke={tone.ink}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {chosen !== null && (
              <Path
                d={"M" + point.x + " 0V132"}
                stroke={light ? "#00000024" : "#ffffff24"}
                strokeWidth={1}
              />
            )}
            <Circle
              cx={point.x}
              cy={point.y}
              r={5.5}
              fill={tone.ink}
              stroke={light ? "#fff" : "#000"}
              strokeWidth={2}
            />
          </Svg>
        </View>
      </Pressable>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <ToolButton
            label="Älterer Wert"
            tone={tone}
            disabled={active === 0}
            onPress={() => choose(active - 1)}
          />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <ToolButton
            label="Neuerer Wert"
            tone={tone}
            disabled={active === points.length - 1}
            onPress={() => choose(active + 1)}
          />
        </View>
      </View>
    </View>
  );
}

export function NativeBody({ uid, current, tone, today = bodyToday, store = bodyStore }) {
  const { light } = useTheme();
  const { fontScale = 1 } = useWindowDimensions();
  const [day, setDay] = useState(today),
    [part, setPart] = useState(BODY_PARTS[0]),
    [typed, setTyped] = useState("");
  const [state, setState] = useState({
    owner: null,
    rows: [],
    ready: false,
    busy: false,
    error: "",
    notice: "",
    undo: null,
  });
  const token = useRef(null),
    inputRef = useRef(null),
    focusOwner = useRef(null),
    drafts = useRef(new Map()),
    lease = useRef({ uid, day, current });
  lease.current = { uid, day, current };
  const issued = token.current;
  const allowed = () =>
    issued !== null &&
    token.current === issued &&
    issued.uid === uid &&
    issued.day === day &&
    issued.store === store &&
    lease.current.uid === uid &&
    lease.current.day === day &&
    current() &&
    lease.current.current();
  useEffect(() => {
    const session = { uid, day, store, busy: false },
      guard = () =>
        token.current === session &&
        lease.current.uid === uid &&
        lease.current.day === day &&
        current() &&
        lease.current.current();
    token.current = session;
    focusOwner.current = null;
    drafts.current.clear();
    setPart(BODY_PARTS[0]);
    setTyped("");
    setState({
      owner: uid,
      rows: [],
      ready: false,
      busy: false,
      error: "",
      notice: "",
      undo: null,
    });
    store
      .read(uid, guard)
      .then((rows) => {
        if (guard()) {
          setState((old) => ({ ...old, rows, ready: true }));
          const currentRow = rows.find((row) => row.day === day && row.part === BODY_PARTS[0]);
          setTyped(currentRow ? fmt(currentRow.cm) : "");
        }
      })
      .catch(() => {
        if (guard())
          setState((old) => ({
            ...old,
            error: "Gerätedaten nicht lesbar. Bestehende Werte bleiben unverändert.",
          }));
      });
    const sub = AppState.addEventListener("change", (value) => {
      if (value === "active" && guard() && today() !== day) setDay(today());
    });
    const keyboard = Keyboard.addListener("keyboardDidHide", () => {
      // Android decimal-pad can disappear without blurring the native EditText.
      // Blur only this still-current field; never save on hide or submission.
      if (guard() && focusOwner.current === session) {
        focusOwner.current = null;
        inputRef.current?.blur();
      }
    });
    return () => {
      if (token.current === session) token.current = null;
      if (focusOwner.current === session) focusOwner.current = null;
      sub?.remove();
      keyboard.remove();
    };
  }, [uid, store, day]);
  if (!allowed() || state.owner !== uid) return null;
  const rows = state.rows
    .filter((row) => row.part === part)
    .sort((a, b) => a.day.localeCompare(b.day));
  const saved = rows.find((row) => row.day === day),
    last = rows[rows.length - 1],
    parsed = parseBodyValue(typed);
  const disabled = !state.ready || state.busy;
  const changed = parsed !== null && parsed !== saved?.cm;
  function select(next) {
    if (!allowed() || disabled || issued.busy || !BODY_PARTS.includes(next) || next === part)
      return;
    drafts.current.set(part, typed);
    setPart(next);
    const found = state.rows.find((row) => row.part === next && row.day === day);
    setTyped(drafts.current.has(next) ? drafts.current.get(next) : found ? fmt(found.cm) : "");
    setState((old) => ({ ...old, notice: "", error: "" }));
  }
  function adjust(delta) {
    if (!allowed() || disabled || issued.busy) return;
    const next = stepBodyValue(parsed, delta);
    if (next !== null) setTyped(fmt(next));
  }
  async function change(entry, remove, done, guardDay = false) {
    const captured = current,
      guard = () => allowed() && captured() && (!guardDay || today() === day);
    if (disabled || issued.busy || !guard()) {
      if (allowed() && guardDay && today() !== day)
        setState((old) => ({
          ...old,
          error: "Der Tag hat sich geändert. Bitte den heutigen Tag öffnen.",
        }));
      return;
    }
    issued.busy = true;
    setState((old) => ({ ...old, busy: true, error: "", notice: "" }));
    try {
      const next = await store.change(uid, guard, entry, randomUUID(), remove);
      if (guard()) {
        const updates = done();
        setState((old) => ({ ...old, rows: next, ...updates }));
      }
    } catch (error) {
      if (allowed())
        setState((old) => ({
          ...old,
          error: "Gerätewerte konnten nicht geändert werden. Bitte neu öffnen.",
        }));
    } finally {
      issued.busy = false;
      if (allowed()) setState((old) => ({ ...old, busy: false }));
    }
  }
  function save() {
    if (!changed || disabled || !allowed()) return;
    void change(
      { part, day, cm: parsed, version: saved?.version ?? "" },
      false,
      () => ({ notice: "Heutiger Wert gespeichert.", undo: null }),
      true,
    );
  }
  function remove(row) {
    if (disabled || !allowed()) return;
    if (row.part === part && row.day === day && changed) {
      setState((old) => ({
        ...old,
        error: "Bitte den aktuellen Entwurf zuerst speichern oder verwerfen.",
      }));
      return;
    }
    void change(row, true, () => {
      if (row.part === part && row.day === day) setTyped("");
      return { undo: row, notice: "Wert entfernt." };
    });
  }
  function restore() {
    const row = state.undo;
    if (!row || disabled || !allowed()) return;
    if (row.part === part && row.day === day && typed.trim()) return;
    void change({ ...row, version: "" }, false, () => {
      if (row.part === part && row.day === day) setTyped(fmt(row.cm));
      return { undo: null, notice: "Wert wiederhergestellt." };
    });
  }
  return (
    <View style={{ gap: 12 }}>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Stelle"
        style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
      >
        {BODY_PARTS.map((name) => (
          <Pressable
            key={name}
            accessibilityRole="radio"
            accessibilityLabel={name}
            accessibilityState={{ checked: name === part, disabled }}
            disabled={disabled}
            onPress={() => select(name)}
            style={{
              minHeight: 44,
              minWidth: bodyChipMinWidth(name, fontScale),
              maxWidth: "100%",
              paddingHorizontal: 14,
              paddingVertical: 8,
              borderRadius: 14,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: name === part ? tone.ink : "#242424",
            }}
            originalColors={name === part}
          >
            <Text
              originalColors={name === part}
              style={{
                ...label,
                fontSize: 17,
                fontWeight: "700",
                textAlign: "center",
                color: name === part ? (light ? "#fff" : "#101010") : "#fafafa",
              }}
            >
              {name}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={{ gap: 6 }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 4,
          }}
        >
          <Text style={label}>Umfang</Text>
          {!disabled && typed !== (saved ? fmt(saved.cm) : "") && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Entwurf verwerfen"
              onPress={() => {
                if (allowed() && !issued.busy) {
                  setTyped(saved ? fmt(saved.cm) : "");
                  setState((old) => ({ ...old, error: "" }));
                }
              }}
              style={{
                minHeight: 44,
                alignSelf: "center",
                paddingHorizontal: 8,
                justifyContent: "center",
                alignItems: "center",
              }}
            >
              <Text style={{ ...note, textAlign: "right", fontWeight: "600" }}>
                Entwurf verwerfen
              </Text>
            </Pressable>
          )}
        </View>
        <View
          originalColors
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            padding: 4,
            borderRadius: 18,
            backgroundColor: tone.soft,
          }}
        >
          {[
            [-0.5, Minus, "Umfang verringern"],
            [0.5, Plus, "Umfang erhöhen"],
          ].map(([delta, Icon, name], i) => (
            <React.Fragment key={name}>
              {i === 1 && (
                <View
                  style={{
                    flex: 1,
                    minWidth: 0,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 2,
                  }}
                >
                  <TextInput
                    ref={inputRef}
                    onFocus={() => {
                      if (allowed()) focusOwner.current = issued;
                    }}
                    onBlur={() => {
                      if (focusOwner.current === issued) focusOwner.current = null;
                    }}
                    onSubmitEditing={() => {
                      if (allowed() && focusOwner.current === issued) {
                        focusOwner.current = null;
                        inputRef.current?.blur();
                        Keyboard.dismiss();
                      }
                    }}
                    value={typed}
                    onChangeText={(value) => {
                      if (allowed() && !disabled && !issued.busy) setTyped(value);
                    }}
                    editable={!disabled}
                    maxLength={6}
                    accessibilityLabel="Umfang"
                    keyboardType="decimal-pad"
                    returnKeyType="done"
                    submitBehavior="blurAndSubmit"
                    placeholder="–"
                    placeholderTextColor="#999"
                    style={{
                      fontWeight: "700",
                      fontSize: 22,
                      fontVariant: ["tabular-nums"],
                      color: "#fafafa",
                      textAlign: "center",
                      minWidth: 34,
                      width: Math.min(220, Math.max(34, (typed.length * 15 + 8) * fontScale)),
                      flexShrink: 1,
                      paddingHorizontal: 0,
                      paddingVertical: 0,
                      minHeight: 44,
                    }}
                  />
                  <Text style={{ ...note, fontSize: 14 }}>cm</Text>
                </View>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={name}
                accessibilityState={{ disabled: disabled || parsed === null }}
                disabled={disabled || parsed === null}
                onPress={() => adjust(delta)}
                style={{
                  width: 44,
                  minHeight: 44,
                  backgroundColor: "#101010",
                  borderRadius: 14,
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: disabled || parsed === null ? 0.45 : 1,
                }}
              >
                <Tint icon={Icon} color="#fafafa" size={20} />
              </Pressable>
            </React.Fragment>
          ))}
        </View>
        {!saved && last && (
          <Text style={note}>
            Letzter Wert: {cm(last.cm)} am {shortDate(last.day, true)}
          </Text>
        )}
        {typed.trim() && parsed === null && (
          <Text style={note} accessibilityLiveRegion="polite">
            Bitte einen Umfang zwischen 5 und 300 cm eingeben.
          </Text>
        )}
      </View>
      <ToolButton
        main
        labelSize={16}
        tone={tone}
        label={saved ? "Heutigen Wert ändern" : "Für heute merken"}
        disabled={disabled || !changed}
        onPress={save}
      />
      {today() !== day && (
        <ToolButton
          tone={tone}
          label="Heutigen Tag öffnen"
          disabled={state.busy}
          onPress={() => {
            if (allowed()) setDay(today());
          }}
        />
      )}
      <BodyTrend key={uid + ":" + part} {...{ rows: state.rows, part, tone, current: allowed }} />
      {[...rows].reverse().map((row, index, all) => {
        const delta = all[index + 1] ? Math.round((row.cm - all[index + 1].cm) * 10) / 10 : 0;
        return (
          <View
            key={row.version}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              minHeight: 56,
              borderBottomWidth: index === all.length - 1 ? 0 : 1,
              borderBottomColor: "#ffffff24",
            }}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ ...label, fontSize: 15 }}>{cm(row.cm)}</Text>
              <Text style={note}>
                {shortDate(row.day, true)}
                {delta ? " · " + (delta > 0 ? "+" : "−") + cm(Math.abs(delta)) : ""}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={part + " vom " + shortDate(row.day, true) + " löschen"}
              disabled={disabled}
              onPress={() => remove(row)}
              style={{
                width: 44,
                minHeight: 44,
                alignItems: "center",
                justifyContent: "center",
                opacity: disabled ? 0.45 : 1,
              }}
            >
              <Tint icon={X} size={20} color="#bbb" />
            </Pressable>
          </View>
        );
      })}
      {!!state.undo && (
        <ToolButton
          tone={tone}
          label="Rückgängig"
          disabled={
            disabled || (state.undo.day === day && state.undo.part === part && !!typed.trim())
          }
          onPress={restore}
        />
      )}
      {!!state.error && (
        <Text style={note} accessibilityLiveRegion="polite">
          {state.error}
        </Text>
      )}
      {!!state.notice && (
        <Text style={note} accessibilityLiveRegion="polite">
          {state.notice}
        </Text>
      )}
      {!state.ready && !state.error && <Text style={note}>Gerätewerte werden geladen …</Text>}
      <Text style={note}>
        Immer an derselben Stelle zur gleichen Tageszeit messen. Nur auf diesem Gerät verschlüsselt
        und kontogebunden · kein Web-Sync. {BODY_MAX_ROWS} Werte, keine automatische Löschung.
      </Text>
    </View>
  );
}
