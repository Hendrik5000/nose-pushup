import { useId } from "react";

export function Dawn() {
  const id = useId();
  return (
    <svg
      aria-hidden="true"
      className="studio-dawn"
      viewBox="0 0 800 800"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <linearGradient id={id + "sky"} x2="0" y2="1">
          <stop stopColor="var(--zenith, #659bea)" />
          <stop offset=".37" stopColor="var(--haze, #ffcebc)" />
          <stop offset=".56" stopColor="#ffba76" />
        </linearGradient>
        <radialGradient id={id + "glow"}>
          <stop stopColor="#fff8b7" />
          <stop offset="1" stopColor="#ffbd87" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id + "sun"} x2="0" y2="1">
          <stop stopColor="#fffde1" />
          <stop offset="1" stopColor="#ffda88" />
        </linearGradient>
        <linearGradient id={id + "ridge"} x2=".8" y2=".6">
          <stop stopColor="#6478eb" />
          <stop offset="1" stopColor="#193aaf" />
        </linearGradient>
        <linearGradient id={id + "valley"} x2="0" y2="1">
          <stop stopColor="#183a94" />
          <stop offset="1" stopColor="#081739" />
        </linearGradient>
      </defs>
      <path fill={`url(#${id}sky)`} d="M0 0H800V800H0Z" />
      <g className="studio-sun">
        <circle cx="505" cy="345" r="330" fill={`url(#${id}glow)`} />
        <circle cx="505" cy="345" r="135" fill={`url(#${id}sun)`} />
      </g>
      <g className="studio-wind" fill="#fff9ee" opacity=".48">
        <path d="M60 271q96-12 139-9t162 10Q203 277 60 271M489 329q167-18 280-2zM234 302q66-8 165 0z" />
      </g>
      <path
        fill="#cb92a3"
        d="M0 364Q61 339 122 382T255 408L372 374Q406 361 476 404T654 377L800 316V800H0Z"
      />
      <path fill="#927fbb" d="M0 428Q128 352 199 383T392 438C589 463 618 332 800 352V800H0Z" />
      <path fill="#606dc5" d="M0 438C178 433 225 529 455 459S653 419 800 380V800H0Z" />
      <path
        fill={`url(#${id}ridge)`}
        d="M0 354C127 366 169 433 282 452S428 526 601 496L800 551V800H0Z"
      />
      <path fill="#284cc8" d="M800 417C645 418 629 474 518 499S307 592 0 514V800H800Z" />
      <path fill={`url(#${id}valley)`} d="M0 449C183 458 259 615 485 559S700 474 800 471V800H0Z" />
      <path fill="#091e52" d="M800 517C729 513 658 583 518 602S327 736 0 624V800H800Z" />
      <path fill="#061431" d="M0 568Q109 554 272 665T800 619V800H0Z" />
      <g
        className="studio-flock"
        fill="none"
        stroke="#262e65"
        strokeLinecap="round"
        strokeWidth="3"
      >
        <path d="M251 323q12-1 20 9 2-11 16-16M300 294q9 0 15 6 3-8 12-10M214 304q7-1 12 5 2-7 9-9" />
      </g>
    </svg>
  );
}
