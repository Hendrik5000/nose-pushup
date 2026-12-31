import { useId, useState } from "react";
import { GraduationCap, Play } from "lucide-react";
import { SettingsIcon, SettingsPlace } from "@/components/settings/SettingsPieces";
import { Switch } from "@/components/ui/switch";
import { ALO_FILM_EVENT } from "@/lib/alo-film";
import { readIntros, setIntros } from "@/lib/feature-intros";

/** The film once more, and whether features introduce themselves when first opened. */
export function IntroSettings({ userId }: { userId: string }) {
  const id = useId();
  const [on, setOn] = useState(() => !readIntros(window.localStorage, userId).off);
  return (
    <div className="mb-3">
      <button
        type="button"
        data-closes-window
        onClick={() => window.dispatchEvent(new CustomEvent(ALO_FILM_EVENT))}
        className="settings-place"
      >
        <SettingsPlace icon={Play} turn={170} title="Alo-Film ansehen">
          Kurz gezeigt, was Alo kann
        </SettingsPlace>
      </button>
      <label htmlFor={id} className="settings-place cursor-pointer">
        <SettingsIcon icon={GraduationCap} turn={20} />
        <span className="settings-words">
          <strong>Einführung beim ersten Öffnen</strong>
          <span id={`${id}-text`}>
            Schaltest du sie wieder ein, stellt sich jede Funktion noch einmal vor.
          </span>
        </span>
        <Switch
          id={id}
          aria-label="Einführung beim ersten Öffnen"
          aria-describedby={`${id}-text`}
          checked={on}
          onCheckedChange={(next) => {
            setIntros(window.localStorage, userId, next);
            setOn(next);
          }}
        />
      </label>
    </div>
  );
}
