import React, { useEffect, useRef, useState } from "react";
import { AppState, NativeModules, PermissionsAndroid, Platform } from "react-native";
import { randomUUID } from "expo-crypto";
import { Text, View, Pressable } from "./Theme";
import { createMiraLiveStatusController } from "./native-mira-live-status";

export default function NativeMiraLiveStatus(props) {
  return useNativeMiraLiveStatus(props).control;
}

export function useNativeMiraLiveStatus({
  sessionKey,
  phase,
  paused = false,
  controlsVisible = true,
}) {
  const available =
    !!sessionKey &&
    Platform.OS === "android" &&
    Platform.Version >= 26 &&
    !!NativeModules.AloLiveTimer?.showMiraLiveStatus;
  const mountedController = useRef(null);
  const latest = useRef("ready");
  latest.current = paused ? "paused" : phase;
  const [status, setStatus] = useState("inactive");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setStatus("inactive");
    setBusy(false);
    if (!available) return;
    const controller = createMiraLiveStatusController({
      bridge: NativeModules.AloLiveTimer,
      token: randomUUID(),
      permission: async () =>
        Platform.Version < 33 ||
        (await PermissionsAndroid.request("android.permission.POST_NOTIFICATIONS")) ===
          PermissionsAndroid.RESULTS.GRANTED,
      phase: () => (AppState.currentState === "active" ? latest.current : "paused"),
    });
    mountedController.current = controller;
    const sub = AppState.addEventListener("change", () => {
      void controller.update().then((result) => show(controller, result));
    });
    return () => {
      mountedController.current = null;
      sub.remove();
      void controller.dispose();
    };
  }, [sessionKey, available]);
  function show(controller, result) {
    if (mountedController.current === controller) setStatus(result);
  }
  useEffect(() => {
    const controller = mountedController.current;
    if (controller) void controller.update().then((result) => show(controller, result));
  }, [sessionKey, phase, paused]);
  useEffect(() => {
    const controller = mountedController.current;
    if (!controller || !["posted", "promoted", "standard"].includes(status)) return;
    const timer = setInterval(() => {
      void controller.inspect().then((result) => show(controller, result));
    }, 2000);
    return () => clearInterval(timer);
  }, [sessionKey, status]);
  const enabled = ["posted", "promoted", "standard"].includes(status);
  async function toggle() {
    const controller = mountedController.current;
    if (!controller || busy) return;
    setBusy(true);
    const result = enabled ? await controller.stop() : await controller.start();
    if (mountedController.current === controller) {
      setBusy(false);
      setStatus(result);
    }
  }
  const control =
    available && controlsVisible ? (
      <View style={{ gap: 4 }}>
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={toggle}
          style={{
            minHeight: 44,
            padding: 10,
            borderRadius: 16,
            backgroundColor: "#242424",
            justifyContent: "center",
          }}
        >
          <Text style={{ color: "white", textAlign: "center", fontWeight: "600" }}>
            {busy
              ? "Wird eingerichtet …"
              : enabled
                ? "Live-Status ausblenden"
                : "Mira Live auf Sperrbildschirm anzeigen"}
          </Text>
        </Pressable>
        <Text
          accessibilityLiveRegion="polite"
          style={{ color: "#bbb", fontSize: 12, lineHeight: 17 }}
        >
          {status === "promoted"
            ? "Android hat den Live-Status hervorgehoben. Die Now Bar entscheidet Samsung."
            : enabled
              ? "Android-Benachrichtigung aktiv. Bei einer Pause nur normaler Status; kein Hintergrundmikrofon."
              : status === "dismissed"
                ? "Der Status wurde ausgeblendet und wird nicht automatisch erneut angezeigt."
                : status === "denied"
                  ? "Benachrichtigungsrecht oder Kanal deaktiviert."
                  : status === "inactive"
                    ? "Nur für dieses Gespräch, höchstens zehn Minuten. Kein Gesprächsinhalt im Sperrbildschirm."
                    : "Der Status konnte nicht angezeigt werden. Das Sprachgespräch bleibt davon unberührt."}
        </Text>
      </View>
    ) : null;
  return { control, status };
}
