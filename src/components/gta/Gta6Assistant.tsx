import { useState, type FormEvent } from "react";
import { answerGta6Question, buildGta6MiraPrompt, buildGta6Snapshot } from "@/lib/gta6-assistant";
import type { Gta6Progress } from "@/lib/gta6-progress";

type Gta6Message = { role: "user" | "assistant"; text: string };

const QUICK_QUESTIONS = [
  "Wie viel Geld habe ich?",
  "Welche Missionen sind offen?",
  "Was steht in meiner Garage?",
  "Welche Sammelobjekte fehlen?",
  "Was kann ich verpassen?",
];

export function Gta6Assistant({ progress }: { progress: Gta6Progress }) {
  const [messages, setMessages] = useState<Gta6Message[]>([]);
  const [input, setInput] = useState("");
  const [status, setStatus] = useState("");

  const ask = (question: string) => {
    const clean = question.trim();
    if (!clean) return;
    const reply = answerGta6Question(progress, clean);
    setMessages((previous) => [
      ...previous,
      { role: "user", text: clean },
      { role: "assistant", text: reply.answer },
    ]);
    setInput("");
    setStatus("");
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    ask(input);
  };

  const copyMiraPrompt = async () => {
    const prompt = buildGta6MiraPrompt(progress, input);
    try {
      await navigator.clipboard.writeText(prompt);
      setStatus(
        "Mira-Prompt kopiert. Füge ihn in Mira ein und sende ihn bewusst selbst – nichts wird automatisch übertragen.",
      );
    } catch {
      setStatus("Kopieren nicht möglich – Zwischenablage blockiert?");
    }
  };

  return (
    <div className="space-y-4">
      <section
        aria-label="Spielstand-Kurzfassung"
        className="rounded-2xl border border-border bg-card p-4"
      >
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Dein Spielstand
        </h2>
        <p className="mt-2 text-sm">{buildGta6Snapshot(progress)}</p>
      </section>

      <section aria-label="Assistent-Chat" className="rounded-2xl border border-border bg-card p-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          GTA-Assistent (lokal, ohne Netzwerk)
        </h2>

        <div className="mt-3 flex flex-wrap gap-2">
          {QUICK_QUESTIONS.map((question) => (
            <button
              key={question}
              type="button"
              onClick={() => ask(question)}
              className="min-h-11 rounded-xl border border-border px-3 text-sm text-muted-foreground hover:text-foreground"
            >
              {question}
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="mt-3 flex flex-col gap-2 sm:flex-row">
          <label className="sr-only" htmlFor="gta6-assistant-input">
            Frage an den Assistenten
          </label>
          <input
            id="gta6-assistant-input"
            className="min-h-11 w-full flex-1 rounded-xl border border-border bg-background px-3 text-sm"
            placeholder="Frage stellen …"
            value={input}
            onChange={(event) => setInput(event.target.value)}
          />
          <button
            type="submit"
            className="min-h-11 rounded-xl bg-fuchsia-600 px-4 text-sm font-semibold text-white hover:bg-fuchsia-500"
          >
            Fragen
          </button>
        </form>

        {messages.length > 0 && (
          <ul className="mt-4 space-y-3" aria-live="polite">
            {messages.map((message, index) => (
              <li
                key={`${message.role}-${index}`}
                className={
                  "rounded-2xl p-3 text-sm " +
                  (message.role === "user"
                    ? "bg-muted text-foreground"
                    : "border border-fuchsia-500/30 bg-fuchsia-500/10")
                }
              >
                <p className="mb-1 text-xs uppercase tracking-wide text-muted-foreground">
                  {message.role === "user" ? "Du" : "Assistent"}
                </p>
                <p className="whitespace-pre-line">{message.text}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Mira-Handoff" className="rounded-2xl border border-border bg-card p-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Live-Recherche mit Mira
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Der Assistent arbeitet offline aus deinem Spielstand. Für aktuelle Infos erzeugt er einen
          Prompt mit deiner Kurzfassung – du sendest ihn selbst an Mira (BYOK, keine automatischen
          Anfragen).
        </p>
        <button
          type="button"
          onClick={copyMiraPrompt}
          className="mt-3 min-h-11 rounded-xl border border-border px-4 text-sm font-medium"
        >
          Mira-Prompt kopieren
        </button>
        <p aria-live="polite" className="mt-2 text-xs text-muted-foreground">
          {status}
        </p>
      </section>
    </div>
  );
}
