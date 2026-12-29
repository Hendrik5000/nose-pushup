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
        Für Navigation, App-Menüs und diese Übersicht. Neutral bleibt schwarz, weiß und grau.
      </p>
      <div role="group" aria-label="Menü-Akzentfarbe wählen" className="studio-accents">
        {MENU_ACCENTS.map((accent) => (
          <button
            key={accent.id}
            type="button"
            aria-label={`${accent.label} auswählen`}
            aria-pressed={active === accent.id}
            onClick={() => select(accent.id)}
            className="min-h-11 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--menu-accent)]"
          >
            <span
              aria-hidden="true"
              className="studio-chip"
              style={{
                background: `linear-gradient(125deg, ${accent.light} 30%, ${accent.swatch} 30% 67%, ${accent.dark} 67%)`,
              }}
            >
              {active === accent.id && <Check size={18} strokeWidth={3} />}
            </span>
            {accent.label}
          </button>
        ))}
      </div>
      <p role="status" aria-live="polite" className="sr-only">
        {MENU_ACCENTS.find((accent) => accent.id === active)?.label} ist auf diesem Gerät aktiv.
      </p>
      <p className="mt-3 text-xs text-muted-foreground">
        Wird nur lokal auf diesem Gerät gespeichert.
      </p>
    </div>
  );
}
