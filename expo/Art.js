import { night } from "./palette";
import { useTheme } from "./Theme";
import { nativeMiraMarkStops } from "./app-icon-colors";
import { AccessibilityInfo } from "react-native";
import React, { useId, useState, useEffect } from "react";
import Svg, {
  G,
  Path,
  Mask,
  Rect,
  Defs,
  RadialGradient,
  LinearGradient,
  Stop,
  Circle,
} from "react-native-svg";
export function MoonLand({ wide, palette = night }) {
  const id = "m" + useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <Svg
      width="100%"
      height="100%"
      style={{ position: "absolute", bottom: 0 }}
      viewBox="0 0 1200 600"
      preserveAspectRatio="xMidYMax slice"
    >
      <Defs>
        <RadialGradient id={`${id}halo`}>
          <Stop stopColor={palette.light} stopOpacity=".55" />
          <Stop offset=".45" stopColor={palette.light} stopOpacity=".16" />
          <Stop offset="1" stopColor={palette.light} stopOpacity="0" />
        </RadialGradient>
        <LinearGradient id={`${id}disc`} x2="0" y2="1">
          <Stop stopColor={palette.disc} />
          <Stop offset="1" stopColor={palette.light} />
        </LinearGradient>
        {["far", "mid", "near"].map((layer) => (
          <LinearGradient key={layer} id={id + layer} x2="0" y2="1">
            <Stop stopColor={palette[layer]} />
            <Stop offset="1" stopColor={palette.ground} />
          </LinearGradient>
        ))}
      </Defs>
      <G transform={wide ? "translate(300 -30)" : undefined}>
        <Circle cx="600" cy="270" r="330" fill={`url(#${id}halo)`} />
        <Circle cx="600" cy="270" r="92" fill={`url(#${id}disc)`} />
      </G>
      <Path
        fill={`url(#${id}far)`}
        d="M0 330C90 300 150 262 232 286S372 352 452 318S566 268 640 300S780 356 868 306S1040 246 1200 318V600H0Z"
      />
      <Path
        fill={`url(#${id}mid)`}
        d="M0 372C120 392 206 330 318 352S498 424 610 388S806 336 906 372S1090 412 1200 360V600H0Z"
      />
      <Path
        fill={`url(#${id}near)`}
        d="M0 452C150 410 262 424 396 462S650 500 790 454S1050 404 1200 448V600H0Z"
      />
    </Svg>
  );
}
import { SoftPet, isSoftPet } from "./SoftPets";
export function Robot({ busy, variant = "pixel", width = 26.4, happy = false }) {
  const emotion = busy ? "thinking" : happy ? "happy" : "idle";
  const soft = isSoftPet(variant);
  return (
    <Svg width={width} height={(width * 52) / 42} viewBox={soft ? "0 0 126 156" : "0 0 42 52"}>
      {soft ? (
        <SoftPet variant={variant} emotion={emotion} level={1} asleep={false} />
      ) : variant === "orbit" ? (
        <OrbitArt emotion={emotion} />
      ) : variant === "nova" ? (
        <NovaArt emotion={emotion} />
      ) : (
        <PixelArt emotion={emotion} />
      )}
    </Svg>
  );
}
function OrbitArt({ emotion }) {
  return (
    <>
      <Path fill="#102b37" d="M12 32h18v3h4v3h3v7h-5v-2h-2v7h-8v-3h-2v3h-8v-7h-2v2H5v-7h3v-3h4Z" />
      <Path fill="#249baf" d="M8 38h5v5H8ZM29 38h5v5h-5ZM14 43h5v5h-5ZM23 43h5v5h-5Z" />
      <Path fill="#51c5d2" d="M14 33h14v3h3v6h-3v3H14v-3h-3v-6h3Z" />
      <Path fill="#309caf" d="M11 41h20v1h-3v3H14v-3h-3Z" />
      <Path fill="#e1fff6" d="M20 39h2v1h1v4h-1v-1h-2v1h-1v-4h1Zm0 1v2h2v-2Z" />
      {/* Softer rounded stepped head with two distinct side pods. */}
      <Path
        fill="#12323c"
        d="M12 4h18v2h5v3h3v5h3v12h-3v5h-4v4h-7v3H15v-3H8v-4H4v-5H1V14h3V9h3V6h5Z"
      />
      <Path fill="#50b9c9" d="M12 6h18v2h5v4h3v14h-3v5h-5v3H12v-3H7v-5H4V12h3V8h5Z" />
      <Path fill="#87e1de" d="M12 6h18v2h5v4h2v4h-3v-4h-5v-2H13v2H8v4H5v-4h2V8h5Z" />
      <Path fill="#278caa" d="M4 23h3v4h4v4h20v-4h4v-4h3v3h-3v5h-5v3H12v-3H7v-5H4Z" />
      <Path fill="#a8f3ea" d="M2 16h4v9H2ZM36 16h4v9h-4Z" />
      <Path fill="#235668" d="M11 13h20v3h3v12h-3v3H11v-3H8V16h3Z" />
      <Path fill="#092b37" d="M12 15h18v2h2v10h-2v2H12v-2h-2V17h2Z" />
      <MascotFace variant="orbit" emotion={emotion} />
    </>
  );
}

