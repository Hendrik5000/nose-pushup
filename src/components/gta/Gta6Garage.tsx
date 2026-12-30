import { useId, useRef, useState } from "react";
import { Check, ChevronDown, Ellipsis, Plus, Sparkles } from "lucide-react";
import { LineField } from "@/components/alo/AloLineField";
import {
  formatGta6Date,
  formatGta6Money,
  GTA6_VEHICLE_CLASSES,
  parseGta6Amount,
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
  type Gta6OwnedVehicle,
} from "@/lib/gta6-progress";
import { clearGaragePhotos } from "@/lib/gta6-garage-media";
import {
  filterGarageVehicles,
  sameGarageName,
  type GarageTuningFilter,
} from "@/lib/gta6-garage-filter";
import { gta6VehicleClassOf, searchGta6Vehicles, vehiclePaint } from "@/lib/gta6-vehicles";
import { SectionBanner, Segments } from "./gta6-parts";
import { Gta6GaragePoster } from "./Gta6GaragePoster";
import { Gta6GaragePhotoShelf } from "./Gta6GaragePhotoShelf";
import { Gta6VehicleList } from "./Gta6VehicleList";
import { VehicleArt } from "./VehicleArt";
import type { Gta6Mutate } from "./gta6-sections";
import type { Gta6Progress } from "@/lib/gta6-progress";

type Gta6GarageProps = {
  userId: string;
  progress: Gta6Progress;
  mutate: Gta6Mutate;
};

const views = [
  ["garage", "Meine Garage"],
  ["list", "Fahrzeugliste"],
] as const;

export function Gta6Garage({ userId, progress, mutate }: Gta6GarageProps) {
  const [view, setView] = useState<(typeof views)[number][0]>("garage");
  return (
    <div className="gta-stack">
      <SectionBanner
        title="Garage"
        value={
          progress.garage.length === 0
            ? "Noch leer"
            : `${progress.garage.length === 1 ? "1 Fahrzeug" : `${progress.garage.length} Fahrzeuge`} im Besitz`
        }
        region="port-gellhorn"
        phase="dawn"
      />
      <Segments label="Garage oder Liste" options={views} value={view} onChange={setView} />
      {view === "list" && <Gta6VehicleList progress={progress} mutate={mutate} />}
      {/* Bleibt eingehängt, damit ein Foto beim Umschalten fertig gespeichert wird. */}
      <div className="gta-stack" hidden={view !== "garage"}>
        <OwnGarage userId={userId} progress={progress} mutate={mutate} />
      </div>
    </div>
  );
}

