import { Bell, BellDot, Inbox, Phone, ListTodo, Sparkles, UserRoundPlus } from "lucide-react";
import {
  ALO_NOTIFICATION_FILTERS,
  type AloNotificationFilter,
} from "@/lib/alo-notification-center";
import "./postfach-filter-bar.css";

const ICONS = {
  all: Inbox,
  unread: BellDot,
  invites: UserRoundPlus,
  calls: Phone,
  updates: Sparkles,
  tasks: ListTodo,
} as const;

export function PostfachFilterBar({
  filter,
  unreadCount,
  counts = {},
  onChange,
}: {
  filter: AloNotificationFilter;
  unreadCount: number;
  counts?: Partial<Record<AloNotificationFilter, number>>;
  onChange: (filter: AloNotificationFilter) => void;
}) {
  return (
    <nav aria-label="Benachrichtigungen filtern" className="alo-postfach-filter-grid">
      {ALO_NOTIFICATION_FILTERS.map(({ id, label }) => {
        const Icon = ICONS[id];
        const rawCount = id === "unread" ? unreadCount : (counts[id] ?? 0);
        const count = Number.isFinite(rawCount) ? Math.max(0, Math.floor(rawCount)) : 0;
        const badge = id !== "all" && count > 0;
        const badgeMeaning =
          id === "tasks" ? "fällige oder bald fällige Aufgaben" : "ungelesene Meldungen";
        return (
          <button
            key={id}
            type="button"
            aria-pressed={filter === id}
            onClick={() => onChange(id)}
            className="alo-postfach-filter-button"
            aria-label={badge ? `${label} (${count} ${badgeMeaning})` : label}
          >
            <Icon size={18} aria-hidden="true" />
            <span>{label}</span>
            {badge && (
              <span className="alo-postfach-unread-badge" aria-hidden="true">
                {count > 99 ? "99+" : count}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}

export function PostfachEmpty({
  kind,
  text,
}: {
  kind: "inbox" | "tasks" | "history";
  text: string;
}) {
  const Icon = { inbox: Inbox, tasks: ListTodo, history: Bell }[kind];
  return (
    <div className="alo-postfach-empty">
      <Icon size={27} strokeWidth={1.4} aria-hidden="true" />
      <p>{text}</p>
    </div>
  );
}
