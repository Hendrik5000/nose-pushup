import { useEffect, useRef, useState } from "react";
import { Check, Star } from "lucide-react";
import { applyAccountTheme, chooseTheme } from "@/lib/theme-choice";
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

const favoritesKey = "alo-theme-favorites";

export function readThemeFavorites(): ThemeId[] {
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(favoritesKey) ?? "[]");
    return Array.isArray(stored) ? [...new Set(stored.filter(isThemeId))] : [];
  } catch {
    return [];
  }
}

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
  const [favorites, setFavorites] = useState<ThemeId[]>([]);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const filterRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setFavorites(readThemeFavorites());
  }, []);

  function toggleFavorite(id: ThemeId) {
    const next = favorites.includes(id)
      ? favorites.filter((item) => item !== id)
      : [...favorites, id];
    setFavorites(next);
    if (!next.length) setOnlyFavorites(false);
    else if (onlyFavorites) filterRef.current?.focus();
    try {
      window.localStorage.setItem(favoritesKey, JSON.stringify(next));
    } catch {
      setMessage("Favoriten konnten auf diesem Gerät nicht gespeichert werden.");
    }
  }

  useEffect(() => {
    if (profileId) applyAccountTheme(profileId, initialTheme);
    setActive(getStoredTheme());
  }, [profileId, initialTheme]);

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

  /** One world, one colour: an own accent would keep the new world from showing. */
  const selectWorld = (id: ThemeId) => {
    if (savingRef.current) return;
    applyCustomAccent(null);
    void select(id);
  };

  const select = async (id: ThemeId) => {
    // Do not let slower requests overwrite a later choice in the account.
    if (savingRef.current) return;
    setActive(id);
    if (!profileId) {
      applyTheme(id);
      setMessage("Design übernommen.");
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setMessage("Design wird im Profil gespeichert …");
    const saved = await chooseTheme(profileId, id);
    setMessage(
      saved
        ? "Design im Profil gespeichert."
        : "Design übernommen. Im Profil wird es gespeichert, sobald du Alo mit Verbindung wieder öffnest.",
    );
    savingRef.current = false;
    setSaving(false);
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
      <div className="studio-previews" role="group" aria-label="Live-Vorschau">
        {(["light", "dark"] as const).map((mode) => (
          <div key={mode} className="studio-sample" style={{ colorScheme: mode }}>
            <div>
              <small>{mode === "light" ? "Hell" : "Dunkel"}</small>
              <strong>{current.label}</strong>
              <span>{accent ? "Eigener Akzent" : "Palettenfarbe"}</span>
            </div>
            <div className="studio-activity" aria-hidden="true">
              <b>75%</b>
            </div>
          </div>
        ))}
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
            {accent ? "Deine Akzentfarbe" : "Eigene Akzentfarbe"}
            <code>{(accent ?? current.swatch[0]).toUpperCase()}</code>
          </span>
        </label>
        {accent && (
          <button type="button" onClick={() => applyCustomAccent(null)}>
            Zurücksetzen
          </button>
        )}
      </div>
      <p className="mt-4 mb-3 text-sm text-muted-foreground">
        {THEMES.length} Farbwelten für den appweiten Farblook. Stil, Navigation und Menü-Akzentfarbe
        bleiben separat.
        {accent && " Wählst du eine Farbwelt, ersetzt sie deine eigene Akzentfarbe."}
      </p>
      {favorites.length > 0 && (
        <button
          type="button"
          className="studio-filter"
          ref={filterRef}
          aria-pressed={onlyFavorites}
          onClick={() => setOnlyFavorites(!onlyFavorites)}
        >
          <Star size={16} aria-hidden="true" /> Nur Favoriten ({favorites.length})
        </button>
      )}
      <div
        role="group"
        aria-label="Design auswählen"
        aria-busy={saving}
        className="studio-palettes"
      >
        {THEMES.filter((t) => !onlyFavorites || favorites.includes(t.id)).map((t) => (
          <div className="studio-choice" key={t.id}>
            <button
              type="button"
              onClick={() => selectWorld(t.id)}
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
              <span className="font-semibold">
                {t.label}
                {active === t.id && <Check aria-hidden="true" />}
              </span>
            </button>
            <button
              type="button"
              className="studio-star"
              aria-label={`Favorit: ${t.label}`}
              aria-pressed={favorites.includes(t.id)}
              onClick={() => toggleFavorite(t.id)}
            >
              <Star size={18} aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
      <p role="status" aria-live="polite" className="mt-3 text-xs text-muted-foreground">
        {message || `Aktuell: ${current.label} – ${current.description}.`}
      </p>
      <details className="alo-fold studio-presets mt-5">
        <summary>Komplette Looks</summary>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          Wechsle Stil, Farben und Navigation zusammen. Deine Widgets und Trainingsdaten bleiben
          erhalten. Hell-/Dunkelmodus, Menüfarbe und eigener Akzent bleiben separat.
        </p>
        <div className="studio-pair mt-3">
          <button
            type="button"
            disabled={saving}
            onClick={() => selectPreset("hig", "mono", "floating")}
            className="rounded-xl border border-border p-3 text-left disabled:opacity-50"
          >
            <span className="block text-sm font-semibold">Alo Monochrom</span>
            <span className="mt-1 block text-xs text-muted-foreground">
              Schwarz im Dunkelmodus · klare Flächen · schwebende Leiste unten
            </span>
          </button>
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
      </details>
    </div>
  );
}
