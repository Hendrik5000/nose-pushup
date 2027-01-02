import React, { useEffect, useRef, useState } from "react";
import { AppState, NativeModules, PermissionsAndroid, Platform } from "react-native";
import { randomUUID } from "expo-crypto";
import { Text, View, Pressable } from "./Theme";
import {
  createMiraLiveStatusController,
  getMiraLiveDiagnostic,
  isLiveStatusEnabled,
} from "./native-mira-live-status";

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
  const [readiness, setReadiness] = useState(null);
  const [settingsFailed, setSettingsFailed] = useState(false);
  const [details, setDetails] = useState(false);
  useEffect(() => {
    setStatus("inactive");
    setBusy(false);
    setReadiness(null);
    setSettingsFailed(false);
    setDetails(false);
    if (!available) return;
    const controller = createMiraLiveStatusController({
      bridge: NativeModules.AloLiveTimer,
      token: randomUUID(),
      permission: async () => {
        if (Platform.Version < 33) return true;
        const permission = "android.permission.POST_NOTIFICATIONS";
        const granted =
          (await PermissionsAndroid.check(permission)) ||
          (await PermissionsAndroid.request(permission)) === PermissionsAndroid.RESULTS.GRANTED;
        if (!granted) return false;
        // The permission dialog can pause the Activity. Wait briefly for the
        // actual foreground before the controller starts the native notification.
        // Disposal/session changes still invalidate the controller generation.
        for (let attempt = 0; attempt < 20; attempt++) {
          if (AppState.currentState === "active") return true;
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
        return false;
      },
      phase: () => (AppState.currentState === "active" ? latest.current : "paused"),
    });
    mountedController.current = controller;
    void refreshReadiness(controller);
    const sub = AppState.addEventListener("change", (state) => {
      void controller.update().then((result) => show(controller, result));
      if (state === "active") void refreshReadiness(controller);
    });
    return () => {
      mountedController.current = null;
      sub.remove();
      void controller.dispose();
    };
  }, [sessionKey, available]);
  async function refreshReadiness(controller) {
    let result = "failed";
    try {
      result = await NativeModules.AloLiveTimer.getMiraLiveReadiness();
    } catch {}
    if (mountedController.current === controller) setReadiness(result);
  }
  function show(controller, result) {
    if (mountedController.current === controller) setStatus(result);
  }
  useEffect(() => {
    const controller = mountedController.current;
    if (controller) void controller.update().then((result) => show(controller, result));
  }, [sessionKey, phase, paused]);
  useEffect(() => {
    const controller = mountedController.current;
    if (!controller || !isLiveStatusEnabled(status)) return;
    const timer = setInterval(() => {
      void controller.inspect().then((result) => show(controller, result));
    }, 2000);
    return () => clearInterval(timer);
  }, [sessionKey, status]);
  const enabled = isLiveStatusEnabled(status);
  const diagnostic = getMiraLiveDiagnostic(status, readiness);
  async function toggle() {
    const controller = mountedController.current;
    if (!controller || busy) return;
    setBusy(true);
    const result = enabled ? await controller.stop() : await controller.start();
    if (mountedController.current === controller) {
      setBusy(false);
      setStatus(result);
      void refreshReadiness(controller);
    }
  }
  async function openSettings() {
    const controller = mountedController.current;
    if (!controller || busy || AppState.currentState !== "active") return;
    let opened = false;
    try {
      opened = await NativeModules.AloLiveTimer.openMiraLiveSettings(diagnostic.settings);
    } catch {}
    // OEM settings activities may be absent. Offer the app notification page only
    // because this same explicit tap already requested settings.
    if (!opened && diagnostic.settings !== "app") {
      try {
        opened = await NativeModules.AloLiveTimer.openMiraLiveSettings("app");
      } catch {}
    }
    if (mountedController.current === controller) setSettingsFailed(!opened);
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
          {diagnostic.message}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => setDetails((value) => !value)}
          accessibilityState={{ expanded: details }}
          style={{ minHeight: 44, justifyContent: "center" }}
        >
          <Text style={{ color: "#a5c9f8", textAlign: "center", fontSize: 12 }}>
            {details ? "Now-Bar-Details ausblenden" : "Now Bar prüfen und einstellen"}
          </Text>
        </Pressable>
        {details && (
          <>
            <Text style={{ color: "#bbb", fontSize: 12, lineHeight: 17 }}>
              {diagnostic.readinessMessage}
            </Text>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={openSettings}
              style={{ minHeight: 44, justifyContent: "center" }}
            >
              <Text style={{ color: "#a5c9f8", textAlign: "center", fontSize: 12 }}>
                {diagnostic.settings === "promotion"
                  ? "Android-Live-Updates einstellen"
                  : diagnostic.settings === "channel"
                    ? "Mira-Live-Kanal einstellen"
                    : "Alo-Benachrichtigungen einstellen"}
              </Text>
            </Pressable>
            <Text style={{ color: "#bbb", fontSize: 12, lineHeight: 17 }}>
              {settingsFailed
                ? "Systemseite nicht verfügbar. Öffne die Benachrichtigungseinstellungen manuell. "
                : ""}
              Samsung: Für die Anzeige müssen App- und Sperrbildschirm-Benachrichtigungen
              einschließlich Inhalt erlaubt sein. Einstellungen → Sperrbildschirm und AOD →
              Now Bar → Live-Benachrichtigungen. Fehlt Alo dort, hat Samsung es nicht angeboten;
              Alo kann sich nicht selbst in diese Liste eintragen.
            </Text>
          </>
        )}
      </View>
    ) : null;
  return { control, status };
}
