/** Read-only, local filtering of existing GTA garage entries. */
import type { Gta6OwnedVehicle } from "./gta6-progress";
import { GTA6_TUNING_AREAS } from "./gta6-progress";

export type GarageTuningFilter = "all" | "open" | "complete";

function searchKey(value: string) {
  return value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export function sameGarageName(vehicles: readonly Gta6OwnedVehicle[], name: string) {
  const key = searchKey(name);
  return key ? vehicles.filter((vehicle) => searchKey(vehicle.name) === key) : [];
}

export function filterGarageVehicles(
  vehicles: readonly Gta6OwnedVehicle[],
  query: string,
  category: string,
  tuning: GarageTuningFilter,
) {
  const words = searchKey(query).split(" ").filter(Boolean);
  return vehicles.filter((vehicle) => {
    const searchable = searchKey(`${vehicle.name} ${vehicle.className}`);
    const complete = GTA6_TUNING_AREAS.every((area) => vehicle.tuningDone.includes(area));
    return (
      (!category || vehicle.className === category) &&
      (tuning === "all" || (tuning === "complete" ? complete : !complete)) &&
      words.every((word) => searchable.includes(word))
    );
  });
}
