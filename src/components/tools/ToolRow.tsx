import { ALO_TOOLS, openAloTool, toolsOf, type AloToolArea } from "@/lib/alo-tools";
import { TOOL_ICONS } from "./tool-icons";
import "./tool-row.css";

/** The tools that belong to one part of Alo, on the page where they are needed. */
export function ToolRow({ area, title = "Werkzeuge" }: { area: AloToolArea; title?: string }) {
  return (
    <section className="tool-shelf" aria-label={title}>
      <h2>{title}</h2>
      <ul>
        {toolsOf(area).map((id) => {
          const Icon = TOOL_ICONS[id];
          return (
            <li key={id}>
              <button
                type="button"
                data-tool={id}
                aria-haspopup="dialog"
                title={ALO_TOOLS[id].hint}
                onClick={() => openAloTool(id)}
              >
                <Icon aria-hidden="true" />
                {ALO_TOOLS[id].name}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
