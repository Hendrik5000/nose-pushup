import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { applyDesignStyle, type DesignStyleId } from "@/lib/design-style";
import { applyNavigationLayout, type NavigationLayoutId } from "@/lib/navigation-layout";
import {
  applyCustomAccent,
  getStoredCustomAccent,
  applyTheme,
  DEFAULT_THEME,
  getStoredTheme,
  isThemeId,
  THEMES,
  type ThemeId,
} from "@/lib/theme";

export function ThemePicker({
  profileId,
  initialTheme,
}: {
  profileId?: string;
  initialTheme?: string | null;
}) {
  const [active, setActive] = useState<ThemeId>(DEFAULT_THEME);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [accent, setAccent] = useState<string | null>(null);
  const savingRef = useRef(false);

  useEffect(() => {
    const next = isThemeId(initialTheme) ? initialTheme : getStoredTheme();
    setActive(next);
    applyTheme(next);
  }, [initialTheme]);

  useEffect(() => {
    const sync = () => {
      const theme = document.documentElement.dataset.theme;
      if (isThemeId(theme)) setActive(theme);
      setAccent(getStoredCustomAccent());
    };
    sync();
    window.addEventListener("np-theme-change", sync);
    return () => window.removeEventListener("np-theme-change", sync);
  }, []);

  const select = async (id: ThemeId) => {
    // Do not let slower requests overwrite a later choice in the account.
    if (savingRef.current) return;
    setActive(id);
    applyTheme(id);
    setMessage("Design übernommen.");
    if (!profileId) return;
    savingRef.current = true;
    setSaving(true);
    setMessage("Design wird im Profil gespeichert …");
    try {
      const { error } = await supabase.from("profiles").update({ theme: id }).eq("id", profileId);
      if (error) throw error;
      setMessage("Design im Profil gespeichert.");
    } catch {
      setMessage(
        "Design übernommen, aber nicht im Profil gespeichert. Prüfe deine Verbindung und wähle das Design erneut.",
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const selectPreset = (style: DesignStyleId, theme: ThemeId, layout: NavigationLayoutId) => {
    if (savingRef.current) return;
    applyDesignStyle(style);
    applyNavigationLayout(layout);
    window.dispatchEvent(new Event("np-appearance-change"));
    void select(theme);
  };

  const current = THEMES.find((theme) => theme.id === active)!;

  return (
    <div className="studio-picker">
      <div className="studio-sample" aria-label="Live-Vorschau">
        <div>
          <small>Vorschau</small>
          <strong>{current.label}</strong>
          <span>{accent ? "Eigener Akzent" : "Palettenfarbe"}</span>
        </div>
        <div className="studio-activity" aria-hidden="true">
          <b>75%</b>
        </div>
      </div>
      <div className="studio-custom">
        <label>
          <input
            type="color"
            aria-label="Eigene Akzentfarbe wählen"
            value={accent ?? current.swatch[0]}
            onChange={(event) => applyCustomAccent(event.target.value)}
          />
          <span>
            Akzentfarbe
            <code>{(accent ?? current.swatch[0]).toUpperCase()}</code>
          </span>
        </label>
        {accent && (
          <button type="button" onClick={() => applyCustomAccent(null)}>
            Zurücksetzen
          </button>
        )}
      </div>
      <div className="studio-presets mb-5">
        <h3 className="text-sm font-semibold">Komplette Looks</h3>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          Wechsle Stil, Farben und Navigation zusammen. Deine Widgets und Trainingsdaten bleiben
          erhalten.
        </p>
        <div className="studio-pair mt-3">
          <button
            type="button"
            disabled={saving}
            onClick={() => selectPreset("performance", "glacier", "floating")}
            className="rounded-xl border border-primary/40 bg-primary/10 p-3 text-left disabled:opacity-50"
          >
            <span className="block text-sm font-semibold">Performance-Gesamtlook</span>
            <span className="mt-1 block text-xs text-muted-foreground">
              Eisblau · große Karten · schwebende Leiste unten
            </span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => selectPreset("soft", "solar", "top")}
            className="rounded-xl border border-border p-3 text-left disabled:opacity-50"
          >
            <span className="block text-sm font-semibold">Klassischer Gesamtlook</span>
            <span className="mt-1 block text-xs text-muted-foreground">
              Orange · weiche Karten · Leiste oben
            </span>
          </button>
        </div>
      </div>
      <h3>Farbpaletten</h3>
      <p className="mb-3 text-sm text-muted-foreground">
        {THEMES.length} Farbwelten für den appweiten Farblook. Die Auswahl wirkt sofort. Stil,
        Navigation und Menü-Akzentfarbe bleiben separat.
        {accent && " Deine eigene Akzentfarbe bleibt aktiv, bis du sie zurücksetzt."}
      </p>
      <div
        role="group"
        aria-label="Design auswählen"
        aria-busy={saving}
        className="studio-palettes"
      >
        {THEMES.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => void select(t.id)}
            aria-label={`${t.label} – ${t.description}`}
            aria-pressed={active === t.id}
            disabled={saving}
            className="studio-palette"
          >
            <span
              data-theme={t.id}
              aria-hidden="true"
              className="studio-swatch"
              style={{ background: t.background, color: t.swatch[0] }}
            >
              <span style={{ background: t.card }} />
              <span style={{ background: t.foreground }} />
              <span />
            </span>
            <span className="mt-2 flex items-center justify-between gap-1 text-xs font-semibold">
              {t.label}
              {active === t.id && (
                <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              )}
            </span>
            <span className="mt-1 block text-xs leading-snug text-muted-foreground">
              {t.description}
            </span>
          </button>
        ))}
      </div>
      <p role="status" aria-live="polite" className="mt-3 text-xs text-muted-foreground">
        {message || `Aktuell: ${current.label}.`}
      </p>
    </div>
  );
}
