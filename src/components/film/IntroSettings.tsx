import { useId, useState } from "react";
import { Play } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { ALO_FILM_EVENT } from "@/lib/alo-film";
import { readIntros, setIntros } from "@/lib/feature-intros";

/** The film once more, and whether features introduce themselves when first opened. */
export function IntroSettings({ userId }: { userId: string }) {
  const id = useId();
  const [on, setOn] = useState(() => !readIntros(window.localStorage, userId).off);
  return (
    <div className="mb-3 space-y-2">
      <button
        type="button"
        onClick={() => window.dispatchEvent(new CustomEvent(ALO_FILM_EVENT))}
        className="flex min-h-11 w-full items-center gap-3 rounded-xl border border-border px-4 py-3 text-left text-sm font-semibold hover:border-[var(--menu-accent)]"
      >
        <Play size={20} aria-hidden="true" />
        Alo-Film ansehen
      </button>
      <label
        htmlFor={id}
        className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 px-4 py-1 text-sm"
      >
        <span>
          <span className="block font-semibold">Einführung beim ersten Öffnen</span>
          <span id={`${id}-text`} className="block text-xs text-muted-foreground">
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
