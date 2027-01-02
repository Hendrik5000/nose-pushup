import React, { useEffect, useRef, useState } from "react";
import { View, Text, Pressable, useTheme } from "./Theme";
import { nativeMiraActivityLabels } from "./native-mira-activity";

export function NativeMiraActivity({ store, account, current }) {
  const { light } = useTheme();
  const [snapshot, setSnapshot] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const live = useRef(0);
  const owner = account?.owner;
  const epoch = account?.epoch;
  const valid = () => !!store && !!owner && account.current() && current();
  async function load(clear = false) {
    if (!valid()) return;
    const seq = ++live.current;
    const active = () => live.current === seq && valid();
    setBusy(true);
    setError("");
    setConfirm(false);
    try {
      if (clear) await store.clear(owner, active);
      const entries = await store.read(owner, active);
      if (active()) setSnapshot({ owner, epoch, entries });
    } catch {
      if (active()) {
        setSnapshot(null);
        setError("Aktivitäten konnten nicht bestätigt werden.");
      }
    } finally {
      if (active()) setBusy(false);
    }
  }
  useEffect(() => {
    setSnapshot(null);
    setError("");
    setBusy(false);
    setConfirm(false);
    void load();
    return () => {
      live.current++;
    };
  }, [store, owner, epoch]);
  const entries =
    valid() && snapshot?.owner === owner && snapshot.epoch === epoch ? snapshot.entries : [];
  const muted = { color: light ? "#555" : "#b9b9b9", fontSize: 13, lineHeight: 19 };
  const button = (label, action) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: busy }}
      disabled={busy}
      onPress={action}
      style={{ minHeight: 44, justifyContent: "center" }}
    >
      <Text style={{ color: light ? "#176d80" : "#67e8f9", fontWeight: "600", fontSize: 14 }}>
        {label}
      </Text>
    </Pressable>
  );
  return (
    <View style={{ gap: 5, marginTop: 4 }} accessibilityLabel="Was Mira gemacht hat">
      <Text style={{ ...muted, fontWeight: "600" }}>Was Mira gemacht hat (7 Tage)</Text>
      <Text style={muted}>
        Bis zu 25 bestätigte lokale Änderungen auf diesem Gerät. Nur Aktion, Zeitpunkt und Anzahl;
        keine Inhalte. Keine Cloud-Synchronisierung oder Rückgängig-Funktion.
      </Text>
      {!store ? (
        <Text style={muted}>Für ein Gastkonto nicht verfügbar.</Text>
      ) : busy ? (
        <Text accessibilityLiveRegion="polite" style={muted}>
          Aktivitäten werden geprüft.
        </Text>
      ) : error ? (
        <Text accessibilityLiveRegion="polite" style={muted}>
          {error}
        </Text>
      ) : snapshot && entries.length === 0 ? (
        <Text style={muted}>Keine lokal verfügbaren Mira-Aktivitäten für dieses Konto.</Text>
      ) : (
        entries.map(([kind, time, count], i) => (
          <View
            key={time + ":" + i}
            style={{
              borderBottomWidth: 1,
              borderColor: light ? "#e5e5e5" : "#252525",
              paddingVertical: 8,
              gap: 2,
            }}
          >
            <Text style={{ fontSize: 14, fontWeight: "600", color: light ? "#171717" : "#fafafa" }}>
              {nativeMiraActivityLabels[kind]} · {count}
            </Text>
            <Text style={muted}>{new Date(time).toLocaleString("de-DE")}</Text>
          </View>
        ))
      )}
      {!!store && (
        <>
          {button("Aktivitäten aktualisieren", () => void load())}
          {entries.length > 0 &&
            !confirm &&
            button("Lokales Protokoll löschen", () => setConfirm(true))}
          {confirm && (
            <>
              <Text style={muted}>
                Nur das lokale Protokoll löschen? Die eigentlichen Einträge bleiben erhalten.
              </Text>
              {button("Protokoll wirklich löschen", () => void load(true))}
              {button("Abbrechen", () => setConfirm(false))}
            </>
          )}
        </>
      )}
    </View>
  );
}
