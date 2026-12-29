import { useEffect, useState } from "react";
import { getAloOwner, getAloOwnerEpoch } from "@/lib/alo-store";
import {
  readMiraPersonalTemplates,
  saveMiraPersonalTemplate,
  removeMiraPersonalTemplate,
  personalTemplateManifest,
  type MiraPersonalTemplate,
} from "@/lib/mira-personal-templates";
import type { MarketplaceAuthoredManifest } from "@/lib/marketplace-authoring";

export function MiraPersonalTemplates({
  userId,
  manifest,
  disabled,
  onUse,
}: {
  userId: string;
  manifest?: MarketplaceAuthoredManifest;
  disabled: boolean;
  onUse: (id: string, epoch: number) => boolean;
}) {
  const [epoch] = useState(getAloOwnerEpoch);
  const [rows, setRows] = useState<MiraPersonalTemplate[]>([]);
  const [name, setName] = useState(manifest?.name ?? "");
  const [message, setMessage] = useState("");
  const [removeId, setRemoveId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      setRows(readMiraPersonalTemplates(userId, epoch));
      setReady(true);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Vorlagen nicht verfügbar.");
    }
  }, [userId, epoch]);
  useEffect(() => {
    setName(manifest?.name ?? "");
    setRemoveId(null);
  }, [manifest]);
  if (getAloOwner() !== userId || getAloOwnerEpoch() !== epoch) return null;
  let eligible = false;
  try {
    if (manifest) {
      personalTemplateManifest(manifest);
      eligible = true;
    }
  } catch {
    // Invalid manifests must not be offered as a reusable template.
    eligible = false;
  }
  const mutate = (action: () => MiraPersonalTemplate[], success: string) => {
    try {
      setRows(action());
      setMessage(success);
      setRemoveId(null);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Vorlagen konnten nicht gespeichert werden.");
    }
  };
  return (
    <details className="mi-pg-versions">
      <summary>Meine Vorlagen · {rows.length}</summary>
      <p className="text-xs text-muted-foreground">
        Nur auf diesem Gerät. Es wird die App-Struktur gespeichert, keine Testeingaben oder
        Berechtigungen.
      </p>
      {eligible && manifest && (
        <div className="mt-2 space-y-2">
          <label className="block text-xs" htmlFor="mira-template-name">
            Vorlagenname
          </label>
          <input
            id="mira-template-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={48}
            className="w-full rounded-xl border bg-background p-3 text-sm"
            disabled={disabled || !ready}
          />
          <button
            type="button"
            className="mi-pg-secondary"
            disabled={disabled || !ready || !name.trim()}
            onClick={() =>
              mutate(
                () => saveMiraPersonalTemplate(userId, epoch, name, manifest),
                "Vorlage gespeichert.",
              )
            }
          >
            App als Vorlage speichern
          </button>
        </div>
      )}
      {!rows.length && (
        <p className="text-xs text-muted-foreground">Noch keine eigenen Vorlagen.</p>
      )}
      <ul>
        {rows.map((row) => (
          <li key={row.id}>
            <span>
              <strong>{row.name}</strong>
              <small>{row.manifest.name}</small>
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={disabled || !ready}
                onClick={() => {
                  if (onUse(row.id, epoch)) setMessage("Neuer privater Entwurf erstellt.");
                }}
              >
                Verwenden
              </button>
              {removeId === row.id ? (
                <>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      mutate(
                        () => removeMiraPersonalTemplate(userId, epoch, row.id),
                        "Vorlage entfernt.",
                      )
                    }
                  >
                    Entfernen bestätigen
                  </button>
                  <button type="button" onClick={() => setRemoveId(null)}>
                    Abbrechen
                  </button>
                </>
              ) : (
                <button type="button" disabled={disabled} onClick={() => setRemoveId(row.id)}>
                  Entfernen …
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {message && (
        <p className="text-xs" role="status">
          {message}
        </p>
      )}
    </details>
  );
}
