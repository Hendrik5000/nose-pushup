import { EmojiIcon } from "@/components/alo/EmojiIcon";
import { HeartPulse, MessageCircle, Sparkles } from "lucide-react";
import { Link } from "@tanstack/react-router";

const ACTIONS = [
  { to: "/ai" as const, label: "Super-AI", icon: "✦" },
  { to: "/health" as const, label: "Gesundheit", icon: "💚" },
  { to: "/chat" as const, label: "Chat", icon: "💬" },
];

export function QuickActionsBar() {
  return (
    <section className="mt-4">
      <div className="mb-2 text-xs text-muted-foreground">Schnellaktionen</div>
      <div className="grid grid-cols-3 gap-2">
        {ACTIONS.map((a) => (
          <Link
            key={a.to}
            to={a.to}
            className="flex flex-col items-center gap-1 rounded-2xl border border-border bg-card/50 py-3 text-[10px] font-medium transition active:scale-[0.97]"
          >
            <EmojiIcon value={a.icon} className="h-5 w-5 classic-only" />
            <span className="sport-only text-primary" aria-hidden="true">
              {a.to === "/ai" ? (
                <Sparkles className="h-5 w-5" />
              ) : a.to === "/health" ? (
                <HeartPulse className="h-5 w-5" />
              ) : (
                <MessageCircle className="h-5 w-5" />
              )}
            </span>
            {a.label}
          </Link>
        ))}
      </div>
    </section>
  );
}