function NovaArt({ emotion }) {
  return (
    <>
      <Path fill="#221d3c" d="M12 30h18v3h5v4h3v8h-6v-3h-2v8h-8v-3h-2v3h-8v-8h-2v3H4v-8h3v-4h5Z" />
      <Path fill="#8976de" d="M7 37h6v6H7ZM29 37h6v6h-6ZM14 43h5v5h-5ZM23 43h5v5h-5Z" />
      <Path fill="#c1c8f6" d="M14 31h14v3h4v8h-5v3H15v-3h-5v-8h4Z" />
      <Path fill="#777ebf" d="M10 40h22v2h-5v3H15v-3h-5Z" />
      <Path fill="#534ea3" d="M18 36h6v8h-6Z" />
      <Path fill="#f3efff" d="M20 37h2v1h1v5h-1v-2h-2v2h-1v-5h1Zm0 1v2h2v-2Z" />
      {/* Pearl-indigo helmet with compact geometric side fins. */}
      <Path fill="#24213e" d="M10 4h22v3h4v4h3v5h2v11h-2v4h-4v4H7v-4H3v-4H1V16h2v-5h3V7h4Z" />
      <Path fill="#b9c2ee" d="M10 6h22v3h4v4h3v12h-3v4h-4v3H10v-3H6v-4H3V13h3V9h4Z" />
      <Path fill="#e3e7fb" d="M10 6h22v3h4v4h-4V11H10v2H6V9h4Z" />
      <Path fill="#8a84cb" d="M3 23h4v4h4v3h20v-3h4v-4h4v2h-3v4h-4v3H10v-3H6v-4H3Z" />
      <Path fill="#7169c3" d="M2 15h5v11H2ZM35 15h5v11h-5Z" />
      <Path fill="#383561" d="M10 12h22v3h3v12h-3v3H10v-3H7V15h3Z" />
      <Path fill="#171c39" d="M11 14h20v2h2v10h-2v2H11v-2H9V16h2Z" />
      <MascotFace variant="nova" emotion={emotion} />
      <Path fill="#f2edff" d="M17 8h8v1h-8Z" />
    </>
  );
}
function MascotFace({ variant, emotion }) {
  const [blink, setBlink] = useState(false);
  useEffect(() => {
    let timer,
      reset,
      alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (reduced || !alive) return;
      function close() {
        setBlink(true);
        reset = setTimeout(() => setBlink(false), 140);
        timer = setTimeout(close, 5000);
      }
      timer = setTimeout(close, 4700);
    });
    return () => {
      alive = false;
      clearTimeout(timer);
      clearTimeout(reset);
    };
  }, []);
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
      <G fill={ink} transform={blink ? "translate(0 18) scale(1 0.18)" : undefined}>
        <Path d={eyes} />
      </G>
      {emotion === "thinking" ? (
        <G fill={accent}>
          <Path d="M17 26h2v2h-2Z" />
          <Path d="M20 26h2v2h-2Z" />
          <Path d="M23 26h2v2h-2Z" />
        </G>
      ) : emotion === "happy" ? (
        <Path fill={accent} d="M17 25h2v2h4v-2h2v3h-2v1h-4v-1h-2Z" />
      ) : emotion === "sad" ? (
        <Path fill={accent} d="M17 28h2v-2h4v2h2v1h-2v-2h-4v2h-2Z" />
      ) : (
        <Path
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
      {variant === "pixel" && <Path fill="#5686be" d="M12 26h3v1h-3ZM27 26h3v1h-3Z" />}
    </>
  );
}

