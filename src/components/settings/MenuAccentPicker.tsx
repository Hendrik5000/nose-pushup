import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import {
  applyMenuAccent,
  DEFAULT_MENU_ACCENT,
  getStoredMenuAccent,
  MENU_ACCENTS,
  type MenuAccentId,
} from "@/lib/menu-accent";

export function MenuAccentPicker() {
  const [active, setActive] = useState<MenuAccentId>(DEFAULT_MENU_ACCENT);

  useEffect(() => {
    const sync = () => setActive(getStoredMenuAccent());
    sync();
    window.addEventListener("alo-menu-accent-change", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("alo-menu-accent-change", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const select = (id: MenuAccentId) => {
    setActive(id);
    applyMenuAccent(id);
  };

  return (
    <div className="studio-picker studio-menu">
      <p className="mb-3 text-sm leading-relaxed text-muted-foreground">
        Die Akzentfarbe gilt für Alo-Navigation, App-Menüs und diese Einstellungsübersicht. Deine
        Farbwelt und andere persönliche Darstellungsoptionen bleiben unverändert. Neutral nutzt
        Schwarz, Weiß und Grautöne passend zum aktuellen Hell- oder Dunkelmodus.
      </p>
      <div role="group" aria-label="Menü-Akzentfarbe wählen" className="flex flex-wrap gap-2">
        {MENU_ACCENTS.map((accent) => (
          <button
            key={accent.id}
            type="button"
            aria-label={`${accent.label} auswählen`}
            aria-pressed={active === accent.id}
            onClick={() => select(accent.id)}
            className="flex min-h-11 min-w-0 flex-1 basis-[124px] items-center gap-2 rounded-xl border border-border/70 bg-background/60 px-3 py-2 text-left text-sm font-semibold transition hover:border-[var(--menu-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--menu-accent)]"
          >
            <span
              aria-hidden="true"
              className="studio-chip"
              style={{
                background: `linear-gradient(125deg, ${accent.light} 30%, ${accent.swatch} 30% 67%, ${accent.dark} 67%)`,
              }}
            />
            <span className="min-w-0 flex-1">{accent.label}</span>
            {active === accent.id && (
              <Check
                className="h-4 w-4 shrink-0 text-[var(--menu-accent-text)]"
                aria-hidden="true"
              />
            )}
          </button>
        ))}
      </div>
      <p role="status" aria-live="polite" className="mt-3 text-xs text-muted-foreground">
        {MENU_ACCENTS.find((accent) => accent.id === active)?.label} ist auf diesem Gerät aktiv.
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        Wird nur lokal auf diesem Gerät gespeichert.
      </p>
    </div>
  );
}
