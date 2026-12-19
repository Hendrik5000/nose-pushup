import { useState } from "react";
import {
  formatGta6Date,
  formatGta6Money,
  GTA6_VEHICLE_CLASSES,
  type Gta6VehicleClass,
} from "@/lib/gta6-catalog";
import {
  addGta6VehicleHistory,
  GTA6_TUNING_AREAS,
  GTA6_VEHICLE_HISTORY_KINDS,
  recordGta6VehiclePurchase,
  removeGta6Vehicle,
  toggleGta6Tuning,
  type Gta6VehicleHistoryKind,
} from "@/lib/gta6-progress";
import { clearGaragePhotos } from "@/lib/gta6-garage-media";
import { Gta6GaragePoster } from "./Gta6GaragePoster";
import { Gta6GaragePhotoShelf } from "./Gta6GaragePhotoShelf";
import type { Gta6Mutate } from "./gta6-sections";
import type { Gta6Progress } from "@/lib/gta6-progress";

type Gta6GarageProps = {
  userId: string;
  progress: Gta6Progress;
  mutate: Gta6Mutate;
};

export function Gta6Garage({ userId, progress, mutate }: Gta6GarageProps) {
  const [name, setName] = useState("");
  const [className, setClassName] = useState<Gta6VehicleClass>("Sportwagen");
  const [price, setPrice] = useState("");
  const [historyKind, setHistoryKind] = useState<Gta6VehicleHistoryKind>("Notiz");
  const [historyNote, setHistoryNote] = useState("");
  const [busyPhotos, setBusyPhotos] = useState<Record<string, boolean>>({});
  const [removing, setRemoving] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState("");

  async function deleteVehicle(id: string, label: string) {
    if (removing || busyPhotos[id]) return;
    if (!window.confirm(`${label} samt Fotos aus der Garage löschen?`)) return;
    setRemoving(id);
    setRemoveError("");
    try {
      await clearGaragePhotos(userId, [id]);
      mutate((draft) => removeGta6Vehicle(draft, id));
    } catch {
      setRemoveError("Fahrzeug und Fotos konnten nicht gelöscht werden. Versuche es erneut.");
    } finally {
      setRemoving(null);
    }
  }

  const addVehicle = () => {
    const parsedPrice = Number(price.replace(",", "."));
    mutate((draft) =>
      recordGta6VehiclePurchase(draft, {
        name,
        className,
        price: Number.isFinite(parsedPrice) ? parsedPrice : 0,
      }),
    );
    setName("");
    setPrice("");
  };

  return (
    <div className="space-y-4">
      <Gta6GaragePoster userId={userId} vehicles={progress.garage} />
      <section
        aria-label="Fahrzeug aufnehmen"
        className="rounded-2xl border border-border bg-card p-4"
      >
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Fahrzeug in die Garage aufnehmen
        </h2>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <label className="sr-only" htmlFor="gta6-vehicle-name">
            Fahrzeugname
          </label>
          <input
            id="gta6-vehicle-name"
            className="min-h-11 w-full flex-1 rounded-xl border border-border bg-background px-3 text-sm"
            placeholder="Fahrzeugname"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <label className="sr-only" htmlFor="gta6-vehicle-class">
            Klasse
          </label>
          <select
            id="gta6-vehicle-class"
            className="min-h-11 rounded-xl border border-border bg-background px-3 text-sm"
            value={className}
            onChange={(event) => setClassName(event.target.value as Gta6VehicleClass)}
          >
            {GTA6_VEHICLE_CLASSES.map((entry) => (
              <option key={entry} value={entry}>
                {entry}
              </option>
            ))}
          </select>
          <label className="sr-only" htmlFor="gta6-vehicle-price">
            Kaufpreis
          </label>
          <input
            id="gta6-vehicle-price"
            className="min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm sm:w-32"
            inputMode="decimal"
            placeholder="Preis $"
            value={price}
            onChange={(event) => setPrice(event.target.value)}
          />
          <button
            type="button"
            onClick={addVehicle}
            disabled={!name.trim()}
            className="min-h-11 rounded-xl bg-fuchsia-600 px-4 text-sm font-semibold text-white hover:bg-fuchsia-500 disabled:opacity-50"
          >
            Hinzufügen
          </button>
        </div>
      </section>

      {progress.garage.length === 0 && (
        <p className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">
          <svg aria-hidden="true" viewBox="0 0 220 86" className="mx-auto mb-4 w-44">
            <ellipse cx="110" cy="73" rx="100" ry="6" fill="currentColor" opacity=".14" />
            <path fill="#6488bc" d="M12 43l44-9 31-23h62l31 26 24 6 6 19H9z" />
            <path fill="#152643" d="M69 34l22-18h22v18zm51 0V16h26l22 18z" />
            <path stroke="#fde8ae" strokeWidth="5" d="M13 46h26" />
            {[50, 169].map((cx) => (
              <circle
                key={cx}
                cx={cx}
                cy="61"
                r="13"
                fill="#bccce4"
                stroke="#1c2335"
                strokeWidth="8"
              />
            ))}
          </svg>
          Noch kein Fahrzeug eingetragen. Trage ein, was du im Spiel besitzt – inklusive Tuning und
          Historie.
        </p>
      )}

      {removeError && (
        <p role="alert" className="text-sm text-destructive">
          {removeError}
        </p>
      )}
      {progress.garage.map((vehicle) => (
        <article key={vehicle.id} className="rounded-2xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-base font-semibold">{vehicle.name}</h3>
            <p className="text-sm text-muted-foreground">
              {vehicle.className} · {formatGta6Money(vehicle.purchasePrice)} · gekauft am{" "}
              {formatGta6Date(vehicle.purchaseDate)}
            </p>
          </div>

          <Gta6GaragePhotoShelf
            userId={userId}
            vehicleId={vehicle.id}
            name={vehicle.name}
            removing={removing === vehicle.id}
            onBusy={(busy) => setBusyPhotos((previous) => ({ ...previous, [vehicle.id]: busy }))}
          />
          <h4 className="mt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Tuning
          </h4>
          <div className="mt-2 flex flex-wrap gap-2">
            {GTA6_TUNING_AREAS.map((area) => {
              const done = vehicle.tuningDone.includes(area);
              return (
                <button
                  key={area}
                  type="button"
                  aria-pressed={done}
                  onClick={() => mutate((draft) => toggleGta6Tuning(draft, vehicle.id, area))}
                  className={
                    "min-h-11 rounded-xl border px-3 text-sm " +
                    (done
                      ? "border-cyan-400/60 bg-cyan-500/15 text-foreground"
                      : "border-border text-muted-foreground")
                  }
                >
                  {done ? "✓ " : ""}
                  {area}
                </button>
              );
            })}
          </div>

          <h4 className="mt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Historie ergänzen
          </h4>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <label className="sr-only" htmlFor={`gta6-history-kind-${vehicle.id}`}>
              Art
            </label>
            <select
              id={`gta6-history-kind-${vehicle.id}`}
              className="min-h-11 rounded-xl border border-border bg-background px-3 text-sm"
              value={historyKind}
              onChange={(event) => setHistoryKind(event.target.value as Gta6VehicleHistoryKind)}
            >
              {GTA6_VEHICLE_HISTORY_KINDS.map((entry) => (
                <option key={entry} value={entry}>
                  {entry}
                </option>
              ))}
            </select>
            <label className="sr-only" htmlFor={`gta6-history-note-${vehicle.id}`}>
              Notiz
            </label>
            <input
              id={`gta6-history-note-${vehicle.id}`}
              className="min-h-11 w-full flex-1 rounded-xl border border-border bg-background px-3 text-sm"
              placeholder="Notiz"
              value={historyNote}
              onChange={(event) => setHistoryNote(event.target.value)}
            />
            <button
              type="button"
              onClick={() => {
                mutate((draft) =>
                  addGta6VehicleHistory(draft, vehicle.id, historyKind, historyNote),
                );
                setHistoryNote("");
              }}
              disabled={!historyNote.trim()}
              className="min-h-11 rounded-xl border border-border px-4 text-sm font-medium disabled:opacity-50"
            >
              Eintragen
            </button>
          </div>

          {vehicle.history.length > 0 && (
            <ul className="mt-3 space-y-1 text-sm text-muted-foreground">
              {vehicle.history.slice(0, 6).map((entry, index) => (
                <li key={`${entry.date}-${index}`}>
                  {formatGta6Date(entry.date)} · {entry.kind}: {entry.note}
                </li>
              ))}
            </ul>
          )}

          <button
            type="button"
            disabled={Boolean(removing) || busyPhotos[vehicle.id]}
            onClick={() => void deleteVehicle(vehicle.id, vehicle.name)}
            className="mt-3 min-h-11 rounded-xl border border-rose-500/50 px-4 text-sm font-medium text-rose-500"
          >
            Fahrzeug entfernen
          </button>
        </article>
      ))}
    </div>
  );
}
