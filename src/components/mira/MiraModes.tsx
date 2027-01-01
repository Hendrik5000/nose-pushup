import { MiraMark } from "@/components/mira/MiraMark";
import { Link } from "@tanstack/react-router";
import { Check, ChevronDown, CodeXml, ListChecks } from "lucide-react";
import { useSyncExternalStore, type ReactNode } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getWorkingModes, subscribeWorkingModes, type MiraMode } from "@/lib/mira-modes";
import "./mira-modes.css";

const MODES = [
  { id: "mira", label: "Mira", hint: "Fragen und unterhalten", to: "/ai", Icon: MiraMark },
  {
    id: "agent",
    label: "Agent",
    hint: "Plant und erledigt Aufträge",
    to: "/mira-agent",
    Icon: ListChecks,
  },
  { id: "code", label: "Code", hint: "Arbeitet am Repository", to: "/alo-code", Icon: CodeXml },
] as const;

function Working() {
  return (
    <span className="mira-modes-working">
      <span className="sr-only">arbeitet gerade</span>
    </span>
  );
}

/** The name in the head of a page is the menu to Mira's other modes, so it needs no row of its own. */
export function MiraModes({ active, name }: { active: MiraMode; name?: ReactNode }) {
  const working = useSyncExternalStore(subscribeWorkingModes, getWorkingModes, getWorkingModes);
  const here = MODES.find(({ id }) => id === active)!;
  return (
    // Not modal: the page behind a short menu stays readable and scrolls.
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger className="mira-modes">
        <span>{name ?? here.label}</span>
        <span className="sr-only">Modus wechseln</span>
        <ChevronDown aria-hidden="true" />
        {working.size > 0 && <Working />}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="center" className="mira-modes-menu">
        {MODES.map(({ id, label, hint, to, Icon }) => (
          <DropdownMenuItem key={id} asChild>
            <Link to={to} aria-current={id === active ? "page" : undefined}>
              <Icon aria-hidden="true" />
              <span>
                <strong>{label}</strong>
                <small>{hint}</small>
              </span>
              {working.has(id) && <Working />}
              {id === active && <Check aria-hidden="true" />}
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
