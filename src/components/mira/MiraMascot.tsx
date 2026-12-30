import "@/mira-mascot.css";
import { SoftPet } from "./SoftPets";
import { isSoftPet, type MiraMascotEmotion, type MiraMascotId } from "@/lib/mira-mascot";

type MascotProps = {
  variant?: MiraMascotId;
  emotion?: MiraMascotEmotion;
  size?: "welcome" | "small" | "choice" | "header";
  waving?: boolean;
  /** How far it has grown with the trainings, 0 to 4. A scarf from 2, a medal from 3, gold at 4. */
  level?: number;
  /** Eyes closed while nothing else is going on. */
  asleep?: boolean;
};

/** Alo's original, decorative companions: the pixel robots and the soft animals. No remote assets. */
export function MiraMascot({
  variant = "pixel",
  emotion = "idle",
  size = "welcome",
  waving = false,
  level = 0,
  asleep = false,
}: MascotProps) {
  return (
    <svg
      className="alo-mira-mascot"
      data-mascot={variant}
      data-emotion={emotion}
      data-size={size}
      data-wave={waving || undefined}
      viewBox={isSoftPet(variant) ? "0 0 126 156" : "0 0 42 52"}
      width="84"
      height="104"
      aria-hidden="true"
      focusable="false"
      shapeRendering={isSoftPet(variant) ? undefined : "crispEdges"}
      xmlns="http://www.w3.org/2000/svg"
    >
      <g className="alo-mira-mascot-body">
        {isSoftPet(variant) ? (
          <SoftPet variant={variant} emotion={emotion} asleep={asleep} level={level} />
        ) : variant === "orbit" ? (
          <OrbitArt emotion={emotion} />
        ) : variant === "nova" ? (
          <NovaArt emotion={emotion} />
        ) : (
          <PixelArt emotion={emotion} />
        )}
        {!isSoftPet(variant) && level >= 2 && (
          <g fill={level >= 4 ? "#ffcf4a" : "#e5484d"}>
            <path d="M11 34h20v3H11ZM26 37h4v6h-4Z" />
            <path fill={level >= 4 ? "#d99a16" : "#b3303a"} d="M11 36h20v1H11ZM26 41h4v2h-4Z" />
          </g>
        )}
        {!isSoftPet(variant) && level >= 3 && (
          <g>
            <path fill="#d99a16" d="M15 37h6v6h-6Z" />
            <path fill="#ffdf7a" d="M16 38h4v4h-4Z" />
          </g>
        )}
      </g>
      {waving && (
        <g
          className="alo-mira-pet-wave-spark"
          fill="#b9f4f4"
          transform={isSoftPet(variant) ? "scale(3)" : undefined}
        >
          <path d="M37 1h2v3h3v2h-3v3h-2V6h-3V4h3Z" />
          <path d="M32 10h1v2h2v1h-2v2h-1v-2h-2v-1h2Z" />
        </g>
      )}
    </svg>
  );
}

function MascotFace({ variant, emotion }: { variant: MiraMascotId; emotion: MiraMascotEmotion }) {
  const colors =
    variant === "orbit"
      ? ["#d2fff5", "#a1ede3"]
      : variant === "nova"
        ? ["#9ff4f8", "#afa9ff"]
        : ["#9cf9f4", "#83d8e9"];
  const [ink, accent] = colors;
  const idleEyes =
    variant === "orbit"
      ? "M14 20h4v5h-4ZM24 20h4v5h-4Z"
      : variant === "nova"
        ? "M13 20h2v-1h4v1h1v3h-2v1h-3v-1h-2ZM23 20h1v-1h4v1h2v3h-2v1h-3v-1h-2Z"
        : "M13 21h2v-1h3v1h2v2h-2v-1h-3v1h-2ZM23 21h2v-1h3v1h2v2h-2v-1h-3v1h-2Z";
  const eyes =
    emotion === "thinking"
      ? "M15 20h4v4h-4ZM26 20h4v4h-4Z"
      : emotion === "happy"
        ? "M12 22h2v-2h4v2h2v2h-2v-2h-4v2h-2ZM22 22h2v-2h4v2h2v2h-2v-2h-4v2h-2Z"
        : emotion === "sad"
          ? "M13 20h3v1h3v3h-3v-1h-3ZM24 21h3v-1h3v3h-3v1h-3Z"
          : idleEyes;
  return (
    <>
      <g className="alo-mira-mascot-eyes" fill={ink}>
        <path d={eyes} />
      </g>
      {emotion === "thinking" ? (
        <g className="alo-mira-mascot-thoughts" fill={accent}>
          <path d="M17 26h2v2h-2Z" />
          <path d="M20 26h2v2h-2Z" />
          <path d="M23 26h2v2h-2Z" />
        </g>
      ) : emotion === "happy" ? (
        <path fill={accent} d="M17 25h2v2h4v-2h2v3h-2v1h-4v-1h-2Z" />
      ) : emotion === "sad" ? (
        <path fill={accent} d="M17 28h2v-2h4v2h2v1h-2v-2h-4v2h-2Z" />
      ) : (
        <path
          fill={accent}
          d={
            variant === "orbit"
              ? "M19 26h1v1h2v-1h1v2h-4Z"
              : variant === "nova"
                ? "M19 26h4v1h-4Z"
                : "M20 26h2v1h-2Z"
          }
        />
      )}
      {variant === "pixel" && <path fill="#5686be" d="M12 26h3v1h-3ZM27 26h3v1h-3Z" />}
    </>
  );
}

