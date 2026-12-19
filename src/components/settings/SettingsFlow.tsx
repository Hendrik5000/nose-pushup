import { Children, isValidElement, useRef, type ReactNode } from "react";
import { ArrowDown } from "lucide-react";

/** Keep every panel mounted while moving focus between its sections. */
export function SettingsFlow({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const titles = Children.toArray(children).flatMap((child) =>
    isValidElement<{ title?: string }>(child) && child.props.title ? [child.props.title] : [],
  );
  return (
    <div ref={root} className="settings-flow">
      {titles.length > 2 && (
        <nav aria-label="In diesem Bereich">
          {titles.map((title) => (
            <button
              type="button"
              key={title}
              onClick={() => {
                const target = Array.from(
                  root.current?.querySelectorAll<HTMLElement>(":scope > [data-preference]") ?? [],
                ).find((element) => element.dataset.preference === title);
                target?.focus({ preventScroll: true });
                target?.scrollIntoView({ block: "start" });
              }}
            >
              <ArrowDown size={14} aria-hidden="true" />
              {title}
            </button>
          ))}
        </nav>
      )}
      {children}
    </div>
  );
}
