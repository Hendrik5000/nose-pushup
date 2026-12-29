import "@/alo-alarm-compact.css";
import { createFileRoute } from "@tanstack/react-router";
import { Check, Volume2 } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { AppPageHeader } from "@/components/alo/AppPageHeader";
import { Switch } from "@/components/ui/switch";
import {
  ALARM_SETTINGS_EVENT,
  DEFAULT_ALARM_SETTINGS,
  getNextAlarmDate,
  readAlarmSettings,
  readSavedAlarmSettings,
  saveAlarmSettings,
  untilAlarm,
  type AlarmSettings,
} from "@/lib/alarm";
import { previewAlarmSound, primeAlarmAudio } from "@/lib/alarm-sound";
import { createAlarmPreviewGuard, getAlarmDraftFeedback } from "@/lib/alarm-draft-feedback";

export const Route = createFileRoute("/_authenticated/alarm")({
  head: () => ({
    meta: [
      { title: "Wecker — Alo" },
      {
        name: "description",
        content: "Stelle deinen täglichen Alo-Wecker mit sanft ansteigendem Weckton ein.",
      },
    ],
  }),
  component: AlarmPage,
});

function AlarmPage() {
  const { user } = Route.useRouteContext();
  const userId = user.id;
  const [settings, setSettings] = useState<AlarmSettings>({ ...DEFAULT_ALARM_SETTINGS });
  const [hasSavedAlarm, setHasSavedAlarm] = useState(false);
  const [time, setTime] = useState(DEFAULT_ALARM_SETTINGS.time);
  const [enabled, setEnabled] = useState(false);
  const [message, setMessage] = useState("");
  const [previewing, setPreviewing] = useState(false);
  const previewGuard = useRef(createAlarmPreviewGuard()).current;
  const previewUiTimer = useRef<number | null>(null);

  useEffect(() => {
    if (!userId) return;
    const load = () => {
      const stored = readSavedAlarmSettings(userId);
      const saved = stored ?? { ...DEFAULT_ALARM_SETTINGS };
      setHasSavedAlarm(stored !== null);
      setSettings(saved);
      setTime(saved.time);
      setEnabled(saved.enabled);
    };
    load();
    window.addEventListener(ALARM_SETTINGS_EVENT, load);
    window.addEventListener("storage", load);
    return () => {
      window.removeEventListener(ALARM_SETTINGS_EVENT, load);
      window.removeEventListener("storage", load);
    };
  }, [userId]);

  useEffect(() => {
    setPreviewing(false);
    return () => {
      previewGuard.finish();
      if (previewUiTimer.current !== null) window.clearTimeout(previewUiTimer.current);
      previewUiTimer.current = null;
    };
  }, [userId, previewGuard]);

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage("");
    if (!userId) {
      setMessage("Bitte melde dich erneut an, um deinen Wecker zu speichern.");
      return;
    }
    const next: AlarmSettings = {
      ...readAlarmSettings(userId),
      time,
      enabled,
      snoozeUntil: undefined,
    };
    if (enabled) void primeAlarmAudio();
    try {
      saveAlarmSettings(userId, next);
      setSettings(readAlarmSettings(userId));
      setHasSavedAlarm(true);
      setMessage(
        enabled ? "Wecker gespeichert und eingeschaltet." : "Wecker gespeichert und ausgeschaltet.",
      );
    } catch {
      setMessage(
        "Der Wecker konnte nicht gespeichert werden. Bitte prüfe den Speicherplatz deines Browsers.",
      );
    }
  };

  const togglePreview = async () => {
    if (previewGuard.isActive()) {
      previewGuard.finish();
      if (previewUiTimer.current !== null) window.clearTimeout(previewUiTimer.current);
      previewUiTimer.current = null;
      setPreviewing(false);
      return;
    }
    const ticket = previewGuard.begin();
    if (ticket === null) return;
    try {
      setMessage("");
      setPreviewing(true);
      const stop = await previewAlarmSound(9_000);
      if (!stop) {
        if (!previewGuard.finish(ticket)) return;
        setPreviewing(false);
        setMessage(
          "Dieser Browser unterstützt die Weckton-Wiedergabe nicht oder blockiert sie gerade.",
        );
        return;
      }
      if (!previewGuard.accept(ticket, stop)) return;
      previewUiTimer.current = window.setTimeout(() => {
        if (!previewGuard.finish(ticket)) return;
        previewUiTimer.current = null;
        setPreviewing(false);
      }, 9_000);
    } catch {
      if (!previewGuard.finish(ticket)) return;
      setPreviewing(false);
      setMessage(
        "Der Ton konnte nicht gestartet werden. Prüfe die Lautstärke und erlaube Alo die Audiowiedergabe.",
      );
    }
  };

  const draft = getAlarmDraftFeedback(settings, { time, enabled }, hasSavedAlarm);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!enabled) return;
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(timer);
  }, [enabled, time]);
  const nextAlarm = enabled ? getNextAlarmDate(time, now) : null;
  const nextAlarmLabel = nextAlarm
    ? nextAlarm.toLocaleString("de-DE", {
        weekday: "long",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  const discardChanges = () => {
    setTime(settings.time);
    setEnabled(settings.enabled);
    setMessage("");
  };

  return (
    <main
      className="alo-alarm-page alo-alarm-compact"
      data-alo-menu-surface="true"
      aria-labelledby="alarm-title"
    >
      <AppPageHeader
        titleId="alarm-title"
        title="Wecker"
        subtitle="Täglich · nur auf diesem Gerät"
      />

      <section
        id="alarm-settings"
        className="alo-alarm-control"
        aria-labelledby="alarm-settings-title"
      >
        <h2 id="alarm-settings-title">Dein täglicher Wecker</h2>
        <form onSubmit={save} className="alo-alarm-form">
          <label className="alo-alarm-time">
            <span className="text-sm font-semibold">Uhrzeit</span>
            <input
              type="time"
              required
              value={time}
              onChange={(event) => {
                setTime(event.target.value);
                setMessage("");
              }}
              className="w-full px-4 font-semibold tabular-nums text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
            />
            {nextAlarm && (
              <span className="alo-alarm-until">
                {draft.pending ? "Nach dem Speichern klingelt er" : "Klingelt"}{" "}
                {untilAlarm(nextAlarm, now)}
              </span>
            )}
          </label>

          <div className="alo-alarm-toggle">
            <span className="min-w-0 flex-1">
              <label htmlFor="alarm-enabled" className="block text-sm font-semibold">
                Wecker einschalten
              </label>
              <span id="alarm-enabled-hint" className="mt-0.5 block text-xs text-muted-foreground">
                {enabled
                  ? nextAlarmLabel
                    ? `${draft.pending ? "Geplant nach dem Speichern" : "Nächste reguläre Weckzeit"}: ${nextAlarmLabel}`
                    : "Bitte eine gültige Weckzeit auswählen."
                  : draft.pending
                    ? "Nach dem Speichern bleibt der Wecker aus."
                    : "Der Wecker ist aus."}
              </span>
            </span>
            <Switch
              id="alarm-enabled"
              aria-describedby="alarm-enabled-hint"
              checked={enabled}
              onCheckedChange={(next) => {
                setEnabled(next);
                setMessage("");
              }}
            />
          </div>

          <div className="alo-alarm-actions">
            <button type="submit" className="alo-alarm-save">
              <Check className="h-4 w-4" aria-hidden="true" /> Wecker speichern
            </button>
            <button
              type="button"
              aria-pressed={previewing}
              data-studio-detail="sound"
              onClick={() => void togglePreview()}
              className="alo-alarm-sound"
            >
              <Volume2 className="h-4 w-4" aria-hidden="true" />{" "}
              {previewing ? "Tonprobe stoppen" : "Ton testen (9 Sek.)"}
            </button>
          </div>
          <div id="alarm-saved" aria-label="Gespeicherter Wecker" className="alo-alarm-saved">
            <p className="font-semibold">
              {hasSavedAlarm
                ? `Gespeichert: täglich ${settings.time} Uhr · ${settings.enabled ? "Ein" : "Aus"}`
                : "Noch kein Wecker gespeichert."}
            </p>
            {draft.changed && (
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                Deine Änderungen sind noch nicht gespeichert.
              </p>
            )}
            {draft.changed && (
              <button type="button" className="alo-alarm-discard" onClick={discardChanges}>
                Änderungen verwerfen
              </button>
            )}
          </div>
          <p aria-live="polite" className="text-sm text-muted-foreground">
            {message}
          </p>
        </form>
      </section>

      <p className="alo-alarm-caution">
        Alo muss geöffnet bleiben. Der Browser kann den Wecker sonst anhalten.
      </p>
      <details id="alarm-note" className="alo-alarm-info">
        <summary>Ton und Einschränkungen</summary>
        <svg
          className="alo-alarm-art"
          width="100%"
          height="64"
          viewBox="0 0 220 64"
          preserveAspectRatio="xMidYMax slice"
          aria-hidden="true"
        >
          <circle cx="158" cy="27" r="15" fill="currentColor" opacity=".8" />
          <path d="M0 56Q48 25 90 44T169 50T220 34V64H0Z" fill="currentColor" opacity=".24" />
          <path d="M0 49Q38 56 70 40T119 50T220 49V64H0Z" fill="currentColor" opacity=".32" />
        </svg>

        <p>
          Der Weckton beginnt ruhig und wird innerhalb von 45 Sekunden langsam lauter. Teste ihn vor
          dem ersten Einsatz am entsperrten Gerät.
        </p>
        <p>
          Ist Alo geschlossen, im Hintergrund angehalten oder das Gerät im Ruhemodus, klingelt der
          Browser nicht zuverlässig. Lautstärke und Vibration hängen von deinem Gerät ab.
        </p>
      </details>
    </main>
  );
}
