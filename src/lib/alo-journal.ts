export type Memory = { id: string; place: string; date: string; text: string; photo: string };
export function validMemory(value: unknown): value is Memory {
  if (!value || typeof value !== "object") return false;
  const x = value as Memory;
  return (
    typeof x.id === "string" &&
    x.id.length > 0 &&
    typeof x.place === "string" &&
    x.place.trim().length > 0 &&
    x.place.length <= 100 &&
    typeof x.date === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(x.date) &&
    Number.isFinite(Date.parse(x.date)) &&
    new Date(x.date).toISOString().slice(0, 10) === x.date &&
    typeof x.text === "string" &&
    x.text.length <= 1500 &&
    typeof x.photo === "string" &&
    x.photo.length <= 600000 &&
    (!x.photo || /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(x.photo))
  );
}
export function annualMemories(items: readonly Memory[], today: string) {
  return items
    .filter((m) => m.date.slice(0, 4) === today.slice(0, 4) && m.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date));
}
