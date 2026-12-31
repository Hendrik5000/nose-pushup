// Alo 1.270: Vorschlags-Widget — regelbasiert aus ausschließlich echten Daten
// (useHomeDayData). Keine KI-Fantasie, keine Werbung: Jeder Vorschlag sagt,
// welche Regel und welcher echter Zustand dahintersteht.

import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Lightbulb } from "lucide-react";
import { useHomeDayData } from "@/hooks/useHomeDayData";
import {
  frequentHomeAppSuggestions,
  HOME_RECENT_APPS_EVENT,
  homeRecentAppsStorageKey,
  rememberHomeAppOpen,
} from "@/lib/home-recent-apps";
import { getAloOwner, getAloOwnerEpoch } from "@/lib/alo-store";

const HOME_SUGGESTION_APPS = [
  { id: "mira", title: "Mira", to: "/ai" },
  { id: "nexus", title: "Nexus Chat", to: "/chat" },
  { id: "health", title: "Alo Health", to: "/health" },
  { id: "training", title: "Training", to: "/training" },
  { id: "sports", title: "Alo Sports", to: "/sports" },
  { id: "marketplace", title: "Marketplace", to: "/marketplace" },
  { id: "tools", title: "Alo-Werkzeuge", to: "/tools" },
  { id: "browser", title: "Browser", to: "/browser" },
] as const;
type FrequentApp = { app: (typeof HOME_SUGGESTION_APPS)[number]; observedOpens: number };

function FrequentApps({ userId }: { userId: string }) {
  const [epoch] = useState(getAloOwnerEpoch);
  const [apps, setApps] = useState<FrequentApp[]>([]);
  useEffect(() => {
    if (!userId.trim()) return;
    const key = homeRecentAppsStorageKey(userId);
    const refresh = () => {
      if (getAloOwner() !== userId || getAloOwnerEpoch() !== epoch) return;
      try {
        setApps(frequentHomeAppSuggestions(window.localStorage, userId, HOME_SUGGESTION_APPS));
      } catch {
        setApps([]);
      }
    };
    refresh();
    const onStorage = (event: StorageEvent) => {
      if (event.key === key || event.key === null) refresh();
    };
    const onLocal = (event: Event) => {
      if ((event as CustomEvent).detail === key) refresh();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", refresh);
    window.addEventListener(HOME_RECENT_APPS_EVENT, onLocal);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", refresh);
      window.removeEventListener(HOME_RECENT_APPS_EVENT, onLocal);
    };
  }, [userId, epoch]);
  if (getAloOwner() !== userId || getAloOwnerEpoch() !== epoch || !apps.length) return null;
  return (
    <div className="mt-3 space-y-2" aria-label="Persönliche App-Vorschläge">
      <h3 className="text-sm font-semibold">Häufig geöffnet</h3>
      <ul className="space-y-1">
        {apps.map(({ app, observedOpens }) => (
          <li key={app.id}>
            <Link
              to={app.to}
              onClick={() => {
                if (getAloOwner() !== userId || getAloOwnerEpoch() !== epoch) return;
                try {
                  rememberHomeAppOpen(window.localStorage, userId, app.id);
                } catch {
                  /* opening still works */
                }
              }}
              className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-border px-3 text-sm font-medium"
            >
              <span>{app.title}</span>
              <span className="text-xs text-muted-foreground">
                {observedOpens >= 12 ? "Mind. 12" : observedOpens} Öffnungen
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        Aus erfassten App-Öffnungen auf diesem Gerät (letzte 30 Tage), ohne Analyse privater
        Inhalte.
      </p>
    </div>
  );
}

type Suggestion = {
  id: string;
  rule: string;
  text: string;
  to: string;
  linkLabel: string;
};

function buildSuggestions(input: {
  dailyReps: number | null;
  dailyGoal: number;
  streak: number;
  trainedToday: boolean;
  weeklyWorkouts: number | null;
}): Suggestion[] {
  const suggestions: Suggestion[] = [];
  const { dailyReps } = input;
  if (dailyReps !== null && dailyReps < input.dailyGoal) {
    suggestions.push({
      id: "goal-open",
      rule: "Tagesziel noch offen",
      text: `Du hast heute ${dailyReps} von ${input.dailyGoal} Liegestützen.`,
      to: "/training",
      linkLabel: "Jetzt trainieren",
    });
  }
  if (input.dailyGoal === 0) {
    suggestions.push({
      id: "goal-missing",
      rule: "Kein Tagesziel gesetzt",
      text: "Mit einem Tagesziel siehst du deinen Fortschritt klar im Blick.",
      to: "/training",
      linkLabel: "Ziel setzen",
    });
  }
  if (input.weeklyWorkouts === 0) {
    suggestions.push({
      id: "week-empty",
      rule: "Noch kein Training diese Woche",
      text: "Ein kurzer Einstieg heute hält die Woche real.",
      to: "/training",
      linkLabel: "Training öffnen",
    });
  }
  if (input.streak > 0 && !input.trainedToday) {
    suggestions.push({
      id: "streak-risk",
      rule: `Serie: ${input.streak} ${input.streak === 1 ? "Tag" : "Tage"}`,
      text: "Ein Training heute hält deine Serie.",
      to: "/training",
      linkLabel: "Serie halten",
    });
  }
  return suggestions.slice(0, 3);
}

export function DashboardSuggestionsCard({ userId }: { userId: string }) {
  const { ready, dailyReps, dailyGoal, streak, trainedToday, weeklyWorkouts } =
    useHomeDayData(userId);
  const suggestions = ready
    ? buildSuggestions({ dailyGoal, dailyReps, streak, trainedToday, weeklyWorkouts })
    : [];
  const goalReached = dailyGoal > 0 && dailyReps !== null && dailyReps >= dailyGoal;

  return (
    <section
      className="rounded-3xl border border-border bg-card/60 p-4"
      aria-label="Regelbasierte Vorschläge aus deinen echten Daten"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="inline-flex items-center gap-2 text-sm font-semibold">
          <span className="inline-flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Lightbulb aria-hidden="true" className="size-4" />
          </span>
          Vorschläge
        </h2>
        <span className="text-xs text-muted-foreground">regelbasiert</span>
      </div>

      {suggestions.length === 0 && (
        <p className="mt-3 text-sm text-muted-foreground">
          {!ready
            ? "Deine Zahlen werden geladen …"
            : goalReached
              ? "Tagesziel erreicht — nichts offen. Stark!"
              : "Alles im grünen Bereich — gerade keine Vorschläge."}
        </p>
      )}

      {suggestions.length > 0 && (
        <ul className="mt-3 flex flex-col gap-2">
          {suggestions.map((suggestion) => (
            <li
              key={suggestion.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-background/40 p-3"
            >
              <span className="min-w-0">
                <span className="block text-sm font-semibold">{suggestion.rule}</span>
                <span className="block text-xs text-muted-foreground">{suggestion.text}</span>
              </span>
              <Link
                to={suggestion.to}
                data-main=""
                className="inline-flex min-h-11 shrink-0 items-center rounded-xl border border-border px-3 text-xs font-semibold transition hover:bg-accent active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                {suggestion.linkLabel}
              </Link>
            </li>
          ))}
        </ul>
      )}

      <FrequentApps key={userId + ":" + getAloOwnerEpoch()} userId={userId} />
      <p className="mt-2 text-[11px] text-muted-foreground">
        Abgeleitet aus deinen echten Kennzahlen (Tagesziel, Serie, Wochen-Workouts) — keine
        erfundenen Empfehlungen.
      </p>
    </section>
  );
}
