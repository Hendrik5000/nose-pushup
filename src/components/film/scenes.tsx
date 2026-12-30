import type { ComponentType, CSSProperties, ReactNode } from "react";
import {
  AlarmClock,
  Bell,
  Blocks,
  Brain,
  Calculator,
  CalendarDays,
  Camera,
  Car,
  ChartNoAxesColumn,
  Crown,
  Dumbbell,
  Flame,
  Footprints,
  Gamepad2,
  Globe,
  Goal,
  Heart,
  Laptop,
  Mail,
  MessageCircle,
  Moon,
  Music,
  Puzzle,
  Settings2,
  ShoppingBasket,
  Smartphone,
  Sparkles,
  Store,
  Swords,
  Target,
  Timer,
  Trophy,
  Users,
  type LucideIcon,
} from "lucide-react";
import { MiraMark } from "@/components/mira/MiraMark";
import type { SceneId } from "@/lib/feature-intros";
import "./scenes.css";

/**
 * Small drawn films. Every scene is finished without any animation; the stylesheet only lets its
 * parts arrive one after the other, so with less motion the last picture simply stands there.
 */

const at = (delay: number, more?: Record<string, string | number>) =>
  ({ "--d": `${delay}s`, ...more }) as CSSProperties;

const Tick = ({ delay }: { delay: number }) => (
  <svg viewBox="0 0 24 24" className="f-tick" style={at(delay)}>
    <circle cx="12" cy="12" r="11" />
    <path d="m7 12.5 3.4 3.4L17 9" pathLength="1" />
  </svg>
);

function Say({ me, delay, children }: { me?: boolean; delay: number; children: ReactNode }) {
  return (
    <p className="f-say f-pop" data-me={me || undefined} style={at(delay)}>
      {children}
    </p>
  );
}

function Rows({
  rows,
  tick = true,
  start = 0.2,
}: {
  rows: readonly (readonly [LucideIcon | string, string, string?])[];
  tick?: boolean;
  start?: number;
}) {
  return (
    <ul className="f-rows">
      {rows.map(([Icon, label, note], index) => (
        <li key={label} className="f-slide" style={at(start + index * 0.28)}>
          <span>{typeof Icon === "string" ? Icon : <Icon />}</span>
          <b>{label}</b>
          {note && <small>{note}</small>}
          {tick && <Tick delay={start + 0.9 + index * 0.45} />}
        </li>
      ))}
    </ul>
  );
}

function Tiles({ icons, chosen }: { icons: readonly LucideIcon[]; chosen?: number }) {
  return (
    <div className="f-tiles">
      {icons.map((Icon, index) => (
        <i
          key={index}
          className="f-pop"
          data-chosen={index === chosen || undefined}
          style={at(0.1 + index * 0.09, { "--turn": index * 40 })}
        >
          <Icon />
        </i>
      ))}
    </div>
  );
}

function Bars({ bars }: { bars: readonly (readonly [string, number, boolean?])[] }) {
  return (
    <div className="f-bars">
      {bars.map(([label, size, best], index) => (
        <div key={label} data-best={best || undefined} style={{ "--size": size } as CSSProperties}>
          {best && <Crown className="f-pop" style={at(1.5)} />}
          <i className="f-grow" style={at(0.2 + index * 0.18, { blockSize: `${size}%` })} />
          <small>{label}</small>
        </div>
      ))}
    </div>
  );
}

const Talk = () => (
  <div className="f-talk">
    <Say me delay={0.2}>
      {"500\u00a0ml Wasser und 3\u00a0×\u00a010\u00a0Kniebeugen"}
    </Say>
    <div className="f-mira f-pop" style={at(0.9)}>
      <MiraMark />
      <p>Mache ich.</p>
    </div>
    <Rows
      start={1.3}
      rows={[
        ["💧", "Wasser", "500 ml"],
        [Dumbbell, "Kniebeugen", "3 × 10"],
      ]}
    />
  </div>
);

const Coach = () => (
  <div className="f-talk">
    <Say me delay={0.2}>
      Ich will zehn Klimmzüge schaffen
    </Say>
    <Rows
      tick={false}
      start={1}
      rows={[
        ["1", "Aushängen", "Woche 1"],
        ["2", "Langsam ablassen", "Woche 2"],
        ["3", "Klimmzüge", "Woche 4"],
      ]}
    />
  </div>
);

