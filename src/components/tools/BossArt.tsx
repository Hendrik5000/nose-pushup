import type { BossId } from "@/lib/boss";

const Eyes = ({
  x = 50,
  y,
  gap = 12,
  size = 6,
}: Record<"y", number> & Partial<Record<"x" | "gap" | "size", number>>) => (
  <g className="boss-eyes">
    {[-1, 1].map((side) => (
      <g key={side}>
        <circle cx={x + side * gap} cy={y} r={size} />
        <circle cx={x + side * (gap - 1.5)} cy={y + 1} r={size * 0.45} />
        <path
          d={`M${x + side * (gap + size)} ${y - size * 1.5}L${x + side * (gap - size)} ${y - size * 0.7}`}
        />
      </g>
    ))}
  </g>
);

/** Every boss is drawn for Alo, in the colour that belongs to it. */
const DRAWINGS: Record<BossId, React.ReactNode> = {
  sofa: (
    <>
      <path
        className="boss-body"
        d="M14 88C8 50 26 24 50 24s42 26 36 64c-6 6-10-2-16 2s-10 6-18 2-12 4-20 0-12 4-18-4Z"
      />
      <path className="boss-light" d="M28 48c3-10 10-16 18-16" />
      <Eyes y={54} />
      <path className="boss-mouth" d="M38 72q12 9 24 0" />
    </>
  ),
  golem: (
    <>
      <path className="boss-deep" d="M8 48l16-6 4 34-16 6ZM92 48l-16-6-4 34 16 6Z" />
      <path className="boss-body" d="M26 38l10-10h28l10 10 4 34-10 20H32L22 72Z" />
      <path className="boss-body" d="M36 12h28l6 18-10 8H40l-10-8Z" />
      <path className="boss-light" d="M36 50l8 8-4 12M66 46l-6 10" />
      <Eyes y={24} gap={9} size={4.5} />
      <path className="boss-mouth" d="M42 33h16" />
    </>
  ),
  hydra: (
    <>
      <path
        className="boss-deep"
        d="M30 88C10 76 18 52 20 34M70 88c20-12 12-36 10-54"
        strokeWidth="13"
      />
      <path className="boss-body" d="M22 90c0-20 14-26 28-26s28 6 28 26Z" />
      <path className="boss-neck" d="M50 76V34" />
      <circle className="boss-body" cx="20" cy="30" r="12" />
      <circle className="boss-body" cx="80" cy="30" r="12" />
      <circle className="boss-body" cx="50" cy="26" r="16" />
      <Eyes x={20} y={28} gap={5} size={3} />
      <Eyes x={80} y={28} gap={5} size={3} />
      <Eyes y={24} gap={7} size={4.5} />
      <path className="boss-mouth" d="M43 34q7 6 14 0" />
    </>
  ),
  frost: (
    <>
      <path
        className="boss-deep"
        d="M16 90 6 52l16 12 4-32 14 22L50 8l10 46 14-22 4 32 16-12-10 38Z"
      />
      <path className="boss-body" d="M24 90 20 62l14 6 16-34 16 34 14-6-4 28Z" />
      <path className="boss-light" d="M50 40 42 62M34 74l-3 10" />
      <Eyes y={70} gap={10} size={5} />
      <path className="boss-mouth" d="M40 82l5-3 5 3 5-3 5 3" />
    </>
  ),
  titan: (
    <>
      <path
        className="boss-deep"
        d="M4 60c0-16 12-22 22-20l2 40-14 6C6 80 4 70 4 60ZM96 60c0-16-12-22-22-20l-2 40 14 6c8-6 10-16 10-26Z"
      />
      <path className="boss-body" d="M22 42c8-10 48-10 56 0 6 10 2 34-6 50H28c-8-16-12-40-6-50Z" />
      <circle className="boss-body" cx="50" cy="24" r="16" />
      <path className="boss-horn" d="M36 16 24 6l4 16ZM64 16 76 6l-4 16Z" />
      <path className="boss-light" d="M34 54q8 8 16 0 8 8 16 0M50 62v22M40 72h20" />
      <Eyes y={23} gap={7} size={4.5} />
      <path className="boss-mouth" d="M43 33h14" />
    </>
  ),
  drache: (
    <>
      <path
        className="boss-deep"
        d="M34 60C18 60 4 44 4 18c10 10 18 8 24 14s8 10 12 14ZM66 60c16 0 30-16 30-42-10 10-18 8-24 14s-8 10-12 14Z"
      />
      <path className="boss-body" d="M30 92c-4-20 2-36 20-36s24 16 20 36Z" />
      <path
        className="boss-body"
        d="M50 16c14 0 20 12 20 22 0 14-10 24-20 24S30 52 30 38c0-10 6-22 20-22Z"
      />
      <path className="boss-horn" d="M36 20 28 2l16 13ZM64 20l8-18-16 13Z" />
      <path className="boss-light" d="M42 72h16M41 80h18" />
      <Eyes y={34} gap={9} size={5} />
      <path className="boss-mouth" d="M40 49l5 4 5-4 5 4 5-4" />
    </>
  ),
};

export const BossArt = ({ id }: { id: BossId }) => (
  <svg data-picture="" className="boss-art" viewBox="0 0 100 100" aria-hidden="true">
    <ellipse className="boss-ground" cx="50" cy="94" rx="36" ry="4" />
    {DRAWINGS[id]}
  </svg>
);
