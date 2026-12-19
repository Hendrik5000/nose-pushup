import { useState } from "react";
import {
  addGta6Collectible,
  GTA6_COLLECTIBLE_CATEGORIES,
  removeGta6Collectible,
  toggleGta6Collectible,
  type Gta6Progress,
} from "@/lib/gta6-progress";
import type { Gta6Mutate } from "./gta6-sections";

type Gta6CollectionsProps = {
  progress: Gta6Progress;
  mutate: Gta6Mutate;
};

export function Gta6Collections({ progress, mutate }: Gta6CollectionsProps) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState<string>(GTA6_COLLECTIBLE_CATEGORIES[0]);
  const found = progress.collectibles.filter((entry) => entry.found).length;

  return (
    <div className="space-y-4">
      <section
        aria-label="Sammelobjekt hinzufügen"
        className="rounded-2xl border border-border bg-card p-4"
      >
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Sammelobjekt hinzufügen
        </h2>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <label className="sr-only" htmlFor="gta6-collectible-name">
            Name
          </label>
          <input
            id="gta6-collectible-name"
            className="min-h-11 w-full flex-1 rounded-xl border border-border bg-background px-3 text-sm"
            placeholder="Name, z. B. Paket am Pier"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <label className="sr-only" htmlFor="gta6-collectible-category">
            Kategorie
          </label>
          <select
            id="gta6-collectible-category"
            className="min-h-11 rounded-xl border border-border bg-background px-3 text-sm"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            {GTA6_COLLECTIBLE_CATEGORIES.map((entry) => (
              <option key={entry} value={entry}>
                {entry}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!name.trim()}
            onClick={() => {
              mutate((draft) => addGta6Collectible(draft, name, category));
              setName("");
            }}
            className="min-h-11 rounded-xl bg-fuchsia-600 px-4 text-sm font-semibold text-white hover:bg-fuchsia-500 disabled:opacity-50"
          >
            Hinzufügen
          </button>
        </div>
      </section>

      <div className="h-2 overflow-hidden rounded-full bg-muted" role="presentation">
        <div
          className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-fuchsia-500"
          style={{
            width: `${progress.collectibles.length === 0 ? 0 : Math.round((found / progress.collectibles.length) * 100)}%`,
          }}
        />
      </div>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {found} von {progress.collectibles.length} Sammelobjekten gefunden.
      </p>

      {progress.collectibles.length === 0 ? (
        <p className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">
          <svg aria-hidden="true" viewBox="0 0 180 90" className="mx-auto mb-3 w-36">
            {["#4a759d", "#769d80", "#c57961"].map((fill, i) => (
              <g
                key={fill}
                transform={`translate(${22 + i * 40} 12) rotate(${(i - 1) * 15} 28 34)`}
              >
                <rect
                  width="54"
                  height="66"
                  rx="9"
                  fill={fill}
                  stroke="var(--studio-panel)"
                  strokeWidth="3"
                />
                <path d="M27 12L33 27L46 33L33 39L27 54L21 39L8 33L21 27Z" fill="#fff1d2" />
              </g>
            ))}
          </svg>
          Noch nichts eingetragen. Trage Sammelobjekte ein, die du im Spiel suchst.
        </p>
      ) : (
        <ul className="space-y-2">
          {progress.collectibles.map((entry) => (
            <li
              key={entry.id}
              className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3"
            >
              <input
                id={`gta6-collectible-${entry.id}`}
                type="checkbox"
                checked={entry.found}
                onChange={() => mutate((draft) => toggleGta6Collectible(draft, entry.id))}
                className="h-5 w-5 accent-cyan-500"
              />
              <label htmlFor={`gta6-collectible-${entry.id}`} className="flex-1 text-sm">
                {entry.name}{" "}
                <span className="ml-1 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                  {entry.category}
                </span>
              </label>
              <button
                type="button"
                aria-label={`Sammelobjekt ${entry.name} löschen`}
                onClick={() => mutate((draft) => removeGta6Collectible(draft, entry.id))}
                className="min-h-11 px-2 text-sm text-muted-foreground hover:text-rose-500"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
