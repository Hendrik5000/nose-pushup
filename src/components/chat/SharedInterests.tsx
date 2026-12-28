import { useState } from "react";
import { interestChoices, interestText } from "@/lib/shared-interests";
export function SharedInterests({
  name,
  values,
  blocked,
  insert,
}: {
  name: string;
  values: string[];
  blocked: boolean;
  insert: (text: string) => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  return (
    <details className="p-3 text-sm">
      <summary className="cursor-pointer">Interessen in diesem Chat</summary>
      <p className="my-2">
        {values.length
          ? name + " · " + values.join(", ")
          : "Keine geteilten Interessen im geladenen Verlauf."}
      </p>
      <fieldset className="flex flex-wrap gap-2">
        <legend>Meine Auswahl als Nachricht vorbereiten</legend>
        {interestChoices.map((choice) => (
          <label key={choice} className="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              checked={selected.includes(choice)}
              onChange={(event) =>
                setSelected(
                  event.target.checked
                    ? [...selected, choice]
                    : selected.filter((x) => x !== choice),
                )
              }
            />
            {choice}
          </label>
        ))}
      </fieldset>
      <p>Erst nach dem Senden für {name} im Chat sichtbar.</p>
      <button
        type="button"
        className="min-h-11 rounded-xl bg-muted p-2"
        disabled={!selected.length || blocked}
        onClick={() => insert(interestText(selected))}
      >
        {blocked ? "Entwurf zuerst abschließen" : "In den Entwurf einfügen"}
      </button>
    </details>
  );
}
