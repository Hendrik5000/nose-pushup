import { useId, type ReactNode } from "react";
import type { MiraMascotEmotion, SoftPetId } from "@/lib/mira-mascot";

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
        <path
          className="soft-tail"
          d="M88 128c22 4 30-12 22-26"
          fill="none"
          stroke={fur[2]}
          strokeWidth="10"
          strokeLinecap="round"
        />
        <path d="M24 46 25 13c0-5 5-6 8-3l21 18Z" fill={paint.fur} />
        <path d="M102 46 101 13c0-5-5-6-8-3L72 28Z" fill={paint.fur} />
        <path d="m31 34 1-13 12 11ZM95 34l-1-13-12 11Z" fill={fur[2]} />
      </>
    ),
    front: ({ fur }) => (
      <path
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
        <circle cx="21" cy="42" r="19" fill={paint.fur} />
        <circle cx="105" cy="42" r="19" fill={paint.fur} />
        <circle cx="21" cy="43" r="11" fill="#f7c3cc" />
        <circle cx="105" cy="43" r="11" fill="#f7c3cc" />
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
      <path
        d="M63 45c-9-12-34-8-34 17 0 20 17 28 34 28s34-8 34-28c0-25-25-29-34-17Z"
        fill="#ffffff"
      />
    ),
    head: ({ fur }) => (
      <path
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
      <path
        className="soft-flame"
        d="M63 0c3 13 18 15 21 29 6-5 8-10 8-16 14 13 21 31 18 50-3 25-22 40-47 40S19 88 16 63c-2-15 2-26 11-36 1 8 4 12 9 14C38 23 55 19 63 0Z"
        fill={fur[2]}
      />
    ),
    head: () => (
      <path d="M63 16c1 8 10 11 12 20-4 5-20 5-24 0 1-8 11-10 12-20Z" fill="#fff3b8" opacity=".9" />
    ),
  },
  axel: {
    fur: ["#fff1f4", "#ffb3c7", "#ee7f9f"],
    belly: "#fff8fa",
    cheek: "#ff86a5",
    ink: "#4c2032",
    behind: ({ fur }) => (
      <>
        <path className="soft-tail" d="M86 126c14 8 28 4 32-10-10-2-20-2-30 2Z" fill={fur[2]} />
        <g fill="none" stroke="#e0527f" strokeWidth="8" strokeLinecap="round">
          <path d="M27 44C17 40 12 33 11 24M23 57C13 57 6 53 2 46M26 71c-9 4-16 4-23 0" />
          <path d="M99 44c10-4 15-11 16-20M103 57c10 0 17-4 21-11M100 71c9 4 16 4 23 0" />
        </g>
      </>
    ),
  },
  terra: {
    fur: ["#eaffd6", "#8fd67c", "#4a9f57"],
    belly: "#f6ffe9",
    cheek: "#f7b27d",
    ink: "#1f3d25",
    head: () => (
      <g className="soft-leaf">
        <path d="M63 28V12" stroke="#3c8447" strokeWidth="5" strokeLinecap="round" />
        <path d="M63 14C60 2 47-2 36 3c3 11 15 16 27 11Z" fill="#6cc65c" />
        <path d="M63 14C66 0 80-3 91 4c-4 11-16 15-28 10Z" fill="#4fae52" />
        <path
          d="M42 6c7 1 14 4 19 8M85 7c-7 1-14 3-20 7"
          fill="none"
          stroke="#2f7a40"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </g>
    ),
    front: () => (
      <g fill="#4a9f57" opacity=".55">
        <circle cx="31" cy="46" r="4" />
        <circle cx="38" cy="38" r="2.6" />
        <circle cx="96" cy="48" r="3.4" />
        <circle cx="89" cy="39" r="2.4" />
      </g>
    ),
  },
  luna: {
    fur: ["#d9ccff", "#9a84e8", "#6550b8"],
    belly: "#efe9ff",
    cheek: "#ffb0cf",
    ink: "#251b4d",
    mouth: "beak",
    behind: (_, paint) => (
      <path d="M22 48 20 15c14 1 24 6 31 14h24c7-8 17-13 31-14l-2 33Z" fill={paint.fur} />
    ),
    front: () => (
      <>
        <g fill="#f8f4ff">
          <circle cx="45" cy="64" r="20" />
          <circle cx="81" cy="64" r="20" />
        </g>
        <path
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
        <path
          className="soft-tail"
          d="M86 132c18 4 30-6 28-22l8-4-12-10-6 14 6-1c0 9-9 14-24 11Z"
          fill={fur[2]}
        />
        <path
          d="M38 112C22 92 8 94 2 102c8 0 10 5 9 10 6-2 9 1 9 6 6-3 12-2 18 2Z"
          fill="#ffb45c"
        />
        <path
          d="M88 112c16-20 30-18 36-10-8 0-10 5-9 10-6-2-9 1-9 6-6-3-12-2-18 2Z"
          fill="#ffb45c"
        />
        <path
          d="M34 34C22 28 20 16 25 6c4 9 12 13 21 18ZM92 34c12-6 14-18 9-28-4 9-12 13-21 18Z"
          fill="#ffe3a3"
        />
      </>
    ),
    head: () => <path d="m53 25 4-13 6 9 6-9 4 13Z" fill="#ffb45c" strokeLinejoin="round" />,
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
  const id = useId();
  const pet: Pet = PETS[variant];
  const [light, middle, shade] = pet.fur;
  const paint = { fur: `url(#${id}f)`, belly: `url(#${id}b)` };
  return (
    <>
      <defs>
        <radialGradient id={`${id}f`} cx="38%" cy="22%" r="85%">
          <stop offset="0" stopColor={light} />
          <stop offset=".48" stopColor={middle} />
          <stop offset="1" stopColor={shade} />
        </radialGradient>
        <radialGradient id={`${id}b`} cx="45%" cy="30%" r="75%">
          <stop offset=".3" stopColor={pet.belly} />
          <stop offset="1" stopColor={middle} />
        </radialGradient>
      </defs>
      {pet.behind?.(pet, paint)}
      {/* Feet, body, belly and arms; the head sits on top of them. */}
      <ellipse cx="46" cy="147" rx="14" ry="8" fill={shade} />
      <ellipse cx="80" cy="147" rx="14" ry="8" fill={shade} />
      <path
        d="M63 86c22 0 33 18 33 36 0 17-14 27-33 27s-33-10-33-27c0-18 11-36 33-36Z"
        fill={paint.fur}
      />
      <ellipse cx="63" cy="126" rx="20" ry="20" fill={paint.belly} />
      <path
        d="M36 108c-9 5-13 12-12 20M90 108c9 5 13 12 12 20"
        fill="none"
        stroke={shade}
        strokeWidth="12"
        strokeLinecap="round"
      />
      <path d="M63 20c28 0 46 17 46 41S90 101 63 101 17 85 17 61s18-41 46-41Z" fill={paint.fur} />
      {pet.front?.(pet, paint)}
      {pet.head?.(pet, paint)}
      <ellipse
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
      <g fill={pet.cheek} opacity=".65">
        <ellipse cx="33" cy="76" rx="7.5" ry="5" />
        <ellipse cx="93" cy="76" rx="7.5" ry="5" />
      </g>
      <g className="alo-mira-mascot-eyes">
        {asleep && emotion === "idle" ? (
          <path d="M37 65q8 6 16 0M73 65q8 6 16 0" {...line} />
        ) : emotion === "happy" ? (
          <path d="M37 68q8-11 16 0M73 68q8-11 16 0" {...line} />
        ) : (
          <>
            <g fill={pet.ink}>
              <ellipse cx="45" cy={64 + up} rx="7.5" ry="9" />
              <ellipse cx="81" cy={64 + up} rx="7.5" ry="9" />
            </g>
            <g fill="#fff">
              <circle cx="47.6" cy={60 + up} r="3" />
              <circle cx="83.6" cy={60 + up} r="3" />
              <circle cx="42.6" cy={68 + up} r="1.5" />
              <circle cx="78.6" cy={68 + up} r="1.5" />
            </g>
          </>
        )}
      </g>
      {emotion === "sad" && <path d="M37 50q7-5 13-6M89 50q-7-5-13-6" {...line} strokeWidth="3" />}
      {pet.mouth === "beak" ? (
        <path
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
            <ellipse cx="63" cy="72" rx="7" ry="9" fill={pet.ink} />
          ) : (
            <path d="M59 72q4-3 8 0-1 4-4 4t-4-4Z" fill={pet.ink} />
          )}
          {emotion === "happy" ? (
            <path d="M54 81q9 3 18 0-1 10-9 10t-9-10Z" fill={pet.ink} />
          ) : emotion === "sad" ? (
            <path d="M56 89q7-6 14 0" {...line} strokeWidth="3" />
          ) : emotion === "thinking" ? (
            <circle cx="63" cy="86" r="3.4" fill={pet.ink} />
          ) : (
            <path d="M55 83q4 4 8 0 4 4 8 0" {...line} strokeWidth="3" />
          )}
        </>
      )}
      {emotion === "thinking" && (
        <g className="alo-mira-mascot-thoughts" fill={pet.fur[1]}>
          <path d="M100 26a3 3 0 1 0 .1 0Z" />
          <path d="M108 15a4 4 0 1 0 .1 0Z" />
          <path d="M118 2a5 5 0 1 0 .1 0Z" />
        </g>
      )}
    </>
  );
}

/** What a pet wears once it has grown. */
function Scarf({ gold, medal }: { gold: boolean; medal: boolean }) {
  const [cloth, fold] = gold ? ["#ffcb45", "#e09c17"] : ["#ee5359", "#bd333d"];
  return (
    <>
      <path d="M80 104c8 5 11 14 9 25l-12-3c1-8 0-14-5-19Z" fill={fold} />
      <path
        d="M33 91c17 11 43 11 60 0 5 5 5 13 1 17-18 11-44 11-62 0-4-4-4-12 1-17Z"
        fill={cloth}
      />
      <path
        d="M36 109c17 8 37 8 54 0"
        fill="none"
        stroke={fold}
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      {medal && (
        <>
          <circle cx="55" cy="123" r="10" fill="#e0a021" />
          <circle cx="55" cy="122" r="8" fill="#ffe07a" />
          <path
            d="m55 116 1.8 3.8 4.2.5-3.1 2.9.8 4.1-3.7-2-3.7 2 .8-4.1-3.1-2.9 4.2-.5Z"
            fill="#d18d12"
          />
        </>
      )}
    </>
  );
}
