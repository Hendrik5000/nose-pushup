export type WatchBrand = "galaxy" | "apple" | "pixel" | "fitbit" | "garmin" | "other";

export const WATCH_BRANDS: Array<{
  id: WatchBrand;
  label: string;
  hint: string;
  storeUrl?: string;
}> = [
  {
    id: "galaxy",
    label: "Galaxy Watch",
    hint: "Samsung Health → Health Connect",
  },
  {
    id: "apple",
    label: "Apple Watch",
    hint: "Apple Health teilen / Export",
  },
  {
    id: "pixel",
    label: "Pixel Watch",
    hint: "Google Health / Fitbit",
  },
  {
    id: "fitbit",
    label: "Fitbit",
    hint: "Fitbit App → Health Connect",
  },
  {
    id: "garmin",
    label: "Garmin",
    hint: "Garmin Connect Export",
  },
  { id: "other", label: "Andere", hint: "Manuell oder CSV-Import" },
];
