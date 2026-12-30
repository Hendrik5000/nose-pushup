import "@/alo-alarm-compact.css";
import { createFileRoute } from "@tanstack/react-router";
import { Check, Moon, Volume2 } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { AlarmSky } from "@/components/alarm/AlarmSky";
import { TimeWheel } from "@/components/alarm/TimeWheel";
import { AppPageHeader } from "@/components/alo/AppPageHeader";
import { Switch } from "@/components/ui/switch";
import {
  ALARM_DAY_SETS,
  ALARM_SETTINGS_EVENT,
  ALARM_WEEK,
  alarmDays,
  bedtimeFor,
  DEFAULT_ALARM_SETTINGS,
  describeAlarmDays,
  getNextAlarmDate,
  readAlarmSettings,
  readSavedAlarmSettings,
  sameAlarmDays,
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
        content: "Stelle deinen Alo-Wecker mit Wochentagen und sanft ansteigendem Weckton ein.",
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
  const [days, setDays] = useState(() => alarmDays({}));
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
      setDays(alarmDays(saved));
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
    if (!days.length) {
      setMessage("Wähle zuerst mindestens einen Tag.");
      return;
    }
    const next: AlarmSettings = {
      ...readAlarmSettings(userId),
      time,
      enabled,
      days: days.length < 7 ? days : undefined,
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

  const draft = getAlarmDraftFeedback(settings, { time, enabled, days }, hasSavedAlarm);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!enabled) return;
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(timer);
  }, [enabled, time]);
  const nextAlarm = enabled ? getNextAlarmDate(time, now, days) : null;
  const nextAlarmLabel = nextAlarm
    ? nextAlarm.toLocaleString("de-DE", {
        weekday: "long",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  const [hour, minute] = time.split(":").map(Number);
  const pick = (next: number, at: 0 | 1) => {
    // From the state before: both wheels may still be turning.
    setTime((before) => {
      const parts = before.split(":");
      parts[at] = String(next).padStart(2, "0");
      return parts.join(":");
    });
    setMessage("");
  };
  const pickHour = (next: number) => pick(next, 0);
  const pickMinute = (next: number) => pick(next, 1);

  const chooseDays = (next: readonly number[]) => {
    setDays(ALARM_WEEK.map(({ day }) => day).filter((day) => next.includes(day)));
    setMessage("");
  };

  const discardChanges = () => {
    setTime(settings.time);
    setDays(alarmDays(settings));
    setEnabled(settings.enabled);
    setMessage("");
  };

  return (
    <main
      className="alo-alarm-page alo-alarm-compact"
      data-alo-menu-surface="true"
      aria-labelledby="alarm-title"
    >
      <AppPageHeader titleId="alarm-title" title="Wecker" subtitle="Nur auf diesem Gerät" />
      <section
        id="alarm-settings"
        className="alo-alarm-control"
        aria-labelledby="alarm-settings-title"
      >
        <h2 id="alarm-settings-title" className="sr-only">
          Dein Wecker
        </h2>
        <form onSubmit={save} className="alo-alarm-form">
          <div className="alo-alarm-clock">
            <AlarmSky time={time} on={enabled} />
            <div className="alo-alarm-wheels" role="group" aria-label="Uhrzeit">
              <TimeWheel label="Stunde" unit="Uhr" count={24} value={hour} onChange={pickHour} />
              <span aria-hidden="true">:</span>
              <TimeWheel
                label="Minute"
                unit={minute === 1 ? "Minute" : "Minuten"}
                count={60}
                value={minute}
                onChange={pickMinute}
              />
            </div>
            <p className="alo-alarm-until">
              {nextAlarm
                ? `${draft.pending ? "Nach dem Speichern klingelt er" : "Klingelt"} ${untilAlarm(nextAlarm, now)}`
                : enabled
                  ? "Noch kein Tag gewählt"
                  : "Wecker ist aus"}
            </p>
          </div>

          <fieldset className="alo-alarm-days">
            <legend>An diesen Tagen</legend>
            <div>
              {ALARM_WEEK.map(({ day, short, name }) => (
                <button
                  key={day}
                  type="button"
                  aria-label={name}
                  aria-pressed={days.includes(day)}
                  onClick={() =>
                    chooseDays(
                      days.includes(day) ? days.filter((other) => other !== day) : [...days, day],
                    )
                  }
                >
                  {short}
                </button>
              ))}
            </div>
            <div>
              {ALARM_DAY_SETS.map((set) => (
                <button
                  key={set.name}
                  type="button"
                  aria-pressed={sameAlarmDays(set.days, days)}
                  onClick={() => chooseDays(set.days)}
                >
                  {set.name}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="alo-alarm-toggle">
            <span className="min-w-0 flex-1">
              <label htmlFor="alarm-enabled" className="block text-sm font-semibold">
                Wecker einschalten
              </label>
              <span id="alarm-enabled-hint" className="mt-0.5 block text-xs text-muted-foreground">
                {enabled
                  ? nextAlarmLabel
                    ? `${draft.pending ? "Geplant nach dem Speichern" : "Nächste reguläre Weckzeit"}: ${nextAlarmLabel}`
                    : "Wähle oben mindestens einen Tag."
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

          {draft.pending && (
            <div className="alo-alarm-actions">
              <button type="submit" className="alo-alarm-save">
                <Check aria-hidden="true" /> Wecker speichern
              </button>
              {draft.changed && (
                <button type="button" className="alo-alarm-discard" onClick={discardChanges}>
                  Änderungen verwerfen
                </button>
              )}
            </div>
          )}
          <div id="alarm-saved" aria-label="Gespeicherter Wecker" className="alo-alarm-saved">
            <p>
              {hasSavedAlarm
                ? `Gespeichert: ${describeAlarmDays(alarmDays(settings))} ${settings.time} Uhr · ${settings.enabled ? "Ein" : "Aus"}`
                : "Noch kein Wecker gespeichert."}
            </p>
            {draft.changed && <p>Deine Änderungen sind noch nicht gespeichert.</p>}
          </div>
          <p aria-live="polite" className="alo-alarm-message">
            {message}
          </p>
        </form>
      </section>
      <div className="alo-alarm-side">
        <button
          type="button"
          aria-pressed={previewing}
          data-studio-detail="sound"
          onClick={() => void togglePreview()}
          className="alo-alarm-sound"
        >
          <Volume2 aria-hidden="true" />
          <span>
            {previewing ? "Tonprobe stoppen" : "Weckton anhören"}
            <small>{previewing ? "Er wird langsam lauter." : "9 Sekunden lang"}</small>
          </span>
          <i aria-hidden="true" data-playing={previewing || undefined}>
            <b />
            <b />
            <b />
            <b />
          </i>
        </button>
        <p className="alo-alarm-bed">
          <Moon aria-hidden="true" />
          <span>
            Für 8 Stunden Schlaf geht es um <strong>{bedtimeFor(time)} Uhr</strong> ins Bett.
          </span>
        </p>
        <p className="alo-alarm-caution">
          Alo muss geöffnet bleiben. Der Browser kann den Wecker sonst anhalten.
        </p>
      </div>
      <details id="alarm-note" className="alo-alarm-info">
        <summary>Ton und Einschränkungen</summary>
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
