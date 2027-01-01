import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getAloOwner, getAloOwnerEpoch } from "@/lib/alo-store";
import type { ProviderConfig } from "@/lib/ai-providers";
import { GEMINI_MODEL_LABELS } from "@/lib/ai-providers";
import {
  MIRA_CATALOG_PROVIDERS,
  type MiraCatalogProvider,
  type MiraCatalogRequest,
  type MiraCatalogResult,
} from "@/lib/mira-model-catalog";
import { refreshMyMiraModelCatalog } from "@/lib/mira-model-catalog.functions";
import { MiraPaidConsentPreview } from "./MiraPaidConsentPreview";

const names: Record<MiraCatalogProvider, string> = {
  google: "Google Gemini",
  openrouter: "OpenRouter",
  anthropic: "Anthropic Claude · nur Katalog",
  openai: "OpenAI · nur Katalog",
};
const statusText = {
  unauthorized: "API-Zugriff abgelehnt. Bitte prüfe deinen eigenen Schlüssel.",
  "rate-limited": "Der Anbieter begrenzt gerade Modellabfragen. Versuche es später erneut.",
  unavailable: "Der Modellkatalog konnte nicht sicher gelesen werden. Bitte versuche es erneut.",
};

export function MiraModelCatalog({
  ownerId,
  ownerEpoch,
  scopeReady,
  providers,
}: {
  ownerId: string | null;
  ownerEpoch: number;
  scopeReady: boolean;
  providers: ProviderConfig[];
}) {
  const refresh = useServerFn(refreshMyMiraModelCatalog);
  const [provider, setProvider] = useState<MiraCatalogProvider>("google");
  const [once, setOnce] = useState("");
  const [result, setResult] = useState<MiraCatalogResult | null>(null);
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState(false);
  const generation = useRef(0);
  const current = () =>
    scopeReady &&
    ownerId !== null &&
    getAloOwner() === ownerId &&
    getAloOwnerEpoch() === ownerEpoch;
  const catalogOnly = provider === "anthropic" || provider === "openai";
  const config = providers.find((p) => p.id === provider);
  // One-time keys never pass through the existing provider store or account vault.
  const credential: MiraCatalogRequest["credential"] | null = catalogOnly
    ? once.trim()
      ? { source: "once", key: once.trim() }
      : null
    : config?.enabled && config.apiKey.trim() && !config.useSharedFree
      ? { source: "tab", key: config.apiKey.trim() }
      : config?.enabled &&
          config.accountStored &&
          config.accountOwner === ownerId &&
          !config.useSharedFree
        ? { source: "account" }
        : null;

  const fetchCatalog = async () => {
    if (!current() || !ownerId || !credential || pending) return;
    const token = ++generation.current;
    setOnce("");
    setQuery("");
    setResult(null);
    setPending(true);
    try {
      const next = await refresh({
        data: { expectedUserId: ownerId, provider, credential },
      });
      if (current() && generation.current === token) setResult(next);
    } catch {
      if (current() && generation.current === token) setResult({ status: "unavailable" });
    } finally {
      if (current() && generation.current === token) setPending(false);
    }
  };

  const filtered =
    current() && result?.status === "ok"
      ? result.models.filter((model) =>
          (model.name + " " + model.id).toLocaleLowerCase().includes(query.toLocaleLowerCase()),
        )
      : [];

  return (
    <section className="alo-provider-card" aria-label="Aktueller Modellkatalog">
      <div className="alo-provider-card-head">
        <div>
          <h4>Aktueller Modellkatalog</h4>
          <p>Direkt aus der API des Anbieters, ohne KI-Antwort.</p>
        </div>
      </div>
      <label className="alo-provider-field">
        <span>Anbieter für Modellabfrage</span>
        <select
          value={provider}
          disabled={!scopeReady}
          onChange={(event) => {
            if (!current()) return;
            generation.current++;
            setProvider(event.target.value as MiraCatalogProvider);
            setOnce("");
            setPending(false);
            setResult(null);
            setQuery("");
          }}
        >
          {MIRA_CATALOG_PROVIDERS.map((id) => (
            <option key={id} value={id}>
              {names[id]}
            </option>
          ))}
        </select>
      </label>
      {catalogOnly ? (
        <label className="alo-provider-field">
          <span>Eigener API-Schlüssel · nur einmalig für Modellabfrage</span>
          <input
            type="password"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-label="Einmaliger Katalog-API-Schlüssel"
            value={current() ? once : ""}
            maxLength={500}
            disabled={!current() || pending}
            onChange={(event) => setOnce(event.target.value)}
          />
        </label>
      ) : (
        !credential && (
          <p className="alo-provider-save">
            Aktiviere zuerst einen eigenen Anbieter-Schlüssel. Der gemeinsame
            OpenRouter-Free-Schlüssel wird hierbei nicht verwendet.
          </p>
        )
      )}
      <p className="alo-provider-save">
        {catalogOnly
          ? "Der einmalige Schlüssel wird nicht gespeichert und nur an diesen Anbieter weitergeleitet. Antworten und kostenpflichtige Nutzung bleiben in Mira gesperrt."
          : "Der aktive eigene Schlüssel wird ausschließlich zur Abfrage der Modellmetadaten verwendet."}{" "}
        Keine automatische Modellauswahl oder Generierung.
      </p>
      <div className="alo-provider-actions">
        <button
          type="button"
          disabled={!current() || !credential || pending}
          onClick={() => void fetchCatalog()}
        >
          {pending ? "Modelle werden gelesen …" : "Modelle aktuell abrufen"}
        </button>
      </div>
      {(provider === "anthropic" || provider === "openai") && (
        <MiraPaidConsentPreview provider={provider} />
      )}
      {current() &&
        result &&
        (result.status !== "ok" ? (
          <p role="status">{statusText[result.status]}</p>
        ) : (
          <div className="alo-provider-detail">
            <p role="status">
              {result.models.length} Modelle laut API
              {result.truncated ? " · begrenzter Auszug" : ""}. Ein Eintrag bestätigt weder
              Generierungsrechte noch tatsächliche Kosten.
            </p>
            <label className="alo-provider-field">
              <span>Modelle suchen</span>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            {filtered.length === 0 && <p>Keine passenden Modelle gefunden.</p>}
            <ul>
              {filtered.map((model) => {
                const enabled =
                  (provider === "google" &&
                    model.id !== "auto" &&
                    Object.hasOwn(GEMINI_MODEL_LABELS, model.id)) ||
                  (provider === "openrouter" && model.id === "openrouter/free");
                return (
                  <li key={model.id}>
                    <strong>{model.name}</strong>
                    <br />
                    <code style={{ overflowWrap: "anywhere" }}>{model.id}</code>
                    <br />
                    {enabled
                      ? "In Mira lokal freigegeben"
                      : "Nur im Katalog · nicht für Mira-Antworten freigegeben"}
                    <br />
                    {model.capabilities.length > 0 && (
                      <>
                        API-Metadaten: {model.capabilities.join(", ")}
                        <br />
                      </>
                    )}
                    {model.price === "free-reported"
                      ? "Katalog meldet kostenlose Texteingabe/-ausgabe; weitere Kosten und Limits unbekannt"
                      : model.price === "priced"
                        ? "Katalog meldet kostenpflichtige Textnutzung"
                        : "Kosten und Kontingent unbekannt"}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
    </section>
  );
}
