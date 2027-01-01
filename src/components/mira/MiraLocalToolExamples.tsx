import { Calculator, Search } from "lucide-react";
import { miraLocalToolExamples } from "@/lib/mira-local-tool-examples";

/** The Plus menu shows existing capabilities, never dispatches anything itself. */
export function MiraLocalToolExamples({
  disabled,
  blockedByDraft,
  onChoose,
}: {
  disabled: boolean;
  blockedByDraft: boolean;
  onChoose: (prompt: string) => void;
}) {
  const examples = miraLocalToolExamples();
  const blocked = disabled || blockedByDraft;
  return (
    <details className="w-full min-w-0 rounded-2xl bg-card px-2 py-1">
      <summary className="min-h-11 cursor-pointer content-center px-2 text-sm font-medium">
        Mira-Werkzeuge
      </summary>
      <div className="space-y-1 px-1 pb-1">
        <button
          type="button"
          className="w-full min-w-0"
          disabled={blocked}
          onClick={() => onChoose("/werkzeug ")}
        >
          <Search aria-hidden="true" className="shrink-0" />
          <span className="min-w-0 flex-1 text-left">Alle Alo-Werkzeuge suchen</span>
        </button>
        <p className="px-2 text-xs leading-5 text-muted-foreground">
          Beispiele werden nur eingefügt. Unverändert im normalen Chat ohne Anhänge sind sie lokal
          und ohne KI-Anbieter nutzbar. Andere Fragen können das gewählte KI-Modell verwenden.
        </p>
        {blockedByDraft && (
          <p role="status" className="px-2 text-xs leading-5 text-muted-foreground">
            Dein Entwurf bleibt erhalten. Leere die Eingabe und entferne Anhänge, um ein Beispiel
            einzufügen.
          </p>
        )}
        {examples.map((example) => (
          <button
            key={example.id}
            type="button"
            className="w-full min-w-0"
            aria-label={`Beispiel ${example.label} einfügen`}
            disabled={blocked}
            onClick={() => onChoose(example.prompt)}
          >
            <Calculator aria-hidden="true" className="shrink-0" />
            <span className="min-w-0 flex-1 text-left">
              <strong className="block break-words font-medium">{example.label}</strong>
              <small className="block break-words text-xs text-muted-foreground">
                {example.preview}
              </small>
            </span>
          </button>
        ))}
      </div>
    </details>
  );
}
