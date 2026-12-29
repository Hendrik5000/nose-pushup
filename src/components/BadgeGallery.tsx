import { useSyncExternalStore } from "react";
import { getAloOwner, subscribeAloOwner } from "@/lib/alo-store";
import { scopedStorageKey } from "@/integrations/supabase/backendScope";
import { EmojiIcon } from "@/components/alo/EmojiIcon";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { LoadProblem } from "@/components/alo/LoadProblem";
import {
  backfillAchievements,
  listAchievements,
  markAchievementsSeen,
} from "@/lib/achievements.functions";
import { usePageData } from "@/lib/page-data";
import { saveTrophyCards } from "@/lib/profile-trophies";

type Achievement = {
  id: string;
  title: string;
  description: string;
  icon: string;
  category: string;
  condition_type: string;
  condition_value: number;
  xp_reward: number;
  hidden: boolean;
};

type Unlocked = { achievement_id: string; unlocked_at: string; seen: boolean };

const CATEGORIES: Record<string, { label: string; color: string }> = {
  reps: { label: "Reps", color: "bg-blue-500/20 text-blue-400 border-blue-500/30" },
  streak: { label: "Streak", color: "bg-orange-500/20 text-orange-400 border-orange-500/30" },
  level: { label: "Level", color: "bg-purple-500/20 text-purple-400 border-purple-500/30" },
  battle: { label: "Battle", color: "bg-red-500/20 text-red-400 border-red-500/30" },
  challenge: { label: "Challenge", color: "bg-green-500/20 text-green-400 border-green-500/30" },
  social: { label: "Social", color: "bg-pink-500/20 text-pink-400 border-pink-500/30" },
  pr: { label: "PB", color: "bg-yellow-500/20 text-yellow-400 border-yellow-500/30" },
  run: { label: "Lauf", color: "bg-cyan-500/20 text-cyan-400 border-cyan-500/30" },
};

const NO_ACHIEVEMENTS: Achievement[] = [];
const NO_UNLOCKED: Unlocked[] = [];

