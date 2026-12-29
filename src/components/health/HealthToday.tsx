import { useEffect, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { CountUp } from "@/components/alo/CountUp";
import { MIRA_HEALTH_EVENT } from "@/lib/mira-doing";
import {
  addWaterMl,
  clearMood,
  getMood,
  getWaterMl,
  MOOD_EMOJI,
  MOOD_LABELS,
  setMood,
  setWaterMl,
  WATER_GOAL_ML,
  type MoodLevel,
} from "@/lib/extra-features";
import { feedbackPick, feedbackTap } from "@/lib/feedback";
import { formatDecimal, formatPlain } from "@/lib/format-number";
import { readLocal, writeLocal } from "@/lib/local-store";
import { dateKeyOffset, setSleepLogEntry, type LogStore } from "@/lib/sleep-log";
import { offerUndo } from "@/lib/undo";
import { WaterGlass } from "./WaterGlass";
import "./health-today.css";

const LEVELS = [1, 2, 3, 4, 5] as const;
const read = () => ({
  water: getWaterMl(),
  mood: getMood(),
  sleep: readLocal<LogStore>("sleep-log", {})?.[dateKeyOffset(0)]?.hours ?? null,
});
const tell = () => window.dispatchEvent(new Event(MIRA_HEALTH_EVENT));

/** The three things worth one touch a day. `measuredSleep` in minutes comes from the account. */
export function HealthToday({ measuredSleep }: { measuredSleep: number | null }) {
  const [day, setDay] = useState(read);
  const [problem, setProblem] = useState(false);
  useEffect(() => {
    const refresh = () => setDay(read());
    window.addEventListener(MIRA_HEALTH_EVENT, refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener(MIRA_HEALTH_EVENT, refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  const finish = (saved: boolean) => {
    setProblem(!saved);
    tell();
  };
  const drink = (ml: number) => {
    const before = getWaterMl();
    finish(addWaterMl(ml) === before + ml);
    feedbackTap();
    offerUndo(`${ml} ml Wasser eingetragen`, () => {
      setWaterMl(Math.max(0, getWaterMl() - ml));
      tell();
    });
  };
  const sleep = (hours: number) => {
    feedbackTap();
    const date = dateKeyOffset(0);
    const store = readLocal<LogStore>("sleep-log", {}) ?? {};
    const quality = store[date]?.quality ?? null;
    finish(
      writeLocal(
        "sleep-log",
        setSleepLogEntry(store, date, Math.min(24, Math.max(0.5, hours)), quality),
      ),
    );
  };
  const feel = (level: MoodLevel) => {
    feedbackPick();
    finish(day.mood === level ? clearMood() : setMood(level));
  };
  const hours = day.sleep ?? (measuredSleep ? Math.round(measuredSleep / 15) / 4 : null);
  return (
    <section className="health-today" aria-label="Schnell eintragen">
      <div data-part="water">
        <WaterGlass share={day.water / WATER_GOAL_ML} />
        <p>
          <strong>
            <CountUp value={day.water} text={(ml) => formatDecimal(ml / 1000, 2)} /> l
          </strong>
          <span>von {formatPlain(WATER_GOAL_ML / 1000)} l Wasser</span>
        </p>
        <div>
          {[250, 500].map((ml) => (
            <button key={ml} type="button" onClick={() => drink(ml)}>
              +{ml} <span className="sr-only">Milliliter Wasser</span>
            </button>
          ))}
        </div>
      </div>
      <div data-part="sleep">
        <p>
          <strong>{hours === null ? "—" : `${formatPlain(hours)} h`}</strong>
          <span>
            {hours === null
              ? "Schlaf letzte Nacht"
              : day.sleep === null
                ? "Schlaf, gemessen"
                : "Schlaf"}
          </span>
        </p>
        <div>
          <button
            type="button"
            aria-label="Eine halbe Stunde weniger Schlaf"
            onClick={() => sleep((hours ?? 8) - 0.5)}
          >
            <Minus aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={
              hours === null ? "8 Stunden Schlaf eintragen" : "Eine halbe Stunde mehr Schlaf"
            }
            onClick={() => sleep(hours === null ? 8 : hours + 0.5)}
          >
            <Plus aria-hidden="true" />
          </button>
        </div>
      </div>
      <div data-part="mood">
        <p>
          <strong>{day.mood ? MOOD_LABELS[day.mood] : "Wie fühlst du dich?"}</strong>
        </p>
        <div role="group" aria-label="Stimmung heute">
          {LEVELS.map((level) => (
            <button
              key={level}
              type="button"
              aria-label={MOOD_LABELS[level]}
              aria-pressed={day.mood === level}
              onClick={() => feel(level)}
            >
              <span aria-hidden="true">{MOOD_EMOJI[level]}</span>
            </button>
          ))}
        </div>
      </div>
      {problem && <p role="alert">Das ließ sich auf diesem Gerät nicht speichern.</p>}
    </section>
  );
}
