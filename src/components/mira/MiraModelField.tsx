import { Link } from "@tanstack/react-router";
import { KeyRound } from "lucide-react";
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { getProviderMemoryRevision, subscribeProviderMemory } from "@/lib/ai-provider-memory";
import { miraModelChoices, type MiraModelChoice } from "@/lib/mira-model";
import { readAccountPreference, subscribeAccountPreference } from "@/lib/account-preferences-sync";
import { selectMiraWorkChoice, unavailableWorkModel } from "@/lib/mira-work-selection";

/** Mira's normal models that this account can use now, and the chosen one of them. */
export function useMiraModels(userId: string, chosen: string) {
  const revision = useSyncExternalStore(
    subscribeProviderMemory,
    getProviderMemoryRevision,
    getProviderMemoryRevision,
  );
  const subscribe = useCallback(
    (listener: () => void) => {
      const model = subscribeAccountPreference(userId, "mira-model", listener);
      const gemini = subscribeAccountPreference(userId, "mira-gemini-mode", listener);
      return () => {
        model();
        gemini();
      };
    },
    [userId],
  );
  const selection = useSyncExternalStore(
    subscribe,
    () =>
      JSON.stringify([
        readAccountPreference(userId, "mira-model") ?? "auto",
        readAccountPreference(userId, "mira-gemini-mode") ?? "auto",
      ]),
    () => '["auto","auto"]',
  );
  const [accountModel] = JSON.parse(selection) as [string, string];
  const choices = useMemo(() => {
    void revision;
    void selection;
    return miraModelChoices(userId);
  }, [userId, revision, selection]);
  const choice = selectMiraWorkChoice(choices, chosen, accountModel);
  return {
    choices,
    choice,
    unavailable: choice ? "" : unavailableWorkModel(chosen || accountModel),
  };
}

export function MiraModelField({
  id,
  choices,
  choice,
  disabled,
  className,
  onChange,
  unavailable,
}: {
  id: string;
  choices: readonly MiraModelChoice[];
  choice: MiraModelChoice | undefined;
  disabled: boolean;
  className: string;
  onChange: (id: string) => void;
  unavailable?: string;
}) {
  const missing = !choice && (
    <div role="status" className="text-sm">
      <p>
        {unavailable
          ? `${unavailable} ist nicht verfügbar. Mira wechselt nicht ungefragt den Anbieter.`
          : "Mira hat gerade kein Modell, das du benutzen kannst."}
      </p>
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
  if (!choice && (disabled || choices.length === 0)) return missing;
  const option = ({ id: value, name }: MiraModelChoice) => (
    <option key={value} value={value}>
      {name}
    </option>
  );
  const paid = choices.filter((entry) => entry.paid);
  return (
    <>
      {missing}
      <label className="block text-sm" htmlFor={id}>
        Modell
      </label>
      <select
        id={id}
        className={className}
        value={choice?.id ?? ""}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">
          {choice ? "Mira-Einstellung verwenden" : "Modell ausdrücklich wählen"}
        </option>
        {paid.length > 0 && (
          <optgroup label="Gemini · kann Geld kosten">{paid.map(option)}</optgroup>
        )}
        {choices.some((entry) => !entry.paid) && (
          <optgroup label="Kostenlos">
            {choices.filter((entry) => !entry.paid).map(option)}
          </optgroup>
        )}
      </select>
      {choice?.sharedRemaining !== undefined && (
        <p className="mt-2 text-xs text-muted-foreground">
          Heute noch {choice.sharedRemaining} Anfragen für alle in Alo zusammen.
        </p>
      )}
    </>
  );
}
