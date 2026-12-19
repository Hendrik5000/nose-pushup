import { useState } from "react";
import { ChevronRight, MapPin } from "lucide-react";
import { useRouterState } from "@tanstack/react-router";
import { mapPlace } from "@/lib/gta6-places";
import { PlaceExplorer } from "./PlaceExplorer";
import {
  addGta6Marker,
  GTA6_MARKER_CATEGORIES,
  removeGta6Marker,
  type Gta6Progress,
} from "@/lib/gta6-progress";
import type { Gta6Mutate } from "./gta6-sections";

type Gta6MapPanelProps = {
  progress: Gta6Progress;
  mutate: Gta6Mutate;
};

export function Gta6MapPanel({ progress, mutate }: Gta6MapPanelProps) {
  const place = useRouterState({ select: (state) => mapPlace("#" + state.location.hash) });
  const [label, setLabel] = useState("");
  const [category, setCategory] = useState<string>(GTA6_MARKER_CATEGORIES[0]);
  const [note, setNote] = useState("");

  return (
    <div className="space-y-4">
      <PlaceExplorer initialQuery={place} />
      <details className="alo-gta-marker-fold">
        <summary>
          <MapPin size={16} aria-hidden="true" />
          <span>Eigene Markierungen</span>
          <span className="gta-marker-count">{progress.markers.length}</span>
          <ChevronRight size={16} aria-hidden="true" />
        </summary>
        <div className="space-y-3 px-1 pt-3">
          <p role="note" className="text-sm text-muted-foreground">
            Deine Ortsnotizen bleiben lokal. Dies ist keine eingebettete Spielkarte.
          </p>

          <section
            aria-label="Markierung anlegen"
            className="rounded-2xl border border-border bg-card p-4"
          >
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              Kartenmarkierung anlegen
            </h2>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <label className="sr-only" htmlFor="gta6-marker-label">
                Ort
              </label>
              <input
                id="gta6-marker-label"
                className="min-h-11 w-full flex-1 rounded-xl border border-border bg-background px-3 text-sm"
                placeholder="Ort, z. B. Hafenkran"
                value={label}
                onChange={(event) => setLabel(event.target.value)}
              />
              <label className="sr-only" htmlFor="gta6-marker-category">
                Kategorie
              </label>
              <select
                id="gta6-marker-category"
                className="min-h-11 rounded-xl border border-border bg-background px-3 text-sm"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
              >
                {GTA6_MARKER_CATEGORIES.map((entry) => (
                  <option key={entry} value={entry}>
                    {entry}
                  </option>
                ))}
              </select>
              <label className="sr-only" htmlFor="gta6-marker-note">
                Notiz
              </label>
              <input
                id="gta6-marker-note"
                className="min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm sm:w-48"
                placeholder="Notiz (optional)"
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
              <button
                type="button"
                disabled={!label.trim()}
                onClick={() => {
                  mutate((draft) => addGta6Marker(draft, label, category, note));
                  setLabel("");
                  setNote("");
                }}
                className="alo-gta-marker-add min-h-11 rounded-xl bg-secondary px-4 text-sm font-semibold disabled:opacity-50"
              >
                Hinzufügen
              </button>
            </div>
          </section>

          {progress.markers.length === 0 ? (
            <p className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">
              Noch keine Markierungen.
            </p>
          ) : (
            <ul className="space-y-2">
              {progress.markers.map((marker) => (
                <li
                  key={marker.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card p-3"
                >
                  <div>
                    <p className="text-sm font-medium">
                      <span className="mr-2 rounded-full bg-cyan-500/15 px-2 py-0.5 text-xs text-foreground">
                        {marker.category}
                      </span>
                      {marker.label}
                    </p>
                    {marker.note && (
                      <p className="mt-0.5 text-xs text-muted-foreground">{marker.note}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label={`Markierung ${marker.label} löschen`}
                    onClick={() => mutate((draft) => removeGta6Marker(draft, marker.id))}
                    className="min-h-11 px-2 text-sm text-muted-foreground hover:text-rose-500"
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </details>
    </div>
  );
}
