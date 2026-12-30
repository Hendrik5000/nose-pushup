import { ArrowUpRight, Gamepad2, Music2, Youtube } from "lucide-react";

// These are the creator's explicitly supplied game and verified public channel URLs.
// They are external destinations, not Alo games: no game IDs, XP, or session tracking.
const LINKS = [
  {
    title: "Auf Roblox spielen",
    subtitle: "Axo Bakery",
    href: "https://www.roblox.com/share?code=72f0d876d56f68439dd92f934be245af&type=ExperienceDetails&stamp=1798625444537",
    icon: Gamepad2,
  },
  {
    title: "TikTok",
    subtitle: "@axo.bakery",
    href: "https://www.tiktok.com/@axo.bakery",
    icon: Music2,
  },
  {
    title: "YouTube",
    subtitle: "@axobakery",
    href: "https://www.youtube.com/@axobakery",
    icon: Youtube,
  },
] as const;

export function AxoBakeryLinks() {
  return (
    <section aria-labelledby="axo-bakery-title">
      <h2 id="axo-bakery-title">Axo Bakery</h2>
      <ul className="alo-axo-links">
        {LINKS.map(({ title, subtitle, href, icon: Icon }) => (
          <li key={href}>
            <a
              className="alo-compact-list-row"
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${title} – ${subtitle} (öffnet extern)`}
            >
              <Icon aria-hidden="true" />
              <span>
                <strong>{title}</strong>
                <small>{subtitle}</small>
              </span>
              <ArrowUpRight className="alo-compact-list-arrow" aria-hidden="true" />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
