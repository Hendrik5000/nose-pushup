import {
  summarizeMiraSessionActivity,
  type MiraSessionActivityRecord,
} from "@/lib/mira-session-activity";
import { formatAloCalendarDayLabel } from "@/lib/alo-calendar-day";

export function MiraConversationActivity({
  sessions,
  now = new Date(),
}: {
  sessions: readonly MiraSessionActivityRecord[];
  now?: Date;
}) {
  const days = summarizeMiraSessionActivity(sessions, now);
  const total = days.reduce((sum, day) => sum + day.count, 0);
  if (total === 0) return null;

  const maxCount = Math.max(1, ...days.map((day) => day.count));

  return (
    <section
      aria-label="Mira-Gesprächsaktivität der letzten sieben Tage"
      className="mb-4 rounded-2xl border border-border/70 bg-background/40 px-4 py-3"
    >
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-foreground">Gesprächsaktivität</h3>
          <p className="text-[11px] text-muted-foreground">Letzte 7 Tage</p>
        </div>
        <span className="shrink-0 rounded-full border border-border/70 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-foreground">
          {total} {total === 1 ? "Chat" : "Chats"}
        </span>
      </header>
      <div
        role="list"
        aria-label="Aktualisierte Chats pro Tag"
        className="mt-3 grid grid-cols-7 gap-1.5"
      >
        {days.map(({ date, count }) => {
          const { dayOfMonth, weekday } = formatAloCalendarDayLabel(date);
          const fullDate = date.toLocaleDateString("de-DE", {
            weekday: "long",
            day: "numeric",
            month: "long",
          });
          const barHeight = count ? Math.max(5, Math.round((count / maxCount) * 28)) : 2;
          const barColor = count ? "bg-primary" : "bg-border";

          return (
            <div
              key={date.getTime()}
              role="listitem"
              aria-label={`${fullDate}: ${count} ${
                count === 1 ? "Chat aktualisiert" : "Chats aktualisiert"
              }`}
              className="flex min-w-0 flex-col items-center gap-1"
            >
              <span aria-hidden="true" className="text-[10px] font-semibold tabular-nums">
                {count || "–"}
              </span>
              <span aria-hidden="true" className="flex h-7 w-full items-end justify-center">
                <span
                  className={`w-3 rounded-full transition-[height] duration-300 ${barColor}`}
                  style={{ height: `${barHeight}px` }}
                />
              </span>
              <span
                aria-hidden="true"
                className="text-[9px] font-semibold tabular-nums text-foreground/80"
              >
                {dayOfMonth}
              </span>
              <span aria-hidden="true" className="text-[9px] text-muted-foreground">
                {weekday}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
