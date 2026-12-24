import { ArrowUpRight, ClipboardList, Clock3, LayoutGrid, ListChecks, Puzzle } from "lucide-react";
import { useState } from "react";
import { MIRA_LOCAL_GAME_STARTER_PROMPT } from "@/lib/mira-local-game-starter";
import { MIRA_LOCAL_APP_TEMPLATE_EXAMPLE } from "@/lib/mira-local-app-template";

const TEMPLATES = [
  {
    id: "checklist",
    icon: ListChecks,
    title: "Checkliste",
    description: "Aufgaben & Routinen zum Abhaken",
    free: true,
    prompt: MIRA_LOCAL_APP_TEMPLATE_EXAMPLE,
  },
  {
    id: "log",
    icon: ClipboardList,
    title: "Protokoll",
    description: "Eigene Werte und Einträge",
    free: true,
    prompt:
      "Erstelle eine Protokoll-App namens Lernzeit mit Feldern: Text Fach; Zahl Minuten; Datum Tag",
  },
  {
    id: "timer",
    icon: Clock3,
    title: "Fokus-Timer",
    description: "Countdown mit Start, Pause und Reset",
    free: true,
    prompt: "Erstelle eine Timer-App namens Fokus mit 25 Minuten",
  },
  {
    id: "quiz",
    icon: Puzzle,
    title: "Quiz-Start",
    description: "Sofort spielbares Wissensquiz",
    free: true,
    prompt: MIRA_LOCAL_GAME_STARTER_PROMPT,
  },
  {
    id: "custom-quiz",
    icon: Puzzle,
    title: "Eigenes Quiz",
    description: "Interaktive Fragen zu deinem Thema",
    free: false,
    prompt:
      "Erstelle eine persönliche Alo-Quiz-App mit 3 bis 5 Fragen zum Thema Allgemeinwissen, vier Antwortmöglichkeiten, kurzer Erklärung und Ergebnis. Nutze das spielbare Quiz-Manifest, keine erfundenen Aktionen.",
  },
] as const;

export function MiraAppTemplatePicker({
  onChoose,
  disabled = false,
  compact = false,
}: {
  onChoose: (prompt: string) => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const [goal, setGoal] = useState("");
  const [kind, setKind] = useState<"App" | "Spiel">("App");
  return (
    <section
      className="col-span-full w-full min-w-0 text-left"
      aria-label="Eigene App oder Spiel entwickeln"
    >
      <button
        type="button"
        disabled={disabled}
        aria-expanded={expanded}
        onClick={() => setExpanded((value) => !value)}
        className="flex min-h-11 w-full items-center gap-3 rounded-2xl bg-secondary px-3 py-2 text-left text-sm font-medium text-foreground disabled:opacity-50"
      >
        <LayoutGrid className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          App oder Spiel entwickeln{" "}
          <small className="block text-xs font-normal text-muted-foreground">
            Eigene Idee beschreiben
          </small>
        </span>
        <span aria-hidden="true" className="shrink-0">
          {expanded ? "−" : "+"}
        </span>
      </button>
      {expanded && (
        <div className="mt-3 space-y-3">
          <div className="space-y-3 rounded-2xl bg-card p-3">
            <div className="flex gap-2" role="group" aria-label="Was möchtest du entwickeln?">
              {(["App", "Spiel"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={kind === value}
                  onClick={() => setKind(value)}
                  className={`min-h-11 flex-1 rounded-full text-sm font-medium ${kind === value ? "bg-foreground text-background" : "bg-secondary text-foreground"}`}
                >
                  {value}
                </button>
              ))}
            </div>
            <label
              className="block text-xs font-medium"
              htmlFor={compact ? "mira-create-goal-compact" : "mira-create-goal"}
            >
              Deine Idee
            </label>
            <textarea
              id={compact ? "mira-create-goal-compact" : "mira-create-goal"}
              value={goal}
              onChange={(event) => setGoal(event.target.value)}
              maxLength={1500}
              rows={4}
              placeholder={
                kind === "Spiel"
                  ? "Spielwelt, Steuerung, Ziel, Schwierigkeitsgrad …"
                  : "Funktionen, Design, gewünschter Ablauf …"
              }
              className="w-full min-w-0 resize-y rounded-xl bg-background px-3 py-3 text-sm text-foreground"
            />
            <button
              type="button"
              disabled={disabled || !goal.trim()}
              onClick={() => {
                onChoose(
                  `Entwickle mir ${kind === "Spiel" ? "ein individuelles Spiel" : "eine individuelle App"}: ${goal.trim()}`,
                );
                setExpanded(false);
                setGoal("");
              }}
              className="min-h-11 w-full rounded-full bg-foreground px-4 text-sm font-semibold text-background disabled:opacity-40"
            >
              Auftrag in Mira übernehmen
            </button>
            <p className="text-xs text-muted-foreground">
              Du kannst den Auftrag noch ändern. Nichts wird automatisch installiert.
            </p>
          </div>
          <details className="rounded-2xl bg-background px-3 py-2">
            <summary className="min-h-11 cursor-pointer py-2 text-sm text-muted-foreground">
              Einfache Beispiele und Offline-Vorlagen
            </summary>
            <div
              className={
                compact
                  ? "grid grid-cols-1 gap-2"
                  : "grid grid-cols-1 gap-2 min-[380px]:grid-cols-2"
              }
            >
              {TEMPLATES.map(({ id, icon: Icon, title, description, prompt, free }) => (
                <button
                  type="button"
                  key={id}
                  disabled={disabled}
                  onClick={() => {
                    onChoose(prompt);
                    setExpanded(false);
                  }}
                  className={
                    compact
                      ? "flex min-h-11 min-w-0 items-center gap-3 rounded-xl px-2 py-2 text-left text-foreground hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
                      : "flex min-h-24 min-w-0 flex-col items-start gap-2 rounded-2xl bg-card p-3 text-left text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
                  }
                >
                  {compact ? (
                    <>
                      <Icon aria-hidden="true" className="h-5 w-5 shrink-0" />
                      <span className="min-w-0 flex-1 text-sm font-semibold">
                        {title}
                        <small className="block break-words text-xs font-normal text-muted-foreground">
                          {description}
                        </small>
                        <small className="block break-words text-[11px] font-normal text-muted-foreground">
                          {free ? "Ohne KI-Anbieter nutzbar" : "Aktiver KI-Anbieter nötig"}
                        </small>
                      </span>
                      <ArrowUpRight
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0 text-muted-foreground"
                      />
                    </>
                  ) : (
                    <>
                      <span className="flex w-full items-center justify-between gap-2">
                        <Icon aria-hidden="true" className="h-5 w-5 shrink-0" />
                        <ArrowUpRight
                          aria-hidden="true"
                          className="h-4 w-4 shrink-0 text-muted-foreground"
                        />
                      </span>
                      <span className="min-w-0 text-sm font-semibold">
                        {title}
                        <small className="mt-1 block break-words text-xs font-normal text-muted-foreground">
                          {description}
                        </small>
                      </span>
                      <span className="mt-auto text-[11px] text-muted-foreground">
                        {free ? "Ohne KI-Anbieter nutzbar" : "Aktiver KI-Anbieter nötig"}
                      </span>
                    </>
                  )}
                </button>
              ))}
            </div>
          </details>
        </div>
      )}
    </section>
  );
}
