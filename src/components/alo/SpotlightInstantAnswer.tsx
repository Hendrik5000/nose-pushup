import { useState } from "react";
import { Calculator, Copy, Ruler } from "lucide-react";
import { getAloOwner, getAloOwnerEpoch } from "@/lib/alo-store";
import type { SpotlightAnswer } from "@/lib/spotlight-answer";
import "./search-commands.css";

export function InstantAnswer({
  answer,
  userId,
  epoch,
}: {
  answer: SpotlightAnswer;
  userId: string;
  epoch: number;
}) {
  const [copyStatus, setCopyStatus] = useState("");
  const Icon = answer.kind === "calculation" ? Calculator : Ruler;
  const title = answer.kind === "calculation" ? "Rechner" : "Einheiten";
  const current = () => getAloOwner() === userId && getAloOwnerEpoch() === epoch;
  const copy = async () => {
    if (!current()) return;
    try {
      await navigator.clipboard.writeText(answer.text);
      if (current()) setCopyStatus("Ergebnis kopiert.");
    } catch {
      if (current()) setCopyStatus("Kopieren nicht möglich. Das Ergebnis kann markiert werden.");
    }
  };
  return (
    <section className="spotlight-answer" aria-label="Sofortergebnis">
      <header>
        <Icon size={16} aria-hidden="true" />
        <span>{title}</span>
        <small>Auf diesem Gerät</small>
      </header>
      <p className="spotlight-expression">{answer.input}</p>
      <div className="spotlight-reading" aria-live="polite">
        <strong className="spotlight-value">
          {answer.approximate ? "≈ " : "= "}
          {answer.text}
        </strong>
        <button type="button" className="alo-btn" onClick={copy} aria-label="Ergebnis kopieren">
          <Copy size={16} aria-hidden="true" />
          Kopieren
        </button>
      </div>
      {copyStatus && <p role="status">{copyStatus}</p>}
    </section>
  );
}
