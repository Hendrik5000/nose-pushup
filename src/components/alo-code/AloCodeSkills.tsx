import { ChevronDown, GraduationCap } from "lucide-react";
import { useId } from "react";
import { CODE_SKILLS, MAX_PINNED_SKILLS, SKILL_GROUPS } from "@/lib/alo-code/skills";

/** Alo Code picks its skills itself. Here a person may insist on some for the next task. */
export function AloCodeSkills({
  chosen,
  disabled,
  onChange,
}: {
  chosen: readonly string[];
  disabled: boolean;
  onChange: (ids: string[]) => void;
}) {
  const id = useId();
  const full = chosen.length >= MAX_PINNED_SKILLS;
  const names = CODE_SKILLS.filter((skill) => chosen.includes(skill.id)).map(({ name }) => name);
  return (
    <details className="group mt-3 rounded-xl border border-border">
      <summary className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 text-sm">
        <GraduationCap size={18} className="shrink-0" aria-hidden="true" />
        <span className="min-w-0 break-words">
          <span className="font-semibold">{CODE_SKILLS.length} Skills</span>
          <span className="block text-xs text-muted-foreground">
            {names.length ? `Fest gewählt: ${names.join(", ")}` : "Alo Code wählt passende selbst"}
          </span>
        </span>
        <ChevronDown
          size={18}
          className="ml-auto shrink-0 transition-transform duration-[var(--alo-state-time)] group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <div className="px-3 pb-3">
        <p className="text-xs leading-relaxed text-muted-foreground" role="status">
          {full
            ? `Mehr als ${MAX_PINNED_SKILLS} gehen nicht auf einmal. Wähle einen ab, um zu tauschen.`
            : `Du kannst bis zu ${MAX_PINNED_SKILLS} für den nächsten Auftrag fest vorgeben.`}
        </p>
        {SKILL_GROUPS.map((group) => (
          <fieldset key={group} className="mt-3 min-w-0">
            <legend className="text-sm font-bold">{group}</legend>
            <div className="mt-1 grid gap-x-4 sm:grid-cols-2">
              {CODE_SKILLS.filter((skill) => skill.group === group).map((skill) => {
                const on = chosen.includes(skill.id);
                return (
                  <label
                    key={skill.id}
                    className="flex min-h-11 min-w-0 cursor-pointer items-start gap-3 py-2 has-[:disabled]:cursor-default has-[:disabled]:opacity-50"
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5 size-5 shrink-0 accent-current"
                      checked={on}
                      disabled={disabled || (full && !on)}
                      aria-describedby={`${id}-${skill.id}`}
                      onChange={() =>
                        onChange(
                          on ? chosen.filter((entry) => entry !== skill.id) : [...chosen, skill.id],
                        )
                      }
                    />
                    <span className="min-w-0 break-words text-sm">
                      {skill.name}
                      <span
                        id={`${id}-${skill.id}`}
                        className="block text-xs leading-relaxed text-muted-foreground"
                      >
                        {skill.use}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        ))}
      </div>
    </details>
  );
}
