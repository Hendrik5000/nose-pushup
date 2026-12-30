import { useCallback, useEffect, useRef, useState } from "react";
import { AlarmClock } from "lucide-react";
import { useRouterState } from "@tanstack/react-router";
import { AlarmSky } from "@/components/alarm/AlarmSky";
import {
  ALARM_SETTINGS_EVENT,
  alarmDays,
  getDueAlarm,
  getNextAlarmDate,
  readAlarmSettings,
  saveAlarmSettings,
} from "@/lib/alarm";
import { startAlarmSound, stopAlarmSound } from "@/lib/alarm-sound";
import { showNotification } from "@/lib/notifications";

/** Beside the keyed outlet, child-route navigation cannot silence a ringing alarm. */
export function GlobalAlarmMonitor() {
  const userId = useRouterState({
    select: (state) => {
      const authMatch = state.matches.find((match) => match.routeId === "/_authenticated");
      const context = authMatch?.context as { user?: { id: string } } | undefined;
      return context?.user?.id ?? null;
    },
  });
  return userId ? <AlarmMonitor key={userId} userId={userId} /> : null;
}

export function AlarmMonitor({ userId }: { userId: string }) {
  const [ringing, setRinging] = useState(false);
  const ringingRef = useRef(false);
  const [ringingSince, setRingingSince] = useState("");

  const silence = useCallback(() => {
    stopAlarmSound();
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(0);
    ringingRef.current = false;
    setRinging(false);
  }, []);

  useEffect(() => {
    const checkAlarm = () => {
      const settings = readAlarmSettings(userId);
      if (!settings.enabled) {
        if (ringingRef.current) silence();
        return;
      }
      const dueToken = getDueAlarm(settings, new Date());
      if (!dueToken || ringingRef.current) return;

      ringingRef.current = true;
      setRinging(true);
      setRingingSince(
        new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }),
      );
      saveAlarmSettings(userId, {
        ...settings,
        lastTriggeredFor: dueToken,
        ...(dueToken.startsWith("snooze:") ? { snoozeUntil: undefined } : {}),
      });
      void startAlarmSound().catch(() => undefined);
      if (typeof navigator !== "undefined" && "vibrate" in navigator)
        navigator.vibrate([300, 120, 300, 120, 520]);
      void showNotification(
        "Alo-Wecker",
        "Guten Morgen — dein sanfter Weckton läuft.",
        "alo-alarm",
        "/alarm",
      ).catch(() => undefined);
    };

    checkAlarm();
    const timer = window.setInterval(checkAlarm, 10_000);
    window.addEventListener(ALARM_SETTINGS_EVENT, checkAlarm);
    window.addEventListener("storage", checkAlarm);
    document.addEventListener("visibilitychange", checkAlarm);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(ALARM_SETTINGS_EVENT, checkAlarm);
      window.removeEventListener("storage", checkAlarm);
      document.removeEventListener("visibilitychange", checkAlarm);
      silence();
    };
  }, [silence, userId]);

  const snooze = () => {
    const settings = readAlarmSettings(userId);
    saveAlarmSettings(userId, {
      ...settings,
      snoozeUntil: new Date(Date.now() + 5 * 60_000).toISOString(),
    });
    silence();
  };

  const disable = () => {
    const settings = readAlarmSettings(userId);
    saveAlarmSettings(userId, {
      ...settings,
      enabled: false,
      snoozeUntil: undefined,
    });
    silence();
  };

  if (!ringing) return null;
  const settings = readAlarmSettings(userId);
  const next = getNextAlarmDate(settings.time, new Date(), alarmDays(settings));
  const again =
    next &&
    `${
      next.getTime() - Date.now() > 24 * 60 * 60_000
        ? `Am ${next.toLocaleDateString("de-DE", { weekday: "long" })}`
        : "Morgen"
    } klingelt der Wecker wieder.`;
  return (
    <section
      role="alert"
      aria-live="assertive"
      aria-labelledby="alo-alarm-alert-title"
      className="alo-alarm-ringing fixed inset-x-3 bottom-4 isolate z-[120] mx-auto max-w-lg p-5 shadow-2xl sm:bottom-6 sm:p-6"
    >
      <AlarmSky time={ringingSince} on />
      <div className="flex items-start gap-3">
        <span className="alo-alarm-bell">
          <AlarmClock className="h-7 w-7" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">Alo-Wecker · {ringingSince}</p>
          <h2 id="alo-alarm-alert-title" className="mt-0.5 text-xl font-bold">
            Guten Morgen — Zeit aufzustehen.
          </h2>
          <p className="mt-1 text-sm">„Aufgestanden“ beendet nur diesen Alarm. {again}</p>
        </div>
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        <button type="button" onClick={silence} data-primary="">
          Aufgestanden
        </button>
        <button type="button" onClick={snooze}>
          5 Min. schlummern
        </button>
        <button type="button" onClick={disable}>
          Wecker ausschalten
        </button>
      </div>
    </section>
  );
}
