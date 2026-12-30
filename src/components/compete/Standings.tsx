import type { CSSProperties } from "react";
import { ArrowDown, Crown } from "lucide-react";
import { CountUp } from "@/components/alo/CountUp";
import {
  hasKnownPodium,
  hasStandingValue,
  standingOf,
  unitFor,
  type Contender,
  type Unit,
} from "@/lib/standings";
import { PersonAvatar } from "./PersonAvatar";
import "@/alo-frames.css";
import "./standings.css";

const german = (value: number) => value.toLocaleString("de-DE");

/**
 * Every ranking in Alo: the first three on a podium, everyone else below, in one list.
 * Give it a `key` that names the ranking, so the podium is built anew for another one.
 */
export function Standings({
  people,
  me,
  unit,
  ownRowId,
  own = "Du",
}: {
  people: readonly Contender[];
  me?: string | null;
  unit: Unit;
  /** The target of a link that leads to my own row. */
  ownRowId?: string;
  own?: string;
}) {
  return (
    <div className="standings">
      <ol data-podium={hasKnownPodium(people) || undefined}>
        {people.map(({ id, name, avatar, detail, value }, index) => {
          const mine = id === me;
          const known = hasStandingValue(value);
          return (
            <li
              key={id}
              id={mine ? ownRowId : undefined}
              tabIndex={mine && ownRowId ? -1 : undefined}
              data-own-row={mine || undefined}
              data-place={known && index < 3 ? index + 1 : undefined}
              style={{ "--turn": Math.min(index, 12) } as CSSProperties}
            >
              <span className="standings-number">{known ? index + 1 : "–"}</span>
              <span className="standings-picture">
                {known && index === 0 && <Crown aria-hidden="true" />}
                <PersonAvatar id={id} name={name} picture={avatar} />
              </span>
              <span className="standings-name">
                <strong>
                  {name}
                  {mine && ` · ${own}`}
                </strong>
                {detail && <small>{detail}</small>}
              </span>
              <span className="standings-value">
                <strong>{known ? <CountUp value={value} /> : "–"}</strong>
                {known && <small>{unitFor(value, unit)}</small>}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** My place and what the next one takes, both only from the numbers in the list. */
export function MyPlace({
  people,
  me,
  unit,
  href,
}: {
  people: readonly Contender[];
  me?: string | null;
  unit: Unit;
  /** Leads to my row when the list is long. */
  href?: string;
}) {
  const standing = me ? standingOf(people, me) : null;
  if (!standing) return null;
  const { place, kind, gap, other, share } = standing;
  const amount = `${german(gap)} ${unitFor(gap, unit)}`;
  const text = {
    chase: `Noch ${amount} bis Platz ${place - 1}`,
    lead: `${amount} Vorsprung vor ${other?.name}`,
    level: `Gleichauf mit ${other?.name}`,
    alone: "Noch niemand sonst in dieser Liste",
    unknown: "Abstand gerade nicht verfügbar",
  }[kind];
  const inside = (
    <>
      <span className="my-place-title">
        Dein Platz <strong>#{place}</strong>
      </span>
      <span className="my-place-text">{text}</span>
      {href && place > 3 && <ArrowDown aria-hidden="true" />}
      {kind === "chase" && (
        <span className="my-place-way" aria-hidden="true">
          <span data-fill style={{ inlineSize: `${share * 100}%` }} />
        </span>
      )}
    </>
  );
  return href ? (
    <a className="my-place" href={href} data-first={place === 1 || undefined}>
      {inside}
    </a>
  ) : (
    <div className="my-place" data-first={place === 1 || undefined}>
      {inside}
    </div>
  );
}