export function BadgeGallery() {
  const owner = useSyncExternalStore(subscribeAloOwner, getAloOwner, () => null);
  return owner ? <PersonalBadges key={owner} owner={owner} /> : null;
}
function PersonalBadges({ owner }: { owner: string }) {
  const key = scopedStorageKey("alo-trophies", owner);
  const [picks, setPicks] = useState<string[] | null>(() => {
    try {
      const raw: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
      return Array.isArray(raw) && raw.length <= 3 && raw.every((id) => typeof id === "string")
        ? [...new Set<string>(raw)]
        : null;
    } catch {
      return null;
    }
  });
  const [progressFilter, setProgressFilter] = useState("all");
  const fetchAchievements = useServerFn(listAchievements);
  const backfill = useServerFn(backfillAchievements);
  const markSeen = useServerFn(markAchievementsSeen);
  const { data, failed, reload } = usePageData("badges:" + owner, async () => {
    // Retroactively unlock achievements based on existing stats; the list works without it.
    await backfill({ data: undefined }).catch(() => undefined);
    return fetchAchievements();
  });
  const achievements = data?.achievements ?? NO_ACHIEVEMENTS;
  const unlocked = data?.unlocked ?? NO_UNLOCKED;
  const [filter, setFilter] = useState<string>("all");

  // Show toasts for newly unlocked, unseen achievements.
  useEffect(() => {
    const unseen = unlocked.filter((u) => !u.seen);
    if (unseen.length === 0) return;
    for (const u of unseen) {
      const ach = achievements.find((a) => a.id === u.achievement_id);
      if (!ach) continue;
      toast.success(`${ach.icon} ${ach.title} freigeschaltet!`, {
        description: `+${ach.xp_reward} XP · ${ach.description}`,
        duration: 5000,
      });
    }
    // Not marked: the next visit announces them again.
    markSeen({ data: undefined }).catch(() => undefined);
  }, [achievements, unlocked, markSeen]);

  const unlockedIds = useMemo(() => new Set(unlocked.map((u) => u.achievement_id)), [unlocked]);

  const filtered = achievements.filter(
    (a) =>
      (filter === "all" || a.category === filter) &&
      (progressFilter === "all" || unlockedIds.has(a.id) === (progressFilter === "unlocked")),
  );
  const earned = achievements.filter((a) => unlockedIds.has(a.id));
  const displayed = (picks ?? []).flatMap((id) => earned.filter((a) => a.id === id));
  // The profile shows them without asking for the whole list again.
  const cards = JSON.stringify(displayed.map(({ id, title, icon }) => ({ id, title, icon })));
  useEffect(() => {
    if (data && picks) saveTrophyCards(owner, JSON.parse(cards));
  }, [owner, data, picks, cards]);
  function toggle(id: string) {
    if (!picks || getAloOwner() !== owner || !unlockedIds.has(id)) return;
    const ids = displayed.map((a) => a.id);
    const next = ids.includes(id) ? ids.filter((v) => v !== id) : [...ids, id];
    if (next.length > 3) return;
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setPicks(next);
    } catch {
      toast.error("Vitrine konnte nicht gespeichert werden.");
    }
  }
  const categories = useMemo(
    () => ["all", ...Array.from(new Set(achievements.map((a) => a.category)))],
    [achievements],
  );

  if (!data) {
    if (failed)
      return (
        <LoadProblem onRetry={() => void reload()}>
          Deine Trophäen konnten nicht geladen werden.
        </LoadProblem>
      );
    return (
      <div className="grid grid-cols-4 gap-3">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="aspect-square animate-pulse rounded-2xl bg-secondary" />
        ))}
      </div>
    );
  }

  const progress =
    achievements.length > 0 ? Math.round((earned.length / achievements.length) * 100) : 0;

  return (
    <div data-studio-detail="badges">
      <div className="flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-secondary">
          <div
            data-fill
            className="h-full rounded-full bg-primary transition-all"
            style={{ width: `${progress}%` }}
          />
        </div>
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
          {earned.length}/{achievements.length}
        </span>
      </div>

      <section className="mt-4 grid gap-2" aria-label="Meine Vitrine">
        <h3 className="font-semibold">Meine Vitrine · {displayed.length}/3</h3>
        {!picks ? (
          <p role="status">Lokale Vitrine nicht verfügbar.</p>
        ) : (
          <>
            <p className="text-xs text-muted-foreground">
              Wähle bis zu drei freigeschaltete Erfolge auf diesem Gerät.
            </p>
            {displayed.map((a) => (
              <button
                type="button"
                className="min-h-11 rounded-xl bg-muted p-2 text-sm"
                key={a.id}
                onClick={() => toggle(a.id)}
              >
                {a.title} · Entfernen
              </button>
            ))}
            <select
              className="min-h-11 w-full rounded-xl bg-background p-2"
              aria-label="Trophäe hinzufügen"
              value=""
              disabled={displayed.length >= 3 || earned.length === displayed.length}
              onChange={(event) => toggle(event.target.value)}
            >
              <option value="">Trophäe hinzufügen</option>
              {earned
                .filter((a) => !picks.includes(a.id))
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}
                  </option>
                ))}
            </select>
          </>
        )}
      </section>
      <label className="mt-4 flex flex-wrap items-center justify-between gap-2">
        Fortschritt
        <select
          className="min-h-11 rounded-xl bg-background p-2"
          value={progressFilter}
          onChange={(event) => setProgressFilter(event.target.value)}
        >
          <option value="all">Alle</option>
          <option value="unlocked">Freigeschaltet</option>
          <option value="locked">Noch offen</option>
        </select>
      </label>
      <div className="mt-4 flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            aria-pressed={filter === cat}
            onClick={() => setFilter(cat)}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
              filter === cat
                ? "border-primary bg-primary/15 text-primary"
                : "border-border bg-secondary/60 text-muted-foreground hover:text-foreground"
            }`}
          >
            {cat === "all" ? "Alle" : (CATEGORIES[cat]?.label ?? cat)}
          </button>
        ))}
      </div>

      {!filtered.length && <p role="status">Keine Erfolge für diese Auswahl.</p>}
      <div className="mt-4 grid grid-cols-4 gap-3">
        {filtered.map((ach) => {
          const isUnlocked = unlockedIds.has(ach.id);
          const catStyle =
            CATEGORIES[ach.category]?.color ?? "bg-secondary text-muted-foreground border-border";
          return (
            <div
              key={ach.id}
              title={
                ach.hidden && !isUnlocked
                  ? "Verborgener Erfolg"
                  : `${ach.title}: ${ach.description}`
              }
              className={`group relative flex aspect-square flex-col items-center justify-center rounded-2xl border p-2 text-center transition ${
                isUnlocked ? catStyle : "border-border bg-secondary/40 text-muted-foreground"
              }`}
            >
              <span className={isUnlocked ? undefined : "opacity-60"}>
                {(!ach.hidden || isUnlocked) && <EmojiIcon value={ach.icon} />}
              </span>
              {isUnlocked && (
                <span className="mt-1 text-[9px] font-medium leading-tight">+{ach.xp_reward}</span>
              )}
              {!isUnlocked && ach.hidden && (
                <span className="absolute inset-0 flex items-center justify-center text-lg opacity-30">
                  ?
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
