# Alo Design-System (Phase 1 Referenz)

Maßgebliche Grundlage ist die bestehende Apple-HIG-orientierte Umsetzung im Code.
Dieses Dokument beschreibt die tatsächlich verwendeten Tokens, Komponenten und
Zustände — nichts hier ist als neue Vorgabe erfunden, alles ist im Code verankert.

## 1. Farbwelten (Themes)

Zentrale Wahrheit: `src/lib/theme.ts` (`THEMES`, 14 Einträge) + `src/styles.css`
(komplette Token-Sätze je `[data-theme]`).

| ID       | Label       | Modus  | Primärfarbe                     |
| -------- | ----------- | ------ | ------------------------------- |
| solar    | Orange      | dunkel | `#ff6b2c`                       |
| ember    | Feuerrot    | dunkel | `#ff453a`                       |
| aqua     | Cyan        | dunkel | `#64d2ff`                       |
| neon     | Grün        | dunkel | `#30d158`                       |
| violet   | Violett     | dunkel | `#bf5af2`                       |
| mono     | Monochrom   | dunkel | `#f5f5f7`                       |
| daylight | Tageslicht  | hell   | `#2069b8`                       |
| sand     | Sand        | hell   | `#a8472a`                       |
| forest   | Waldgrün    | dunkel | `#6fcf8b`                       |
| midnight | Mitternacht | dunkel | `#6ea8ff`                       |
| rose     | Rosé        | hell   | `#b83268`                       |
| contrast | Kontrast    | dunkel | `#ffeb00` (max. Kontrast, A11y) |
| glacier  | Eisblau     | dunkel | `#9bddff`                       |
| glass | Alo Glass | hell | `#086678` |

- **Hell/Dunkel:** `ThemeMode` (`system`/`light`/`dark`) über `getStoredThemeMode()`,
  System-Follow via `prefers-color-scheme` in `__root.tsx`. Jedes Theme definiert
  vollständige Token-Sätze, damit nichts über Theme-Grenzen leckt.
- **Standard:** `DEFAULT_THEME = "glacier"`.

## 2. Designstile

Zentrale Wahrheit: `src/lib/design-style.ts` (`DESIGN_STYLES`, 6 wählbare Stile),
Standard `hig` (Apple HIG). Stile-IDs: `soft` (Klassisch), `compact`,
`editorial`, `studio`, `hig`, `performance`. Auswahl erfolgt in `DesignStylePicker.tsx` mit
`aria-pressed`-Buttons; die gespeicherte Auswahl bleibt erhalten
(`legacy-performance` wird zu `performance` migriert).

## 3. Basis-Tokens (CSS-Variablen, `src/styles.css`)

- **Radius:** `--radius: 1.25rem` (20 px), abgeleitet `--radius-sm/-md/-lg/-xl`.
  Buttons/Karten nutzen `rounded-xl`/`rounded-2xl`/`rounded-full`.
- **Schrift:** `--font-display: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", system-ui, sans-serif`.
  Größen nach Tailwind-Skala (`text-xs` … `text-3xl`), Überschriften fett mit
  enger Zeilenführung (HIG-Typografie).
- **Flächen:** `--background`, `--card`, `--secondary`, `--muted`, `--accent`,
  `--destructive` mit je `-foreground`; Grenzen `--border`, `--input`, Fokus `--ring`.
- **Schatten/Glow:** `--shadow` und `--glow-1/2` je Theme (sanft, HIG-typisch,
  keine harten Drop-Shadows).
- **Bedienfläche:** Interaktive Ziele mindestens `min-h-11` (44 px, HIG).

## 4. Gemeinsame Komponenten

Bibliothek: `src/components/ui/` (shadcn/radix: Button, Input, Textarea, Card,
Dialog, Alert/AlertDialog, Sheet, Tabs, Switch, Checkbox, Select, Tooltip,
Skeleton, Progress u. a.) plus Alo-eigene Bausteine: `BottomNav`,
`HomeAppMenuSidebar`/`AloPageSidebar`, `AloErrorBoundary` (Fehlerisolation,
PR #192), `SettingsBlock`/`ToggleRow`/`Field` (Einstellungen), `SportSectionLabel`.

Regeln:

- Keine zweite Farb- oder Komponentenwelt: neue UI nutzt Theme-Tokens
  (`bg-card`, `text-muted-foreground`, `border-border`), keine Hardcoded-Hexwerte
  außerhalb der Theme-Definitionen (Ausnahme: Spiele-Shell Dark-Fixed, dokumentiert).
- Sidebar-/Desktop- und Mobile-Varianten existieren für Startseite, Einstellungen,
  Health, Training, Marketplace, Browser, Admin (getestet, siehe `tests/`).

## 5. Komponenten-Zustände

| Zustand        | Umsetzung (Belege)                                                                    |
| -------------- | ------------------------------------------------------------------------------------- |
| Laden          | Skeletons (`ui/skeleton.tsx`), „… wird geladen"-Texte mit `aria-live`/`role="status"` |
| Erfolg         | `role="status"`-Meldungen (z. B. PersonalExtrasPanel, LocalDataPanel)                 |
| Fehler         | `role="alert"`, `AloErrorBoundary` mit „Erneut versuchen", OfflineBanner global       |
| Deaktiviert    | `disabled` + `disabled:opacity-*`/`disabled:cursor-not-allowed`                       |
| Fokus          | Fokus-Ringe via `focus-visible:ring-*` und `--ring`                                   |
| Leer           | ehrliche Leerzustände mit echtem Text („Noch keine …", „Keine …")                     |
| Gedrückt (HIG) | `button:active scale(0.97)` in styles.css                                             |
| Ausgewählt     | `aria-pressed` / `aria-current` + aktive Token-Kombination                            |

## 6. Barrierefreiheit (Standard, nicht optional)

- Alle Icon-only-Buttons benannt, alle Formularfelder mit zugänglichem Namen
  (`tests/a11y-form-names.test.ts`, Alo 1.211).
- Bilder mit `alt`; Listen-Avatare/Previews `loading="lazy" decoding="async"`
  (`tests/image-hygiene.test.ts`, Alo 1.198).
- Reduced Motion: 4+ `prefers-reduced-motion`-Blöcke; zusätzlich nutzerwählbar
  über Einstellungen → „Meine Alo-Daten" → Bewegungs-Präferenz
  (`html[data-alo-motion="reduced"]`, Alo 1.227).
- Schriftgrößen-Stufen Standard/Groß/Sehr groß sitewide (Alo 1.226).
- Fokus-Ringe überall; `min-h-11` Touch-Ziele; `lang="de"` am Root.

## 7. Responsive Grundlagen

- Layouts: Mobile-First mit `sm:`/`lg:`-Breakpoints; Tablet-Zweig
  (`alo-tablet-*`-Klassen), Desktop-Seitenleisten ab `lg`.
- Vollbild-Apps (Spiele, Anrufe) nutzen `dvh`-Einheiten und
  `--app-viewport-height` inkl. Visual-Viewport-Sync in `__root.tsx`.
- Eine echte Geräteabnahme (Smartphone/Tablet/Desktop) bleibt der Live-Abnahme
  durch den Owner vorbehalten und ist hier bewusst nicht behauptet.
