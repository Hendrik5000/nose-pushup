import type { CSSProperties } from "react";
import { Search } from "lucide-react";
import { browserHost, browserSiteHue } from "@/lib/browser-omnibox";
import type { BrowserPlace } from "@/lib/browser-extras";

/** Zeichen einer Seite aus ihrem Namen. Fremde Symbole würden verraten, was jemand besucht. */
export function BrowserSiteMark({ place }: { place: Pick<BrowserPlace, "kind" | "value"> }) {
  const host = place.kind === "url" ? browserHost(place.value) : "";
  const name = host.replace(/^(?:[a-z]{2}|m|mobile)\.(?=[^.]+\.[^.]+)/, "").replace(/^m\./, "");
  return (
    <span
      className="alo-browser-mark"
      data-search={place.kind === "search" || undefined}
      style={host ? ({ "--mark-hue": browserSiteHue(host) } as CSSProperties) : undefined}
      aria-hidden="true"
    >
      {place.kind === "search" ? <Search /> : name.slice(0, 1).toUpperCase()}
    </span>
  );
}
