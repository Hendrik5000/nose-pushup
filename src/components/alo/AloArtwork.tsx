import type { ReactNode } from "react";
import "./alo-artwork.css";

/** Small original editorial illustrations, decorative only. No remote assets. */
function drawing(id: string): ReactNode {
  switch (id) {
    case "mira":
      return (
        <>
          <circle cx="24" cy="20" r="13" fill="currentColor" opacity=".12" />
          <path d="M24 7c1 9 4 12 13 13-9 1-12 4-13 13-1-9-4-12-13-13 9-1 12-4 13-13Z" />
          <path
            d="m36 5 1 4 4 1-4 1-1 4-1-4-4-1 4-1 1-4ZM11 29l1 3 3 1-3 1-1 3-1-3-3-1 3-1 1-3Z"
            fill="currentColor"
            stroke="none"
          />
        </>
      );
    case "nexus":
      return (
        <>
          <path
            d="M7 9h23a5 5 0 0 1 5 5v8a5 5 0 0 1-5 5H17l-7 6v-6a5 5 0 0 1-5-5v-8a5 5 0 0 1 2-5Z"
            fill="currentColor"
            fillOpacity=".08"
          />
          <path d="M35 17h3a5 5 0 0 1 5 5v5a5 5 0 0 1-4 5v5l-7-5h-9" />
          <path d="M13 18h14M13 22h9" opacity=".65" />
        </>
      );
    case "training":
      return (
        <>
          <path d="M7 33h34M11 28l7-7m12-2 7-7" opacity=".30" />
          <path
            d="m14 13 21 15M9 10l5-4 5 7-5 4zm24 16 5-4 6 8-5 4z"
            fill="currentColor"
            fillOpacity=".16"
          />
          <path d="m7 13 6 8m25-2 6 8M14 13l16 12" />
        </>
      );
    case "exercises":
    case "calisthenics":
      return (
        <>
          <path d="M5 33h38M8 16h32" opacity=".45" />
          <circle cx="24" cy="10" r="4" fill="currentColor" fillOpacity=".14" />
          <path d="M24 14v10m-13-8 13 3 13-3m-13 8-7 9m7-9 7 9" />
        </>
      );
    case "battle":
    case "season":
    case "battle-league":
    case "leaderboard":
      return (
        <>
          <path
            d="M14 7h20v9c0 7-5 11-10 11s-10-4-10-11V7Z"
            fill="currentColor"
            fillOpacity=".12"
          />
          <path d="M14 11H7v5c0 5 4 7 9 7m18-12h7v5c0 5-4 7-9 7m-8 4v7m-8 0h16" />
          <path d="m24 10 2 4 4 1-3 3 1 4-4-2-4 2 1-4-3-3 4-1 2-4Z" opacity=".7" />
        </>
      );
    case "clubs":
      return (
        <>
          <circle cx="24" cy="12" r="5" fill="currentColor" fillOpacity=".14" />
          <circle cx="10" cy="18" r="4" />
          <circle cx="38" cy="18" r="4" />
          <path d="M15 33v-5c0-6 4-9 9-9s9 3 9 9v5H15ZM4 32v-4c0-4 3-7 6-7l4 2m30 9v-4c0-4-3-7-6-7l-4 2" />
        </>
      );
    case "health":
      return (
        <>
          <path
            d="M24 34C8 24 6 15 13 10c4-3 9-1 11 3 2-4 7-6 11-3 7 5 5 14-11 24Z"
            fill="currentColor"
            fillOpacity=".08"
          />
          <path d="M6 22h10l4-8 5 16 5-8h12" />
        </>
      );
    case "gta6":
      return (
        <>
          <path d="M5 34V13l19-9 19 9v21H5Z" fill="currentColor" fillOpacity=".08" />
          <path d="M10 15h28v19H10V15Zm3 4h22m-22 4h22" opacity=".55" />
          <path
            d="m13 29 5-6h13l5 6m-25 0h27l3 5v2H8v-2l3-5Z"
            fill="currentColor"
            fillOpacity=".18"
          />
          <path d="M14 33h5m10 0h5" />
        </>
      );
    case "neonhain-city-drive":
      return (
        <>
          <path d="M5 25 14 9l8 3V6l10 3V17l7-4 4 12" opacity=".50" />
          <path d="M6 32h36M14 25l4-6h13l5 6" />
          <path d="M13 24h24l3 4v5H9v-5l4-4Z" fill="currentColor" fillOpacity=".20" />
          <path d="M15 29h5m8 0h6M13 33v3m23-3v3M24 7v5" />
        </>
      );
    case "sport":
      return (
        <>
          <rect x="5" y="7" width="38" height="26" rx="3" fill="currentColor" fillOpacity=".08" />
          <path d="M24 7v26M5 14h7v12H5m38-12h-7v12h7" opacity=".7" />
          <circle cx="24" cy="20" r="5" />
          <circle cx="31" cy="12" r="2" fill="currentColor" stroke="none" />
        </>
      );
    case "marketplace":
      return (
        <>
          <path d="M8 16 11 7h26l3 9M9 21v13h30V21" />
          <path
            d="M7 16h34v3a5 5 0 0 1-9 3 5 5 0 0 1-8 0 5 5 0 0 1-8 0 5 5 0 0 1-9-3Z"
            fill="currentColor"
            fillOpacity=".16"
          />
          <path d="M17 7v9m7-9v9m7-9v9m-17 13h8v5m7-9h6v5h-6z" opacity=".75" />
        </>
      );
    case "games":
      return (
        <>
          <path
            d="M12 12h24c4 0 7 4 8 9l1 5c1 6-4 9-8 5l-5-6H16l-5 6c-4 4-9 1-8-5l1-5c1-5 4-9 8-9Z"
            fill="currentColor"
            fillOpacity=".14"
          />
          <path d="M13 17v9m-4-4h8M23 18h2m-2 5h2" />
          <circle cx="34" cy="18" r="1.5" />
          <circle cx="38" cy="22" r="1.5" />
          <circle cx="34" cy="26" r="1.5" />
          <circle cx="30" cy="22" r="1.5" />
        </>
      );
    case "postfach":
      return (
        <>
          <rect x="7" y="11" width="34" height="22" rx="4" fill="currentColor" fillOpacity=".11" />
          <path d="m8 13 16 12 16-12M8 31l11-10m21 10L29 21" />
          <path d="M17 7h14" opacity=".54" />
        </>
      );
    case "profile":
      return (
        <>
          <rect x="7" y="6" width="34" height="28" rx="4" fill="currentColor" fillOpacity=".08" />
          <circle cx="18" cy="16" r="5" fill="currentColor" fillOpacity=".18" />
          <path d="M10 30v-3c0-5 4-8 8-8s8 3 8 8v3M29 13h8m-8 6h8m-5 6h5" />
        </>
      );
    case "apps":
      return (
        <>
          <rect x="7" y="6" width="15" height="13" rx="3" fill="currentColor" fillOpacity=".12" />
          <rect x="26" y="6" width="15" height="13" rx="3" />
          <rect x="7" y="23" width="15" height="13" rx="3" />
          <rect x="26" y="23" width="15" height="13" rx="3" fill="currentColor" fillOpacity=".12" />
        </>
      );
    case "appearance":
      return (
        <>
          <rect x="5" y="6" width="38" height="28" rx="5" fill="currentColor" fillOpacity=".07" />
          <path d="M24 6v28M9 29l8-8 5 5m5 3 7-10 5 5" />
          <circle cx="15" cy="14" r="3" fill="currentColor" fillOpacity=".35" />
          <path d="M35 10a5 5 0 1 0 5 6 5 5 0 0 1-5-6Z" fill="currentColor" fillOpacity=".18" />
        </>
      );
    case "community":
      return (
        <>
          <circle cx="15" cy="13" r="5" fill="currentColor" fillOpacity=".15" />
          <circle cx="33" cy="13" r="5" fill="currentColor" fillOpacity=".15" />
          <path d="M5 32v-4c0-6 4-9 10-9s10 3 10 9v4H5Zm20 0h18v-4c0-6-4-9-10-9-3 0-5 1-7 3" />
          <path d="M24 6v5m-2.5-2.5h5" opacity=".65" />
        </>
      );
    case "notifications":
      return (
        <>
          <path
            d="M10 28h28l-3-7v-5c0-7-5-11-11-11s-11 4-11 11v5l-3 7Z"
            fill="currentColor"
            fillOpacity=".10"
          />
          <path d="M19 32c1 5 9 5 10 0M5 17v-6m38 6v-6" />
          <circle cx="36" cy="8" r="3" fill="currentColor" stroke="none" />
        </>
      );
    case "controls":
      return (
        <>
          <path d="M7 15h8l10-8v26l-10-8H7Z" fill="currentColor" fillOpacity=".13" />
          <path d="M31 13c5 4 5 10 0 14m5-18c8 7 8 15 0 22" />
        </>
      );
    case "history":
      return (
        <>
          <circle cx="24" cy="20" r="14" fill="currentColor" fillOpacity=".07" />
          <path d="M24 10v10l7 4M8 15l4-8 7 3M5 15h8" />
        </>
      );
    case "support":
      return (
        <>
          <path
            d="M7 19a17 17 0 1 1 17 17H13l-6 3v-8l0-12Z"
            fill="currentColor"
            fillOpacity=".08"
          />
          <path d="M18 15c0-7 12-7 12 0 0 4-6 4-6 9" />
          <circle cx="24" cy="29" r="1.5" fill="currentColor" stroke="none" />
        </>
      );
    case "security":
      return (
        <>
          <path
            d="M24 5 40 11v10c0 8-7 13-16 17C15 34 8 29 8 21V11Z"
            fill="currentColor"
            fillOpacity=".08"
          />
          <rect x="17" y="17" width="14" height="12" rx="3" fill="currentColor" fillOpacity=".15" />
          <path d="M20 17v-3a4 4 0 0 1 8 0v3m-4 5v3" />
        </>
      );
    case "alo-lokal":
      return (
        <>
          <ellipse cx="24" cy="9" rx="15" ry="5" fill="currentColor" fillOpacity=".15" />
          <path d="M9 9v22c0 3 7 5 15 5s15-2 15-5V9M9 19c0 3 7 5 15 5s15-2 15-5M9 28c0 3 7 5 15 5s15-2 15-5" />
        </>
      );
    case "settings":
      return (
        <>
          <path d="M8 10h32M8 20h32M8 30h32" opacity=".48" />
          <rect x="14" y="6" width="7" height="8" rx="3" fill="currentColor" fillOpacity=".22" />
          <rect x="29" y="16" width="7" height="8" rx="3" fill="currentColor" fillOpacity=".22" />
          <rect x="19" y="26" width="7" height="8" rx="3" fill="currentColor" fillOpacity=".22" />
        </>
      );
    case "tools":
      return (
        <>
          <rect x="7" y="10" width="34" height="25" rx="5" fill="currentColor" fillOpacity=".10" />
          <path d="M17 10V6h14v4M7 19h34m-24 0v5h14v-5" />
          <path d="M13 29h8m7 0h7" opacity=".5" />
        </>
      );
    case "leitstelle":
      return (
        <>
          <rect x="7" y="6" width="34" height="27" rx="4" fill="currentColor" fillOpacity=".07" />
          <path d="M7 14h34M13 19h10v9H13zm16 0h6m-6 4h6m-6 5h6M17 37h14" />
        </>
      );
    case "today":
    case "programs":
      return (
        <>
          <rect x="9" y="7" width="30" height="28" rx="4" fill="currentColor" fillOpacity=".08" />
          <path d="M9 15h30M16 5v6M32 5v6m-17 11 3 3 5-6m-8 12 3 2 5-5M27 22h7m-7 8h7" />
        </>
      );
    case "search":
      return (
        <>
          <circle cx="21" cy="17" r="11" fill="currentColor" fillOpacity=".10" />
          <path d="m29 25 12 12M14 17h14m-7-7v14" opacity=".8" />
        </>
      );
    case "capture":
      return (
        <>
          <rect x="12" y="7" width="24" height="28" rx="4" fill="currentColor" fillOpacity=".10" />
          <path d="M17 15h14M17 20h10M17 25h5M34 22v13m-6-6h12" />
        </>
      );
    case "collections":
      return (
        <>
          <path d="M7 14V9l3-3h12l4 4h14v24H7Z" fill="currentColor" fillOpacity=".12" />
          <path d="M7 16h33l-4 18H7m7-12h17m-17 6h12" />
        </>
      );
    case "shortcuts":
    case "kupferkern":
      return (
        <>
          <path d="M25 4 9 24h13l-2 12 19-23H26l-1-9Z" fill="currentColor" fillOpacity=".18" />
          <path d="M9 9h7m22 22h4M5 14h4" opacity=".5" />
        </>
      );
    case "privacy":
    case "grid-defense":
      return (
        <>
          <path
            d="M24 5 39 11v9c0 8-5 13-15 17C14 33 9 28 9 20v-9Z"
            fill="currentColor"
            fillOpacity=".12"
          />
          <path d="m17 20 5 5 10-11" />
        </>
      );
    case "chess":
      return (
        <>
          <path
            d="M16 34h17M14 29h21v5H14ZM19 29c4-4 3-8-1-11l7-12 4 9 8 3-6 5-6-2c2 4 7 7 8 8"
            fill="currentColor"
            fillOpacity=".16"
          />
          <circle cx="28" cy="14" r="1.5" fill="currentColor" stroke="none" />
          <path d="M5 36h38" opacity=".45" />
        </>
      );
    case "neon-starfighter":
      return (
        <>
          <path d="M24 4 34 29l-10-4-10 4 10-25Z" fill="currentColor" fillOpacity=".18" />
          <path d="m14 21-7 10 11-2m16-8 7 10-11-2m-8 3-2 5m8-5 2 5M24 14v7M8 7v4m-2-2h4m30 3v4m-2-2h4" />
        </>
      );
    case "alarm":
      return (
        <>
          <circle cx="24" cy="22" r="12" fill="currentColor" fillOpacity=".08" />
          <path d="M24 13v9l6 4M10 8l5-4m23 4-5-4M15 32l-4 5m22-5 4 5" />
        </>
      );
    case "run":
      return (
        <>
          <path d="M8 30h32M9 20l5-9 9 6 8 3v6H8z" fill="currentColor" fillOpacity=".12" />
          <path d="M14 12l6 8m0-4 4 3m-7 6h17M5 15h5m-6 7h3" />
        </>
      );
    default:
      return null;
  }
}

export function AloArtwork({
  id,
  fallback,
  className,
}: {
  id: string;
  fallback: ReactNode;
  className?: string;
}) {
  const art = drawing(id);
  return (
    <span
      className={["alo-artwork", className].filter(Boolean).join(" ")}
      aria-hidden="true"
      data-artwork={art ? id : "icon"}
    >
      {art ? (
        <svg
          viewBox="0 0 48 40"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          focusable="false"
        >
          {art}
        </svg>
      ) : (
        fallback
      )}
    </span>
  );
}
