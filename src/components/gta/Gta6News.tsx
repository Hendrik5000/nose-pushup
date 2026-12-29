import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { formatGta6Date, GTA6_GAME_FACTS } from "@/lib/gta6-catalog";
import { GTA6_GUIDE_SOURCES } from "@/lib/gta6-completion";
import { GTA6_CHAPTERS, GTA6_STORY_TOTAL } from "@/lib/gta6-story";
import { GTA6_TROPHIES } from "@/lib/gta6-trophies";

function Source({ href, children }: { href: string; children: string }) {
  return (
    <li>
      <a href={href} target="_blank" rel="noreferrer">
        {children}
        <ArrowUpRight size={16} aria-hidden="true" />
      </a>
    </li>
  );
}

export function Gta6News() {
  const facts = [
    { label: "Erschienen", value: formatGta6Date(GTA6_GAME_FACTS.releaseDate) },
    { label: "Plattformen", value: GTA6_GAME_FACTS.platforms },
    { label: "Schauplatz", value: GTA6_GAME_FACTS.setting },
    { label: "Hauptfiguren", value: GTA6_GAME_FACTS.protagonists },
    { label: "Story", value: `${GTA6_STORY_TOTAL} Missionen in ${GTA6_CHAPTERS.length} Kapiteln` },
    { label: "Trophäen", value: `${GTA6_TROPHIES.length}, davon keine für den Online-Modus` },
    { label: "Fahrzeuge", value: "277 Grundmodelle" },
  ];

  return (
    <div className="gta-stack">
      <section aria-label="Grundfakten" className="gta-panel">
        <h2 className="gta-panel-title">{GTA6_GAME_FACTS.fullTitle}</h2>
        <dl className="gta-facts">
          {facts.map((fact) => (
            <div key={fact.label}>
              <dt>{fact.label}</dt>
              <dd>{fact.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-label="Offizielle Seiten" className="gta-panel">
        <h2 className="gta-panel-title">Offizielle Seiten</h2>
        <ul className="gta-links">
          <Source href={GTA6_GAME_FACTS.sourceUrl}>Rockstar Newswire</Source>
          <Source href={GTA6_GAME_FACTS.officialSiteUrl}>GTA VI bei Rockstar Games</Source>
        </ul>
      </section>

      <section aria-label="Quellen der Listen" className="gta-panel">
        <h2 className="gta-panel-title">Woher die Listen stammen</h2>
        <ul className="gta-links">
          {GTA6_GUIDE_SOURCES.map(({ label, url }) => (
            <Source key={url} href={url}>
              {label}
            </Source>
          ))}
        </ul>
        <p className="gta-note">
          Stand: 28.12.2026. Übernommen sind nur Namen und Zahlen. Ändert ein Update das Spiel, kann
          einzelnes abweichen.
        </p>
      </section>

      <p role="note" className="gta-note">
        Inoffizielles Fan-Projekt ohne Verbindung zu Rockstar Games. Alle Bilder hier sind eigene
        Zeichnungen. Dein Spielstand bleibt auf diesem Gerät.{" "}
        <Link to="/ai" hash="gta">
          Mira zu Leonida fragen
        </Link>
      </p>
    </div>
  );
}
