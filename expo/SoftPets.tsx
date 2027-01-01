import React, { useId } from "react";
import Svg, {
  G,
  Path,
  LinearGradient,
  RadialGradient,
  Stop,
  Ellipse,
  Circle,
  Defs,
} from "react-native-svg";
import type { ReactNode } from "react";
export const MIRA_MASCOTS = [
  { id: "pixel", label: "Pixel", description: "Blau · Antenne" },
  { id: "orbit", label: "Orbit", description: "Türkis · Kopfhörer" },
  { id: "nova", label: "Nova", description: "Indigo · Raumfahrer" },
  { id: "mochi", label: "Mochi", description: "Rosa · Kätzchen" },
  { id: "koa", label: "Koa", description: "Grau · Koala" },
  { id: "pip", label: "Pip", description: "Blau · Pinguin" },
  { id: "flux", label: "Flux", description: "Orange · Flamme" },
  { id: "axel", label: "Axel", description: "Rosa · Axolotl" },
  { id: "terra", label: "Terra", description: "Grün · Waldgeist" },
  { id: "luna", label: "Luna", description: "Lila · Eule" },
  { id: "drako", label: "Drako", description: "Türkis · Drache" },
] as const;

export type MiraMascotId = (typeof MIRA_MASCOTS)[number]["id"];
/** The first three are drawn in pixels, everyone who joined later is drawn softly. */
export type SoftPetId = Exclude<MiraMascotId, "pixel" | "orbit" | "nova">;
export const isSoftPet = (id: MiraMascotId): id is SoftPetId =>
  id !== "pixel" && id !== "orbit" && id !== "nova";
export type MiraMascotEmotion = "idle" | "thinking" | "happy" | "sad";

/** Alo's own soft animals, drawn with round shapes and light. The robots stay pixels. */
type Look = {
  /** Fur in the light, in the middle and in the shade. */
  fur: readonly [string, string, string];
  belly: string;
  cheek: string;
  ink: string;
};
type Part = (look: Look, paint: { fur: string; belly: string }) => ReactNode;
type Pet = Look & { behind?: Part; head?: Part; front?: Part; mouth?: "beak" | "nose" };

