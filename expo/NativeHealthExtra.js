import React, { useEffect, useRef, useState } from "react";
import { NativeModules, PermissionsAndroid, Platform } from "react-native";
import { Text, View } from "./Theme";
import { ToolButton } from "./NativeToolPanels";
import { nativeToolColors } from "./app-icon-colors";
import { useTheme } from "./Theme";
import { EXTRA_HEALTH, readExtraHealth } from "./health-extra";
import { localDay } from "./health-data";

const hint = { color: "#bbb", fontSize: 13, lineHeight: 19 };
export function NativeHealthExtra({ uid, account, day }) {
  const { light } = useTheme();
  const tone = nativeToolColors(0, light);
  const [chosen, setChosen] = useState([]),
    [rows, setRows] = useState([]),
    [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false);
  const mounted = useRef(true),
    lock = useRef(false),
    lease = useRef(account),
    currentDay = useRef(day);
  lease.current = account;
  currentDay.current = day;
  const current = () =>
    mounted.current &&
    lease.current?.owner === uid &&
    lease.current.current() &&
    currentDay.current === day &&
    localDay() === day;
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const available =
    Platform.OS === "android" &&
    Platform.Version >= 34 &&
    !!NativeModules.AloHealth?.readExtendedToday;
  if (!available || !current()) return null;
  async function load() {
    if (lock.current || !current() || !chosen.length) return;
    lock.current = true;
    setBusy(true);
    setRows([]);
    setStatus("");
    const expected = account;
    const valid = () => current() && lease.current?.epoch === expected.epoch && expected.current();
    try {
      const result = await readExtraHealth({
        ids: chosen,
        day,
        current: valid,
        permissions: (names) => PermissionsAndroid.requestMultiple(names),
        read: (ids) => NativeModules.AloHealth.readExtendedToday(ids),
      });
      if (!valid()) return;
      setRows(result.rows);
      setStatus(
        result.status === "denied"
          ? "Keine Leserechte erteilt."
          : result.status === "changedDay"
            ? "Der Tag hat sich geändert. Bitte erneut laden."
            : result.status === "failed"
              ? "Health Connect konnte nicht gelesen werden."
              : result.status === "ready" && (!result.rows.length || result.partial)
                ? "Für manche ausgewählten Werte liegen keine freigegebenen Messungen vor."
                : "",
      );
    } finally {
      lock.current = false;
      if (valid()) setBusy(false);
    }
  }
  return (
    <View style={{ gap: 10, padding: 16, borderRadius: 24, backgroundColor: "#161616" }}>
      <Text style={{ color: "#fafafa", fontWeight: "700", fontSize: 18 }}>
        Weitere Gesundheitswerte
      </Text>
      <Text style={hint}>
        Wähle die Daten, die du jetzt lesen möchtest. Diese Vorschau bleibt auf dem Gerät; kein
        Cloud-Speichern, kein KI-Aufruf.
      </Text>
      {EXTRA_HEALTH.map((m) => (
        <ToolButton
          key={m.id}
          label={m.label}
          tone={tone}
          selected={chosen.includes(m.id)}
          disabled={busy}
          onPress={() => {
            if (!current()) return;
            setRows([]);
            setStatus("");
            setChosen((old) =>
              old.includes(m.id) ? old.filter((v) => v !== m.id) : [...old, m.id],
            );
          }}
        />
      ))}
      <ToolButton
        main
        tone={tone}
        label="Ausgewählte Werte laden"
        disabled={busy || !chosen.length}
        onPress={load}
      />
      {rows.map((row) => (
        <View key={row.id} style={{ gap: 2, paddingVertical: 4 }}>
          <Text style={hint}>{row.label}</Text>
          <Text style={{ color: "#fafafa", fontWeight: "700", fontSize: 21 }}>
            {row.value.toLocaleString("de-DE", { maximumFractionDigits: 2 })} {row.unit}
          </Text>
        </View>
      ))}
      {!!status && (
        <Text accessibilityLiveRegion="polite" style={hint}>
          {status}
        </Text>
      )}
      {!!rows.length && (
        <ToolButton
          label="Vorschau ausblenden"
          tone={tone}
          disabled={busy}
          onPress={() => {
            setRows([]);
            setStatus("");
          }}
        />
      )}
    </View>
  );
}
