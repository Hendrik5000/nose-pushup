import { ALO_TOOLS } from "./tool-registry.ts";

const ids = ["max", "plates", "warmup", "race", "metronome", "wheel"] as const;
function normalize(s: string) {
  return s.toLocaleLowerCase("de-DE").replace(/ü/g, "ue").replace(/ä/g, "ae").replace(/ö/g, "oe");
}

// Only explicit requests can add a local Mira action. Spotlight also accepts a bare name.
export function trainingAction(input: unknown, search = false) {
  if (typeof input !== "string" || input.length > 120) return null;
  const query = normalize(
    input
      .trim()
      .replace(/[.!?]$/, "")
      .replace(/\s+/g, " "),
  );
  const open =
    /^(?:bitte )?oeffne (?:mir )?(?:(?:das|die) )?(.+)$/.exec(query) ??
    /^(.+) (?:bitte )?oeffnen$/.exec(query);
  if (!open && !search) return null;
  const id = ids.find((key) => normalize(ALO_TOOLS[key].name) === (open?.[1] ?? query));
  if (!id) return null;
  const { name, hint } = ALO_TOOLS[id];
  return { id, label: name + " öffnen", reply: name + " · " + hint };
}
