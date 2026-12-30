import { useId } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { CODE_SKILLS, MAX_PINNED_SKILLS, SKILL_GROUPS } from "@/lib/alo-code/skills";

/** Alo Code picks its skills itself. Here a person may insist on some for the next task. */
export function AloCodeSkills({
  chosen,
  onChange,
  onClose,
}: {
  chosen: readonly string[];
  onChange: (ids: string[]) => void;
  onClose: () => void;
}) {
  const id = useId();
  const full = chosen.length >= MAX_PINNED_SKILLS;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="work-page work-dialog code-skills">
        <DialogTitle>Skills vorgeben</DialogTitle>
        <DialogDescription>
          Alo Code wählt passende selbst.{" "}
          {full
            ? `Mehr als ${MAX_PINNED_SKILLS} gehen nicht auf einmal. Wähle einen ab, um zu tauschen.`
            : `Du kannst bis zu ${MAX_PINNED_SKILLS} für den nächsten Auftrag fest vorgeben.`}
        </DialogDescription>
        {/* One group at a time, so thirty of them stay short to look through. */}
        {SKILL_GROUPS.map((group) => {
          const skills = CODE_SKILLS.filter((skill) => skill.group === group);
          const count = skills.filter((skill) => chosen.includes(skill.id)).length;
          return (
            <details key={group} className="work-fold" name={`${id}-group`}>
              <summary>
                <span>
                  {group}
                  <small>
                    {skills.length} Skills{count > 0 && `, ${count} gewählt`}
                  </small>
                </span>
              </summary>
              <fieldset>
                <legend className="sr-only">{group}</legend>
                {skills.map((skill) => {
                  const on = chosen.includes(skill.id);
                  return (
                    <label key={skill.id} className="work-check" data-on={on || undefined}>
                      <input
                        type="checkbox"
                        checked={on}
                        disabled={full && !on}
                        aria-describedby={`${id}-${skill.id}`}
                        onChange={() =>
                          onChange(
                            on
                              ? chosen.filter((entry) => entry !== skill.id)
                              : [...chosen, skill.id],
                          )
                        }
                      />
                      <span>
                        {skill.name}
                        <small id={`${id}-${skill.id}`}>{skill.use}</small>
                      </span>
                    </label>
                  );
                })}
              </fieldset>
            </details>
          );
        })}
        <div className="work-buttons" data-wide="">
          <button type="button" data-main="" onClick={onClose}>
            Fertig
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
