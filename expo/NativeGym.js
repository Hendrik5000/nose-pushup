import React, { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { Text, View, TextInput, Pressable } from "./Theme";
import { db } from "./client";
import {
  localDateFromKey,
  localDayKey,
  monthDayRange,
  mondayWeekRange,
  mondayFirstMonthGrid,
  gymDateJump,
  gymDayInMonth,
  countUniqueGymDays,
} from "./gym-calendar";

const ink = { color: "#f8f8f8", fontWeight: "600", fontSize: 14 };
const sub = { color: "#c1c4cb", fontSize: 12, lineHeight: 17 };
const row = { flexDirection: "row", alignItems: "center", gap: 6 };
const box = { backgroundColor: "#ffffff0c", borderRadius: 14, padding: 12, gap: 5 };
const label = (date, opts) => date.toLocaleDateString("de-DE", opts);
const full = (day) =>
  label(localDateFromKey(day), { weekday: "long", day: "numeric", month: "long", year: "numeric" });
function Button({ title, name, act, disabled, primary }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name || title}
      disabled={disabled}
      onPress={act}
      style={{
        minHeight: 44,
        justifyContent: "center",
        alignItems: "center",
        paddingHorizontal: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: "#ffffff26",
        backgroundColor: primary ? "#badcff" : "transparent",
        opacity: disabled ? 0.45 : 1,
      }}
    >
      <Text style={{ ...ink, color: primary ? "#101216" : ink.color }}>{title}</Text>
    </Pressable>
  );
}
export async function gymCall(client, account, uid, live, range, attended) {
  const valid = () => live() && account?.owner === uid && account.current();
  if (!valid()) throw Error();
  const auth = await client.auth.getUser();
  if (!valid() || auth.error || auth.data?.user?.id !== uid) throw Error();
  const write = typeof attended === "boolean";
  if (
    write &&
    (!localDateFromKey(range) || range < "2000-01-01" || range > localDayKey(new Date()))
  )
    throw Error();
  const result = write
    ? await client.rpc("gym_set_visit", { p_day: range, p_attended: attended })
    : await client.rpc("gym_get_visits", { p_start: range.startDay, p_end: range.endDay });
  if (!valid() || result.error) throw Error();
  if (write) return;
  const days = result.data ?? [];
  if (
    !Array.isArray(days) ||
    days.some(
      (d) =>
        typeof d !== "string" || !localDateFromKey(d) || d < range.startDay || d > range.endDay,
    )
  )
    throw Error();
  return days;
}
export function NativeGym({ uid, account, today }) {
  const [day, pick] = useState(today),
    [data, set] = useState(null),
    [attempt, retry] = useState(0),
    [busy, wait] = useState(false),
    [jump, edit] = useState(null),
    [notice, report] = useState("");
  const lock = useRef(false),
    live = useRef(false),
    generation = useRef(0);
  const month = localDateFromKey(day),
    now = localDateFromKey(today);
  const range = monthDayRange(month),
    week = mondayWeekRange(now),
    grid = mondayFirstMonthGrid(month);
  const key = uid + ":" + account?.epoch + ":" + range.startDay + ":" + today;
  const current = () => live.current && account?.owner === uid && account.current();
  const refresh = () => retry((x) => x + 1);
  useEffect(() => {
    live.current = true;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => {
      live.current = false;
      generation.current++;
      sub.remove();
    };
  }, []);
  useEffect(() => {
    const n = ++generation.current;
    const active = () => current() && generation.current === n;
    set(null);
    Promise.all([range, week].map((r) => gymCall(db, account, uid, active, r)))
      .then(([days, weekly]) => {
        if (active()) set({ key, days, weekly });
      })
      .catch(() => {
        if (active()) set({ key, error: true });
      });
    return () => {
      generation.current++;
    };
  }, [key, attempt]);
  const owned = data?.key === key ? data : null;
  const known = !!owned?.days,
    visited = known && owned.days.includes(day);
  function choose(d) {
    if (current() && !lock.current) {
      pick(d);
      edit(null);
      report("");
    }
  }
  function move(by) {
    choose(gymDayInMonth(day, new Date(month.getFullYear(), month.getMonth() + by, 1, 12)));
  }
  async function change() {
    if (!known || day > today || lock.current || !current()) return;
    lock.current = true;
    wait(true);
    report("");
    try {
      await gymCall(db, account, uid, current, day, !visited);
    } catch {
      if (current()) report("Änderung nicht bestätigt. Bitte prüfe den Besuchsstatus.");
    } finally {
      lock.current = false;
      if (current()) {
        wait(false);
        set(null);
        refresh();
      }
    }
  }
  const stats = [
    ["Diese Woche", week, owned?.weekly],
    ["Im angezeigten Monat", range, owned?.days],
  ];
  return (
    <View style={{ backgroundColor: "#19191b", borderRadius: 24, padding: 16, gap: 12 }}>
      <View style={row}>
        <View style={{ flex: 1 }}>
          <Text style={{ ...sub, color: "#badcff" }}>Dein privater Verlauf</Text>
          <Text style={{ ...ink, fontSize: 19 }}>Gym-Besuche</Text>
        </View>
        <Button title="Zu heute" disabled={busy} act={() => choose(today)} />
      </View>
      <Text style={sub}>
        Ein Gym-Tag zählt einmal. Gespeicherte Gym-Sätze markieren den Tag automatisch. Du kannst
        Besuche auch ohne Partner nachtragen. Das Entfernen ändert nur den Besuchsmarker.
      </Text>
      <View style={{ ...row, alignItems: "stretch" }}>
        {stats.map(([title, r, days]) => {
          const count = known ? countUniqueGymDays(days, r.startDay, r.endDay) : null;
          return (
            <View key={title} style={{ ...box, flex: 1 }}>
              <Text style={sub}>{title}</Text>
              <Text style={{ ...ink, fontSize: 20 }}>
                {count ?? "–"} <Text style={sub}>{count === 1 ? "Tag" : "Tage"}</Text>
              </Text>
            </View>
          );
        })}
      </View>
      <View style={row}>
        <Button
          title="‹"
          name="Vorheriger Monat"
          disabled={busy || range.startDay <= "2000-01-01"}
          act={() => move(-1)}
        />
        <Text style={{ ...ink, textAlign: "center", flex: 1 }}>
          {label(month, { month: "long", year: "numeric" })}
        </Text>
        <Button
          title="›"
          name="Nächster Monat"
          disabled={busy || range.endDay >= today}
          act={() => move(1)}
        />
      </View>
      <Button
        title="Datum öffnen"
        disabled={busy}
        act={() => {
          edit(jump === null ? day.split("-").reverse().join(".") : null);
          report("");
        }}
      />
      {jump !== null && (
        <View style={row}>
          <TextInput
            accessibilityLabel="Datum"
            placeholder="TT.MM.JJJJ"
            value={jump}
            onChangeText={edit}
            maxLength={10}
            style={{ ...ink, flex: 1, minHeight: 44 }}
          />
          <Button
            title="Öffnen"
            disabled={busy}
            act={() => {
              const target = jump.replace(/^(\d{2})\.(\d{2})\.(\d{4})$/, "$3-$2-$1");
              if (gymDateJump(target, today)) choose(target);
              else
                report("Bitte ein gültiges Datum ab Januar 2000 bis zum aktuellen Monat eingeben.");
            }}
          />
        </View>
      )}
      {notice !== "" && (
        <Text accessibilityRole="alert" style={sub}>
          {notice}
        </Text>
      )}
      <View style={{ gap: 4 }}>
        <View style={row}>
          {["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((x) => (
            <Text key={x} style={{ ...sub, flex: 1, textAlign: "center" }}>
              {x}
            </Text>
          ))}
        </View>
        {Array.from({ length: Math.ceil(grid.length / 7) }, (_, i) => (
          <View key={i} style={row}>
            {grid.slice(i * 7, i * 7 + 7).map((d, j) => {
              if (!d) return <View key={j} style={{ flex: 1 }} />;
              const seen = known && owned.days.includes(d);
              return (
                <Pressable
                  key={d}
                  disabled={busy}
                  accessibilityRole="button"
                  accessibilityState={{ selected: d === day }}
                  accessibilityLabel={
                    full(d) +
                    (d === today ? " · Heute" : "") +
                    " · " +
                    (d > today
                      ? "zukünftig"
                      : !known
                        ? "Status unbekannt"
                        : seen
                          ? "besucht"
                          : "nicht besucht")
                  }
                  onPress={() => choose(d)}
                  style={{
                    flex: 1,
                    minHeight: 38,
                    borderRadius: 9,
                    alignItems: "center",
                    justifyContent: "center",
                    borderWidth: 1,
                    borderColor: d === day ? "#badcff" : "transparent",
                    backgroundColor: seen ? "#badcff" : d === day ? "#badcff22" : "#ffffff08",
                    opacity: d > today ? 0.45 : 1,
                  }}
                >
                  <Text
                    style={{
                      ...ink,
                      color: seen ? "#111" : ink.color,
                      textDecorationLine: d === today ? "underline" : "none",
                    }}
                  >
                    {Number(d.slice(8))}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      <View style={box}>
        <Text style={sub}>Ausgewählter Tag</Text>
        <Text style={ink}>{full(day)}</Text>
        <Text style={sub}>
          {day > today
            ? "Zukünftiges Datum – noch nicht eintragbar."
            : !known
              ? "Besuchsstatus nicht bestätigt."
              : visited
                ? "Besuch eingetragen."
                : "Kein Besuch eingetragen."}
        </Text>
        <Button
          primary={!visited}
          disabled={busy || day > today || !known}
          title={
            day > today
              ? "Noch nicht eintragbar"
              : !known
                ? "Status abwarten"
                : visited
                  ? "Besuch entfernen"
                  : "Besuch eintragen"
          }
          act={change}
        />
      </View>
      {owned?.error ? (
        <>
          <Text style={sub}>Gym-Besuche konnten nicht geladen werden.</Text>
          <Button title="Erneut versuchen" act={refresh} />
        </>
      ) : (
        <Text style={sub}>
          {known
            ? "Wähle einen Tag. Erst der Knopf darunter ändert deinen Besuch."
            : "Lade Gym-Kalender …"}
        </Text>
      )}
    </View>
  );
}
