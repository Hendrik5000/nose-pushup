import { useId, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { findMiraSkills, type MiraSkill } from "@/lib/mira-start";
import { MIRA_ICONS } from "./mira-icons";
import "./mira-start.css";

/** "/" in the field shows what Mira can do. The field keeps the focus the whole time. */
export function MiraSkillMenu({
  value,
  field,
  onPick,
  catalogueEnabled = true,
}: {
  value: string;
  field: RefObject<HTMLTextAreaElement | null>;
  onPick: (skill: MiraSkill) => void;
  catalogueEnabled?: boolean;
}) {
  const id = useId();
  const [closedFor, setClosedFor] = useState<string | null>(null);
  const skills = closedFor === value ? null : findMiraSkills(value, catalogueEnabled);
  const [cursor, setCursor] = useState(() => ({ value, index: 0 }));
  const list = useRef<HTMLDivElement>(null);
  // An immediate Enter after changing the query must use the new list, never the old index.
  const active =
    skills?.length && cursor.value === value ? Math.min(cursor.index, skills.length - 1) : 0;
  useLayoutEffect(() => {
    setCursor((previous) => (previous.value === value ? previous : { value, index: 0 }));
  }, [value]);
  const open = skills !== null && skills.length > 0;
  const pick = useRef(onPick);
  useLayoutEffect(() => {
    pick.current = onPick;
  });

  useLayoutEffect(() => {
    const input = field.current;
    if (!input || !open || !skills) return;
    const attributes = {
      "aria-controls": id,
      "aria-expanded": "true",
      "aria-haspopup": "listbox",
      "aria-activedescendant": `${id}-${active}`,
    };
    for (const [name, text] of Object.entries(attributes)) input.setAttribute(name, text);
    list.current?.children[active]?.scrollIntoView({ block: "nearest" });
    // Before the field's own Enter, which would send the text.
    const key = (event: KeyboardEvent) => {
      if (event.isComposing) return;
      const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
      if (step) setCursor({ value, index: (active + step + skills.length) % skills.length });
      else if (event.key === "Enter" || event.key === "Tab") pick.current(skills[active]);
      else if (event.key === "Escape") setClosedFor(value);
      else return;
      event.preventDefault();
      event.stopPropagation();
    };
    input.addEventListener("keydown", key, true);
    return () => {
      input.removeEventListener("keydown", key, true);
      for (const name of Object.keys(attributes)) input.removeAttribute(name);
    };
  }, [open, skills, active, field, id, value]);

  if (!open) return null;
  return (
    <div className="mira-skills" id={id} role="listbox" aria-label="Was Mira kann" ref={list}>
      {skills.map((skill, index) => {
        const Icon = MIRA_ICONS[skill.icon];
        return (
          <div
            key={skill.id}
            id={`${id}-${index}`}
            role="option"
            aria-selected={index === active}
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => onPick(skill)}
          >
            <Icon aria-hidden="true" />
            <strong>{skill.name}</strong>
            <small>{skill.hint}</small>
          </div>
        );
      })}
    </div>
  );
}
