import { useId } from "react";

export function HomeLandscape({ sky }: { sky: string }) {
  const id = useId();
  return (
    <svg
      aria-hidden="true"
      className="studio-landscape"
      viewBox="0 0 760 360"
      preserveAspectRatio="xMidYMin slice"
    >
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor="var(--land-sky)" />
          <stop offset=".55" stopColor="var(--land-haze)" />
          <stop offset=".56" stopColor="var(--land-lake)" />
          <stop offset="1" stopColor="var(--land-deep)" />
        </linearGradient>
        <linearGradient id={id + "sky-edge"} x1="0" x2="0" y1="0" y2="1">
          <stop offset=".48" stopColor="white" />
          <stop offset="1" stopColor="black" />
        </linearGradient>
        <mask id={id + "sky-mask"} maskUnits="userSpaceOnUse" x="0" y="0" width="760" height="202">
          <rect width="760" height="202" fill={`url(#${id}sky-edge)`} />
        </mask>
        <path id={id + "fir"} d="M0 0l-7 24 4-2-9 22 6-3-10 23h32L6 41l6 3-9-22 4 2Z" />
      </defs>
      <rect width="760" height="360" fill={`url(#${id})`} />
      <image
        href={sky}
        y="-113"
        width="760"
        height="428"
        mask={`url(#${id}sky-mask)`}
        opacity=".22"
      />
      <g className="studio-horizon-light">
        <circle cx="482" cy="116" r="85" fill="var(--land-glow)" opacity=".2" />
        <circle cx="482" cy="116" r="60" fill="var(--land-disc)" />
      </g>
      <path
        fill="var(--land-cloud)"
        opacity=".52"
        d="M192 98l95-6q24-18 49-2l75 8zm326 32 83-7q33-25 64-2l95 9z"
      />
      <g className="studio-ridge-far">
        <path
          fill="var(--land-far)"
          d="M0 200L245 86l77 60 41-26 82 53 69-30 52 16 134-78 60 24v97H0Z"
        />
        <path
          fill="var(--land-mid)"
          d="M0 199l280-53 53 27 68-32 84 54 72-41 80-65 54 44 69-15v84H0Z"
        />
        <path fill="var(--land-snow)" d="M557 154l80-65 54 44-40-18 7 15-24-20-19 20 2-11z" />
      </g>
      <path
        className="studio-ridge-mid"
        fill="var(--land-shore)"
        d="M760 113Q681 147 644 151T502 202h258ZM0 94q172 7 248 57t184 51H0Z"
      />
      <path
        fill="var(--land-disc)"
        d="M436 203h99l-66 4zm13 11 67-3-19 5zm5 10 46-3 13 3zm22 9 23-2-5 4zm-7 8h16l-7 4z"
      />
      <path
        stroke="var(--land-snow)"
        strokeLinecap="round"
        d="M303 212h66m14 26h66m76-16h43m-158 34h17m31 15h79m-14-26h55m-242 39h79"
      />
      <g className="studio-ridge-near">
        <path fill="var(--land-near)" d="M0 155q147-16 281 61t236 144H0Z" />
        <path
          fill="var(--land-front)"
          d="M760 162q-86 62-145 66l-60 12 86 5q-93 14-137 39T291 360h469Z"
        />
        <g fill="var(--land-fir)">
          {[
            [575, 284, 0.6],
            [599, 245, 1.3],
            [623, 264, 1],
            [652, 195, 1.9],
            [684, 226, 1.4],
            [708, 149, 2.4],
            [743, 175, 2],
          ].map(([x, y, s]) => (
            <use key={x} href={`#${id}fir`} transform={`translate(${x} ${y}) scale(${s})`} />
          ))}
          <path d="M414 360q179-66 239-61t107-34v95Z" />
        </g>
      </g>
      <g
        className="studio-birds"
        fill="none"
        stroke="#17346b"
        strokeWidth="2"
        strokeLinecap="round"
      >
        <path d="M333 65q10-2 15 6 3-9 15-11m-2 24q6-2 10 3 3-6 10-6m-68-2q5 0 8 4 3-5 8-5" />
      </g>
    </svg>
  );
}
