import { alarmSky } from "@/lib/alarm";
import "./alarm.css";

/** The sky at this time of day: sun or moon where it stands then, stars at night. */
export function AlarmSky({ time, on }: { time: string; on: boolean }) {
  const { light, sun, x, y } = alarmSky(time);
  return (
    <span className="alo-sky" data-light={light} data-on={on || undefined} aria-hidden="true">
      <i className="alo-sky-stars" />
      <i
        className="alo-sky-body"
        data-sun={sun || undefined}
        style={{ insetInlineStart: `${x}%`, insetBlockStart: `${y}%` }}
      />
      <svg viewBox="0 0 400 90" preserveAspectRatio="none">
        <path d="M0 62Q70 18 150 48T290 40T400 52V90H0Z" opacity=".3" />
        <path d="M0 78Q90 44 190 68T400 60V90H0Z" opacity=".45" />
      </svg>
    </span>
  );
}