const PETS = {
  mochi: {
    fur: ["#fff3f7", "#ffc2d8", "#f08bb1"],
    belly: "#fffafc",
    cheek: "#ff8fb5",
    ink: "#4b2036",
    behind: ({ fur }, paint) => (
      <>
        <Path
          d="M88 128c22 4 30-12 22-26"
          fill="none"
          stroke={fur[2]}
          strokeWidth="10"
          strokeLinecap="round"
        />
        <Path d="M24 46 25 13c0-5 5-6 8-3l21 18Z" fill={paint.fur} />
        <Path d="M102 46 101 13c0-5-5-6-8-3L72 28Z" fill={paint.fur} />
        <Path d="m31 34 1-13 12 11ZM95 34l-1-13-12 11Z" fill={fur[2]} />
      </>
    ),
    front: ({ fur }) => (
      <Path
        d="M55 26c2 6 2 9 1 13M63 24v14M71 26c-2 6-2 9-1 13"
        fill="none"
        stroke={fur[2]}
        strokeWidth="4"
        strokeLinecap="round"
      />
    ),
  },
  koa: {
    fur: ["#f3f6fb", "#b9c4d6", "#8390a8"],
    belly: "#f8fafd",
    cheek: "#f6a8b5",
    ink: "#2a3040",
    mouth: "nose",
    behind: (_, paint) => (
      <>
        <Circle cx="21" cy="42" r="19" fill={paint.fur} />
        <Circle cx="105" cy="42" r="19" fill={paint.fur} />
        <Circle cx="21" cy="43" r="11" fill="#f7c3cc" />
        <Circle cx="105" cy="43" r="11" fill="#f7c3cc" />
      </>
    ),
  },
  pip: {
    fur: ["#7f9bd8", "#3f5aa3", "#26376e"],
    belly: "#ffffff",
    cheek: "#ffa7a0",
    ink: "#1a2347",
    mouth: "beak",
    front: () => (
      <Path
        d="M63 45c-9-12-34-8-34 17 0 20 17 28 34 28s34-8 34-28c0-25-25-29-34-17Z"
        fill="#ffffff"
      />
    ),
    head: ({ fur }) => (
      <Path
        d="M60 22c-2-8 2-13 7-14-1 4 0 6 3 8-3 1-4 3-4 6"
        fill={fur[1]}
        stroke={fur[1]}
        strokeWidth="3"
        strokeLinejoin="round"
      />
    ),
  },
  flux: {
    fur: ["#fff0a6", "#ffb03a", "#f2662a"],
    belly: "#fff7d1",
    cheek: "#ff7d54",
    ink: "#5a230f",
    behind: ({ fur }) => (
      <Path
        d="M63 0c3 13 18 15 21 29 6-5 8-10 8-16 14 13 21 31 18 50-3 25-22 40-47 40S19 88 16 63c-2-15 2-26 11-36 1 8 4 12 9 14C38 23 55 19 63 0Z"
        fill={fur[2]}
      />
    ),
    head: () => (
      <Path d="M63 16c1 8 10 11 12 20-4 5-20 5-24 0 1-8 11-10 12-20Z" fill="#fff3b8" opacity=".9" />
    ),
  },
  axel: {
    fur: ["#fff1f4", "#ffb3c7", "#ee7f9f"],
    belly: "#fff8fa",
    cheek: "#ff86a5",
    ink: "#4c2032",
    behind: ({ fur }) => (
      <>
        <Path d="M86 126c14 8 28 4 32-10-10-2-20-2-30 2Z" fill={fur[2]} />
        <G fill="none" stroke="#e0527f" strokeWidth="8" strokeLinecap="round">
          <Path d="M27 44C17 40 12 33 11 24M23 57C13 57 6 53 2 46M26 71c-9 4-16 4-23 0" />
          <Path d="M99 44c10-4 15-11 16-20M103 57c10 0 17-4 21-11M100 71c9 4 16 4 23 0" />
        </G>
      </>
    ),
  },
  terra: {
    fur: ["#eaffd6", "#8fd67c", "#4a9f57"],
    belly: "#f6ffe9",
    cheek: "#f7b27d",
    ink: "#1f3d25",
    head: () => (
      <G>
        <Path d="M63 28V12" stroke="#3c8447" strokeWidth="5" strokeLinecap="round" />
        <Path d="M63 14C60 2 47-2 36 3c3 11 15 16 27 11Z" fill="#6cc65c" />
        <Path d="M63 14C66 0 80-3 91 4c-4 11-16 15-28 10Z" fill="#4fae52" />
        <Path
          d="M42 6c7 1 14 4 19 8M85 7c-7 1-14 3-20 7"
          fill="none"
          stroke="#2f7a40"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </G>
    ),
    front: () => (
      <G fill="#4a9f57" opacity=".55">
        <Circle cx="31" cy="46" r="4" />
        <Circle cx="38" cy="38" r="2.6" />
        <Circle cx="96" cy="48" r="3.4" />
        <Circle cx="89" cy="39" r="2.4" />
      </G>
    ),
  },
  luna: {
    fur: ["#d9ccff", "#9a84e8", "#6550b8"],
    belly: "#efe9ff",
    cheek: "#ffb0cf",
    ink: "#251b4d",
    mouth: "beak",
    behind: (_, paint) => (
      <Path d="M22 48 20 15c14 1 24 6 31 14h24c7-8 17-13 31-14l-2 33Z" fill={paint.fur} />
    ),
    front: () => (
      <>
        <G fill="#f8f4ff">
          <Circle cx="45" cy="64" r="20" />
          <Circle cx="81" cy="64" r="20" />
        </G>
        <Path
          d="M66 27a9 9 0 1 0 7 13 8 8 0 0 1-7-13Z"
          fill="#ffe08a"
          stroke="#ffe08a"
          strokeLinejoin="round"
        />
      </>
    ),
  },
  drako: {
    fur: ["#c8fff0", "#4fcdb0", "#1f8f80"],
    belly: "#fff2c4",
    cheek: "#ff9d8a",
    ink: "#0f3b38",
    behind: ({ fur }) => (
      <>
        <Path d="M86 132c18 4 30-6 28-22l8-4-12-10-6 14 6-1c0 9-9 14-24 11Z" fill={fur[2]} />
        <Path
          d="M38 112C22 92 8 94 2 102c8 0 10 5 9 10 6-2 9 1 9 6 6-3 12-2 18 2Z"
          fill="#ffb45c"
        />
        <Path
          d="M88 112c16-20 30-18 36-10-8 0-10 5-9 10-6-2-9 1-9 6-6-3-12-2-18 2Z"
          fill="#ffb45c"
        />
        <Path
          d="M34 34C22 28 20 16 25 6c4 9 12 13 21 18ZM92 34c12-6 14-18 9-28-4 9-12 13-21 18Z"
          fill="#ffe3a3"
        />
      </>
    ),
    head: () => <Path d="m53 25 4-13 6 9 6-9 4 13Z" fill="#ffb45c" strokeLinejoin="round" />,
  },
} satisfies Record<SoftPetId, Pet>;

