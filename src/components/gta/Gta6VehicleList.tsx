import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { GTA6_GOALS } from "@/lib/gta6-completion";
import { gta6GoalValue, toggleGta6SpottedVehicle } from "@/lib/gta6-guide";
import type { Gta6Progress } from "@/lib/gta6-progress";
import {
  GTA6_VEHICLE_GROUPS,
  GTA6_VEHICLE_MODELS,
  vehiclePaint,
  vehicleSearchKey,
} from "@/lib/gta6-vehicles";
import { CheckRow, Meter } from "./gta6-parts";
import type { Gta6Mutate } from "./gta6-sections";
import { VehicleArt } from "./VehicleArt";

const goal = GTA6_GOALS.find(({ id }) => id === "vehicles")!;

/** Alle bekannten Modelle nach Klasse zum Abhaken. Zählt für 100 % und die Trophäen mit. */
export function Gta6VehicleList({
  progress,
  mutate,
}: {
  progress: Gta6Progress;
  mutate: Gta6Mutate;
}) {
  const [query, setQuery] = useState("");
  const seen = new Set(progress.guide.vehicles);
  const value = gta6GoalValue(progress, goal);
  const words = vehicleSearchKey(query).split(" ").filter(Boolean);
  const groups = GTA6_VEHICLE_GROUPS.map((group) => ({
    ...group,
    hits: group.models.filter((model) =>
      words.every((word) => vehicleSearchKey(`${model} ${group.label}`).includes(word)),
    ),
  })).filter(({ hits }) => hits.length > 0);
  const found = groups.reduce((sum, { hits }) => sum + hits.length, 0);

  return (
    <div className="gta-stack">
      <div className="gta-panel gta-vehicle-total">
        <p>
          <strong>
            {value} von {goal.target}
          </strong>{" "}
          Fahrzeugen für 100 % gescannt
        </p>
        <Meter value={value} max={goal.target} />
      </div>
      <label className="sr-only" htmlFor="gta6-vehicle-search">
        Fahrzeugliste durchsuchen
      </label>
      <input
        id="gta6-vehicle-search"
        type="search"
        className="gta-search"
        placeholder={`${GTA6_VEHICLE_MODELS.length} Modelle durchsuchen`}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <p role="status" className="gta-note">
        {words.length === 0 ? "" : found === 1 ? "1 Modell" : `${found} Modelle`}
      </p>
      <div className="gta-chapter-list">
        {groups.map(({ label, className, models, hits }) => {
          const done = models.filter((model) => seen.has(model)).length;
          return (
            <details
              // Eine Suche klappt die Treffer auf, danach ist wieder alles zu.
              key={`${label}-${words.length > 0}`}
              className="gta-panel"
              open={words.length > 0 || undefined}
            >
              <summary className="alo-disclosure-summary gta-class-summary">
                <VehicleArt className={className} paint={vehiclePaint(label)} />
                <span className="alo-disclosure-label">
                  <strong>{label}</strong>
                </span>
                <span className="alo-disclosure-meta">
                  {done}/{models.length}
                </span>
              </summary>
              <ul className="gta-rows gta-rows-wide">
                {hits.map((model) => (
                  <li key={model}>
                    <CheckRow
                      done={seen.has(model)}
                      onToggle={() => mutate((draft) => toggleGta6SpottedVehicle(draft, model))}
                      title={model}
                    />
                  </li>
                ))}
              </ul>
            </details>
          );
        })}
      </div>
      <p className="gta-note">
        Einsatz- und Nutzfahrzeuge, etwa Polizeiwagen, stehen hier nicht einzeln. Zähle sie unter{" "}
        <Link to="/gta6" hash="collections">
          100 %
        </Link>{" "}
        mit.
      </p>
    </div>
  );
}
