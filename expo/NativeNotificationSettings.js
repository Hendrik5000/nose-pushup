import React, { useEffect, useRef, useState } from "react";
import { AppState, NativeModules, PermissionsAndroid, Platform } from "react-native";
import { Text, View } from "./Theme";
import { Action } from "./MarketBlocks";
import { NativeDeviceReminder } from "./NativeDeviceReminder";
import { normalizeNotificationReadiness, notificationActions } from "./notification-readiness";
import {
  normalizeLiveUpdateStatus,
  liveUpdateSettingsAllowed,
  liveUpdateMessages,
} from "./live-update-status";

const messages = {
  loading: "Android-Status wird geprüft …",
  permission: "Benachrichtigungsberechtigung fehlt.",
  disabled: "Benachrichtigungen wurden in Android ausgeschaltet.",
  "channel-new": "Erlaubt. Der Kanal für Satzpausen entsteht beim ersten Live-Timer.",
  "channel-disabled": "Erlaubt, aber der Live-Timer-Kanal ist ausgeschaltet.",
  enabled: "Erlaubt. Der Live-Timer-Kanal ist eingeschaltet.",
  unsupported: "Auf diesem Gerät ist die native Prüfung nicht verfügbar.",
  failed: "Android-Status konnte nicht geprüft werden.",
};

export function NativeNotificationSettings() {
  const bridge = Platform?.OS === "android" ? NativeModules?.AloLiveTimer : null;
  const [status, setStatus] = useState("loading");
  const [promotion, setPromotion] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const lease = useRef({ active: false, seq: 0, epoch: 0, busy: false });

  async function refresh() {
    const current = lease.current;
    const seq = ++current.seq;
    let result = "unsupported",
      promotionStatus = "unsupported";
    try {
      if (bridge?.getNotificationReadiness) {
        result = normalizeNotificationReadiness(await bridge.getNotificationReadiness());
      }
    } catch {
      result = "failed";
    }
    try {
      if (bridge?.getLiveUpdateStatus)
        promotionStatus = normalizeLiveUpdateStatus(await bridge.getLiveUpdateStatus());
    } catch {
      promotionStatus = "failed";
    }
    if (!current.active || current.seq !== seq) return null;
    setStatus(result);
    setPromotion(promotionStatus);
    return { notification: result, promotion: promotionStatus };
  }

  useEffect(() => {
    const current = lease.current;
    current.active = true;
    current.epoch++;
    current.busy = false;
    setBusy(false);
    void refresh();
    const subscription = AppState?.addEventListener?.("change", (state) => {
      if (state === "active") void refresh();
    });
    return () => {
      current.active = false;
      current.epoch++;
      current.seq++;
      subscription?.remove();
    };
  }, [bridge]);

  async function act(kind) {
    const current = lease.current;
    if (!current.active || current.busy) return;
    const epoch = current.epoch;
    const valid = () => current.active && current.epoch === epoch;
    current.busy = true;
    setBusy(true);
    setError(false);
    try {
      // Re-read the OS immediately before any explicit action: never use stale permissions.
      const fresh = await refresh();
      if (!valid() || !fresh) return;
      if (kind === "promotion") {
        if (!liveUpdateSettingsAllowed(fresh.promotion)) return;
        if (!(await bridge.openLiveUpdateSettings?.()) && valid()) setError(true);
      } else if (!notificationActions(fresh.notification)[kind]) return;
      else if (kind === "request") {
        await PermissionsAndroid.request("android.permission.POST_NOTIFICATIONS");
      } else if (!(await bridge.openNotificationSettings(kind === "channel"))) {
        if (valid()) setError(true);
      }
    } catch {
      if (valid()) setError(true);
    } finally {
      if (valid()) {
        current.busy = false;
        setBusy(false);
        void refresh();
      }
    }
  }

  const actions = notificationActions(status);
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: "white", fontWeight: "600", fontSize: 16 }}>
        Android-Benachrichtigungen
      </Text>
      <Text
        accessibilityLiveRegion="polite"
        style={{ color: "#babec4", lineHeight: 19, fontSize: 13 }}
      >
        {messages[status] ?? messages.failed}
      </Text>
      {actions.request && (
        <Action disabled={busy} press={() => act("request")}>
          Berechtigung anfragen
        </Action>
      )}
      {actions.app && (
        <Action disabled={busy} press={() => act("app")}>
          Android-Einstellungen öffnen
        </Action>
      )}
      {actions.channel && (
        <Action disabled={busy} press={() => act("channel")}>
          Live-Timer-Kanal öffnen
        </Action>
      )}
      <Text style={{ color: "white", fontWeight: "600", fontSize: 16 }}>Android Live Updates</Text>
      <Text
        accessibilityLiveRegion="polite"
        style={{ color: "#babec4", lineHeight: 19, fontSize: 13 }}
      >
        {promotion === null ? "Live-Update-Status wird geprüft …" : liveUpdateMessages[promotion]}
      </Text>
      {liveUpdateSettingsAllowed(promotion) && (
        <Action disabled={busy} press={() => act("promotion")}>
          Live-Updates-Einstellungen öffnen
        </Action>
      )}
      <Action disabled={busy} press={refresh}>
        Status aktualisieren
      </Action>
      {error && (
        <Text accessibilityLiveRegion="polite">
          Android-Einstellungen konnten nicht geöffnet werden.
        </Text>
      )}
      <Text style={{ color: "#babec4", lineHeight: 19, fontSize: 13 }}>
        Alo erscheint nicht dauerhaft in der Now Bar. Starte im Training eine Satzpause und tippe
        auf „Timer auf Sperrbildschirm anzeigen“. Sperre dein Handy, während der Timer läuft.
        Samsung: Einstellungen → Sperrbildschirm und AOD → Now Bar → Live-Benachrichtigungen.
        Aktiviere dort Alo, falls es angeboten wird. Die Platzierung entscheidet dein Gerät.
        Nachrichten von Freunden und kontogebundene Erinnerungen sind noch nicht als Android-Push
        angebunden.
      </Text>
      <NativeDeviceReminder bridge={bridge} />
    </View>
  );
}
