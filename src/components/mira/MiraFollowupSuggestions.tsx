import { buildMiraFollowups } from "@/lib/mira-followup-suggestions";
export function MiraFollowupSuggestions({
  question,
  answer,
  language,
  onChoose,
}: {
  question?: string;
  answer: string;
  language: "de" | "en";
  onChoose: (prompt: string) => void;
}) {
  const options = buildMiraFollowups(question, answer, language);
  if (!options.length) return null;
  return (
    <section className="space-y-1 px-1" aria-label="Optionale Folgefragen">
      <p className="text-xs text-muted-foreground">Weiterfragen · nur als Entwurf</p>
      <div className="flex flex-wrap gap-1.5">
        {options.map((item) => (
          <button
            key={item.id}
            type="button"
            className="min-h-11 rounded-full border border-border px-3 text-xs font-medium text-foreground focus-visible:outline focus-visible:outline-current"
            onClick={() => onChoose(item.prompt)}
          >
            {item.label}
          </button>
        ))}
      </div>
    </section>
  );
}
