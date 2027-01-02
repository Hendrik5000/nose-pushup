import React, { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { randomUUID } from "expo-crypto";
import { View, Text, TextInput } from "./Theme";
import { ToolButton } from "./NativeToolPanels";
import { useDaily } from "./NativeDailyToolPanels";
import { nativeFreeTime, planDay, shiftPlanDay, validPlanEntry } from "./native-freetime";

const row = {
  flexDirection: "row",
  flexWrap: "wrap",
  alignItems: "center",
  gap: 8,
};
const sub = { color: "#bbb", fontSize: 13, lineHeight: 19 };
const field = {
  minHeight: 48,
  borderRadius: 14,
  borderWidth: 1,
  borderColor: "#ffffff24",
  paddingHorizontal: 14,
  color: "#fafafa",
  fontSize: 16,
};
function FreeTimeOwner({ tone, uid, current }) {
  const owner = useRef(uid);
  const model = useDaily("freetime", uid, current);
  const [day, setDay] = useState(planDay),
    [now, setNow] = useState(() => new Date());
  const [kind, setKind] = useState("lesson"),
    [title, setTitle] = useState(""),
    [start, setStart] = useState(""),
    [end, setEnd] = useState(""),
    [weekly, setWeekly] = useState(false);
  const [edit, setEdit] = useState(null),
    [undo, setUndo] = useState(null),
    [confirmed, setConfirmed] = useState(null);
  useEffect(() => {
    const refresh = () => setNow(new Date());
    const timer = setInterval(refresh, 30000);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);
  const live = owner.current === uid && current();
  const disabled = !live || !model.ready || model.busy;
  const editingDraft = !!edit || !!title || !!start || !!end || weekly;
  const view = nativeFreeTime(
    live && model.ready ? model.rows : [],
    day,
    now,
    live && model.ready && confirmed === day,
  );
  const clear = () => {
    setTitle("");
    setStart("");
    setEnd("");
    setWeekly(false);
    setEdit(null);
  };
  const move = (d) => {
    if (!live) return;
    const next = shiftPlanDay(day, d);
    if (next) {
      setDay(next);
      setConfirmed(null);
      clear();
      setUndo(null);
    }
  };
  const draft = {
    id: edit?.id ?? "00000000-0000-4000-8000-000000000001",
    day: edit?.day ?? day,
    kind,
    title: title.trim(),
    start,
    end: kind === "lesson" ? end : "",
    ...(kind === "lesson" && weekly ? { weekly: true } : {}),
  };
  function save() {
    if (disabled || !validPlanEntry(draft)) return;
    const value = { ...draft, id: edit?.id ?? randomUUID() };
    void model.change(
      (rows) => {
        if (
          edit &&
          !rows.some((r) => r.id === edit.id && JSON.stringify(r) === JSON.stringify(edit))
        )
          throw Error("Eintrag wurde geändert. Bitte neu öffnen.");
        return edit ? rows.map((r) => (r.id === value.id ? value : r)) : [...rows, value];
      },
      () => {
        clear();
        setConfirmed(null);
      },
    );
  }
  function remove(entry) {
    if (disabled) return;
    void model.change(
      (rows) => {
        if (!rows.some((r) => r.id === entry.id && JSON.stringify(r) === JSON.stringify(entry)))
          throw Error("Eintrag wurde geändert. Bitte neu öffnen.");
        return rows.filter((r) => r.id !== entry.id);
      },
      () => {
        setUndo(entry);
        setConfirmed(null);
        if (edit?.id === entry.id) clear();
      },
    );
  }
  function restore() {
    if (disabled || !undo) return;
    void model.change(
      (rows) => (rows.some((r) => r.id === undo.id) ? rows : [...rows, undo]),
      () => {
        setUndo(null);
        setConfirmed(null);
      },
    );
  }
  if (!live) return null;
  const timeline = [
    ...view.gaps.map((g) => ({
      ...g,
      free: true,
      title: "Mögliche freie Zeit",
    })),
    ...view.rows.map((r) => ({ ...r, free: false })),
  ].sort((a, b) => a.start.localeCompare(b.start));
  return (
    <View style={{ gap: 14 }}>
      <View style={{ ...row, justifyContent: "space-between" }}>
        <ToolButton
          label="‹"
          accessibilityLabel="Tag davor"
          tone={tone}
          disabled={disabled || editingDraft}
          onPress={() => move(-1)}
        />
        <Text
          accessibilityLiveRegion="polite"
          style={{
            color: "#fafafa",
            fontWeight: "700",
            flexShrink: 1,
            textAlign: "center",
          }}
        >
          {new Date(day + "T12:00:00").toLocaleDateString("de-DE", {
            weekday: "long",
            day: "numeric",
            month: "long",
          })}
        </Text>
        <ToolButton
          label="›"
          accessibilityLabel="Tag danach"
          tone={tone}
          disabled={disabled || editingDraft}
          onPress={() => move(1)}
        />
      </View>
      <Text style={sub}>
        Zwischen 8 und 21 Uhr. Termine zählen wie im Web als eine Stunde. Alo berechnet nur die hier
        eingetragenen Zeiten; dein Web-Stundenplan und Kalender sind noch nicht synchronisiert.
      </Text>
      {timeline.map((item, index) => (
        <View
          key={item.free ? "gap-" + index : item.id}
          style={{
            backgroundColor: item.free ? tone.soft : "#191919",
            padding: 12,
            borderRadius: 14,
            gap: 5,
          }}
        >
          <Text style={sub}>
            {item.start}
            {item.end ? " bis " + item.end : ""}
          </Text>
          <Text style={{ color: "#fafafa", fontWeight: "700" }}>{item.title}</Text>
          {!item.free && item.weekly === true && (
            <Text style={sub}>
              Wöchentlich · ab {new Date(item.day + "T12:00:00").toLocaleDateString("de-DE")}
            </Text>
          )}
          {!item.free && (
            <View style={row}>
              <ToolButton
                label={item.weekly ? "Serie bearbeiten" : "Bearbeiten"}
                accessibilityLabel={
                  item.title + (item.weekly ? " Serie bearbeiten" : " bearbeiten")
                }
                tone={tone}
                disabled={disabled}
                onPress={() => {
                  setKind(item.kind);
                  setTitle(item.title);
                  setStart(item.start);
                  setEnd(item.end);
                  setWeekly(item.weekly === true);
                  setEdit(view.rows.find((r) => r.id === item.id));
                }}
              />
              <ToolButton
                label={item.weekly ? "Serie entfernen" : "Entfernen"}
                accessibilityLabel={item.title + (item.weekly ? " Serie entfernen" : " entfernen")}
                tone={tone}
                disabled={disabled}
                onPress={() => remove(view.rows.find((r) => r.id === item.id))}
              />
            </View>
          )}
        </View>
      ))}
      {model.ready && !view.known && (
        <>
          <Text style={sub}>
            Keine lokalen Planzeiten für diesen Tag. Freie Zeit ist noch nicht bekannt.
          </Text>
          <ToolButton
            label="An diesem Tag keine Termine"
            tone={tone}
            disabled={disabled}
            onPress={() => setConfirmed(day)}
          />
        </>
      )}
      {view.known && !view.gaps.length && (
        <Text style={sub}>In den eingetragenen Zeiten ist keine freie halbe Stunde mehr.</Text>
      )}
      {undo && <ToolButton label="Rückgängig" tone={tone} disabled={disabled} onPress={restore} />}
      <View style={row}>
        <ToolButton
          label="Unterricht"
          tone={tone}
          selected={kind === "lesson"}
          disabled={disabled || edit?.weekly === true}
          onPress={() => setKind("lesson")}
        />
        <ToolButton
          label="Termin"
          tone={tone}
          selected={kind === "appointment"}
          disabled={disabled || edit?.weekly === true}
          onPress={() => {
            setKind("appointment");
            setWeekly(false);
          }}
        />
      </View>
      {kind === "lesson" && (
        <ToolButton
          label="Wöchentlich wiederholen"
          tone={tone}
          selected={weekly}
          disabled={disabled || edit?.weekly === true}
          onPress={() => setWeekly(!weekly)}
        />
      )}
      {weekly && (
        <Text style={sub}>
          Die Reihe gilt ab dem eingetragenen Datum am gleichen Wochentag. Ferien und Ausfälle
          werden nicht automatisch berücksichtigt.
          {edit?.weekly ? " Änderungen gelten für die gesamte Reihe." : ""}
        </Text>
      )}
      <TextInput
        value={title}
        onChangeText={setTitle}
        editable={!disabled}
        accessibilityLabel="Titel"
        placeholder="Titel"
        placeholderTextColor="#999"
        maxLength={80}
        style={field}
      />
      <TextInput
        value={start}
        onChangeText={setStart}
        editable={!disabled}
        accessibilityLabel="Beginn"
        placeholder="HH:MM"
        placeholderTextColor="#999"
        maxLength={5}
        style={field}
      />
      {kind === "lesson" && (
        <TextInput
          value={end}
          onChangeText={setEnd}
          editable={!disabled}
          accessibilityLabel="Ende"
          placeholder="HH:MM"
          placeholderTextColor="#999"
          maxLength={5}
          style={field}
        />
      )}
      <ToolButton
        label={edit ? "Änderung speichern" : "Zeit eintragen"}
        tone={tone}
        disabled={disabled || !validPlanEntry(draft)}
        onPress={save}
      />
      {editingDraft && (
        <ToolButton label="Abbrechen" tone={tone} disabled={disabled} onPress={clear} />
      )}
      {model.error ? (
        <Text accessibilityLiveRegion="polite" style={sub}>
          {model.error}
        </Text>
      ) : null}
      <Text style={sub}>
        Kontogebunden auf diesem Gerät. Noch kein Cloud- oder Geräte-Kalender-Abgleich.
      </Text>
    </View>
  );
}
export function NativeFreetime(props) {
  return <FreeTimeOwner key={props.uid} {...props} />;
}
