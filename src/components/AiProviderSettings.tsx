import { useEffect, useRef, useState } from "react";
import { ChevronRight, ExternalLink, ShieldCheck } from "lucide-react";
import "./ai-provider-settings.css";
import {
  deleteMyMiraAccountKey,
  getMiraAccountKeyStatus,
  saveMyMiraAccountKey,
} from "@/lib/mira-account-keys.functions";
import {
  DEFAULT_PROVIDERS,
  GEMINI_MODEL_LABELS,
  SUPPORTED_PROVIDER_CATALOG,
  isSupportedProvider,
  isProviderReady,
  loadProviders,
  saveProviders,
  reconcileMiraAccountKeys,
  type GeminiModelMode,
  type ProviderConfig,
  type ProviderId,
} from "@/lib/ai-providers";

const compactGeminiLabels: Record<GeminiModelMode, string> = {
  auto: "Automatisch nach Aufgabe",
  "gemini-4-hydrogen": "Hydrogen · gründlich",
  "gemini-3.1-flash-lite": "Flash-Lite · schnell",
};

export function AiProviderSettings({
  onSaved,
  userId,
  compactRoute = false,
}: {
  onSaved?: () => void;
  userId?: string | null;
  compactRoute?: boolean;
}) {
  const currentUserId = userId ?? null;
  const [list, setList] = useState<ProviderConfig[]>(DEFAULT_PROVIDERS);
  const [loadedUserId, setLoadedUserId] = useState<string | null>(currentUserId);
  const [saved, setSaved] = useState(false);
  const [vaultAvailable, setVaultAvailable] = useState(false);
  const [vaultBusy, setVaultBusy] = useState(false);
  const [vaultMessage, setVaultMessage] = useState("");
  const accountRef = useRef(currentUserId);
  accountRef.current = currentUserId;

  const visibleList = loadedUserId === currentUserId ? list : DEFAULT_PROVIDERS;

  useEffect(() => {
    setList(loadProviders(currentUserId));
    setLoadedUserId(currentUserId);
    setSaved(false);
    setVaultMessage("");
    setVaultAvailable(false);
    setVaultBusy(false);
    if (!currentUserId) return;
    let active = true;
    void getMiraAccountKeyStatus({ data: { expectedUserId: currentUserId } })
      .then(({ available, providers }) => {
        if (!active || accountRef.current !== currentUserId || !available) return;
        setVaultAvailable(true);
        setList(
          reconcileMiraAccountKeys(
            currentUserId,
            providers.map(({ provider }) => provider),
          ),
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [currentUserId]);

  const changeAccountKey = async (provider: ProviderConfig, remove: boolean) => {
    if (
      !vaultAvailable ||
      vaultBusy ||
      !currentUserId ||
      !isSupportedProvider(provider.id) ||
      loadedUserId !== currentUserId
    )
      return;
    if (
      remove &&
      !window.confirm("Den gespeicherten API-Schlüssel aus deinem Alo-Konto löschen?")
    ) {
      return;
    }
    const owner = currentUserId;
    setVaultBusy(true);
    setVaultMessage("");
    try {
      if (remove)
        await deleteMyMiraAccountKey({ data: { provider: provider.id, expectedUserId: owner } });
      else
        await saveMyMiraAccountKey({
          data: { provider: provider.id, key: provider.apiKey, expectedUserId: owner },
        });
      const { available, providers } = await getMiraAccountKeyStatus({
        data: { expectedUserId: owner },
      });
      if (accountRef.current !== owner || !available) return;
      setList(
        reconcileMiraAccountKeys(
          owner,
          providers.map(({ provider }) => provider),
          provider.id,
        ),
      );
      const present = providers.some(({ provider: saved }) => saved === provider.id);
      if (present === remove) {
        setVaultMessage("Änderung konnte nicht bestätigt werden. Bitte erneut prüfen.");
        return;
      }
      setVaultMessage(
        remove
          ? "Schlüssel aus dem Konto gelöscht."
          : "Schlüssel verschlüsselt im Konto gespeichert.",
      );
      onSaved?.();
    } catch {
      if (accountRef.current === owner)
        setVaultMessage("Der Schlüsselspeicher ist gerade nicht erreichbar.");
    } finally {
      if (accountRef.current === owner) setVaultBusy(false);
    }
  };

  const update = (id: ProviderId, patch: Partial<ProviderConfig>) => {
    if (!isSupportedProvider(id) || loadedUserId !== currentUserId) return;
    const next = visibleList.map((provider) => {
      if (provider.id !== id) return provider;
      const updated = { ...provider, ...patch };
      if (typeof patch.apiKey === "string")
        updated.enabled = patch.apiKey.trim().length > 0 || provider.accountKey === true;
      return updated;
    });
    setList(next);
    saveProviders(next, currentUserId);
    setSaved(true);
    onSaved?.();
  };

  const available = visibleList.filter((provider) => isSupportedProvider(provider.id));
  const blocked = visibleList.filter((provider) => !isSupportedProvider(provider.id));
  const activeCount = available.filter(isProviderReady).length;

  return (
    <div
      className="manage-providers alo-provider-settings"
      data-provider-compact={compactRoute || undefined}
    >
      <div className="alo-provider-heading">
        {compactRoute ? <h2>KI-Anbieter</h2> : <h3>KI-Anbieter</h3>}
        <span aria-live="polite">{activeCount === 1 ? "1 aktiv" : activeCount + " aktiv"}</span>
      </div>
      <p className="alo-provider-hint" hidden={compactRoute}>
        <ShieldCheck aria-hidden="true" size={16} />
        Schlüssel bleiben in diesem Tab. An den Anbieter geht erst etwas, wenn du eine Anfrage
        sendest.
      </p>
      <div className="alo-provider-list">
        {available.map((provider) => {
          const isGemini = provider.id === "google";
          const catalogEntry = SUPPORTED_PROVIDER_CATALOG.find((entry) => entry.id === provider.id);
          const title = isGemini ? "Google Gemini" : "OpenRouter Free";
          const keyField = (
            <label className="alo-provider-field">
              <span>API-Schlüssel</span>
              <input
                type="password"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                value={provider.apiKey}
                onChange={(event) => update(provider.id, { apiKey: event.target.value })}
                placeholder="Schlüssel eingeben"
                aria-label={isGemini ? "Google Gemini API-Key" : "OpenRouter API-Key"}
              />
            </label>
          );
          return (
            <section
              key={provider.id}
              data-provider-active={isProviderReady(provider)}
              className="alo-provider-card"
              aria-label={title}
            >
              <div className="alo-provider-card-head">
                <div>
                  <h4>{title}</h4>
                  <p role="status">
                    {provider.accountKey
                      ? provider.enabled
                        ? "Im Konto gespeichert"
                        : "Im Konto gespeichert · inaktiv"
                      : !provider.apiKey.trim()
                        ? "Kein Schlüssel"
                        : provider.enabled
                          ? "Für diesen Tab aktiv"
                          : "Schlüssel hinterlegt · inaktiv"}
                  </p>
                </div>
                <label className="alo-provider-switch">
                  <input
                    role={compactRoute ? "switch" : undefined}
                    type="checkbox"
                    aria-label={provider.label + " aktivieren"}
                    checked={provider.enabled}
                    onChange={(event) => update(provider.id, { enabled: event.target.checked })}
                  />
                  <span aria-hidden={compactRoute || undefined}>{compactRoute ? "" : "Aktiv"}</span>
                </label>
              </div>
              {!compactRoute && keyField}
              {isGemini ? (
                <label className="alo-provider-field">
                  <span>Gemini-Modus</span>
                  <select
                    aria-label="Gemini-Modus"
                    value={provider.model}
                    onChange={(event) =>
                      update(provider.id, { model: event.target.value as GeminiModelMode })
                    }
                  >
                    {(Object.keys(GEMINI_MODEL_LABELS) as GeminiModelMode[]).map((mode) => (
                      <option key={mode} value={mode}>
                        {compactGeminiLabels[mode]}
                      </option>
                    ))}
                  </select>
                </label>
              ) : !compactRoute ? (
                <label className="alo-provider-field">
                  <span>Modell</span>
                  <input value={provider.model} readOnly aria-label="Modell-Name" />
                </label>
              ) : null}
              {compactRoute && (
                <details className="alo-provider-disclosure alo-provider-secret">
                  <summary>
                    <span>
                      {provider.apiKey.trim() || provider.accountKey
                        ? "API-Schlüssel verwalten"
                        : "API-Schlüssel hinzufügen"}
                    </span>
                    <ChevronRight size={15} aria-hidden="true" />
                  </summary>
                  {keyField}
                </details>
              )}
              {vaultAvailable && (
                <div className="alo-provider-actions">
                  {provider.apiKey.trim() && (
                    <button
                      type="button"
                      disabled={vaultBusy}
                      onClick={() => void changeAccountKey(provider, false)}
                    >
                      {provider.accountKey
                        ? "Schlüssel im Konto ersetzen"
                        : "Verschlüsselt im Konto speichern"}
                    </button>
                  )}
                  {provider.accountKey && (
                    <button
                      type="button"
                      disabled={vaultBusy}
                      onClick={() => void changeAccountKey(provider, true)}
                    >
                      Gespeicherten Schlüssel löschen
                    </button>
                  )}
                </div>
              )}
              {catalogEntry && (
                <details className="alo-provider-disclosure">
                  <summary>
                    Modelle, API-Key & Preise <ChevronRight size={15} aria-hidden="true" />
                  </summary>
                  <div className="alo-provider-detail">
                    <p>{catalogEntry.summary}</p>
                    <p>{catalogEntry.freeAccess}</p>
                    <p>Freigegebene Modelle: {catalogEntry.models.join(", ")}</p>
                    <p>Aufgaben: {provider.tasks.join(", ")}</p>
                    <div className="alo-provider-actions">
                      <a href={catalogEntry.keyUrl} target="_blank" rel="noreferrer">
                        API-Key holen <ExternalLink size={14} aria-hidden="true" />
                      </a>
                      <a href={catalogEntry.docsUrl} target="_blank" rel="noreferrer">
                        API-Doku und Preise <ExternalLink size={14} aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                </details>
              )}
            </section>
          );
        })}
      </div>
      {vaultMessage && (
        <p className="alo-provider-save" role="status">
          {vaultMessage}
        </p>
      )}
      <p className="alo-provider-save" role="status">
        {saved
          ? "Änderung für diesen Tab übernommen."
          : "Änderungen werden sofort für diesen Tab übernommen."}
      </p>
      <details className="alo-provider-disclosure">
        <summary>
          Schlüssel, Datenschutz & Kosten <ChevronRight size={15} aria-hidden="true" />
        </summary>
        <div className="alo-provider-detail">
          <p>
            Der Schlüssel bleibt getrennt nach Konto im Arbeitsspeicher. Er wird nicht in
            localStorage oder sessionStorage gespeichert. Abmelden, Kontowechsel, Neuladen oder
            Schließen des Tabs entfernt einen reinen Tab-Schlüssel. Wenn die Kontospeicherung
            verfügbar ist und du sie ausdrücklich wählst, wird der Schlüssel serverseitig
            verschlüsselt gespeichert und auf anderen Geräten nicht angezeigt. Mit der Eingabe wird
            dieser Anbieter aktiviert.
          </p>
          <p>
            Wenn du bewusst sendest, leitet der authentifizierte Alo-Server den Schlüssel an den
            ausgewählten Anbieter weiter. Der Anbieter erhält deine Nachricht, ausdrücklich
            freigegebene Alo-Kontextdaten und die Anhänge, die du mitsendest.
          </p>
          <p>
            Im Gemini-Free-Tier kann Google Inhalte laut Anbieter zur Produktverbesserung verwenden.
            Limits und mögliche Kosten hängen von deinem Google-Konto ab. Prüfe die Bedingungen,
            bevor du sensible Daten sendest.
          </p>
          <p>OpenRouter Free ist optional. Andere Anbieter bleiben serverseitig gesperrt.</p>
        </div>
      </details>
      <details className="alo-provider-disclosure">
        <summary>
          Nicht verfügbare Anbieter <ChevronRight size={15} aria-hidden="true" />
        </summary>
        <ul className="alo-provider-detail">
          {blocked.map((provider) => (
            <li key={provider.id}>{provider.label}</li>
          ))}
        </ul>
      </details>
    </div>
  );
}