const Chat = () => (
  <div className="f-chat">
    <Say delay={0.2}>{"Kommst du heute mit?\u00a0🏃"}</Say>
    <Say me delay={0.9}>
      Klar, um fünf!
    </Say>
    <div className="f-photo f-pop" style={at(1.6)}>
      <svg viewBox="0 0 160 90" preserveAspectRatio="xMidYMid slice">
        <path fill="#ffd89a" d="M0 0h160v90H0z" />
        <circle className="f-rise" style={at(1.9)} cx="112" cy="36" r="15" fill="#fff6d8" />
        <path fill="#e98a6b" d="m0 62 38-28 30 22 34-30 58 40v24H0z" />
        <path fill="#7a3f6d" d="m0 76 46-18 40 14 38-18 36 16v20H0z" />
      </svg>
      <em className="f-pop" style={at(2.5)}>
        ❤️ 3
      </em>
    </div>
  </div>
);

const Count = () => (
  <div className="f-count">
    <svg viewBox="0 0 200 200">
      <circle cx="100" cy="100" r="86" />
      <circle className="f-draw" style={at(0.3)} cx="100" cy="100" r="86" pathLength="1" />
    </svg>
    <div className="f-digits">
      <ol>
        {Array.from({ length: 13 }, (_, index) => (
          <li key={index}>{index}</li>
        ))}
      </ol>
      <span>Liegestütze</span>
    </div>
    <b className="f-pop" style={at(2.9)}>
      <Flame /> Satz geschafft
    </b>
  </div>
);

const Health = () => (
  <div className="f-health">
    <div className="f-card f-slide" style={at(0.1)}>
      <svg viewBox="0 0 80 110" className="f-glass">
        <defs>
          <clipPath id="f-glass-shape">
            <path d="M10 8h60l-7 90a6 6 0 0 1-6 6H23a6 6 0 0 1-6-6z" />
          </clipPath>
        </defs>
        <g clipPath="url(#f-glass-shape)">
          <g className="f-fill" style={at(0.6)}>
            <path d="M-80 40c13-8 27-8 40 0s27 8 40 0 27-8 40 0 27 8 40 0 27-8 40 0 27 8 40 0v90H-80z" />
          </g>
        </g>
        <path className="f-line" d="M10 8h60l-7 90a6 6 0 0 1-6 6H23a6 6 0 0 1-6-6z" />
      </svg>
      <b>1,5 l</b>
      <small>Wasser</small>
    </div>
    <div className="f-card f-slide" style={at(0.35)}>
      <svg viewBox="0 0 110 110" className="f-rings">
        <circle cx="55" cy="55" r="44" />
        <circle cx="55" cy="55" r="29" />
        <circle
          className="f-draw"
          style={at(0.9, { "--to": 0.18 })}
          cx="55"
          cy="55"
          r="44"
          pathLength="1"
        />
        <circle
          className="f-draw"
          style={at(1.2, { "--to": 0.36 })}
          cx="55"
          cy="55"
          r="29"
          pathLength="1"
        />
      </svg>
      <b>8.200</b>
      <small>Schritte</small>
    </div>
    <div className="f-card f-moods f-slide" style={at(0.6)}>
      {["😕", "🙂", "🤩"].map((mood, index) => (
        <span
          key={mood}
          className="f-pop"
          data-chosen={index === 2 || undefined}
          style={at(1.4 + index * 0.18)}
        >
          {mood}
        </span>
      ))}
    </div>
  </div>
);

const Week = () => (
  <div className="f-week">
    {["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((day, index) => (
      <div key={day} className="f-pop" style={at(0.1 + index * 0.1)}>
        <small>{day}</small>
        {index % 2 === 0 ? <Tick delay={1 + index * 0.18} /> : <i />}
      </div>
    ))}
    <p className="f-card f-slide" style={at(1.1)}>
      <Dumbbell />
      <b>Oberkörper</b>
      <small>30 Minuten</small>
    </p>
  </div>
);

