import { Link } from "@tanstack/react-router";
import { GTA6_GAME_FACTS } from "@/lib/gta6-catalog";
import { formatGta6Date } from "@/lib/gta6-catalog";

export function Gta6News() {
  const facts = [
    { label: "Erschienen", value: formatGta6Date(GTA6_GAME_FACTS.releaseDate) },
    { label: "Plattformen", value: GTA6_GAME_FACTS.platforms },
    { label: "Schauplatz", value: GTA6_GAME_FACTS.setting },
    { label: "Protagonisten", value: GTA6_GAME_FACTS.protagonists },
  ];

  return (
    <div className="space-y-4">
      <p
        role="note"
        className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground"
      >
        Inoffizieller News-Bereich: Alo zeigt hier nur gesicherte Grundfakten und verlinkt die
        offiziellen Rockstar-Quellen. Rockstar-Grafiken oder -Texte werden absichtlich nicht
        eingebettet.
      </p>

      <section aria-label="Grundfakten" className="rounded-2xl border border-border bg-card p-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          {GTA6_GAME_FACTS.fullTitle} – Fakten
        </h2>
        <dl className="mt-3 space-y-2 text-sm">
          {facts.map((fact) => (
            <div key={fact.label} className="flex flex-wrap justify-between gap-2">
              <dt className="text-muted-foreground">{fact.label}</dt>
              <dd className="font-medium">{fact.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section
        aria-label="Offizielle Quellen"
        className="rounded-2xl border border-border bg-card p-4"
      >
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Offizielle Quellen
        </h2>
        <ul className="mt-3 space-y-2 text-sm">
          <li>
            <a
              className="min-h-11 inline-flex items-center text-cyan-500 underline underline-offset-4"
              href={GTA6_GAME_FACTS.sourceUrl}
              target="_blank"
              rel="noreferrer"
            >
              Rockstar Newswire: Launch-Termin 19. November 2026
            </a>
          </li>
          <li>
            <a
              className="min-h-11 inline-flex items-center text-cyan-500 underline underline-offset-4"
              href={GTA6_GAME_FACTS.officialSiteUrl}
              target="_blank"
              rel="noreferrer"
            >
              Offizielle GTA-VI-Seite bei Rockstar Games
            </a>
          </li>
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">
          <Link to="/ai" hash="gta" className="font-semibold underline">
            Mira zu Leonida fragen
          </Link>
          {" · "}Dein Spielstand bleibt auf diesem Gerät.
        </p>
      </section>
    </div>
  );
}