export function SoftPet({
  variant,
  emotion,
  asleep,
  level,
}: {
  variant: SoftPetId;
  emotion: MiraMascotEmotion;
  asleep: boolean;
  level: number;
}) {
  const id = "u" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const pet: Pet = PETS[variant];
  const [light, middle, shade] = pet.fur;
  const paint = { fur: `url(#${id}f)`, belly: `url(#${id}b)` };
  return (
    <>
      <Defs>
        <RadialGradient id={`${id}f`} cx="38%" cy="22%" r="85%">
          <Stop offset="0" stopColor={light} />
          <Stop offset=".48" stopColor={middle} />
          <Stop offset="1" stopColor={shade} />
        </RadialGradient>
        <RadialGradient id={`${id}b`} cx="45%" cy="30%" r="75%">
          <Stop offset=".3" stopColor={pet.belly} />
          <Stop offset="1" stopColor={middle} />
        </RadialGradient>
      </Defs>
      {pet.behind?.(pet, paint)}
      {/* Feet, body, belly and arms; the head sits on top of them. */}
      <Ellipse cx="46" cy="147" rx="14" ry="8" fill={shade} />
      <Ellipse cx="80" cy="147" rx="14" ry="8" fill={shade} />
      <Path
        d="M63 86c22 0 33 18 33 36 0 17-14 27-33 27s-33-10-33-27c0-18 11-36 33-36Z"
        fill={paint.fur}
      />
      <Ellipse cx="63" cy="126" rx="20" ry="20" fill={paint.belly} />
      <Path
        d="M36 108c-9 5-13 12-12 20M90 108c9 5 13 12 12 20"
        fill="none"
        stroke={shade}
        strokeWidth="12"
        strokeLinecap="round"
      />
      <Path d="M63 20c28 0 46 17 46 41S90 101 63 101 17 85 17 61s18-41 46-41Z" fill={paint.fur} />
      {pet.front?.(pet, paint)}
      {pet.head?.(pet, paint)}
      <Ellipse
        cx="44"
        cy="35"
        rx="13"
        ry="6"
        fill="#fff"
        opacity=".4"
        transform="rotate(-24 44 35)"
      />
      <Face pet={pet} emotion={emotion} asleep={asleep} />
      {level >= 2 && <Scarf gold={level >= 4} medal={level >= 3} />}
    </>
  );
}