function PixelArt({ emotion }: { emotion: MiraMascotEmotion }) {
  return (
    <>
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
      <MascotFace variant="pixel" emotion={emotion} />
    </>
  );
}

function OrbitArt({ emotion }: { emotion: MiraMascotEmotion }) {
  return (
    <>
      <path fill="#102b37" d="M12 32h18v3h4v3h3v7h-5v-2h-2v7h-8v-3h-2v3h-8v-7h-2v2H5v-7h3v-3h4Z" />
      <path fill="#249baf" d="M8 38h5v5H8ZM29 38h5v5h-5ZM14 43h5v5h-5ZM23 43h5v5h-5Z" />
      <path fill="#51c5d2" d="M14 33h14v3h3v6h-3v3H14v-3h-3v-6h3Z" />
      <path fill="#309caf" d="M11 41h20v1h-3v3H14v-3h-3Z" />
      <path fill="#e1fff6" d="M20 39h2v1h1v4h-1v-1h-2v1h-1v-4h1Zm0 1v2h2v-2Z" />
      {/* Softer rounded stepped head with two distinct side pods. */}
      <path
        fill="#12323c"
        d="M12 4h18v2h5v3h3v5h3v12h-3v5h-4v4h-7v3H15v-3H8v-4H4v-5H1V14h3V9h3V6h5Z"
      />
      <path fill="#50b9c9" d="M12 6h18v2h5v4h3v14h-3v5h-5v3H12v-3H7v-5H4V12h3V8h5Z" />
      <path fill="#87e1de" d="M12 6h18v2h5v4h2v4h-3v-4h-5v-2H13v2H8v4H5v-4h2V8h5Z" />
      <path fill="#278caa" d="M4 23h3v4h4v4h20v-4h4v-4h3v3h-3v5h-5v3H12v-3H7v-5H4Z" />
      <path fill="#a8f3ea" d="M2 16h4v9H2ZM36 16h4v9h-4Z" />
      <path fill="#235668" d="M11 13h20v3h3v12h-3v3H11v-3H8V16h3Z" />
      <path fill="#092b37" d="M12 15h18v2h2v10h-2v2H12v-2h-2V17h2Z" />
      <MascotFace variant="orbit" emotion={emotion} />
    </>
  );
}

function NovaArt({ emotion }: { emotion: MiraMascotEmotion }) {
  return (
    <>
      <path fill="#221d3c" d="M12 30h18v3h5v4h3v8h-6v-3h-2v8h-8v-3h-2v3h-8v-8h-2v3H4v-8h3v-4h5Z" />
      <path fill="#8976de" d="M7 37h6v6H7ZM29 37h6v6h-6ZM14 43h5v5h-5ZM23 43h5v5h-5Z" />
      <path fill="#c1c8f6" d="M14 31h14v3h4v8h-5v3H15v-3h-5v-8h4Z" />
      <path fill="#777ebf" d="M10 40h22v2h-5v3H15v-3h-5Z" />
      <path fill="#534ea3" d="M18 36h6v8h-6Z" />
      <path fill="#f3efff" d="M20 37h2v1h1v5h-1v-2h-2v2h-1v-5h1Zm0 1v2h2v-2Z" />
      {/* Pearl-indigo helmet with compact geometric side fins. */}
      <path fill="#24213e" d="M10 4h22v3h4v4h3v5h2v11h-2v4h-4v4H7v-4H3v-4H1V16h2v-5h3V7h4Z" />
      <path fill="#b9c2ee" d="M10 6h22v3h4v4h3v12h-3v4h-4v3H10v-3H6v-4H3V13h3V9h4Z" />
      <path fill="#e3e7fb" d="M10 6h22v3h4v4h-4V11H10v2H6V9h4Z" />
      <path fill="#8a84cb" d="M3 23h4v4h4v3h20v-3h4v-4h4v2h-3v4h-4v3H10v-3H6v-4H3Z" />
      <path fill="#7169c3" d="M2 15h5v11H2ZM35 15h5v11h-5Z" />
      <path fill="#383561" d="M10 12h22v3h3v12h-3v3H10v-3H7V15h3Z" />
      <path fill="#171c39" d="M11 14h20v2h2v10h-2v2H11v-2H9V16h2Z" />
      <MascotFace variant="nova" emotion={emotion} />
      <path fill="#f2edff" d="M17 8h8v1h-8Z" />
    </>
  );
}
