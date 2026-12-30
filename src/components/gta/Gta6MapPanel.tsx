import { useState } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { X } from "lucide-react";
import { LineField } from "@/components/alo/AloLineField";
import { AloDisclosureSummary } from "@/components/alo/AloDisclosureSummary";
import { GTA6_REGIONS, gta6RegionOf, mapPlace } from "@/lib/gta6-places";
import {
  addGta6Marker,
  GTA6_MARKER_CATEGORIES,
  removeGta6Marker,
  type Gta6Progress,
} from "@/lib/gta6-progress";
import { GTA6_CHAPTERS } from "@/lib/gta6-story";
import { LeonidaMap } from "./LeonidaMap";
import { PlaceExplorer } from "./PlaceExplorer";
import type { Gta6Mutate } from "./gta6-sections";

type Gta6MapPanelProps = {
  progress: Gta6Progress;
  mutate: Gta6Mutate;
};

export function Gta6MapPanel({ progress, mutate }: Gta6MapPanelProps) {
  const place = useRouterState({ select: (state) => mapPlace("#" + state.location.hash) });
  const navigate = useNavigate();
  const region = gta6RegionOf(place);
  const chapters = GTA6_CHAPTERS.filter((chapter) => chapter.region === region?.slug);
  const counts: Record<string, number> = {};
  for (const marker of progress.markers)
    if (marker.region) counts[marker.region] = (counts[marker.region] ?? 0) + 1;

  const select = (name: string) =>
    void navigate({
      to: "/gta6",
      hash: name === place ? "map" : `map?place=${encodeURIComponent(name)}`,
      replace: true,
      resetScroll: false,
    });

  return (
    <div className="gta-stack">
      <h2 className="sr-only">Karte von Leonida</h2>
      <div className="gta-map-columns">
        <div className="gta-map-side">
          <LeonidaMap selected={region?.slug ?? null} counts={counts} onSelect={select} />
          <p role="status" className="gta-note">
            {region
              ? chapters.length > 0
                ? `${region.name}: Hier spielt vor allem ${chapters.map(({ number }) => `Kapitel ${number}`).join(" und ")}.`
                : `${region.name} ausgewählt.`
              : "Tippe ein Gebiet an, um mehr zu sehen."}
          </p>
        </div>
        <div className="gta-map-side">
          <PlaceExplorer initialQuery={place} />
          <Markers progress={progress} mutate={mutate} current={region?.slug ?? ""} />
        </div>
      </div>
    </div>
  );
}

function Markers({ progress, mutate, current }: Gta6MapPanelProps & { current: string }) {
  const [label, setLabel] = useState("");
  const [category, setCategory] = useState<string>(GTA6_MARKER_CATEGORIES[0]);
  const [note, setNote] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const region = picked ?? current;
  return (
    <details className="gta-panel">
      <AloDisclosureSummary
        title="Eigene Markierungen"
        meta={progress.markers.length || undefined}
      />
      <form
        className="gta-form"
        aria-label="Markierung anlegen"
        onSubmit={(event) => {
          event.preventDefault();
          if (!label.trim()) return;
          mutate((draft) => addGta6Marker(draft, label, category, note, region));
          setLabel("");
          setNote("");
        }}
      >
        <label className="sr-only" htmlFor="gta6-marker-label">
          Ort
        </label>
        <input
          id="gta6-marker-label"
          placeholder="Ort, zum Beispiel Hafenkran"
          value={label}
          onChange={(event) => setLabel(event.target.value)}
        />
        <label className="sr-only" htmlFor="gta6-marker-note">
          Notiz
        </label>
        <LineField
          id="gta6-marker-note"
          placeholder="Notiz (optional)"
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        <label className="sr-only" htmlFor="gta6-marker-region">
          Gebiet
        </label>
        <select
          id="gta6-marker-region"
          value={region}
          onChange={(event) => setPicked(event.target.value)}
        >
          <option value="">Ohne Gebiet</option>
          {GTA6_REGIONS.map(({ slug, name }) => (
            <option key={slug} value={slug}>
              {name}
            </option>
          ))}
        </select>
        <label className="sr-only" htmlFor="gta6-marker-category">
          Kategorie
        </label>
        <select
          id="gta6-marker-category"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
        >
          {GTA6_MARKER_CATEGORIES.map((entry) => (
            <option key={entry} value={entry}>
              {entry}
            </option>
          ))}
        </select>
        <button type="submit" className="gta-primary" disabled={!label.trim()}>
          Hinzufügen
        </button>
      </form>
      {progress.markers.length === 0 ? (
        <p className="gta-note">Merke dir hier Orte, zu denen du zurück möchtest.</p>
      ) : (
        <ul className="gta-rows">
          {progress.markers.map((marker) => {
            const where = GTA6_REGIONS.find(({ slug }) => slug === marker.region)?.name;
            return (
              <li key={marker.id} className="gta-row-with-action">
                <div className="gta-row">
                  <span className="gta-row-text">
                    <span className="gta-row-title">{marker.label}</span>
                    <small>
                      {[marker.category, where, marker.note].filter(Boolean).join(" · ")}
                    </small>
                  </span>
                </div>
                <button
                  type="button"
                  className="gta-icon-button"
                  aria-label={`Markierung ${marker.label} löschen`}
                  onClick={() => mutate((draft) => removeGta6Marker(draft, marker.id))}
                >
                  <X size={17} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </details>
  );
}
