import { useEffect, useState, useSyncExternalStore } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  checkMyGeminiAccountAccess,
  deleteMyMiraAccountKey,
  getMiraAccountKeyStatus,
  saveMyMiraAccountKey,
  setMyMiraAccountKeyEnabled,
} from "@/lib/mira-account-keys.functions";
import {
  getProviderVaultStatus,
  setProviderVaultStatus,
  subscribeProviderMemory,
  getProviderMemoryRevision,
} from "@/lib/ai-provider-memory";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import { ChevronRight, ExternalLink, ShieldCheck } from "lucide-react";
import "./ai-provider-settings.css";
import { MiraModelCatalog } from "./MiraModelCatalog";
import {
  DEFAULT_PROVIDERS,
  GEMINI_MODEL_LABELS,
  MODEL_FACTS,
  SUPPORTED_PROVIDER_CATALOG,
  isSupportedProvider,
  isProviderReady,
  hasProviderCredential,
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
  const [pending, setPending] = useState(false);
  const [cloudMessage, setCloudMessage] = useState("");
  const [geminiAccessMessage, setGeminiAccessMessage] = useState("");
  const checkGeminiAccess = useServerFn(checkMyGeminiAccountAccess);
  const loadAccountKeys = useServerFn(getMiraAccountKeyStatus);
  const saveAccountKey = useServerFn(saveMyMiraAccountKey);
  const deleteAccountKey = useServerFn(deleteMyMiraAccountKey);
  const enableAccountKey = useServerFn(setMyMiraAccountKeyEnabled);
  const memoryRevision = useSyncExternalStore(
    subscribeProviderMemory,
    getProviderMemoryRevision,
    getProviderMemoryRevision,
  );
  const vault = getProviderVaultStatus(currentUserId);
  const vaultAvailable = vault?.available === true;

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
    setPending(false);
    setCloudMessage("");
    setGeminiAccessMessage("");
    if (getAloOwner() !== currentUserId || getAloOwnerEpoch() !== ownerEpoch) {
      setLoadedScope(null);
      setList(DEFAULT_PROVIDERS);
      return;
    }
    setList(loadProviders(currentUserId));
    setLoadedScope({ userId: currentUserId, epoch: ownerEpoch });
  }, [currentUserId, ownerEpoch]);

  useEffect(() => {
    if (scopeReady && getAloOwner() === currentUserId && getAloOwnerEpoch() === ownerEpoch)
      setList(loadProviders(currentUserId));
  }, [scopeReady, currentUserId, ownerEpoch, memoryRevision]);

  const update = (id: ProviderId, patch: Partial<ProviderConfig>) => {
    if (!isSupportedProvider(id) || !isCurrent()) return;
    if (id === "google") setGeminiAccessMessage("");
    const next = visibleList.map((provider) => {
      if (provider.id !== id) return provider;
      const updated = { ...provider, ...patch };
      if (typeof patch.apiKey === "string") updated.enabled = false;
      if (!hasProviderCredential(updated)) updated.enabled = false;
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

  const refreshAccountVault = async () => {
    if (!isCurrent() || !currentUserId || pending) return;
    setPending(true);
    setCloudMessage("");
    const revision = getProviderMemoryRevision();
    try {
      const status = await loadAccountKeys({ data: { expectedUserId: currentUserId } });
      if (!isCurrent()) return;
      if (revision === getProviderMemoryRevision()) {
        setProviderVaultStatus(currentUserId, status);
      }
    } catch {
      if (isCurrent()) {
        setCloudMessage("Kontospeicher konnte nicht geprüft werden. Bitte erneut versuchen.");
      }
    } finally {
      if (isCurrent()) setPending(false);
    }
  };

  const accountAction = async (
    id: ProviderId,
    operation: "save" | "delete" | "enable" | "disable",
  ) => {
    if (!isCurrent() || !currentUserId || !vaultAvailable || pending || !isSupportedProvider(id))
      return;
    const value = drafts[id]?.trim();
    if (operation === "save" && !value) return;
    if (id === "google") setGeminiAccessMessage("");
    setPending(true);
    setCloudMessage("");
    try {
      const expectedUserId = currentUserId;
      const status =
        operation === "save"
          ? await saveAccountKey({ data: { expectedUserId, provider: id, key: value! } })
          : operation === "delete"
            ? await deleteAccountKey({ data: { expectedUserId, provider: id } })
            : await enableAccountKey({
                data: { expectedUserId, provider: id, enabled: operation === "enable" },
              });
      if (!isCurrent()) return;
      const row = status.providers.find((p) => p.provider === id);
      if (
        !status.available ||
        (operation === "delete" ? Boolean(row) : !row) ||
        ((operation === "enable" || operation === "disable" || operation === "save") &&
          row?.enabled !== (operation === "enable"))
      ) {
        throw new Error("Die Kontospeicherung konnte noch nicht bestätigt werden.");
      }
      if (operation === "save" || operation === "delete") {
        saveProviders(
          loadProviders(currentUserId).map((p) =>
            p.id === id ? { ...p, apiKey: "", enabled: false } : p,
          ),
          currentUserId,
        );
        setDrafts((previous) => ({ ...previous, [id]: "" }));
        setRemoving(null);
      }
      setProviderVaultStatus(currentUserId, status);
      setList(loadProviders(currentUserId));
      setCloudMessage(
        operation === "save"
          ? "Verschlüsselt im Alo-Konto gespeichert · inaktiv."
          : operation === "delete"
            ? "Schlüssel aus deinem Alo-Konto entfernt."
            : operation === "enable"
              ? "Für dein Alo-Konto aktiviert."
              : "Für dein Alo-Konto deaktiviert.",
      );
      onSaved?.();
    } catch {
      if (isCurrent())
        setCloudMessage("Kontospeicherung konnte nicht bestätigt werden. Bitte erneut versuchen.");
    } finally {
      if (isCurrent()) setPending(false);
    }
  };

  const inspectStoredGeminiAccess = async (model: string) => {
    if (!isCurrent() || !currentUserId || !vaultAvailable || pending) return;
    if (!vault?.providers.some((p) => p.provider === "google" && p.enabled)) return;
    setPending(true);
    setGeminiAccessMessage("");
    const stillCurrent = () =>
      isCurrent() && loadProviders(currentUserId).find((p) => p.id === "google")?.model === model;
    try {
      const result = await checkGeminiAccess({ data: { expectedUserId: currentUserId, model } });
      if (stillCurrent()) setGeminiAccessMessage(result.message);
    } catch {
      if (stillCurrent())
        setGeminiAccessMessage("Der gespeicherte Gemini-Key konnte nicht geprüft werden.");
    } finally {
      if (isCurrent()) setPending(false);
    }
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
        Persönliche Schlüssel kannst du in diesem Tab oder verschlüsselt in deinem Konto speichern.
        An den Anbieter geht erst etwas, wenn du bewusst eine Anfrage sendest oder den Modellkatalog
        abrufst.
      </p>
      {currentUserId && !vaultAvailable && (
        <div className="alo-provider-detail">
          <p role="status">
            {vault?.unavailableReason === "not-enabled"
              ? "Verschlüsselte Kontospeicherung ist auf diesem Server noch nicht freigeschaltet."
              : vault?.unavailableReason === "server-not-configured"
                ? "Der verschlüsselte Kontospeicher ist serverseitig noch nicht vollständig eingerichtet."
                : vault?.unavailableReason === "unreachable"
                  ? "Der verschlüsselte Kontospeicher ist gerade nicht erreichbar."
                  : "Kontospeicherung konnte noch nicht bestätigt werden."}{" "}
            Tab-Schlüssel gehen beim Neuladen verloren.
          </p>
          <div className="alo-provider-actions">
            <button
              type="button"
              disabled={!scopeReady || pending}
              onClick={() => void refreshAccountVault()}
            >
              Kontospeicher erneut prüfen
            </button>
          </div>
        </div>
      )}
      {vault?.shared.available && (
        <p className="alo-provider-save" role="status">
          OpenRouter Free (Alo) · standardmäßig kostenlos · {vault.shared.remaining} von{" "}
          {vault.shared.limit} gemeinsamen Tagesanfragen beim letzten Abgleich verfügbar.
        </p>
      )}
      <div className="alo-provider-list">
        {available.map((provider) => {
          const isGemini = provider.id === "google";
          const catalogEntry = SUPPORTED_PROVIDER_CATALOG.find((entry) => entry.id === provider.id);
          const title = isGemini ? "Google Gemini" : "OpenRouter Free";
          const draftKey = scopeReady ? (drafts[provider.id] ?? "") : "";
          const hasKey = hasProviderCredential(provider);
          const storedInAccount = provider.accountStored === true;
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
                  Schlüssel nur in diesem Tab übernehmen
                </button>
                {vaultAvailable && (
                  <button
                    type="button"
                    disabled={!scopeReady || pending || !draftKey.trim()}
                    onClick={() => void accountAction(provider.id, "save")}
                  >
                    Verschlüsselt im Konto speichern
                  </button>
                )}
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
                    {storedInAccount ? "Kontoschlüssel entfernen" : "Schlüssel entfernen"}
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
                  <p>
                    {storedInAccount
                      ? "Schlüssel aus deinem Alo-Konto und diesem Tab entfernen?"
                      : "Schlüssel aus diesem Tab entfernen?"}
                  </p>
                  <div className="alo-provider-actions">
                    <button type="button" onClick={() => setRemoving(null)}>
                      Abbrechen
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!isCurrent()) return;
                        if (storedInAccount) {
                          void accountAction(provider.id, "delete");
                          return;
                        }
                        update(provider.id, { apiKey: "" });
                        updateDraft(provider.id, "");
                        setRemoving(null);
                      }}
                      disabled={pending}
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
                    {storedInAccount && " · verschlüsselt im Konto"}
                  </p>
                </div>
                <label className="alo-provider-switch">
                  <input
                    role={compactRoute ? "switch" : undefined}
                    type="checkbox"
                    aria-label={provider.label + " aktivieren"}
                    checked={isProviderReady(provider)}
                    disabled={!scopeReady || !hasKey || pending}
                    onChange={(event) => {
                      if (storedInAccount && !provider.apiKey.trim())
                        void accountAction(
                          provider.id,
                          event.target.checked ? "enable" : "disable",
                        );
                      else update(provider.id, { enabled: event.target.checked });
                    }}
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
              {isGemini &&
                vaultAvailable &&
                storedInAccount &&
                vault?.providers.some((p) => p.provider === "google" && p.enabled) && (
                  <div className="alo-provider-detail">
                    <div className="alo-provider-actions">
                      <button
                        type="button"
                        disabled={!scopeReady || pending}
                        onClick={() => void inspectStoredGeminiAccess(provider.model)}
                      >
                        Gemini-API-Zugriff prüfen
                      </button>
                    </div>
                    <p className="alo-provider-save">
                      Prüft nur die Modellmetadaten bei Google, ohne KI-Antwort.
                    </p>
                    {geminiAccessMessage && <p role="status">{geminiAccessMessage}</p>}
                  </div>
                )}
              {compactRoute && (
                <details className="alo-provider-disclosure alo-provider-secret">
                  <summary>
                    <span>{hasKey ? "API-Schlüssel verwalten" : "API-Schlüssel hinzufügen"}</span>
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
                            {isProviderReady(provider)
                              ? "lokal freigegeben · API-Zugriff nicht geprüft"
                              : "erst mit aktivem Schlüssel"}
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
      <MiraModelCatalog
        key={`${currentUserId ?? "none"}:${ownerEpoch}`}
        ownerId={currentUserId}
        ownerEpoch={ownerEpoch}
        scopeReady={scopeReady}
        providers={visibleList}
      />
      <p className="alo-provider-save" role="status">
        {cloudMessage ||
          (saved
            ? "Änderung für diesen Tab übernommen."
            : "Schlüssel werden erst nach Übernahme gespeichert; Modell und Aktivierung gelten sofort.")}
      </p>
      <details className="alo-provider-disclosure">
        <summary>
          Schlüssel, Datenschutz & Kosten <ChevronRight size={15} aria-hidden="true" />
        </summary>
        <div className="alo-provider-detail">
          <p>
            Tab-Schlüssel bleiben im Arbeitsspeicher und gehen beim Neuladen oder Abmelden verloren.
            Die freiwillige Kontospeicherung verwendet einen verschlüsselten serverseitigen Tresor;
            andere Konten und Admins können deinen Schlüssel weder ansehen noch benutzen. Der
            Schlüssel kommt nicht aus dem Tresor zurück in den Browser. Speichern und Aktivieren
            sind getrennte Schritte.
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
          <p>
            OpenRouter Free ist optional. Andere Anbieter bleiben für die Generierung serverseitig
            gesperrt; ihre Modellmetadaten kannst du separat abrufen.
          </p>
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
