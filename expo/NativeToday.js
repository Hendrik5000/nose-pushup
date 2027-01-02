import React, { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { Text, View } from "./Theme";
import { ToolButton } from "./NativeToolPanels";
import { db } from "./client";
import { calendarDay, groupToday, readNativeToday } from "./native-today";
const sub = { color: "#bbb", fontSize: 13, lineHeight: 19 };
const label = { color: "#fafafa", fontSize: 15, fontWeight: "600" };
const priority = { high: "Hoch", normal: "Normal", low: "Niedrig", unknown: "Unbekannt" };
const dateLabel = (key) =>
  key
    ? new Date(key + "T12:00:00").toLocaleDateString("de-DE", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "";
export function NativeToday({ tone, uid, current, openTool, client = db }) {
  const [result, setResult] = useState(null),
    [loaded, setLoaded] = useState(null),
    [busy, setBusy] = useState(false),
    [status, setStatus] = useState(""),
    [filter, setFilter] = useState("all"),
    [day, setDay] = useState(calendarDay);
  const scope = useRef(null),
    lease = useRef(current),
    lock = useRef(null);
  lease.current = current;
  if (!scope.current || scope.current.uid !== uid || scope.current.client !== client)
    scope.current = { uid, client, active: false };
  const issued = scope.current;
  const allowed = () => issued === scope.current && issued.active && current() && lease.current();
  useEffect(() => {
    issued.active = true;
    setLoaded(issued);
    setResult(null);
    setBusy(false);
    setStatus("");
    setFilter("all");
    setDay(calendarDay());
    const update = () => {
      if (allowed()) setDay(calendarDay());
    };
    const timer = setInterval(update, 30000);
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") update();
    });
    return () => {
      issued.active = false;
      clearInterval(timer);
      listener?.remove();
    };
  }, [issued]);
  if (!allowed() || loaded !== issued) return null;
  async function load() {
    if (!allowed() || lock.current === issued) return;
    lock.current = issued;
    setBusy(true);
    setStatus("");
    setResult(null);
    setDay(calendarDay());
    try {
      const data = await readNativeToday(client, uid, allowed);
      if (allowed()) setResult(data);
    } catch {
      if (allowed()) setStatus("Kontodaten nicht verfügbar. Bitte prüfe Anmeldung und Verbindung.");
    } finally {
      if (lock.current === issued) lock.current = null;
      if (allowed()) setBusy(false);
    }
  }
  const groups = result ? groupToday(result.rows, day) : [];
  return (
    <View style={{ gap: 14 }}>
      <View style={{ gap: 4 }}>
        <Text accessibilityRole="header" style={{ ...label, fontSize: 23 }}>
          Dein Tag
        </Text>
        <Text style={sub}>{dateLabel(day)}</Text>
      </View>
      <Text style={sub}>
        Zeigt bereits im Alo-Konto synchronisierte Aufgaben. Keine automatische Übertragung lokaler
        Entwürfe. Du entscheidest, wann du die Kontodaten lädst.
      </Text>
      <ToolButton
        main
        tone={tone}
        label={busy ? "Lädt …" : result ? "Kontodaten neu laden" : "Kontodaten laden"}
        disabled={busy}
        onPress={load}
      />
      {!!status && (
        <Text accessibilityLiveRegion="polite" style={sub}>
          {status}
        </Text>
      )}
      {result && (
        <>
          <Text style={sub}>
            {result.rows.length} geladene Aufgaben · {groups[0].rows.length} heute einschließlich
            überfällig
          </Text>
          {result.limited && (
            <Text style={sub}>
              Die 100 zuletzt bearbeiteten Aufgaben. Weitere Einträge sind möglich.
            </Text>
          )}
          {result.invalid && (
            <Text style={sub}>Nicht lesbare Aufgabeneinträge wurden nicht angezeigt.</Text>
          )}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {[{ id: "all", label: "Alle" }, ...groups].map((g) => (
              <ToolButton
                key={g.id}
                tone={tone}
                label={g.label}
                accessibilityLabel={"Aufgaben " + g.label}
                selected={filter === g.id}
                onPress={() => {
                  if (allowed() && !lock.current) setFilter(g.id);
                }}
              />
            ))}
          </View>
          {!result.rows.length && (
            <Text style={sub}>
              Keine synchronisierten Aufgaben gefunden. Nur in der Website lokal gespeicherte
              Aufgaben sind hier noch nicht sichtbar.
            </Text>
          )}
          {groups
            .filter((g) => filter === "all" || filter === g.id)
            .map((g) => (
              <View key={g.id} style={{ gap: 8 }}>
                <Text accessibilityRole="header" style={label}>
                  {g.label} · {g.rows.length}
                </Text>
                {g.rows.map((r) => (
                  <View
                    key={r.id}
                    style={{ padding: 14, borderRadius: 18, backgroundColor: "#232323", gap: 4 }}
                  >
                    <Text
                      style={{ ...label, textDecorationLine: r.done ? "line-through" : "none" }}
                    >
                      {r.title}
                    </Text>
                    <Text style={sub}>
                      {r.unknownDue ? "Termin unbekannt" : r.day ? dateLabel(r.day) : "Ohne Termin"}{" "}
                      · Priorität {priority[r.priority]}
                    </Text>
                    {g.id === "waiting" && (
                      <Text style={sub}>
                        {r.wait === "manual" ? "Wartet manuell" : "Wartet bis " + dateLabel(r.wait)}
                      </Text>
                    )}
                  </View>
                ))}
              </View>
            ))}
        </>
      )}
      <ToolButton
        tone={tone}
        label="Schnell speichern"
        disabled={busy || typeof openTool !== "function"}
        onPress={() => {
          if (allowed() && !lock.current) openTool?.("capture");
        }}
      />
      <ToolButton
        tone={tone}
        label="Sammlungen öffnen"
        disabled={busy || typeof openTool !== "function"}
        onPress={() => {
          if (allowed() && !lock.current) openTool?.("collections");
        }}
      />
      <Text style={sub}>
        Nur lesende Übersicht. Aufgabenbearbeitung, Konflikte, wichtige Nexus-Chats und lokale
        Web-Aufgaben noch nicht verfügbar.
      </Text>
    </View>
  );
}
