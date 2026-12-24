import "@/mira-mascot.css";

/** Alo's original, decorative pixel companion. Only used in Mira's empty welcome. */
export function MiraMascot() {
  return (
    <svg
      className="alo-mira-mascot"
      viewBox="0 0 42 52"
      width="84"
      height="104"
      aria-hidden="true"
      focusable="false"
      shapeRendering="crispEdges"
      xmlns="http://www.w3.org/2000/svg"
    >
      <g className="alo-mira-mascot-body">
        <g transform="translate(0 7)">
          {/* Short boots, little arms and a soft, stepped body silhouette. */}
          <path
            fill="#11192f"
            d="M12 30h18v2h5v3h3v7h-5v-2h-2v4h-8v-2h-4v2h-8v-4h-2v2H4v-7h3v-3h5Z"
          />
          <path fill="#4054bc" d="M7 35h5v5H7ZM30 35h5v5h-5ZM13 39h5v3h-5ZM24 39h5v3h-5Z" />
          <path fill="#7189f6" d="M14 30h14v3h3v6h-4v2H15v-2h-4v-6h3Z" />
          <path fill="#5368d6" d="M11 37h20v2h-4v2H15v-2h-4Z" />
          {/* A small original Alo badge, not a coding-provider symbol. */}
          <path fill="#b9f4f4" d="M20 33h2v1h1v4h-1v-1h-2v1h-1v-4h1Zm0 1v2h2v-2Z" />
        </g>
        {/* Distinctive antenna and stepped helmet. */}
        <path fill="#1d2645" d="M20 1h3v2h3v4h-5V5h-3V3h2Z" />
        <path fill="#81b7ff" d="M20 2h3v3h-3Z" />
        <path
          fill="#17223f"
          d="M13 6h16v2h5v3h4v5h2v12h-2v5h-4v3h-7v2H15v-2H8v-3H4v-5H2V16h2v-5h4V8h5Z"
        />
        <path fill="#657ef0" d="M13 8h16v2h5v3h4v14h-2v5h-5v2H11v-2H6v-5H4V17h2v-4h4v-3h3Z" />
        <path fill="#94acff" d="M13 8h16v2h5v3h2v3h-3v-3h-5v-2H14v2H9v4H6v-4h4v-3h3Z" />
        <path fill="#4a61c8" d="M4 23h3v5h4v3h20v-3h4v-5h3v4h-2v5h-5v2H11v-2H6v-5H4Z" />
        {/* Visor, symmetric cyan eyes and warm little cheeks. */}
        <path fill="#263663" d="M12 14h18v2h3v3h2v9h-2v3h-3v2H12v-2H9v-3H7v-9h2v-3h3Z" />
        <path fill="#111a33" d="M12 16h18v2h3v10h-3v3H12v-3H9V18h3Z" />
        <g className="alo-mira-mascot-eyes" fill="#9cf9f4">
          <path d="M13 21h2v-1h3v1h2v2h-2v-1h-3v1h-2Z" />
          <path d="M23 21h2v-1h3v1h2v2h-2v-1h-3v1h-2Z" />
        </g>
        <path fill="#5686be" d="M12 26h3v1h-3ZM27 26h3v1h-3Z" />
        <path fill="#83d8e9" d="M20 26h2v1h-2Z" />
      </g>
    </svg>
  );
}