function Face({ pet, emotion, asleep }: { pet: Pet; emotion: MiraMascotEmotion; asleep: boolean }) {
  const line = {
    fill: "none",
    stroke: pet.ink,
    strokeWidth: 4,
    strokeLinecap: "round",
    strokeLinejoin: "round",
  } as const;
  const up = emotion === "thinking" ? -3 : 0;
  return (
    <>
      <G fill={pet.cheek} opacity=".65">
        <Ellipse cx="33" cy="76" rx="7.5" ry="5" />
        <Ellipse cx="93" cy="76" rx="7.5" ry="5" />
      </G>
      <G>
        {asleep && emotion === "idle" ? (
          <Path d="M37 65q8 6 16 0M73 65q8 6 16 0" {...line} />
        ) : emotion === "happy" ? (
          <Path d="M37 68q8-11 16 0M73 68q8-11 16 0" {...line} />
        ) : (
          <>
            <G fill={pet.ink}>
              <Ellipse cx="45" cy={64 + up} rx="7.5" ry="9" />
              <Ellipse cx="81" cy={64 + up} rx="7.5" ry="9" />
            </G>
            <G fill="#fff">
              <Circle cx="47.6" cy={60 + up} r="3" />
              <Circle cx="83.6" cy={60 + up} r="3" />
              <Circle cx="42.6" cy={68 + up} r="1.5" />
              <Circle cx="78.6" cy={68 + up} r="1.5" />
            </G>
          </>
        )}
      </G>
      {emotion === "sad" && <Path d="M37 50q7-5 13-6M89 50q-7-5-13-6" {...line} strokeWidth="3" />}
      {pet.mouth === "beak" ? (
        <Path
          d={
            emotion === "happy"
              ? "M54 73q9-6 18 0-2 14-9 14t-9-14Z"
              : "M55 74q8-6 16 0-3 9-8 9t-8-9Z"
          }
          fill="#ffa63d"
        />
      ) : (
        <>
          {pet.mouth === "nose" ? (
            <Ellipse cx="63" cy="72" rx="7" ry="9" fill={pet.ink} />
          ) : (
            <Path d="M59 72q4-3 8 0-1 4-4 4t-4-4Z" fill={pet.ink} />
          )}
          {emotion === "happy" ? (
            <Path d="M54 81q9 3 18 0-1 10-9 10t-9-10Z" fill={pet.ink} />
          ) : emotion === "sad" ? (
            <Path d="M56 89q7-6 14 0" {...line} strokeWidth="3" />
          ) : emotion === "thinking" ? (
            <Circle cx="63" cy="86" r="3.4" fill={pet.ink} />
          ) : (
            <Path d="M55 83q4 4 8 0 4 4 8 0" {...line} strokeWidth="3" />
          )}
        </>
      )}
      {emotion === "thinking" && (
        <G fill={pet.fur[1]}>
          <Path d="M100 26a3 3 0 1 0 .1 0Z" />
          <Path d="M108 15a4 4 0 1 0 .1 0Z" />
          <Path d="M118 2a5 5 0 1 0 .1 0Z" />
        </G>
      )}
    </>
  );
}

/** What a pet wears once it has grown. */
function Scarf({ gold, medal }: { gold: boolean; medal: boolean }) {
  const [cloth, fold] = gold ? ["#ffcb45", "#e09c17"] : ["#ee5359", "#bd333d"];
  return (
    <>
      <Path d="M80 104c8 5 11 14 9 25l-12-3c1-8 0-14-5-19Z" fill={fold} />
      <Path
        d="M33 91c17 11 43 11 60 0 5 5 5 13 1 17-18 11-44 11-62 0-4-4-4-12 1-17Z"
        fill={cloth}
      />
      <Path
        d="M36 109c17 8 37 8 54 0"
        fill="none"
        stroke={fold}
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      {medal && (
        <>
          <Circle cx="55" cy="123" r="10" fill="#e0a021" />
          <Circle cx="55" cy="122" r="8" fill="#ffe07a" />
          <Path
            d="m55 116 1.8 3.8 4.2.5-3.1 2.9.8 4.1-3.7-2-3.7 2 .8-4.1-3.1-2.9 4.2-.5Z"
            fill="#d18d12"
          />
        </>
      )}
    </>
  );
}
