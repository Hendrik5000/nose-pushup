import { useState } from "react";
import { groupAloApps, suggestAloDockFolders } from "@/lib/alo-app-sections";
import { Folder, Pencil, Plus } from "lucide-react";
import {
  ALO_FOLDER_LIMIT,
  ALO_FOLDER_NAME_LIMIT,
  type AloDockFolder,
} from "@/lib/alo-dock-folders";

type Option = { id: string; label: string };

export function AloDockFolderEditor({
  apps,
  folders,
  pins,
  onSave,
  onPin,
  onDelete,
}: {
  apps: readonly Option[];
  folders: readonly AloDockFolder[];
  pins: readonly string[];
  onSave: (folder: { id?: string; label: string; apps: string[] }) => void;
  onPin: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const [draft, setDraft] = useState<{ id?: string; label: string; apps: string[] } | null>(null);
  const [removing, setRemoving] = useState(false);
  const suggestions = folders.length < ALO_FOLDER_LIMIT ? suggestAloDockFolders(apps, folders) : [];

  return (
    <details className="alo-folder-editor alo-fold">
      <summary>App-Ordner</summary>
      {!draft ? (
        <div className="alo-folder-actions">
          {folders.map((folder) => (
            <div className="alo-folder-action" key={folder.id}>
              <span>
                <Folder aria-hidden="true" /> {folder.label}
              </span>
              {!pins.includes(folder.id) && (
                <button
                  type="button"
                  aria-label={folder.label + " ins Dock"}
                  onClick={() => onPin(folder.id)}
                >
                  <Plus aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                aria-label={folder.label + " bearbeiten"}
                onClick={() => setDraft(folder)}
              >
                <Pencil aria-hidden="true" />
              </button>
            </div>
          ))}
          {suggestions.length > 0 && (
            <div className="alo-folder-suggestions">
              <p>Vorgeschlagene Themenordner</p>
              <div>
                {suggestions.map((suggestion) => (
                  <button type="button" key={suggestion.label} onClick={() => setDraft(suggestion)}>
                    <Folder aria-hidden="true" size={16} /> {suggestion.label}
                  </button>
                ))}
              </div>
              <small>Auswählen, bei Bedarf anpassen und speichern.</small>
            </div>
          )}
          {folders.length < ALO_FOLDER_LIMIT && (
            <button type="button" onClick={() => setDraft({ label: "", apps: [] })}>
              Ordner erstellen
            </button>
          )}
        </div>
      ) : (
        <form
          className="alo-folder-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (!draft.label.trim() || !draft.apps.length) return;
            onSave(draft);
            setDraft(null);
          }}
        >
          <label>
            Ordnername
            <input
              required
              value={draft.label}
              maxLength={ALO_FOLDER_NAME_LIMIT}
              onChange={(event) => setDraft({ ...draft, label: event.target.value })}
            />
          </label>
          <fieldset>
            <legend>Apps auswählen</legend>
            {groupAloApps(apps).map((section) => (
              <div
                className="alo-folder-category"
                role="group"
                key={section.id}
                aria-label={section.label}
              >
                <p className="alo-folder-category-heading">{section.label}</p>
                {section.apps.map((app) => (
                  <label className="alo-folder-option" key={app.id}>
                    <input
                      type="checkbox"
                      checked={draft.apps.includes(app.id)}
                      onChange={(event) => {
                        setDraft({
                          ...draft,
                          apps: event.target.checked
                            ? [...draft.apps, app.id]
                            : draft.apps.filter((id) => id !== app.id),
                        });
                      }}
                    />
                    {app.label}
                  </label>
                ))}
              </div>
            ))}
          </fieldset>
          <div className="alo-folder-action">
            <button type="submit" disabled={!draft.label.trim() || draft.apps.length === 0}>
              Speichern
            </button>
            <button
              type="button"
              onClick={() => {
                setDraft(null);
                setRemoving(false);
              }}
            >
              Abbrechen
            </button>
          </div>
          {draft.id && !removing && (
            <button type="button" onClick={() => setRemoving(true)}>
              Ordner löschen
            </button>
          )}
          {draft.id && removing && (
            <div>
              <p>Nur der Ordner wird gelöscht. Deine Apps bleiben erhalten.</p>
              <button
                type="button"
                onClick={() => {
                  if (draft.id) onDelete(draft.id);
                  setDraft(null);
                  setRemoving(false);
                }}
              >
                Löschen bestätigen
              </button>
            </div>
          )}
        </form>
      )}
    </details>
  );
}