function PixelArt({ emotion }) {
  return (
    <>
      <G transform="translate(0 7)">
        {/* Short boots, little arms and a soft, stepped body silhouette. */}
        <Path
          fill="#11192f"
          d="M12 30h18v2h5v3h3v7h-5v-2h-2v4h-8v-2h-4v2h-8v-4h-2v2H4v-7h3v-3h5Z"
        />
        <Path fill="#4054bc" d="M7 35h5v5H7ZM30 35h5v5h-5ZM13 39h5v3h-5ZM24 39h5v3h-5Z" />
        <Path fill="#7189f6" d="M14 30h14v3h3v6h-4v2H15v-2h-4v-6h3Z" />
        <Path fill="#5368d6" d="M11 37h20v2h-4v2H15v-2h-4Z" />
        {/* A small original Alo badge, not a coding-provider symbol. */}
        <Path fill="#b9f4f4" d="M20 33h2v1h1v4h-1v-1h-2v1h-1v-4h1Zm0 1v2h2v-2Z" />
      </G>
      {/* Distinctive antenna and stepped helmet. */}
      <Path fill="#1d2645" d="M20 1h3v2h3v4h-5V5h-3V3h2Z" />
      <Path fill="#81b7ff" d="M20 2h3v3h-3Z" />
      <Path
        fill="#17223f"
        d="M13 6h16v2h5v3h4v5h2v12h-2v5h-4v3h-7v2H15v-2H8v-3H4v-5H2V16h2v-5h4V8h5Z"
      />
      <Path fill="#657ef0" d="M13 8h16v2h5v3h4v14h-2v5h-5v2H11v-2H6v-5H4V17h2v-4h4v-3h3Z" />
      <Path fill="#94acff" d="M13 8h16v2h5v3h2v3h-3v-3h-5v-2H14v2H9v4H6v-4h4v-3h3Z" />
      <Path fill="#4a61c8" d="M4 23h3v5h4v3h20v-3h4v-5h3v4h-2v5h-5v2H11v-2H6v-5H4Z" />
      {/* Visor, symmetric cyan eyes and warm little cheeks. */}
      <Path fill="#263663" d="M12 14h18v2h3v3h2v9h-2v3h-3v2H12v-2H9v-3H7v-9h2v-3h3Z" />
      <Path fill="#111a33" d="M12 16h18v2h3v10h-3v3H12v-3H9V18h3Z" />
      <MascotFace variant="pixel" emotion={emotion} />
    </>
  );
}

export function MiraMark({ size = 24, seasonalStops }) {
  const id = "m" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const { light } = useTheme();
  const [first, middle, last] = seasonalStops ?? nativeMiraMarkStops(light);
  return (
    <Svg viewBox="0 0 24 24" width={size} height={size} fill="none">
      <Defs>
        <LinearGradient id={`${id}c`} x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
          <Stop stopColor={first} />
          <Stop stopColor={middle} offset="0.5" />
          <Stop stopColor={last} offset="1" />
        </LinearGradient>
        {/* Eyes and the gap around the spark are holes, so any background shows through. */}
        <Mask id={`${id}m`} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
          <Path fill="#fff" d="M0 0h24v24H0z" />
          <G fill="#000">
            <Rect x="8.1" y="9.6" width="2.3" height="5" rx="1.15" />
            <Rect x="13.2" y="9.6" width="2.3" height="5" rx="1.15" />
          </G>
          <Circle cx="19.4" cy="4.9" r="4.9" fill="#000" />
        </Mask>
      </Defs>
      <Path
        mask={`url(#${id}m)`}
        fill={`url(#${id}c)`}
        d="M11.8 3.6c6.1 0 8.9 2.6 8.9 8.7s-2.8 8.7-8.9 8.7-8.9-2.6-8.9-8.7 2.8-8.7 8.9-8.7Z"
      />
      <Path
        fill={`url(#${id}c)`}
        d="M19.4 1.1c.5 2.4 1.4 3.3 3.8 3.8-2.4.5-3.3 1.4-3.8 3.8-.5-2.4-1.4-3.3-3.8-3.8 2.4-.5 3.3-1.4 3.8-3.8Z"
      />
    </Svg>
  );
}
