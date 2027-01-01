import { answerMiraLocalTool } from "./mira-local-tool-answers";

export type MiraLocalExample = {
  id: string;
  label: string;
  preview: string;
  prompt: string;
};

/** Complete, harmless examples. No account data, provider or tool opening on selection. */
const CANDIDATES: readonly MiraLocalExample[] = [
  { id: "calculate", label: "Rechner", preview: "17 × 24", prompt: "Berechne 17 * 24" },
  { id: "conversion", label: "Einheiten", preview: "2,5 km → Meter", prompt: "2,5 km in m" },
  { id: "max-strength", label: "Maximalkraft", preview: "100 kg × 5", prompt: "1RM 100 kg x 5" },
  {
    id: "plates",
    label: "Hantelscheiben",
    preview: "70 kg mit 20-kg-Stange",
    prompt: "Hantelscheiben: 70 kg mit 20 kg Stange",
  },
  { id: "warmup", label: "Aufwärmen", preview: "Liegestütze", prompt: "Aufwärmen für Liegestütze" },
  {
    id: "race",
    label: "Lauf und Kraft",
    preview: "2:00 · 0:45 · 2:02 auswerten",
    prompt: "Lauf und Kraft auswerten: ohne Geräte | 2:00, 0:45, 2:02",
  },
  {
    id: "recipe",
    label: "Portionen umrechnen",
    preview: "2 → 4 Portionen",
    prompt: "Rezept von 2 auf 4 Portionen:\n100 g Mehl\n200 ml Wasser",
  },
  {
    id: "text",
    label: "Text bearbeiten",
    preview: "Doppelte Zeilen entfernen",
    prompt: "Doppelte Zeilen entfernen:\nApfel\nBirne\nApfel",
  },
];

/** Only expose examples supported by the exact installed local parser. */
export function miraLocalToolExamples(): MiraLocalExample[] {
  return CANDIDATES.filter((example) => answerMiraLocalTool(example.prompt) !== null);
}

/** A local menu selection is a draft insertion only, bound to the current account and composer. */
export function canPrefillMiraLocalTool(scope: {
  owner: string | null | undefined;
  ownerEpoch: number;
  currentOwner: string | null;
  currentEpoch: number;
  draft: string;
  attachments: number;
  busy: boolean;
}): boolean {
  return Boolean(
    scope.owner &&
    scope.owner === scope.currentOwner &&
    scope.ownerEpoch === scope.currentEpoch &&
    scope.draft.length === 0 &&
    scope.attachments === 0 &&
    !scope.busy,
  );
}