/** Two sides racing for the same line. */
const Duel = () => (
  <div className="f-duel">
    {(
      [
        ["Du", "42", 96],
        ["Mia", "38", 84],
      ] as const
    ).map(([name, points, size], index) => (
      <div key={name}>
        <b>{name}</b>
        <span>
          <i className="f-run" style={at(0.4 + index * 0.1, { inlineSize: `${size}%` })} />
        </span>
        <strong className="f-pop" style={at(2 + index * 0.1)}>
          {points}
        </strong>
      </div>
    ))}
    <p className="f-pop" style={at(2.5)}>
      <Trophy /> Gewonnen
    </p>
  </div>
);

const Score = () => (
  <div className="f-score">
    <div className="f-card f-slide" style={at(0.1)}>
      <i data-side="a">H</i>
      <strong>
        <span className="f-pop" style={at(1.1)}>
          2
        </span>
        <em>:</em>
        <span className="f-pop" style={at(0.7)}>
          1
        </span>
      </strong>
      <i data-side="b">G</i>
    </div>
    <Rows
      tick={false}
      start={1.4}
      rows={[
        ["1", "Heimteam", "31 Punkte"],
        ["2", "Gastteam", "29 Punkte"],
      ]}
    />
  </div>
);

const Route = () => (
  <svg viewBox="0 0 320 240" className="f-map">
    <path className="f-street" d="M-10 60h340M-10 170h340M70-10v260M210-10v260M-10 230 200-10" />
    <path
      className="f-draw f-track"
      style={at(0.3)}
      d="M40 196c10-60 60-20 78-66s-18-70 40-84 62 30 74 62 24 40 48 16"
      pathLength="1"
    />
    <circle className="f-pop f-from" style={at(0.1)} cx="40" cy="196" r="9" />
    <circle className="f-pop f-goal" style={at(2.2)} cx="280" cy="124" r="13" />
    <g className="f-pop" style={at(2.5)}>
      <rect x="104" y="180" width="112" height="40" rx="20" />
      <text x="160" y="206" textAnchor="middle">
        5,2 km
      </text>
    </g>
  </svg>
);

const Sleep = () => (
  <svg viewBox="0 0 320 240" className="f-lines">
    <path className="f-street" d="M20 200h280M20 140h280M20 80h280" />
    <path
      className="f-draw"
      data-line="a"
      style={at(0.3)}
      d="M24 170c40-20 50-60 90-50s50 40 90 4 50-60 92-66"
      pathLength="1"
    />
    <path
      className="f-draw"
      data-line="b"
      style={at(0.8)}
      d="M24 190c40-10 50-50 90-44s50 34 90 6 50-40 92-52"
      pathLength="1"
    />
    <text x="24" y="34" data-line="a">
      Schlaf
    </text>
    <text x="104" y="34" data-line="b">
      Training
    </text>
  </svg>
);

/** People, devices or skills that find each other. */
function Links({
  nodes,
}: {
  nodes: readonly (readonly [x: number, y: number, LucideIcon | string])[];
}) {
  return (
    <div className="f-links">
      <svg viewBox="0 0 320 240">
        {nodes.slice(1).map(([x, y], index) => (
          <path
            key={index}
            className="f-draw"
            style={at(0.5 + index * 0.3)}
            d={`M${nodes[0][0]} ${nodes[0][1]} ${x} ${y}`}
            pathLength="1"
          />
        ))}
      </svg>
      {nodes.map(([x, y, Icon], index) => (
        <i
          key={index}
          className="f-pop"
          data-first={index === 0 || undefined}
          style={at(index ? 0.8 + index * 0.3 : 0.1, {
            insetInlineStart: `${x / 3.2}%`,
            insetBlockStart: `${y / 2.4}%`,
            "--turn": index * 55,
          })}
        >
          {typeof Icon === "string" ? Icon : <Icon />}
        </i>
      ))}
    </div>
  );
}

const Alarm = () => (
  <div className="f-alarm">
    <svg viewBox="0 0 200 200">
      <circle cx="100" cy="100" r="84" />
      {Array.from({ length: 12 }, (_, hour) => (
        <path key={hour} d="M100 26v10" transform={`rotate(${hour * 30} 100 100)`} />
      ))}
      <path className="f-hand" data-hand="hour" style={at(0.3)} d="M100 100V58" />
      <path className="f-hand" data-hand="minute" style={at(0.3)} d="M100 100V38" />
    </svg>
    <b className="f-ring" style={at(2)}>
      <Bell /> 6:30
    </b>
  </div>
);

