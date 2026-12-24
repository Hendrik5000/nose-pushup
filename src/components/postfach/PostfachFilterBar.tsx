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
  onChange,
}: {
  filter: AloNotificationFilter;
  unreadCount: number;
  onChange: (filter: AloNotificationFilter) => void;
}) {
  const count = Number.isFinite(unreadCount) ? Math.max(0, Math.floor(unreadCount)) : 0;
  return (
    <nav aria-label="Benachrichtigungen filtern" className="alo-postfach-filter-grid">
      {ALO_NOTIFICATION_FILTERS.map(({ id, label }) => {
        const Icon = ICONS[id];
        const badge = id === "unread" && count > 0;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={filter === id}
            onClick={() => onChange(id)}
            className="alo-postfach-filter-button"
            aria-label={badge ? `${label} (${count})` : label}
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

export function PostfachEmpty({ kind, text }: { kind: "inbox" | "history"; text: string }) {
  const Icon = kind === "inbox" ? Inbox : Bell;
  return (
    <div className="alo-postfach-empty">
      <Icon size={27} strokeWidth={1.4} aria-hidden="true" />
      <p>{text}</p>
    </div>
  );
}
