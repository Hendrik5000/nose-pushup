import { useEffect, useRef, useState } from "react";
import type { DockAccountSnapshot } from "@/lib/dock-account-snapshot";
import {
  createNewsDockAccountSync,
  NEWS_DOCK_V2_ENABLED,
  type NewsDockPreview,
} from "@/lib/news-dock-account-sync";

function LayoutSummary({ title, value }: { title: string; value: DockAccountSnapshot | null }) {
  return (
    <div className="min-w-0 rounded-lg bg-secondary px-3 py-2">
      <p className="font-medium">{title}</p>
      {value ? (
        <dl className="mt-1 break-words text-muted-foreground">
          <dt>Dock</dt>
          <dd>{value.pins.join(", ") || "Leer"}</dd>
          {value.folders.map((folder) => (
            <div key={folder.id}>
              <dt>{folder.label}</dt>
              <dd>{folder.apps.join(", ")}</dd>
            </div>
          ))}
          <dt>Geräteprofile</dt>
          <dd>
            {value.profiles.separate ? "Getrennt" : "Gemeinsam"}
            {value.profiles.phone && ` · Mobil: ${value.profiles.phone.join(", ") || "Leer"}`}
            {value.profiles.wide && ` · Breit: ${value.profiles.wide.join(", ") || "Leer"}`}
          </dd>
          {value.profiles.named.map((profile) => (
            <div key={profile.id}>
              <dt>{profile.name}</dt>
              <dd>{profile.pins.join(", ") || "Leer"}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-muted-foreground">Nicht gespeichert</p>
      )}
    </div>
  );
}

type Props = {
  owner: string;
  local: DockAccountSnapshot;
  apply: (value: DockAccountSnapshot) => boolean;
  enabled?: boolean;
};
type Action = "adopt" | "save" | "restore";
const button = "min-h-11 rounded-xl border border-border px-3";

/** Deliberate, independent V2 import/export; never runs a read from an effect. */
export function NewsDockAccountPanel({
  owner,
  local,
  apply,
  enabled = NEWS_DOCK_V2_ENABLED,
}: Props) {
  const [sync] = useState(() => createNewsDockAccountSync(owner, enabled));
  const [preview, setPreview] = useState<NewsDockPreview | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);

  async function inspect() {
    setBusy(true);
    setPreview(null);
    setAction(null);
    setNotice("");
    const result = await sync.read();
    if (!active.current) return;
    if (result.status === "ready") setPreview(result.preview);
    else setNotice("Konto-Dock mit Alo News ist derzeit nicht sicher verfügbar.");
    setBusy(false);
  }

  async function confirm() {
    if (!preview || !action || busy) return;
    setBusy(true);
    setAction(null);
    setPreview(null);
    const result =
      action === "restore"
        ? await sync.restore(preview, (value) => active.current && apply(value))
        : action === "adopt"
          ? await sync.adopt(preview, local)
          : await sync.save(preview, local);
    if (!active.current) return;
    setNotice(
      result.status === "saved"
        ? "Die neue Konto-Anordnung wurde bestätigt. Das bisherige Konto-Dock bleibt erhalten."
        : result.status === "restored"
          ? "Die Konto-Anordnung wurde auf diesem Gerät übernommen."
          : "Nicht bestätigt. Bitte Anordnungen erneut prüfen, bevor du es wieder versuchst.",
    );
    setBusy(false);
  }

  return (
    <section className="rounded-xl border border-border p-3 text-xs" aria-label="News-Dock-Konto">
      {!enabled ? (
        <p>
          Geräteübergreifendes News-Dock noch nicht verfügbar. Deine Anordnungen bleiben erhalten.
        </p>
      ) : (
        <>
          <p>Das neue Konto-Dock ist getrennt von deinem bisherigen Konto-Dock.</p>
          <button type="button" className={`mt-2 ${button}`} disabled={busy} onClick={inspect}>
            Konto-Anordnungen prüfen
          </button>
          {preview && (
            <div className="mt-2 space-y-2">
              <LayoutSummary title="Dieses Gerät" value={local} />
              <LayoutSummary title="Bisheriges Konto-Dock" value={preview.legacy?.value ?? null} />
              <LayoutSummary title="Neues Konto-Dock" value={preview.news?.value ?? null} />
              {action ? (
                <>
                  <p>
                    {action === "restore"
                      ? "Die neue Konto-Anordnung ersetzt die separate lokale Anordnung."
                      : "Die angezeigte Geräte-Anordnung wird im neuen Konto-Dock gespeichert."}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={button} onClick={confirm} disabled={busy}>
                      Übernehmen bestätigen
                    </button>
                    <button type="button" className={button} onClick={() => setAction(null)}>
                      Abbrechen
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={button}
                    onClick={() => setAction(preview.news ? "save" : "adopt")}
                  >
                    {preview.news
                      ? "Geräte-Anordnung im neuen Konto speichern"
                      : "Neues Konto-Dock anlegen"}
                  </button>
                  {preview.news && (
                    <button type="button" className={button} onClick={() => setAction("restore")}>
                      Neues Konto-Dock auf diesem Gerät nutzen
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
          <p role="status" className="mt-2">
            {busy ? "Wird geprüft …" : notice}
          </p>
        </>
      )}
    </section>
  );
}
