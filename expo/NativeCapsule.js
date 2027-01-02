import React, { useEffect, useRef, useState } from "react";
import { AppState, useWindowDimensions } from "react-native";
import { randomUUID } from "expo-crypto";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import * as vault from "expo-secure-store";
import { Pressable, Text, TextInput, View, Tint, useTheme } from "./Theme";
import { draftFieldHeight, draftRemaining } from "./native-draft-layout";
import { chooseCapsuleDate } from "./native-capsule-date";
import { nativeCapsuleDateBridge } from "./native-capsule-date-bridge";
import { ToolButton } from "./NativeToolPanels";
import {
  createCapsuleStore,
  capsuleDate,
  capsuleState,
  capsuleTimes,
  localCapsuleDay,
  validCapsuleDay,
  CAPSULE_LIMIT,
} from "./native-capsule";
export const capsuleStore = createCapsuleStore(vault);
const label = { color: "#fafafa", fontSize: 15, fontWeight: "600" };
const sub = { color: "#bbb", fontSize: 13, lineHeight: 19 };
const field = {
  borderWidth: 1,
  borderColor: "#ffffff24",
  borderRadius: 14,
  minHeight: 48,
  paddingHorizontal: 14,
  paddingVertical: 10,
  color: "#fafafa",
  fontSize: 16,
  lineHeight: 24,
};
const dateLabel = (day) =>
  new Date(day + "T12:00:00").toLocaleDateString("de-DE", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

export function NativeCapsule({
  tone,
  uid,
  current,
  today = localCapsuleDay,
  store = capsuleStore,
}) {
  const { light } = useTheme();
  const { fontScale = 1 } = useWindowDimensions();
  const [inputHeight, setInputHeight] = useState(0);
  const [choosingDate, setChoosingDate] = useState(false);
  const [owner, setOwner] = useState(null),
    [rows, setRows] = useState([]),
    [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [text, setText] = useState(""),
    [time, setTime] = useState("year"),
    [own, setOwn] = useState(""),
    [day, setDay] = useState(today),
    [letter, setLetter] = useState(null),
    [undo, setUndo] = useState(null);
  const alive = useRef(null),
    lease = useRef({ uid, current }),
    lock = useRef(null),
    dateLock = useRef(null),
    dateChoice = useRef(time);
  dateChoice.current = time;
  lease.current = { uid, current };
  const allowed = (token) =>
    token !== null &&
    alive.current === token &&
    lease.current.uid === uid &&
    lease.current.current();
  useEffect(() => {
    const token = {};
    alive.current = token;
    setOwner(uid);
    setRows([]);
    setReady(false);
    setBusy(false);
    setError("");
    setNotice("");
    setText("");
    setInputHeight(0);
    setChoosingDate(false);
    setTime("year");
    setOwn("");
    setDay(today());
    setLetter(null);
    setUndo(null);
    const guard = () => allowed(token);
    store
      .read(uid, guard)
      .then((value) => {
        if (guard()) {
          setRows(value);
          setReady(true);
        }
      })
      .catch(() => {
        if (guard()) setError("Gerätedaten nicht lesbar. Bestehende Kapseln bleiben unverändert.");
      });
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active" && guard()) setDay(today());
    });
    return () => {
      if (alive.current === token) alive.current = null;
      subscription?.remove();
      store.clearUndo(uid);
    };
  }, [uid, store]);
  const renderToken = alive.current;
  const active = () => allowed(renderToken);
  const disabled = !ready || busy || owner !== uid || !current() || !active();
  async function act(job, done) {
    const token = renderToken,
      guard = () => allowed(token);
    if (disabled || lock.current === token || !guard()) return;
    lock.current = token;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await job(guard);
      if (guard()) done(result);
    } catch (e) {
      if (guard()) setError(e instanceof Error ? e.message : "Aktion fehlgeschlagen.");
    } finally {
      if (lock.current === token) lock.current = null;
      if (guard()) setBusy(false);
    }
  }
  const opens = time === "own" ? own : capsuleDate(time, day);
  const remaining = draftRemaining(text, CAPSULE_LIMIT);
  const dateBridge = nativeCapsuleDateBridge();
  async function pickDate() {
    const token = renderToken;
    const guard = () => allowed(token) && dateChoice.current === "own";
    if (disabled || choosingDate || dateLock.current || !guard() || time !== "own") return;
    dateLock.current = token;
    setChoosingDate(true);
    try {
      const result = await chooseCapsuleDate({
        bridge: dateBridge,
        current: guard,
        now: today,
        selected: own,
      });
      if (!guard()) return;
      if (result.status === "ready") setOwn(result.value);
      else if (result.status === "invalid" || result.status === "failed")
        setError("Kalender nicht verfügbar. Du kannst das Datum weiterhin eingeben.");
    } finally {
      if (dateLock.current === token) dateLock.current = null;
      if (guard()) setChoosingDate(false);
    }
  }
  function seal() {
    if (
      disabled ||
      choosingDate ||
      dateLock.current ||
      !active() ||
      !text.trim() ||
      !validCapsuleDay(opens) ||
      opens <= day
    )
      return;
    const actual = today();
    if (actual !== day) {
      setDay(actual);
      setError("Der Tag hat sich geändert. Bitte das Öffnungsdatum erneut prüfen.");
      return;
    }
    void act(
      (guard) => store.seal(uid, guard, { id: randomUUID(), text, opens, written: day }),
      (next) => {
        setRows(next);
        setText("");
        setOwn("");
        setNotice("Zeitkapsel verschlossen.");
      },
    );
  }
  function open(row) {
    if (disabled || !active()) return;
    const actual = today();
    setDay(actual);
    if (capsuleState(row, actual).id === "waiting") return;
    void act(
      (guard) => store.open(uid, guard, row.id),
      (result) => {
        setRows(result.rows);
        setLetter(result.letter);
      },
    );
  }
  if (!current() || owner !== uid || !active()) return null;
  if (letter)
    return (
      <View style={{ gap: 14 }}>
        <View style={{ backgroundColor: "#242424", borderRadius: 22, padding: 22, gap: 16 }}>
          <Text style={sub}>{dateLabel(letter.written)}</Text>
          <Text selectable style={{ ...label, lineHeight: 25, fontWeight: "400" }}>
            {letter.text}
          </Text>
          <Text style={sub}>Dein früheres Ich</Text>
        </View>
        <ToolButton
          label="Zurück zu den Kapseln"
          main
          tone={tone}
          onPress={() => {
            if (active()) setLetter(null);
          }}
        />
      </View>
    );
  return (
    <View style={{ gap: 14 }}>
      {rows.map((row, index) => {
        const state = capsuleState(row, day);
        return (
          <View
            key={row.id}
            style={{ padding: 14, borderRadius: 18, backgroundColor: "#242424", gap: 8 }}
          >
            <Text style={label}>{state.text}</Text>
            <Text style={sub}>
              {state.id === "waiting"
                ? "Öffnet am " + dateLabel(row.opens)
                : "Geschrieben am " + dateLabel(row.written)}
            </Text>
            {state.id !== "waiting" && (
              <ToolButton
                label={state.text}
                accessibilityLabel={state.text + " · Kapsel " + (index + 1)}
                tone={tone}
                disabled={disabled}
                onPress={() => open(row)}
              />
            )}
            <ToolButton
              label="Entfernen"
              accessibilityLabel={"Kapsel " + (index + 1) + " entfernen"}
              tone={tone}
              disabled={disabled}
              onPress={() =>
                void act(
                  (guard) => store.remove(uid, guard, row.id),
                  (next) => {
                    setRows(next);
                    setUndo(row.id);
                    setNotice("Zeitkapsel entfernt.");
                  },
                )
              }
            />
          </View>
        );
      })}
      {undo && (
        <ToolButton
          label="Rückgängig"
          tone={tone}
          disabled={disabled}
          onPress={() =>
            void act(
              (guard) => store.restore(uid, guard, undo),
              (next) => {
                setRows(next);
                setUndo(null);
                setNotice("Zeitkapsel wiederhergestellt.");
              },
            )
          }
        />
      )}
      <View style={{ gap: 6 }}>
        <Text style={{ ...label, fontSize: 14 }}>Was soll dein späteres Ich wissen?</Text>
        <TextInput
          value={text}
          onChangeText={(value) => {
            if (active()) {
              setText(value);
              if (!value) setInputHeight(0);
            }
          }}
          editable={!disabled}
          maxLength={CAPSULE_LIMIT}
          multiline
          accessibilityLabel="Nachricht an dein späteres Ich"
          placeholder="Hey, weißt du noch …"
          placeholderTextColor="#999"
          onContentSizeChange={(event) => {
            if (active()) setInputHeight(event.nativeEvent.contentSize.height);
          }}
          style={{
            ...field,
            height: draftFieldHeight(text ? inputHeight : 0, fontScale),
            textAlignVertical: "top",
          }}
        />
        {remaining && <Text style={sub}>{remaining}</Text>}
      </View>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Wann geht sie auf?"
        style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
      >
        {capsuleTimes.map(([id, name]) => (
          <Pressable
            key={id}
            originalColors
            accessibilityRole="radio"
            accessibilityLabel={name}
            accessibilityState={{ checked: time === id, disabled: disabled || choosingDate }}
            disabled={disabled || choosingDate}
            onPress={() => {
              if (active() && !choosingDate && !dateLock.current) setTime(id);
            }}
            style={{
              maxWidth: "100%",
              minWidth: 44,
              minHeight: 44,
              justifyContent: "center",
              alignItems: "center",
              paddingHorizontal: 14,
              paddingVertical: 8,
              borderRadius: 14,
              backgroundColor: time === id ? tone.ink : light ? "#ededed" : "#242424",
            }}
          >
            <Text
              originalColors
              style={{
                ...label,
                fontSize: 14,
                textAlign: "center",
                color: time === id ? (light ? "#fff" : "#101010") : light ? "#161616" : "#fafafa",
              }}
            >
              {name}
            </Text>
          </Pressable>
        ))}
      </View>
      {time === "own" && (
        <View style={{ gap: 6 }}>
          <Text style={{ ...label, fontSize: 14 }}>Tag</Text>
          <View
            style={
              typeof dateBridge?.chooseDate === "function"
                ? {
                    ...field,
                    flexDirection: "row",
                    alignItems: "center",
                    paddingHorizontal: 0,
                    paddingVertical: 0,
                  }
                : undefined
            }
          >
            <TextInput
              value={own}
              onChangeText={(value) => {
                if (active() && !dateLock.current) setOwn(value);
              }}
              editable={!disabled && !choosingDate}
              maxLength={10}
              accessibilityLabel="Eigenes Öffnungsdatum"
              placeholder="JJJJ-MM-TT"
              placeholderTextColor="#999"
              autoCapitalize="none"
              style={
                typeof dateBridge?.chooseDate === "function"
                  ? { ...field, flex: 1, borderWidth: 0 }
                  : field
              }
            />
            {typeof dateBridge?.chooseDate === "function" && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Kalender öffnen"
                accessibilityState={{ disabled: disabled || choosingDate }}
                disabled={disabled || choosingDate}
                onPress={() => void pickDate()}
                style={{ width: 44, minHeight: 44, alignItems: "center", justifyContent: "center" }}
              >
                <Tint icon={CalendarDays} size={20} color="#fafafa" />
              </Pressable>
            )}
          </View>
        </View>
      )}
      {time !== "own" && opens !== "" && <Text style={sub}>Öffnet am {dateLabel(opens)}</Text>}
      <ToolButton
        label="Verschließen"
        main
        tone={tone}
        disabled={
          disabled || choosingDate || !text.trim() || !validCapsuleDay(opens) || opens <= day
        }
        onPress={seal}
      />
      {today() !== day && (
        <ToolButton
          label="Datum aktualisieren"
          tone={tone}
          disabled={disabled}
          onPress={() => {
            if (active()) setDay(today());
          }}
        />
      )}
      {!ready && !error && <Text style={sub}>Gerätedaten werden geladen …</Text>}
      {!!notice && (
        <Text style={sub} accessibilityLiveRegion="polite">
          {notice}
        </Text>
      )}
      {!!error && (
        <Text style={sub} accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
      <Text style={sub}>
        Bis zu ihrem Tag bleibt die Nachricht in Alo verschlossen. Nur auf diesem Gerät und in
        diesem Konto gespeichert. Das Gerätedatum ist keine manipulationssichere Zeitsperre. Keine
        Web-Synchronisierung.
      </Text>
    </View>
  );
}
