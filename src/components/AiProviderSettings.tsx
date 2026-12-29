import { useEffect, useState, useSyncExternalStore } from "react";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import { ChevronRight, ExternalLink, ShieldCheck } from "lucide-react";
import "./ai-provider-settings.css";
import {
  DEFAULT_PROVIDERS,
  GEMINI_MODEL_LABELS,
  MODEL_FACTS,
  SUPPORTED_PROVIDER_CATALOG,
  isSupportedProvider,
  isProviderReady,
  loadProviders,
  saveProviders,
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
  const ownerEpoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  const [list, setList] = useState<ProviderConfig[]>(DEFAULT_PROVIDERS);
  const [loadedScope, setLoadedScope] = useState<{ userId: string | null; epoch: number } | null>(
    null,
  );
  const [drafts, setDrafts] = useState<Partial<Record<ProviderId, string>>>({});
  const [removing, setRemoving] = useState<ProviderId | null>(null);
  const [saved, setSaved] = useState(false);
  const scopeReady =
    loadedScope !== null &&
    loadedScope.userId === currentUserId &&
    loadedScope.epoch === ownerEpoch &&
    getAloOwner() === currentUserId;
  const isCurrent = () =>
    scopeReady && getAloOwner() === currentUserId && getAloOwnerEpoch() === ownerEpoch;
  const visibleList = scopeReady ? list : DEFAULT_PROVIDERS;

  useEffect(() => {
    setDrafts({});
    setRemoving(null);
    setSaved(false);
    if (getAloOwner() !== currentUserId || getAloOwnerEpoch() !== ownerEpoch) {
      setLoadedScope(null);
      setList(DEFAULT_PROVIDERS);
      return;
    }
    setList(loadProviders(currentUserId));
    setLoadedScope({ userId: currentUserId, epoch: ownerEpoch });
  }, [currentUserId, ownerEpoch]);

  const update = (id: ProviderId, patch: Partial<ProviderConfig>) => {
    if (!isSupportedProvider(id) || !isCurrent()) return;
    const next = visibleList.map((provider) => {
      if (provider.id !== id) return provider;
      const updated = { ...provider, ...patch };
      if (typeof patch.apiKey === "string") updated.enabled = false;
      if (!updated.apiKey.trim()) updated.enabled = false;
      return updated;
    });
    saveProviders(next, currentUserId);
    setList(next);
    setSaved(true);
    onSaved?.();
  };

  const updateDraft = (id: ProviderId, value: string) => {
    if (!isCurrent()) return;
    setDrafts((previous) => ({ ...previous, [id]: value }));
    setRemoving(null);
  };

  const applyKey = (id: ProviderId) => {
    if (!isCurrent()) return;
    const value = drafts[id]?.trim();
    if (!value) return;
    update(id, { apiKey: value });
    setDrafts((previous) => ({ ...previous, [id]: "" }));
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
        <span aria-live="polite">{activeCount + " aktiv"}</span>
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
          const draftKey = scopeReady ? (drafts[provider.id] ?? "") : "";
          const hasKey = provider.apiKey.trim().length > 0;
          const keyField = (
            <div className="alo-provider-key-editor">
              <label className="alo-provider-field">
                <span>{hasKey ? "Neuer API-Schlüssel" : "API-Schlüssel"}</span>
                <input
                  type="password"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={draftKey}
                  maxLength={500}
                  disabled={!scopeReady}
                  onChange={(event) => updateDraft(provider.id, event.target.value)}
                  placeholder={hasKey ? "Schlüssel bleibt verborgen" : "Schlüssel eingeben"}
                  aria-label={isGemini ? "Google Gemini API-Key" : "OpenRouter API-Key"}
                />
              </label>
              <div className="alo-provider-actions">
                <button
                  type="button"
                  disabled={!scopeReady || !draftKey.trim()}
                  onClick={() => applyKey(provider.id)}
                >
                  Schlüssel übernehmen
                </button>
                {draftKey && (
                  <button type="button" onClick={() => updateDraft(provider.id, "")}>
                    Abbrechen
                  </button>
                )}
                {hasKey && (
                  <button
                    type="button"
                    disabled={!scopeReady}
                    onClick={() => setRemoving(provider.id)}
                  >
                    Schlüssel entfernen
                  </button>
                )}
              </div>
              {draftKey && (
                <p className="alo-provider-save">
                  Übernahme speichert den neuen Schlüssel inaktiv. Aktiviere ihn erst nach Prüfung
                  deines Tarifs.
                </p>
              )}
              {hasKey && removing === provider.id && scopeReady && (
                <div className="alo-provider-detail">
                  <p>Schlüssel aus diesem Tab entfernen?</p>
                  <div className="alo-provider-actions">
                    <button type="button" onClick={() => setRemoving(null)}>
                      Abbrechen
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!isCurrent()) return;
                        update(provider.id, { apiKey: "" });
                        updateDraft(provider.id, "");
                        setRemoving(null);
                      }}
                    >
                      Entfernen bestätigen
                    </button>
                  </div>
                </div>
              )}
            </div>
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
                  <h4 aria-level={compactRoute ? 3 : undefined}>{title}</h4>
                  <p role="status">
                    {!scopeReady
                      ? "Kontozustand wird geladen"
                      : !hasKey
                        ? "Kein Schlüssel"
                        : provider.enabled
                          ? "Eingerichtet · API-Zugriff nicht geprüft"
                          : "Schlüssel hinterlegt · inaktiv"}
                  </p>
                </div>
                <label className="alo-provider-switch">
                  <input
                    role={compactRoute ? "switch" : undefined}
                    type="checkbox"
                    aria-label={provider.label + " aktivieren"}
                    checked={isProviderReady(provider)}
                    disabled={!scopeReady || !hasKey}
                    onChange={(event) => update(provider.id, { enabled: event.target.checked })}
                  />
                  <span aria-hidden={compactRoute || undefined}>{compactRoute ? "" : "Aktiv"}</span>
                </label>
              </div>
              <p className="alo-provider-save">
                {isGemini
                  ? "Tarif und Restkontingent nicht bestätigt."
                  : "Free-Router · persönliches Restkontingent unbekannt."}
              </p>
              {!compactRoute && keyField}
              {isGemini ? (
                <label className="alo-provider-field">
                  <span>Gemini-Modus</span>
                  <select
                    aria-label="Gemini-Modus"
                    value={provider.model}
                    disabled={!scopeReady}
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
                      {provider.apiKey.trim()
                        ? "API-Schlüssel verwalten"
                        : "API-Schlüssel hinzufügen"}
                    </span>
                    <ChevronRight size={15} aria-hidden="true" />
                  </summary>
                  {keyField}
                </details>
              )}
              {catalogEntry && (
                <details className="alo-provider-disclosure">
                  <summary>
                    Modelle, API-Key & Preise <ChevronRight size={15} aria-hidden="true" />
                  </summary>
                  <div className="alo-provider-detail">
                    <p>{catalogEntry.summary}</p>
                    <p>{catalogEntry.freeAccess}</p>
                    <ul>
                      {catalogEntry.models
                        .filter((model) => MODEL_FACTS[model])
                        .map((model) => (
                          <li key={model}>
                            <strong>{MODEL_FACTS[model].name}</strong>
                            <br />
                            Verfügbar:{" "}
                            {isProviderReady(provider) ? "ja" : "erst mit aktivem Schlüssel"}
                            <br />
                            Kann: {MODEL_FACTS[model].can}
                            <br />
                            Kosten: {MODEL_FACTS[model].cost}
                          </li>
                        ))}
                    </ul>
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
      <p className="alo-provider-save" role="status">
        {saved
          ? "Änderung für diesen Tab übernommen."
          : "Schlüssel werden erst nach Übernahme gespeichert; Modell und Aktivierung gelten sofort."}
      </p>
      <details className="alo-provider-disclosure">
        <summary>
          Schlüssel, Datenschutz & Kosten <ChevronRight size={15} aria-hidden="true" />
        </summary>
        <div className="alo-provider-detail">
          <p>
            Der Schlüssel bleibt getrennt nach Konto im Arbeitsspeicher. Er wird nicht in
            localStorage oder sessionStorage gespeichert. Abmelden, Kontowechsel, Neuladen oder
            Schließen des Tabs entfernt ihn. Der Schlüssel wird erst nach Übernahme gespeichert.
            Aktivieren ist danach ein eigener Schritt.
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
