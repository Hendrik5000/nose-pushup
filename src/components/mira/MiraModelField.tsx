import { Link } from "@tanstack/react-router";
import { KeyRound } from "lucide-react";
import { useMemo, useSyncExternalStore } from "react";
import { getProviderMemoryRevision, subscribeProviderMemory } from "@/lib/ai-provider-memory";
import { miraModelChoices, type MiraModelChoice } from "@/lib/mira-model";

/** Mira's normal models that this account can use now, and the chosen one of them. */
export function useMiraModels(userId: string, chosen: string) {
  const revision = useSyncExternalStore(
    subscribeProviderMemory,
    getProviderMemoryRevision,
    getProviderMemoryRevision,
  );
  const choices = useMemo(() => {
    void revision; // Keys and what is left of the shared access live outside React.
    return miraModelChoices(userId);
  }, [userId, revision]);
  return { choices, choice: choices.find(({ id }) => id === chosen) ?? choices[0] };
}

export function MiraModelField({
  id,
  choices,
  choice,
  disabled,
  className,
  onChange,
}: {
  id: string;
  choices: readonly MiraModelChoice[];
  choice: MiraModelChoice | undefined;
  disabled: boolean;
  className: string;
  onChange: (id: string) => void;
}) {
  if (!choice)
    return (
      <div role="status" className="text-sm">
        <p>Mira hat gerade kein Modell, das du benutzen kannst.</p>
        <Link
          to="/settings/apps/$appId"
          params={{ appId: "mira" }}
          search={{ from: "/ai" }}
          hash="access"
          data-closes-window
          className="inline-flex min-h-11 items-center gap-2 font-semibold text-foreground underline"
        >
          <KeyRound size={16} aria-hidden="true" className="shrink-0 opacity-100" /> KI-Zugang
          einrichten
        </Link>
      </div>
    );
  const option = ({ id: value, name }: MiraModelChoice) => (
    <option key={value} value={value}>
      {name}
    </option>
  );
  const paid = choices.filter((entry) => entry.paid);
  return (
    <>
      <label className="block text-sm" htmlFor={id}>
        Modell
      </label>
      <select
        id={id}
        className={className}
        value={choice.id}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      >
        <optgroup label="Kostenlos">{choices.filter((entry) => !entry.paid).map(option)}</optgroup>
        {paid.length > 0 && <optgroup label="Kann Geld kosten">{paid.map(option)}</optgroup>}
      </select>
      {choice.sharedRemaining !== undefined && (
        <p className="mt-2 text-xs text-muted-foreground">
          Heute noch {choice.sharedRemaining} Anfragen für alle in Alo zusammen.
        </p>
      )}
    </>
  );
}
