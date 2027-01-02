import React, { useEffect, useRef, useState } from "react";
import { NativeModules, Platform } from "react-native";
import { Text, View } from "./Theme";
import { ToolButton } from "./NativeToolPanels";
import { readDeviceStatus } from "./native-device-check";
const networkLabels = {
  validated: "Android bestätigt Internetzugang",
  unvalidated: "Netz vorhanden, Internet nicht bestätigt",
  offline: "Kein aktiver Internetzugang",
  unknown: "Nicht lesbar",
};
const micLabels = {
  permission: "Android-Mikrofonberechtigung vorhanden",
  denied: "Keine Mikrofonberechtigung",
  absent: "Kein Mikrofon gemeldet",
  unknown: "Nicht lesbar",
};
const volumeLabels = {
  configured: "Medienlautstärke über null",
  muted: "Medienlautstärke stumm oder null",
  unknown: "Nicht lesbar",
};
const outputLabels = {
  bluetooth: "Bluetooth",
  device: "Gerätelautsprecher / Hörer",
  other: "Andere Ausgabe",
  usb: "USB",
  wired: "Kabelgebunden",
};
const label = { fontSize: 16, fontWeight: "700", color: "#fafafa" };
const sub = { fontSize: 13, lineHeight: 19, color: "#bbb" };
const deviceBridge = Platform.OS === "android" ? NativeModules.AloDeviceCheck : null;
export function NativeConnectionCheck({ tone, current, bridge = deviceBridge }) {
  const [state, setState] = useState({ status: "loading", value: null });
  const active = useRef(null),
    lease = useRef(current);
  lease.current = current;
  function refresh(token) {
    if (!token || active.current !== token || !lease.current()) return;
    const seq = ++token.seq,
      guard = () => active.current === token && token.seq === seq && lease.current();
    setState({ status: "loading", value: null });
    void readDeviceStatus(bridge, guard).then((result) => {
      if (guard()) setState(result);
    });
  }
  useEffect(() => {
    const token = { seq: 0 };
    active.current = token;
    refresh(token);
    return () => {
      if (active.current === token) active.current = null;
    };
  }, [bridge]);
  const issued = active.current;
  if (!current()) return null;
  const data = state.value;
  const rows = data
    ? [
        [
          "Internet",
          networkLabels[data.network],
          "Android-Netzstatus; keine Anfrage an Alo oder einen KI-Dienst.",
        ],
        [
          "Mikrofon",
          micLabels[data.microphone],
          "Nur Berechtigungsstatus. Es wird nichts aufgenommen.",
        ],
        [
          "Medienlautstärke",
          volumeLabels[data.volume],
          "Einstellung, kein Nachweis hörbarer Wiedergabe.",
        ],
        [
          "Verfügbare Audioausgaben",
          data.outputs === null
            ? "Nicht lesbar"
            : data.outputs.length
              ? data.outputs.map((x) => outputLabels[x]).join(" · ")
              : "Keine Ausgabe gemeldet",
          "Gemeldete Ausgabegeräte, nicht der aktuell gewählte Audio-Weg.",
        ],
      ]
    : [];
  return (
    <View style={{ gap: 14 }}>
      <Text style={sub}>
        Prüfe die tatsächlichen Android-Geräteeinstellungen. Nexus-Anrufe bleiben ausgeschaltet.
      </Text>
      {rows.map(([title, value, detail]) => (
        <View
          key={title}
          style={{ padding: 14, borderRadius: 18, backgroundColor: "#242424", gap: 6 }}
        >
          <Text style={label}>{title}</Text>
          <Text accessibilityLiveRegion="polite" style={{ ...label, fontWeight: "600" }}>
            {value}
          </Text>
          <Text style={sub}>{detail}</Text>
        </View>
      ))}
      {state.status !== "ready" && (
        <Text accessibilityLiveRegion="polite" style={sub}>
          {state.status === "loading"
            ? "Gerätestatus wird gelesen …"
            : state.status === "unsupported"
              ? "Nicht auf diesem Gerät verfügbar."
              : "Gerätestatus konnte nicht gelesen werden."}
        </Text>
      )}
      <ToolButton
        label="Status neu prüfen"
        main
        tone={tone}
        disabled={state.status === "loading"}
        onPress={() => refresh(issued)}
      />
      <Text style={sub}>
        Kein Mikrofon-Pegeltest, keine Tonwiedergabe und keine Server-Erreichbarkeitsprüfung in
        dieser Version.
      </Text>
    </View>
  );
}
