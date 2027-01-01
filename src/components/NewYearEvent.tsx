import { Link } from "@tanstack/react-router";
import { useSeasonClock } from "@/hooks/use-season-events";
import { seasonAt, seasonCountdown, seasonRange } from "@/lib/season-events";
import "./mira-season-accent.css";

/** An event changes the character of Mira's header, rather than interrupting the conversation. */
export function MiraSeasonAccent() {
  const now = useSeasonClock();
  const event = now === null ? null : seasonAt(now);
  if (!event || now === null) return null;
  const newYear = event.id === "new-year";
  const celebrating = newYear && now >= (event.midnight ?? Infinity);
  const countdown = newYear ? seasonCountdown(now, event) : "";
  const phase = newYear
    ? celebrating
      ? "Frohes neues Jahr!"
      : `Countdown bis Mitternacht: ${countdown}`
    : seasonRange(event);
  const visibleLabel = newYear ? `Silvester · ${countdown}` : event.title;
  return (
    <Link
      to="/season"
      className="mira-season-accent"
      data-season={event.id}
      data-season-phase={celebrating ? "celebrating" : newYear ? "countdown" : "active"}
      aria-label={`${visibleLabel} · Zum Event: Alo ${event.title} · ${phase}`}
    >
      <span aria-hidden="true" className="mira-season-spark">
        {newYear ? "✦" : event.emoji}
      </span>
      <span>{visibleLabel}</span>
    </Link>
  );
}
