import { ArrowUpRight, Gamepad2, Music2, Youtube } from "lucide-react";

import { AXO_BAKERY_LINKS } from "@/lib/axo-bakery-links";

const icons = { roblox: Gamepad2, tiktok: Music2, youtube: Youtube } as const;

export function AxoBakeryLinks() {
  return (
    <section aria-labelledby="axo-bakery-title">
      <h2 id="axo-bakery-title">Axo Bakery</h2>
      <ul className="alo-axo-links">
        {AXO_BAKERY_LINKS.map(({ key, title, subtitle, href }) => {
          const Icon = icons[key];
          return (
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
          );
        })}
      </ul>
    </section>
  );
}
