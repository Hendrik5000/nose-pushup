import { validCapsuleDay } from "./native-capsule.js";

export function nextCapsuleDay(day) {
  if (!validCapsuleDay(day)) return null;
  const date = new Date(day + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + 1);
  const next = date.toISOString().slice(0, 10);
  return validCapsuleDay(next) ? next : null;
}

/** One bounded local date selection; stale route and account callbacks never update a form. */
export async function chooseCapsuleDate({ bridge, current, now, selected }) {
  if (!current()) return { status: "stale" };
  if (typeof bridge?.chooseDate !== "function") return { status: "unsupported" };
  const day = now(),
    minimum = nextCapsuleDay(day);
  if (!minimum) return { status: "invalid" };
  const initial = validCapsuleDay(selected) && selected >= minimum ? selected : minimum;
  try {
    const value = await bridge.chooseDate(minimum, initial);
    if (!current()) return { status: "stale" };
    if (now() !== day) return { status: "invalid" };
    if (value === null) return { status: "cancelled" };
    if (!validCapsuleDay(value) || value < minimum) return { status: "invalid" };
    return { status: "ready", value };
  } catch {
    return { status: current() ? "failed" : "stale" };
  }
}
