import { Clock3, Dumbbell, Gamepad2, GraduationCap, House, Moon } from "lucide-react";
import { openAloTool } from "@/lib/alo-tools";
import { SPACE_IDS, SPACES, useSpaces } from "@/lib/spaces";
import "./spaces.css";

const ICONS = { school: GraduationCap, gym: Dumbbell, gaming: Gamepad2, night: Moon };

/** The own overview and its four versions. A choice by hand ends the automatic change. */
export function SpaceSwitch({ userId, onTimes }: { userId: string; onTimes?: () => void }) {
  const { space, state, save } = useSpaces(userId);
  return (
    <div className="space-switch" role="group" aria-label="Space auswählen">
      {([null, ...SPACE_IDS] as const).map((id) => {
        const Icon = id ? ICONS[id] : House;
        return (
          <button
            key={id ?? "own"}
            type="button"
            data-space={id ?? "own"}
            // An own widget page can have the same name.
            aria-label={`Space ${id ? SPACES[id].name : "Alltag"}`}
            aria-pressed={space === id}
            onClick={() => save({ chosen: id, auto: false })}
          >
            <Icon aria-hidden="true" />
            {id ? SPACES[id].name : "Alltag"}
          </button>
        );
      })}
      {onTimes && (
        <button
          type="button"
          data-space="times"
          aria-label={state.auto ? "Zeiten, wechselt automatisch" : "Zeiten"}
          data-on={state.auto || undefined}
          onClick={() => {
            onTimes();
            openAloTool("spaces");
          }}
        >
          <Clock3 aria-hidden="true" />
          Zeiten
        </button>
      )}
    </div>
  );
}
