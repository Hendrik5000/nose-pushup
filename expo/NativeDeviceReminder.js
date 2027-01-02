import React, { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { Text, View } from "./Theme";
import { Action } from "./MarketBlocks";
import {
  REMINDER_MINUTES,
  normalizeDeviceReminder,
  deviceReminderActions,
  reminderChannelSettingsAllowed,
  reminderTimeText,
} from "./device-reminder-state";

const loading = { status: "loading", remainingMs: 0, deliveryBlocked: false, channel: "unknown" };
const unavailable = { ...loading, status: "unsupported" };
const statusText = {
  loading: "Geräte-Erinnerung wird geprüft …",
  unsupported: "Auf diesem Gerät nicht verfügbar.",
  permission: "Benachrichtigungsberechtigung fehlt.",
  disabled: "Benachrichtigungen sind ausgeschaltet.",
  "channel-disabled": "Der Kanal Geräte-Erinnerungen ist deaktiviert.",
  idle: "Keine Geräte-Erinnerung geplant.",
  failed: "Status konnte nicht geprüft werden.",
};
const feedback = {
  scheduled: "Erinnerung an Android übergeben.",
  pending: "Es ist bereits eine Erinnerung geplant.",
  "channel-disabled": "Der Erinnerungskanal ist deaktiviert.",
  permission: "Benachrichtigungsberechtigung fehlt.",
  disabled: "Benachrichtigungen sind ausgeschaltet.",
  cancelled: "Erinnerung abgebrochen.",
  settings: "Android-Einstellungen geöffnet. Nur du kannst den Kanal ändern.",
  failed: "Aktion konnte nicht bestätigt werden.",
};
const channelText = {
  new: "Der Kanal entsteht erst, wenn du eine Erinnerung planst.",
  enabled: "Geräte-Erinnerungskanal eingeschaltet.",
  disabled: "Geräte-Erinnerungskanal ausgeschaltet.",
};

export function NativeDeviceReminder({ bridge }) {
  const [view, setView] = useState(loading);
  const [minutes, choose] = useState(15);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const lease = useRef({ active: false, seq: 0, epoch: 0, busy: false });

  async function refresh() {
    const current = lease.current;
    const seq = ++current.seq;
    let result = unavailable;
    try {
      if (bridge?.getDeviceReminderStatus) {
        result = normalizeDeviceReminder(await bridge.getDeviceReminderStatus());
      }
    } catch {
      result = { ...unavailable, status: "failed" };
    }
    if (!current.active || seq !== current.seq) return null;
    setView(result);
    return result;
  }

  useEffect(() => {
    const current = lease.current;
    current.active = true;
    current.epoch++;
    current.busy = false;
    setBusy(false);
    setNotice("");
    void refresh();
    const subscription = bridge?.getDeviceReminderStatus
      ? AppState?.addEventListener?.("change", (state) => {
          if (state === "active") void refresh();
        })
      : null;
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
    setNotice("");
    try {
      const fresh = await refresh();
      if (!valid()) return;
      let result;
      if (kind === "channel") {
        if (!reminderChannelSettingsAllowed(fresh) || !bridge?.openDeviceReminderChannelSettings)
          return;
        result =
          (await bridge.openDeviceReminderChannelSettings()) === true ? "settings" : "failed";
      } else if (!deviceReminderActions(fresh?.status)[kind]) {
        return;
      } else if (kind === "schedule") {
        result = await bridge.scheduleDeviceReminder(minutes);
      } else {
        result = (await bridge.cancelDeviceReminder()) === true ? "cancelled" : "failed";
      }
      if (valid()) setNotice(Object.hasOwn(feedback, result) ? feedback[result] : feedback.failed);
    } catch {
      if (valid()) setNotice(feedback.failed);
    } finally {
      if (valid()) {
        current.busy = false;
        setBusy(false);
        void refresh();
      }
    }
  }

  if (!bridge?.getDeviceReminderStatus || view.status === "unsupported") return null;
  const actions = deviceReminderActions(view.status);
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: "white", fontWeight: "600", fontSize: 16 }}>Geräte-Erinnerung</Text>
      <Text
        accessibilityLiveRegion="polite"
        style={{ color: "#babec4", fontSize: 13, lineHeight: 19 }}
      >
        {view.status === "pending" ? reminderTimeText(view.remainingMs) : statusText[view.status]}
      </Text>
      {view.deliveryBlocked && (
        <Text style={{ color: "#babec4" }}>Android blockiert derzeit die Zustellung.</Text>
      )}
      {actions.schedule && (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {REMINDER_MINUTES.map((value) => (
              <View key={value} style={{ flex: 1, minWidth: 80 }}>
                <Action on={minutes === value} disabled={busy} press={() => choose(value)}>
                  {value} Min.
                </Action>
              </View>
            ))}
          </View>
          <Action disabled={busy} press={() => act("schedule")}>
            Erinnerung planen
          </Action>
        </>
      )}
      {actions.cancel && (
        <Action disabled={busy} press={() => act("cancel")}>
          Erinnerung abbrechen
        </Action>
      )}
      {!!channelText[view.channel] && (
        <Text style={{ color: "#babec4", fontSize: 13, lineHeight: 19 }}>
          {channelText[view.channel]}
        </Text>
      )}
      {reminderChannelSettingsAllowed(view) && !!bridge.openDeviceReminderChannelSettings && (
        <Action disabled={busy} press={() => act("channel")}>
          Geräte-Erinnerungskanal öffnen
        </Action>
      )}
      <Action disabled={busy} press={refresh}>
        Erinnerungsstatus aktualisieren
      </Action>
      {!!notice && <Text accessibilityLiveRegion="polite">{notice}</Text>}
      <Text style={{ color: "#babec4", fontSize: 13, lineHeight: 19 }}>
        Einmalig, nur auf diesem Gerät und unabhängig vom Konto; ohne persönliche Inhalte. Android
        kann die Zustellung verzögern. Nach Neustart oder erzwungenem Stopp kann sie entfallen.
      </Text>
    </View>
  );
}
