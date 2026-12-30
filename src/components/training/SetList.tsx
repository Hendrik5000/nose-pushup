import { useId, type CSSProperties, type ReactNode } from "react";
import "./training-session.css";

export type ListedSet = { id: string; count: number; note?: string };

/** Every finished set as a bar, measured against the best one of this training. */
export function SetList({
  sets,
  seconds,
  action,
  edit,
}: {
  sets: ListedSet[];
  seconds: boolean;
  action?: (set: ListedSet, index: number) => ReactNode;
  /** Takes the place of a set while it is being put right. */
  edit?: (set: ListedSet, index: number) => ReactNode;
}) {
  const id = useId();
  if (!sets.length) return null;
  const top = Math.max(1, ...sets.map((set) => set.count));
  return (
    <section className="training-session-sets" aria-labelledby={id}>
      <h2 id={id}>Deine Sätze</h2>
      <ol>
        {sets.map((set, index) => {
          const form = edit?.(set, index);
          return (
            <li
              key={set.id}
              data-edit={form ? "" : undefined}
              style={{ "--share": set.count / top } as CSSProperties}
            >
              {form || (
                <>
                  <span>
                    Satz {index + 1} {set.note && <small>{set.note}</small>}
                  </span>
                  <strong>
                    {set.count} {seconds ? "Sek." : "Wdh."}
                  </strong>
                  {action?.(set, index)}
                </>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