const Countdown = () => (
  <div className="f-countdown">
    <div className="f-flip">
      {[12, 11, 10].map((days, index) => (
        <strong key={days} style={at(0.7 + index * 0.75)}>
          {days}
        </strong>
      ))}
    </div>
    <b>Tage bis zu den Ferien</b>
  </div>
);

const PageScene = () => (
  <div className="f-page">
    <p className="f-type" style={at(0.2)}>
      <Globe />
      <span>wie entstehen Polarlichter</span>
    </p>
    <div>
      {[92, 78, 86, 60].map((size, index) => (
        <i
          key={size}
          className="f-run"
          style={at(1.1 + index * 0.12, { inlineSize: `${size}%` })}
        />
      ))}
    </div>
    <div className="f-mira f-pop" style={at(1.9)}>
      <MiraMark />
      <p>Sonnenwind trifft auf Luft.</p>
    </div>
  </div>
);

const Beat = () => (
  <svg viewBox="0 0 320 240" className="f-beat">
    <path className="f-body" d="M126 34h68l34 180H92z" />
    <g className="f-swing">
      <path d="M160 168V44" />
      <circle cx="160" cy="92" r="15" />
    </g>
    <path className="f-foot" d="M84 208h152" />
    <text x="160" y="197" textAnchor="middle">
      120
    </text>
  </svg>
);

const Plates = () => (
  <svg viewBox="0 0 320 240" className="f-plates">
    <path d="M10 120h300" />
    {(
      [
        [92, 76, 20],
        [66, 56, 16],
        [46, 34, 12],
      ] as const
    ).map(([x, size, width], index) => (
      <g key={x}>
        <rect
          className="f-from-left"
          style={at(0.4 + index * 0.45, { "--turn": index * 60 })}
          x={x}
          y={120 - size}
          width={width}
          height={size * 2}
          rx="6"
        />
        <rect
          className="f-from-right"
          style={at(0.4 + index * 0.45, { "--turn": index * 60 })}
          x={320 - x - width}
          y={120 - size}
          width={width}
          height={size * 2}
          rx="6"
        />
      </g>
    ))}
    <text className="f-rise" style={at(1.9)} x="160" y="100" textAnchor="middle">
      80 kg
    </text>
  </svg>
);

const Cards = () => (
  <div className="f-cards">
    <span className="f-card f-slide" style={at(0.1)} />
    <span className="f-card f-slide" style={at(0.25)} />
    <div className="f-turn">
      <b className="f-card">la mer</b>
      <b className="f-card">das Meer</b>
    </div>
  </div>
);

const Looks = () => (
  <div className="f-looks">
    <div className="f-card">
      <span />
      <i />
      <i />
      <b />
    </div>
    <ul>
      {[20, 60, 140, 215, 275, 340].map((hue, index) => (
        <li key={hue} className="f-pop" style={at(0.2 + index * 0.1, { "--dot": hue })} />
      ))}
    </ul>
  </div>
);

const Day = ({ gap }: { gap?: boolean }) => (
  <ol className="f-day">
    {(
      [
        ["8:00", gap ? "Schule" : "Frühstück"],
        ["10:30", gap ? "" : "Mathe"],
        ["15:00", gap ? "Klavier" : "Training"],
      ] as const
    ).map(([time, name], index) => (
      <li
        key={time}
        className={name ? "f-slide" : "f-pop"}
        data-free={!name || undefined}
        style={at(name ? 0.2 + index * 0.35 : 1.5)}
      >
        <small>{time}</small>
        <i />
        <b>{name || "Zwei Stunden frei"}</b>
      </li>
    ))}
  </ol>
);

const Coast = () => (
  <svg viewBox="0 0 320 240" className="f-coast" preserveAspectRatio="xMidYMid slice">
    <circle className="f-rise" style={at(0.2)} cx="160" cy="118" r="62" />
    <path className="f-sea" d="M-200 152h720v200H-200z" />
    <path className="f-draw f-shine" style={at(1)} d="M110 170h100M124 186h72" pathLength="1" />
    <g className="f-palm" style={at(0.6)}>
      <path d="M60 290v-54c-2-50 4-84 20-112" />
      <path d="M80 124c-30-22-52-8-60 12 22-8 42-8 60-12Zm0 0c-14-30-2-48 16-54 2 24-6 40-16 54Zm0 0c26-20 50-10 58 8-22-2-40-4-58-8Zm0 0c-30 2-42 22-40 42 16-16 28-28 40-42Zm0 0c24 6 34 22 30 40-12-14-22-26-30-40Z" />
    </g>
  </svg>
);

