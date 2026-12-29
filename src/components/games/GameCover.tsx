import { useId, type ReactNode } from "react";

/** Original drawn covers, decorative only: no remote pictures and no foreign marks. */
const SCENES: Record<string, { sky: readonly [string, string, string]; art: ReactNode }> = {
  "neonhain-city-drive": {
    sky: ["#1b0f4a", "#8a2a8f", "#ff8a5c"],
    art: (
      <>
        <circle cx="80" cy="92" r="27" fill="#ffd28a" />
        <path
          d="M0 118V82h12V66h16v28h9V52h15v44h8V74h13v30h14V60h12v-9h6v9h8v38h9V72h16v24h10V86h12v32Z"
          fill="#2a1458"
        />
        <path
          d="M4 88h4m-4 8h4m12-22h4m-4 10h4m18-24h5m-5 10h5m-5 10h5m18 0h4m24-14h5m-5 10h5m18 4h5m-5 9h5"
          stroke="#ffd98a"
          strokeWidth="2.4"
        />
        <path d="M0 116h160v84H0Z" fill="#170b36" />
        <path d="M66 116h28l66 84H0Z" fill="#2c1a5c" />
        <path
          d="M80 122v8m0 8v12m0 10v16"
          stroke="#8be9ff"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <path d="M66 116 0 200M94 116l66 84" stroke="#ff5ca8" strokeWidth="2" />
        <path d="M60 148c1-9 6-13 20-13s19 4 20 13l3 4v13H57v-13Z" fill="#0c0722" />
        <path d="M65 147c1-5 5-8 15-8s14 3 15 8Z" fill="#5fd0ff" opacity=".75" />
        <path d="M59 155h11m20 0h11" stroke="#ff4d6d" strokeWidth="4" strokeLinecap="round" />
      </>
    ),
  },
  "neon-starfighter": {
    sky: ["#050a2a", "#14246b", "#5b2a9d"],
    art: (
      <>
        <circle cx="124" cy="64" r="25" fill="#ff9d6b" />
        <path d="M99 68c14 8 36 6 50-6" stroke="#ffd2a6" strokeWidth="4" fill="none" />
        <ellipse
          cx="124"
          cy="64"
          rx="39"
          ry="8"
          fill="none"
          stroke="#ffe1c2"
          strokeWidth="2"
          transform="rotate(-14 124 64)"
          opacity=".8"
        />
        <path
          d="M20 40h.1M46 24h.1M72 52h.1M14 92h.1M98 118h.1M148 112h.1M136 22h.1M30 132h.1M118 156h.1M60 14h.1M150 170h.1M12 172h.1"
          stroke="#fff"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <path
          d="M58 136 38 188m28-48-8 56m24-56 2 52"
          stroke="#5ff0ff"
          strokeWidth="3"
          opacity=".6"
        />
        <path d="m78 76 12 34 26 20-24 2-14 12-14-12-24-2 26-20Z" fill="#e8f3ff" />
        <path d="m78 76 12 34 26 20-24 2-14 12Z" fill="#9fb8ff" />
        <path d="m78 94 5 15h-10Z" fill="#1c2f8a" />
        <path d="M70 142h16l-8 20Z" fill="#5ff0ff" />
      </>
    ),
  },
  "grid-defense": {
    sky: ["#04262b", "#0b5a57", "#36b88a"],
    art: (
      <>
        <path d="M80 84 0 124v76h160v-76Z" fill="#063b3c" />
        <path
          d="M80 84 0 124m107-26L20 142M133 111 40 158m120-34L66 170M80 84l80 40M53 98l87 44M27 111l93 47M0 124l94 46"
          stroke="#4ff0c0"
          strokeWidth="1.2"
          opacity=".55"
        />
        <path d="m62 92 18-9 18 9v28l-18 9-18-9Z" fill="#0b2630" />
        <path d="m62 92 18 9v28l-18-9Z" fill="#16505a" />
        <path d="m62 92 18-9 18 9-18 9Z" fill="#5fffd0" />
        <path d="M74 90V66l6-4 6 4v24l-6 3Z" fill="#dffcf3" />
        <circle cx="80" cy="62" r="7" fill="#ffe27a" />
        <path d="m84 62 44 58" stroke="#ffe27a" strokeWidth="3" strokeLinecap="round" />
        <circle cx="130" cy="124" r="9" fill="#ff5f6d" />
        <circle cx="130" cy="124" r="15" fill="none" stroke="#ffb0a0" strokeWidth="2" />
        <circle cx="32" cy="130" r="7" fill="#ff5f6d" opacity=".8" />
      </>
    ),
  },
  kupferkern: {
    sky: ["#2a120a", "#7a3414", "#e08a3c"],
    art: (
      <>
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M0 74h36v34h24m40 0h28V66h32M80 130v32H44v38M80 88V44h34V0M0 150h22v-20h20"
            stroke="#4a1f0e"
            strokeWidth="15"
          />
          <path
            d="M0 74h36v34h24m40 0h28V66h32M80 130v32H44v38M80 88V44h34V0"
            stroke="#ffb169"
            strokeWidth="7"
          />
          <path d="M0 150h22v-20h20" stroke="#8a4a28" strokeWidth="7" />
          <path
            d="M0 74h36v34h24m40 0h28V66h32M80 130v32H44v38M80 88V44h34V0"
            stroke="#fff3c9"
            strokeWidth="1.8"
          />
        </g>
        <circle cx="80" cy="109" r="29" fill="#3a170a" />
        <circle cx="80" cy="109" r="22" fill="#ffcf73" />
        <path d="m86 92-17 20h11l-6 15 18-20H81Z" fill="#7a3414" />
      </>
    ),
  },
  chess: {
    sky: ["#10182f", "#2c4a86", "#a9c4f5"],
    art: (
      <>
        <path d="M34 132h92l34 68H0Z" fill="#e9eefc" />
        <path
          d="M34 132h18l-6 16H26Zm37 0h18l1 16H69Zm37 0h18l8 16h-21ZM46 148h23l-3 22H38Zm44 0h23l8 22H93ZM26 148 15 170h23l8-22Zm12 22h-23L0 200h29Zm28 0h27l2 30H63Zm55 0h24l15 30h-29Z"
          fill="#24407a"
        />
        <path
          d="M58 160c0-10 6-13 9-24 2-9 1-14-3-20l-9 7c-4 2-9-1-9-6 6-7 9-14 15-20l-2-12 11 7c20 0 31 17 31 40 0 12 3 18 5 28Z"
          fill="#fdfdff"
        />
        <path d="M80 93c14 4 21 18 21 39 0 12 3 18 5 28H84c4-22 8-44-4-67Z" fill="#b9c8ee" />
        <circle cx="68" cy="106" r="2.6" fill="#10182f" />
        <rect x="50" y="158" width="64" height="11" rx="5" fill="#fdfdff" />
      </>
    ),
  },
  gta6: {
    sky: ["#ff5f8f", "#ff9b62", "#ffe08f"],
    art: (
      <>
        <circle cx="98" cy="104" r="31" fill="#fff0b8" />
        <path d="M0 122h160v78H0Z" fill="#1b8f9e" />
        <path
          d="M74 134h50m-42 12h36m-28 12h20"
          stroke="#fff0b8"
          strokeWidth="3.4"
          strokeLinecap="round"
        />
        <path d="M0 158c30-14 60-6 84 42H0Z" fill="#3c1b4f" />
        <path d="M36 176c4-36 6-62 16-90" stroke="#3c1b4f" strokeWidth="7" fill="none" />
        <path
          d="M52 86c-14-14-30-12-40 2 14-5 26-4 40-2Zm0 0C50 66 36 56 20 58c14 6 24 14 32 28Zm0 0c4-18 18-28 36-24-16 4-26 12-36 24Zm0 0c18-8 34-2 40 16-12-10-24-14-40-16Zm0 0c-14 6-20 18-16 34 4-14 8-24 16-34Z"
          fill="#3c1b4f"
        />
      </>
    ),
  },
};

export function GameCover({ id, fallback }: { id: string; fallback?: ReactNode }) {
  const sky = useId();
  const scene = SCENES[id];
  if (!scene) return <span className="alo-game-cover">{fallback}</span>;
  return (
    <svg
      className="alo-game-cover"
      viewBox="0 0 160 200"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
      fill="none"
    >
      <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={scene.sky[0]} />
        <stop offset=".45" stopColor={scene.sky[1]} />
        <stop offset=".8" stopColor={scene.sky[2]} />
      </linearGradient>
      <path d="M0 0h160v200H0Z" fill={`url(#${sky})`} />
      {scene.art}
    </svg>
  );
}
