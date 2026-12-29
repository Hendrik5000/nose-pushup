import { Link } from "@tanstack/react-router";
import { CodeXml, ListChecks, MessageCircle } from "lucide-react";
import { useEffect, useState, useSyncExternalStore, type CSSProperties } from "react";
import { getWorkingModes, subscribeWorkingModes, type MiraMode } from "@/lib/mira-modes";
import "./mira-modes.css";

const MODES = [
  { id: "mira", label: "Mira", to: "/ai", Icon: MessageCircle },
  { id: "agent", label: "Agent", to: "/mira-agent", Icon: ListChecks },
  { id: "code", label: "Code", to: "/alo-code", Icon: CodeXml },
] as const;
const placeOf = (mode: MiraMode) => MODES.findIndex(({ id }) => id === mode);

/** Every mode is a page of its own, so the mark starts where the last page left it. */
let lastPlace: number | null = null;

export function MiraModes({ active }: { active: MiraMode }) {
  const working = useSyncExternalStore(subscribeWorkingModes, getWorkingModes, getWorkingModes);
  const here = placeOf(active);
  const [place, setPlace] = useState(() => lastPlace ?? here);
  useEffect(() => {
    lastPlace = here;
    const frame = requestAnimationFrame(() => setPlace(here));
    return () => cancelAnimationFrame(frame);
  }, [here]);
  return (
    <nav
      className="mira-modes"
      aria-label="Miras Modi"
      style={{ "--place": place } as CSSProperties}
    >
      {MODES.map(({ id, label, to, Icon }) => (
        <Link key={id} to={to} aria-current={id === active ? "page" : undefined}>
          <Icon aria-hidden="true" />
          {label}
          {working.has(id) && (
            <span className="mira-modes-working">
              <span className="sr-only">arbeitet gerade</span>
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}