const Start = () => (
  <div className="f-start">
    <span className="f-halo" />
    <span className="f-halo" style={at(0.35)} />
    <img
      src="/alo-icon-192.png"
      srcSet="/alo-icon-192.png 1x, /alo-icon-512.png 2x"
      alt=""
      fetchPriority="high"
      className="f-logo"
    />
    {[MessageCircle, Dumbbell, Heart, Gamepad2, CalendarDays, Music].map((Icon, index) => (
      <i
        key={index}
        className="f-orbit"
        style={at(0.7 + index * 0.1, { "--angle": `${index * 60 - 90}deg`, "--turn": index * 55 })}
      >
        <Icon />
      </i>
    ))}
  </div>
);

const SCENES: Record<SceneId | "start" | "end", ComponentType> = {
  start: Start,
  end: Start,
  talk: Talk,
  coach: Coach,
  chat: Chat,
  count: Count,
  health: Health,
  week: Week,
  inbox: () => (
    <Rows
      tick={false}
      rows={[
        [Users, "Einladung ins Team", "Annehmen"],
        [Swords, "Mia fordert dich heraus", "Los"],
        [Mail, "Dein Wochenbericht", "Lesen"],
      ]}
    />
  ),
  shopping: () => (
    <Rows
      rows={[
        ["🍞", "Brot"],
        ["🥛", "Milch"],
        ["🍎", "Äpfel"],
      ]}
    />
  ),
  warmup: () => (
    <Rows
      rows={[
        ["1", "Arme kreisen", "30 s"],
        ["2", "Hüfte öffnen", "40 s"],
        ["3", "Leichte Hocke", "30 s"],
      ]}
    />
  ),
  grades: () => (
    <Bars
      bars={[
        ["Mathe", 58],
        ["Kunst", 92, true],
        ["Bio", 74],
      ]}
    />
  ),
  apps: () => (
    <Tiles
      icons={[Dumbbell, Heart, MessageCircle, Gamepad2, Goal, Globe, AlarmClock, Store, Settings2]}
      chosen={4}
    />
  ),
  games: () => (
    <Tiles
      icons={[Puzzle, Crown, Car, Target, Gamepad2, Blocks, Brain, Swords, Trophy]}
      chosen={4}
    />
  ),
  tools: () => (
    <Tiles
      icons={[
        Calculator,
        Timer,
        ShoppingBasket,
        Music,
        CalendarDays,
        Moon,
        Dumbbell,
        Camera,
        Flame,
      ]}
      chosen={2}
    />
  ),
  exercises: () => (
    <Tiles
      icons={[Dumbbell, Footprints, Heart, Flame, Timer, Target, ChartNoAxesColumn, Trophy, Users]}
      chosen={0}
    />
  ),
  store: () => (
    <Rows
      rows={[
        [Music, "Klang", "Hinzugefügt"],
        [Puzzle, "Rätsel", "Hinzugefügt"],
        [Sparkles, "Deine App", "Mit Mira"],
      ]}
    />
  ),
  ranking: () => (
    <Bars
      bars={[
        ["Mia", 66],
        ["Du", 94, true],
        ["Jonas", 50],
      ]}
    />
  ),
  season: () => (
    <Bars
      bars={[
        ["Bronze", 34],
        ["Silber", 58],
        ["Gold", 90, true],
      ]}
    />
  ),
  max: () => (
    <Bars
      bars={[
        ["10 ×", 58],
        ["5 ×", 74],
        ["1 ×", 94, true],
      ]}
    />
  ),
  body: () => (
    <Bars
      bars={[
        ["Mai", 48],
        ["Juni", 62],
        ["Juli", 82, true],
      ]}
    />
  ),
  food: () => (
    <Bars
      bars={[
        ["Eiweiß", 62],
        ["Kohlenhydrate", 88, true],
        ["Fett", 44],
      ]}
    />
  ),
  race: () => (
    <Bars
      bars={[
        ["Lauf 1", 60],
        ["Station", 82],
        ["Lauf 2", 66, true],
      ]}
    />
  ),
  arcade: () => (
    <Bars
      bars={[
        ["Du", 84, true],
        ["Mia", 71],
        ["Tom", 58],
        ["Lea", 40],
      ]}
    />
  ),
  universe: () => (
    <Links
      nodes={[
        [160, 122, "☀️"],
        [62, 72, "🪐"],
        [254, 58, "🌍"],
        [76, 190, "🌕"],
        [246, 184, "🪐"],
      ]}
    />
  ),
  spaces: () => (
    <Rows
      tick={false}
      rows={[
        [Dumbbell, "Gym", "ab 15:00"],
        [Trophy, "Gaming", "ab 18:00"],
        [Heart, "Nacht", "ab 21:00"],
      ]}
    />
  ),
  world: () => (
    <Links
      nodes={[
        [160, 126, "🏝️"],
        [70, 66, "🌲"],
        [250, 62, "🏔️"],
        [84, 188, "🏡"],
        [240, 186, "🏰"],
      ]}
    />
  ),
  life: () => (
    <Bars
      bars={[
        ["Stärke", 90, true],
        ["Strategie", 56],
        ["Disziplin", 74],
      ]}
    />
  ),
  boss: () => (
    <Rows
      rows={[
        [Dumbbell, "12 Liegestütze", "−12"],
        [Dumbbell, "20 Kniebeugen", "−20"],
        [Trophy, "Boss besiegt"],
      ]}
    />
  ),
  wheel: () => (
    <Tiles
      icons={[Dumbbell, Footprints, Heart, Flame, Timer, Target, Trophy, Goal, Swords]}
      chosen={4}
    />
  ),
  muscles: () => (
    <Bars
      bars={[
        ["Brust", 92, true],
        ["Rücken", 40],
        ["Beine", 68],
      ]}
    />
  ),
  capsule: () => (
    <Rows
      tick={false}
      rows={[
        [Mail, "An mich", "in 365 Tagen"],
        [Mail, "Zum Geburtstag", "in 40 Tagen"],
      ]}
    />
  ),
  duel: Duel,
  score: Score,
  route: Route,
  sleep: Sleep,
  friends: () => (
    <Links
      nodes={[
        [160, 120, Users],
        [62, 62, "🦊"],
        [258, 56, "🐼"],
        [76, 186, "🐸"],
        [248, 182, "🦁"],
      ]}
    />
  ),
  devices: () => (
    <Links
      nodes={[
        [160, 70, Sparkles],
        [74, 176, Laptop],
        [246, 176, Smartphone],
      ]}
    />
  ),
  skills: () => (
    <Links
      nodes={[
        [160, 200, Dumbbell],
        [66, 128, Flame],
        [254, 128, Timer],
        [160, 46, Crown],
      ]}
    />
  ),
  alarm: Alarm,
  countdown: Countdown,
  page: PageScene,
  beat: Beat,
  plates: Plates,
  cards: Cards,
  looks: Looks,
  day: () => <Day />,
  gap: () => <Day gap />,
  coast: Coast,
  diary: () => (
    <div className="f-chat">
      <Say delay={0.2}>Heute war ein guter Tag.</Say>
      <div className="f-card f-moods f-slide" style={at(0.8)}>
        {["😕", "🙂", "🤩"].map((mood, index) => (
          <span
            key={mood}
            className="f-pop"
            data-chosen={index === 1 || undefined}
            style={at(1.1 + index * 0.18)}
          >
            {mood}
          </span>
        ))}
      </div>
      <Say me delay={2}>
        {"Endlich Sonne!\u00a0☀️"}
      </Say>
    </div>
  ),
};

/** The drawing alone; what it means always stands beside it as text. */
export function Scene({ id, hue }: { id: SceneId | "start" | "end"; hue: number }) {
  const Part = SCENES[id];
  return (
    <div
      className="film-scene"
      data-scene={id}
      style={{ "--hue": hue } as CSSProperties}
      aria-hidden="true"
    >
      <Part />
    </div>
  );
}