function OwnGarage({ userId, progress, mutate }: Gta6GarageProps) {
  const [name, setName] = useState("");
  const [className, setClassName] = useState<Gta6VehicleClass>("Sportwagen");
  const [price, setPrice] = useState("");
  const [busyPhotos, setBusyPhotos] = useState<Record<string, boolean>>({});
  const [removing, setRemoving] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [tuning, setTuning] = useState<GarageTuningFilter>("all");
  const suggestions = searchGta6Vehicles(name, 5).filter((hit) => hit.name !== name);
  const duplicates = sameGarageName(progress.garage, name);
  const matching = filterGarageVehicles(progress.garage, query, category, tuning);
  const matchingIds = new Set(matching.map((vehicle) => vehicle.id));
  const hasFilters = Boolean(query.trim() || category || tuning !== "all");

  /** Kennt die Fahrzeugliste das Modell, steht die Klasse schon fest. */
  function rename(value: string) {
    setName(value);
    const known = gta6VehicleClassOf(value);
    if (known) setClassName(known);
  }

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
    if (!name.trim()) return;
    if (
      duplicates.length > 0 &&
      !window.confirm("Ein gleichnamiges Fahrzeug existiert bereits. Weiteres Exemplar hinzufügen?")
    ) {
      return;
    }
    const cost = Math.max(0, parseGta6Amount(price));
    mutate((draft) => recordGta6VehiclePurchase(draft, { name, className, price: cost }));
    setName("");
    setPrice("");
  };

  return (
    <>
      <div className="gta-panel gta-garage-tools">
        <details className="alo-disclosure">
          <summary className="alo-disclosure-summary">
            <span className="inline-flex items-center gap-2">
              <Sparkles size={17} aria-hidden="true" /> Garagenposter
            </span>
            <ChevronDown size={16} aria-hidden="true" />
          </summary>
          <Gta6GaragePoster userId={userId} vehicles={progress.garage} />
        </details>
        <details className="alo-disclosure" open={progress.garage.length === 0 || undefined}>
          <summary className="alo-disclosure-summary">
            <span className="inline-flex items-center gap-2">
              <Plus size={17} aria-hidden="true" /> Fahrzeug hinzufügen
            </span>
            <ChevronDown size={16} aria-hidden="true" />
          </summary>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <label className="sr-only" htmlFor="gta6-vehicle-name">
              Fahrzeugname
            </label>
            <input
              id="gta6-vehicle-name"
              className="min-h-11 w-full flex-1 rounded-xl border border-border bg-background px-3 text-sm"
              placeholder="Name, zum Beispiel Banshee"
              value={name}
              autoComplete="off"
              onChange={(event) => rename(event.target.value)}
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
              className="min-h-11 rounded-full bg-foreground px-4 text-sm font-semibold text-background disabled:opacity-50"
            >
              {duplicates.length ? "Weiteres Exemplar" : "Hinzufügen"}
            </button>
          </div>
          {suggestions.length > 0 && (
            <div className="gta-chips" role="group" aria-label="Vorschläge aus der Fahrzeugliste">
              {suggestions.map((hit) => (
                <button key={hit.name} type="button" onClick={() => rename(hit.name)}>
                  {hit.name}
                </button>
              ))}
            </div>
          )}
          {duplicates.length > 0 && (
            <div className="mt-2 space-y-1 rounded-xl bg-muted/50 p-3 text-xs" role="status">
              <p>Namensgleiche Einträge: {duplicates.length}. Ein weiteres Exemplar ist möglich.</p>
              <ul className="text-muted-foreground">
                {duplicates.slice(0, 3).map((vehicle) => (
                  <li key={vehicle.id} className="break-words">
                    {vehicle.name} · {vehicle.className} · {formatGta6Date(vehicle.purchaseDate)}
                  </li>
                ))}
              </ul>
              {duplicates.length > 3 && <p>+{duplicates.length - 3} weitere</p>}
            </div>
          )}
        </details>
      </div>

      {progress.garage.length === 0 && (
        <div className="gta-panel gta-empty">
          <VehicleArt className="Sportwagen" paint="var(--accent)" />
          <p>Trage dein erstes Fahrzeug ein. Fotos, Tuning und Verlauf gehören dazu.</p>
        </div>
      )}

      {progress.garage.length > 0 && (
        <div className="space-y-2">
          <label className="sr-only" htmlFor="gta6-garage-search">
            Garage durchsuchen
          </label>
          <input
            id="gta6-garage-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Fahrzeuge suchen"
            className="min-h-11 w-full rounded-full bg-muted px-4 text-sm"
          />
          <details className="alo-disclosure">
            <summary className="alo-disclosure-summary">
              <span>Filter {hasFilters ? "· aktiv" : ""}</span>
              <ChevronDown size={16} aria-hidden="true" />
            </summary>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <label className="space-y-1 text-xs">
                <span>Klasse</span>
                <select
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                  className="block min-h-11 w-full rounded-xl bg-muted px-3 text-sm"
                >
                  <option value="">Alle Klassen</option>
                  {GTA6_VEHICLE_CLASSES.map((entry) => (
                    <option key={entry} value={entry}>
                      {entry}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-xs">
                <span>Tuning</span>
                <select
                  value={tuning}
                  onChange={(event) => setTuning(event.target.value as GarageTuningFilter)}
                  className="block min-h-11 w-full rounded-xl bg-muted px-3 text-sm"
                >
                  <option value="all">Alle Fahrzeuge</option>
                  <option value="open">Tuning offen</option>
                  <option value="complete">Tuning fertig</option>
                </select>
              </label>
            </div>
          </details>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <p role="status">
              {matching.length} von {progress.garage.length} Fahrzeugen
            </p>
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setCategory("");
                  setTuning("all");
                }}
                className="min-h-11 rounded-full px-3 font-medium text-foreground hover:bg-muted"
              >
                Filter zurücksetzen
              </button>
            )}
          </div>
          {matching.length === 0 && (
            <p className="rounded-xl bg-muted/50 p-3 text-sm">Keine passenden Fahrzeuge.</p>
          )}
        </div>
      )}

      {removeError && (
        <p role="alert" className="text-sm text-destructive">
          {removeError}
        </p>
      )}
      <div className="gta-garage-list">
        {progress.garage.map((vehicle) => (
          <article
            key={vehicle.id}
            hidden={!matchingIds.has(vehicle.id)}
            aria-label={vehicle.name}
            className={matchingIds.has(vehicle.id) ? "gta-panel gta-car" : "hidden"}
          >
            <div className="flex min-w-0 items-start justify-between gap-2 px-2">
              <div className="min-w-0">
                <h3 className="break-words text-lg font-semibold">{vehicle.name}</h3>
                <p className="mt-1 break-words text-sm text-muted-foreground">
                  {vehicle.className} · {formatGta6Money(vehicle.purchasePrice)} ·{" "}
                  {formatGta6Date(vehicle.purchaseDate)}
                </p>
              </div>
              <details className="relative shrink-0">
                <summary
                  aria-label={`Optionen für ${vehicle.name}`}
                  className="grid min-h-11 min-w-11 cursor-pointer list-none place-items-center rounded-lg hover:bg-muted"
                >
                  <Ellipsis size={22} aria-hidden="true" />
                </summary>
                <div className="absolute right-0 z-10 rounded-xl bg-card p-1 shadow-lg">
                  <button
                    type="button"
                    disabled={Boolean(removing) || busyPhotos[vehicle.id]}
                    onClick={() => void deleteVehicle(vehicle.id, vehicle.name)}
                    className="min-h-11 whitespace-nowrap rounded-lg px-3 text-sm text-destructive hover:bg-muted disabled:opacity-50"
                  >
                    Fahrzeug entfernen
                  </button>
                </div>
              </details>
            </div>

            <Gta6GaragePhotoShelf
              userId={userId}
              vehicleId={vehicle.id}
              name={vehicle.name}
              removing={removing === vehicle.id}
              onBusy={(busy) => setBusyPhotos((previous) => ({ ...previous, [vehicle.id]: busy }))}
              fallback={
                <div className="gta-car-art">
                  <VehicleArt className={vehicle.className} paint={vehiclePaint(vehicle.id)} />
                </div>
              }
            />
            <details className="mt-2">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-lg px-2 text-sm hover:bg-muted">
                <span className="font-semibold">Tuning</span>
                <span className="flex items-center gap-2 text-muted-foreground">
                  {GTA6_TUNING_AREAS.filter((area) => vehicle.tuningDone.includes(area)).length} von{" "}
                  {GTA6_TUNING_AREAS.length} erledigt
                  <ChevronDown size={16} aria-hidden="true" />
                </span>
              </summary>
              <ul className="grid gap-1 sm:grid-cols-2">
                {GTA6_TUNING_AREAS.map((area) => {
                  const done = vehicle.tuningDone.includes(area);
                  return (
                    <li key={area}>
                      <button
                        type="button"
                        aria-pressed={done}
                        onClick={() => mutate((draft) => toggleGta6Tuning(draft, vehicle.id, area))}
                        className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-sm hover:bg-muted"
                      >
                        <span
                          className="grid size-5 shrink-0 place-items-center rounded-md bg-muted"
                          aria-hidden="true"
                        >
                          {done && <Check size={15} />}
                        </span>
                        {area}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </details>
            <VehicleHistory vehicle={vehicle} mutate={mutate} />
          </article>
        ))}
      </div>
    </>
  );
}

function VehicleHistory({ vehicle, mutate }: { vehicle: Gta6OwnedVehicle; mutate: Gta6Mutate }) {
  const id = useId();
  const editor = useRef<HTMLDetailsElement>(null);
  const [kind, setKind] = useState<Gta6VehicleHistoryKind>("Notiz");
  const [note, setNote] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  return (
    <section aria-label={`Historie von ${vehicle.name}`} className="mt-4 space-y-2">
      <details className="alo-disclosure">
        <summary className="alo-disclosure-summary">
          <span>Historie</span>
          <span className="inline-flex items-center gap-2 text-muted-foreground">
            {vehicle.history.length} {vehicle.history.length === 1 ? "Eintrag" : "Einträge"}
            <ChevronDown size={16} aria-hidden="true" />
          </span>
        </summary>
        {vehicle.history.length ? (
          <ul className="space-y-2 text-sm text-muted-foreground">
            {(showHistory ? vehicle.history : vehicle.history.slice(0, 6)).map((entry, index) => (
              <li key={`${entry.date}-${index}`} className="break-words">
                <span className="font-medium text-foreground">{entry.kind}</span>
                {" · "}
                {entry.note}
                <span className="block text-xs">{formatGta6Date(entry.date)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Noch keine Einträge.</p>
        )}
        {vehicle.history.length > 6 && (
          <button
            type="button"
            aria-expanded={showHistory}
            onClick={() => setShowHistory((previous) => !previous)}
            className="min-h-11 rounded-full px-3 text-xs font-medium hover:bg-muted"
          >
            {showHistory ? "Weniger anzeigen" : `Weitere ${vehicle.history.length - 6} Einträge`}
          </button>
        )}
        <details ref={editor}>
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg px-2 text-sm font-medium hover:bg-muted">
            <Plus size={17} aria-hidden="true" /> Eintrag hinzufügen
          </summary>
          <form
            className="mt-2 flex min-w-0 flex-col gap-2 sm:flex-row"
            onSubmit={(event) => {
              event.preventDefault();
              if (!note.trim()) return;
              mutate((draft) => addGta6VehicleHistory(draft, vehicle.id, kind, note));
              setNote("");
              if (editor.current) {
                editor.current.open = false;
                editor.current.querySelector("summary")?.focus();
              }
            }}
          >
            <label className="sr-only" htmlFor={id + "-kind"}>
              Eintragstyp
            </label>
            <select
              id={id + "-kind"}
              className="min-h-11 min-w-0 rounded-lg bg-muted px-3 text-sm"
              value={kind}
              onChange={(event) => setKind(event.target.value as Gta6VehicleHistoryKind)}
            >
              {GTA6_VEHICLE_HISTORY_KINDS.map((entry) => (
                <option key={entry} value={entry}>
                  {entry}
                </option>
              ))}
            </select>
            <label className="sr-only" htmlFor={id + "-note"}>
              Beschreibung
            </label>
            <LineField
              id={id + "-note"}
              className="min-h-11 min-w-0 flex-1 rounded-lg bg-muted px-3 text-sm"
              placeholder="Was möchtest du festhalten?"
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
            <button
              type="submit"
              disabled={!note.trim()}
              className="min-h-11 rounded-lg bg-foreground px-4 text-sm font-medium text-background disabled:opacity-50"
            >
              Eintragen
            </button>
          </form>
        </details>
      </details>
    </section>
  );
}
