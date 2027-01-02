import React, { useEffect, useRef, useState } from "react";
import { randomUUID } from "expo-crypto";
import * as vault from "expo-secure-store";
import { Pressable, Text, TextInput, View } from "./Theme";
import { ToolButton } from "./NativeToolPanels";
import { createDiaryStore, diaryMoods, diaryToday, DIARY_LIMIT } from "./native-diary";
export const diaryStore = createDiaryStore(vault);

const label = { color: "#fafafa", fontSize: 15, fontWeight: "600" };
const sub = { color: "#bbb", fontSize: 13, lineHeight: 19 };
const field = {
  minHeight: 130,
  borderWidth: 1,
  borderColor: "#ffffff24",
  borderRadius: 14,
  padding: 14,
  color: "#fafafa",
  fontSize: 16,
  textAlignVertical: "top",
};
const dateLabel = (date) =>
  new Date(date + "T12:00:00").toLocaleDateString("de-DE", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
function moodLook(level) {
  return diaryMoods.find(([value]) => value === level);
}

export function NativeDiary({ tone, uid, current, today = diaryToday }) {
  const [day, setDay] = useState(today),
    [rows, setRows] = useState([]),
    [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [mood, setMood] = useState(null),
    [text, setText] = useState(""),
    [undo, setUndo] = useState(null),
    [notice, setNotice] = useState("");
  const lock = useRef(false),
    alive = useRef(null),
    lease = useRef(current);
  lease.current = current;
  useEffect(() => {
    const token = {};
    alive.current = token;
    const allowed = () => alive.current === token && lease.current();
    setRows([]);
    setReady(false);
    setError("");
    setNotice("");
    setUndo(null);
    setMood(null);
    setText("");
    diaryStore
      .read(uid, allowed)
      .then((value) => {
        if (!allowed()) return;
        setRows(value);
        const saved = value.find((entry) => entry.day === day);
        setMood(saved?.mood ?? null);
        setText(saved?.text ?? "");
        setReady(true);
      })
      .catch(() => {
        if (allowed())
          setError("Gerätedaten nicht lesbar. Bestehende Einträge bleiben unverändert.");
      });
    return () => {
      if (alive.current === token) alive.current = null;
    };
  }, [uid, day]);
  const saved = rows.find((entry) => entry.day === day);
  const old = rows.filter((entry) => entry.day !== day);
  const changed = mood !== (saved?.mood ?? null) || text !== (saved?.text ?? "");
  const disabled = !ready || busy || !current();
  async function change(entry, remove, done, guardDay = false) {
    const token = alive.current;
    const allowed = () =>
      token !== null &&
      alive.current === token &&
      lease.current() &&
      (!guardDay || today() === day);
    if (!ready || lock.current || !allowed()) {
      if (guardDay && lease.current() && today() !== day)
        setError("Der Tag hat gewechselt. Bitte zuerst den heutigen Tag öffnen.");
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const next = await diaryStore.change(uid, allowed, entry, randomUUID(), remove);
      if (!allowed()) return;
      setRows(next);
      done?.();
    } catch (e) {
      if (token === alive.current && lease.current())
        setError(e instanceof Error ? e.message : "Speichern fehlgeschlagen.");
    } finally {
      lock.current = false;
      if (token === alive.current && lease.current()) setBusy(false);
    }
  }
  function save() {
    if (disabled || !changed || !(mood || text.trim())) return;
    void change(
      { day, version: saved?.version ?? "", mood, text },
      false,
      () => setNotice("Heute gespeichert."),
      true,
    );
  }
  function remove(entry) {
    if (disabled || !lease.current()) return;
    void change(entry, true, () => {
      setUndo(entry);
      if (entry.day === day) {
        setMood(null);
        setText("");
      }
      setNotice("Eintrag entfernt.");
    });
  }
  function restore() {
    if (disabled || !undo || !lease.current()) return;
    const entry = undo;
    if (entry.day === day && changed) {
      setError("Bitte zuerst den heutigen Entwurf speichern oder verwerfen.");
      return;
    }
    void change({ ...entry, version: "" }, false, () => {
      setUndo(null);
      setNotice("Eintrag wiederhergestellt.");
      if (entry.day === day) {
        setMood(entry.mood);
        setText(entry.text);
      }
    });
  }
  function discard() {
    if (disabled || !lease.current()) return;
    setMood(saved?.mood ?? null);
    setText(saved?.text ?? "");
    setError("");
  }
  if (!current()) return null;
  const actualDay = today(),
    dayChanged = actualDay !== day;
  return (
    <View style={{ gap: 14 }}>
      <Text style={label}>Wie war dein Tag?</Text>
      <View
        accessibilityRole="radiogroup"
        style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}
      >
        {diaryMoods.map(([value, name, emoji]) => (
          <Pressable
            key={value}
            accessibilityRole="button"
            accessibilityLabel={name}
            accessibilityState={{ selected: mood === value, disabled }}
            disabled={disabled}
            onPress={() => {
              if (lease.current()) {
                setMood(mood === value ? null : value);
                setNotice("");
              }
            }}
            style={{
              flex: 1,
              minWidth: 44,
              minHeight: 48,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 14,
              borderWidth: mood === value ? 2 : 1,
              borderColor: mood === value ? tone.ink : "#ffffff24",
              backgroundColor: "#242424",
            }}
          >
            <Text style={{ fontSize: 23 }}>{emoji}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={label}>Heute · {dateLabel(day)}</Text>
      <TextInput
        value={text}
        onChangeText={(value) => {
          if (lease.current()) {
            setText(value);
            setNotice("");
          }
        }}
        editable={!disabled}
        maxLength={DIARY_LIMIT}
        accessibilityLabel="Heute"
        placeholder="Was war schön? Was war schwer?"
        placeholderTextColor="#999"
        multiline
        style={field}
      />
      <Text style={sub}>
        {text.length}/{DIARY_LIMIT}
      </Text>
      <ToolButton
        label={saved && !changed ? "Gespeichert" : "Speichern"}
        main
        tone={tone}
        disabled={disabled || dayChanged || !changed || !(mood || text.trim())}
        onPress={save}
      />
      {changed && (
        <ToolButton label="Entwurf verwerfen" tone={tone} disabled={disabled} onPress={discard} />
      )}
      {saved && !changed && (
        <ToolButton
          label="Heutigen Eintrag entfernen"
          tone={tone}
          disabled={disabled}
          onPress={() => remove(saved)}
        />
      )}
      {dayChanged && (
        <ToolButton
          label="Heutigen Tag öffnen"
          tone={tone}
          disabled={disabled || changed}
          onPress={() => {
            if (lease.current()) setDay(actualDay);
          }}
        />
      )}
      {dayChanged && (
        <Text style={sub}>
          Der Tag hat gewechselt. Einen alten Entwurf erst verwerfen; der alte Eintrag wird nicht
          überschrieben.
        </Text>
      )}
      {!ready && !error && <Text style={sub}>Gerätedaten werden geladen …</Text>}
      {!!notice && (
        <Text accessibilityLiveRegion="polite" style={sub}>
          {notice}
        </Text>
      )}
      {!!error && (
        <Text accessibilityLiveRegion="polite" style={sub}>
          {error}
        </Text>
      )}
      {old.map((entry) => {
        const face = moodLook(entry.mood);
        return (
          <View
            key={entry.day}
            style={{ padding: 14, borderRadius: 18, backgroundColor: "#232323", gap: 8 }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              {!!face && (
                <Text accessibilityLabel={face[1]} style={{ fontSize: 22 }}>
                  {face[2]}
                </Text>
              )}
              <Text accessibilityRole="header" style={{ ...label, flexShrink: 1 }}>
                {dateLabel(entry.day)}
              </Text>
            </View>
            {!!entry.text && (
              <Text selectable style={sub}>
                {entry.text}
              </Text>
            )}
            <ToolButton
              label="Eintrag entfernen"
              accessibilityLabel={"Eintrag vom " + entry.day + " entfernen"}
              disabled={disabled}
              tone={tone}
              onPress={() => remove(entry)}
            />
          </View>
        );
      })}
      {!!undo && (
        <ToolButton label="Rückgängig" tone={tone} disabled={disabled} onPress={restore} />
      )}
      <Text style={sub}>
        Nur auf diesem Gerät und in diesem Konto gespeichert. Noch keine Fotos, Health-Stimmung oder
        Web-Synchronisierung.
      </Text>
    </View>
  );
}
