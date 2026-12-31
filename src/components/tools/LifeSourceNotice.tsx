import { lifeStatusText, type LifeSkill } from "@/lib/life-rpg";

/** One consistent message in Life RPG, Worlds and Universe; no fabricated zero counters. */
export function LifeSourceNotice({
  skills,
  retry,
}: {
  skills: readonly LifeSkill[];
  retry: () => void;
}) {
  const hint = lifeStatusText(skills);
  if (!hint) return null;
  return (
    <div className="tool-note">
      <p role="status">{hint}</p>
      <button type="button" className="alo-text-action min-h-11" onClick={retry}>
        Erneut abgleichen
      </button>
    </div>
  );
}
