import React, { useEffect, useRef, useState } from "react";
import { NativeModules, PermissionsAndroid, Platform } from "react-native";
import { randomUUID } from "expo-crypto";
import { Text, View, Pressable } from "./Theme";
import { createLiveTimerController } from "./live-timer-controller";

const messages = {
  posted:
    "Live-Timer als Android-Benachrichtigung angefordert. Ob er in der Now Bar erscheint, entscheidet dein Gerät.",
  denied: "Benachrichtigungsrecht fehlt oder der Kanal ist deaktiviert.",
  unsupported: "Live-Timer ist auf diesem Gerät nicht verfügbar.",
  expired: "Die Pause ist abgelaufen.",
  failed: "Live-Timer konnte nicht gestartet werden.",
  busy: "Ein anderer Live-Timer läuft noch.",
  invalid: "Der Timer ist ungültig.",
};

export function NativeLiveRestTimer({ deadline }) {
  const available =
    Platform.OS === "android" && Platform.Version >= 26 && !!NativeModules.AloLiveTimer;
  const alive = useRef(true);
  const latest = useRef(deadline);
  latest.current = deadline;
  const [status, set] = useState("");
  const [busy, wait] = useState(false);
  const [controller] = useState(() =>
    createLiveTimerController({
      bridge: available ? NativeModules.AloLiveTimer : null,
      now: Date.now,
      current: () => alive.current,
      newToken: randomUUID,
      permission: async () => {
        if (Platform.Version < 33) return true;
        return (
          (await PermissionsAndroid.request("android.permission.POST_NOTIFICATIONS")) ===
          PermissionsAndroid.RESULTS.GRANTED
        );
      },
    }),
  );
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      void controller.dispose();
    };
  }, [controller]);
  useEffect(() => {
    void controller.update(deadline).then((result) => {
      if (alive.current && !["inactive", "stale"].includes(result)) set(result);
    });
  }, [controller, deadline]);
  if (!available) return null;
  async function handle() {
    if (busy) return;
    if (status === "posted") {
      await controller.stop();
      if (alive.current) set("");
      return;
    }
    wait(true);
    let result = await controller.start(latest.current);
    if (result === "posted" && alive.current) result = await controller.update(latest.current);
    if (alive.current) {
      wait(false);
      if (!["stale", "inactive"].includes(result)) set(result);
    }
  }
  return (
    <View style={{ gap: 4 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          status === "posted" ? "Live-Timer ausblenden" : "Timer auf Sperrbildschirm anzeigen"
        }
        disabled={busy}
        onPress={handle}
        style={{
          padding: 12,
          borderRadius: 18,
          backgroundColor: "#242424",
          minHeight: 48,
          justifyContent: "center",
        }}
      >
        <Text style={{ color: "white", fontWeight: "600", textAlign: "center" }}>
          {busy
            ? "Wird eingerichtet …"
            : status === "posted"
              ? "Live-Timer ausblenden"
              : "Timer auf Sperrbildschirm anzeigen"}
        </Text>
      </Pressable>
      {!!messages[status] && (
        <Text
          accessibilityLiveRegion="polite"
          style={{ color: "#bbb", fontSize: 12, lineHeight: 17 }}
        >
          {messages[status]}
        </Text>
      )}
    </View>
  );
}
