import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import {
  getAccountPreferenceStatus,
  subscribeAccountPreference,
  saveAccountPreference,
  resolveThemeFavoritesConflict,
  hasThemeFavoritesBackup,
  restoreThemeFavoritesBackup,
} from "@/lib/account-preferences-sync";
import {
  readLegacyThemeFavorites,
  readThemeFavoritePreference,
  writeThemeFavoritePreference,
} from "@/lib/theme-account-favorites";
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

export function readThemeFavorites(): ThemeId[] {
  try {
    return typeof window === "undefined" ? [] : readLegacyThemeFavorites(window.localStorage);
  } catch {
    return [];
  }
}

type ThemePickerProps = { profileId?: string; initialTheme?: string | null; isAnonymous?: boolean };
export function ThemePicker(props: ThemePickerProps) {
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  return (
    <ThemePickerContent
      key={(props.profileId ?? "unloaded") + ":" + epoch}
      {...props}
      epoch={epoch}
    />
  );
}

function ThemePickerContent({
  profileId,
  initialTheme,
  isAnonymous = false,
  epoch,
}: ThemePickerProps & { epoch: number }) {
  const [active, setActive] = useState<ThemeId>(DEFAULT_THEME);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [accent, setAccent] = useState<string | null>(null);
  const savingRef = useRef(false);
  const [favorites, setFavorites] = useState<ThemeId[]>([]);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const filterRef = useRef<HTMLButtonElement>(null);

  const [favoriteStatus, setFavoriteStatus] = useState<"local" | "pending" | "synced" | "conflict">(
    "local",
  );
  const [legacyAvailable, setLegacyAvailable] = useState(false);
  const [hasBackup, setHasBackup] = useState(false);
  const matchesOwnerEpoch = () =>
    !!profileId && getAloOwner() === profileId && getAloOwnerEpoch() === epoch;
  useEffect(() => {
    if (!profileId) return;
    const owner = profileId;
    const refresh = () => {
      if (getAloOwner() !== owner || getAloOwnerEpoch() !== epoch) return;
      try {
        const saved = readThemeFavoritePreference(owner, window.localStorage);
        setFavorites(saved ?? []);
        if (!saved?.length) setOnlyFavorites(false);
        setLegacyAvailable(!isAnonymous && saved === null && readThemeFavorites().length > 0);
        setHasBackup(!isAnonymous && hasThemeFavoritesBackup(owner));
        setFavoriteStatus(
          isAnonymous ? "local" : getAccountPreferenceStatus(owner, "theme-favorites"),
        );
      } catch {
        setFavoriteStatus("conflict");
        setLegacyAvailable(false);
      }
    };
    refresh();
    const unsubscribe = subscribeAccountPreference(owner, "theme-favorites", refresh, true);
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      unsubscribe();
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [profileId, epoch, isAnonymous]);

  function saveFavorites(next: ThemeId[]) {
    if (!profileId || !matchesOwnerEpoch()) {
      setMessage("Bitte warte, bis dein Profil geladen ist.");
      return;
    }
    if (!isAnonymous && getAccountPreferenceStatus(profileId, "theme-favorites") === "conflict") {
      setMessage("Bitte zuerst zwischen Konto- und Gerätefavoriten wählen.");
      return;
    }
    try {
      if (isAnonymous) writeThemeFavoritePreference(profileId, next, window.localStorage);
      else if (!saveAccountPreference(profileId, "theme-favorites", next))
        throw Error("Nicht bestätigt");
      setFavorites(next);
      setLegacyAvailable(false);
      if (!next.length) setOnlyFavorites(false);
      else if (onlyFavorites) filterRef.current?.focus();
      setFavoriteStatus(
        isAnonymous ? "local" : getAccountPreferenceStatus(profileId, "theme-favorites"),
      );
    } catch {
      setMessage("Favoriten konnten nicht sicher gespeichert werden.");
    }
  }

  function toggleFavorite(id: ThemeId) {
    if (!profileId || !matchesOwnerEpoch()) return;
    try {
      const currentFavorites = readThemeFavoritePreference(profileId, window.localStorage) ?? [];
      saveFavorites(
        currentFavorites.includes(id)
          ? currentFavorites.filter((item) => item !== id)
          : [...currentFavorites, id],
      );
    } catch {
      setMessage("Favoriten konnten nicht sicher gespeichert werden.");
    }
  }

  function adoptLegacy() {
    if (!profileId || !matchesOwnerEpoch() || isAnonymous) return;
    try {
      const saved = readThemeFavoritePreference(profileId, window.localStorage);
      if (saved !== null) return;
      const previous = readThemeFavorites();
      if (previous.length) saveFavorites(previous);
    } catch {
      setMessage("Bisherige Favoriten konnten nicht übernommen werden.");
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
      {profileId && (
        <div className="mb-3 space-y-2 text-xs text-muted-foreground" aria-live="polite">
          <p>
            Farbwelt-Favoriten ·{" "}
            {favoriteStatus === "synced"
              ? "Im Konto gespeichert"
              : favoriteStatus === "pending"
                ? "Warten auf Kontoabgleich"
                : favoriteStatus === "conflict"
                  ? "Konto und Gerät unterscheiden sich"
                  : "Nur auf diesem Gerät bestätigt"}
          </p>
          {legacyAvailable && (
            <button type="button" className="studio-filter" onClick={adoptLegacy}>
              Bisherige Gerätefavoriten übernehmen
            </button>
          )}
          {favoriteStatus === "conflict" && !isAnonymous && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="studio-filter"
                onClick={() =>
                  matchesOwnerEpoch() && resolveThemeFavoritesConflict(profileId, true)
                }
              >
                Gerätefavoriten behalten
              </button>
              <button
                type="button"
                className="studio-filter"
                onClick={() =>
                  matchesOwnerEpoch() && resolveThemeFavoritesConflict(profileId, false)
                }
              >
                Kontofavoriten übernehmen
              </button>
            </div>
          )}
          {hasBackup && favoriteStatus !== "conflict" && (
            <button
              type="button"
              className="studio-filter"
              onClick={() => matchesOwnerEpoch() && restoreThemeFavoritesBackup(profileId)}
            >
              Gesicherte Gerätefavoriten wiederherstellen
            </button>
          )}
        </div>
      )}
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
