import { useEffect, useRef, useState } from "react";
import { levelProgress, levelToXp, MAX_LEVEL } from "@/lib/level";
import { scopedStorageKey } from "@/integrations/supabase/backendScope";
import { milestone } from "@/lib/alo-milestones";
const banners = ["Ohne Banner", "Dämmerung", "Lagune", "Morgenrot"];
export function AloIdentity({ owner, xp }: { owner: string; xp: number }) {
  const { level, xpToNext } = levelProgress(xp);
  const [notice, setNotice] = useState(0);
  const [style, setStyle] = useState({ banner: 0, frame: false });
  const [failure, setFailure] = useState(false);
  const key = scopedStorageKey("alo-identity", owner);
  useEffect(() => {
    try {
      const item = JSON.parse(localStorage.getItem(key) ?? "{}");
      setStyle({
        banner: Number.isInteger(item?.banner) && banners[item.banner] ? item.banner : 0,
        frame: item?.frame === true,
      });
    } catch {
      setFailure(true);
    }
  }, [key]);
  useEffect(() => {
    try {
      const marker = key + ":level";
      const { celebrate, highest } = milestone(localStorage.getItem(marker), level);
      localStorage.setItem(marker, String(highest));
      if (celebrate) setNotice(level);
    } catch {
      setFailure(true);
    }
  }, [key, level]);
  // The frame belongs to the picture above; marking the card spares a costly `:has()` rule.
  const details = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const card = details.current?.closest(".settings-profile-card");
    card?.toggleAttribute("data-identity-frame", style.frame);
    return () => card?.removeAttribute("data-identity-frame");
  }, [style.frame]);
  function update(next: typeof style) {
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setStyle(next);
      setFailure(false);
    } catch {
      setFailure(true);
    }
  }
  return (
    <>
      {notice > 0 && (
        <p className="alo-level-up" role="status" key={notice}>
          Level {notice} erreicht!
        </p>
      )}
      {style.banner > 0 && (
        <div
          className="my-2 h-16 rounded-xl"
          role="img"
          aria-label={banners[style.banner]}
          style={{
            background: [
              "",
              "linear-gradient(125deg,#282550,#ad8de2)",
              "linear-gradient(125deg,#085c6d,#7ed6bc)",
              "linear-gradient(125deg,#9d375f,#ffc482)",
            ][style.banner],
          }}
        />
      )}
      <details ref={details} className="my-2 text-sm">
        <summary className="cursor-pointer py-2">Mein Profil auf diesem Gerät</summary>
        <label className="flex flex-wrap items-center justify-between gap-2">
          Banner
          <select
            className="min-h-11 rounded-xl bg-muted p-2"
            value={style.banner}
            onChange={(event) => update({ ...style, banner: Number(event.target.value) })}
          >
            {banners.map((name, i) => (
              <option key={name} value={i}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-h-11 items-center gap-2">
          <input
            type="checkbox"
            checked={style.frame}
            onChange={(event) => update({ ...style, frame: event.target.checked })}
          />
          Profilrahmen
        </label>
        {failure && <p role="alert">Lokale Speicherung nicht verfügbar.</p>}
        <p>
          {level === MAX_LEVEL
            ? "Höchstes Level erreicht"
            : xpToNext + " XP bis Level " + (level + 1)}
        </p>
        <ol
          className="max-h-44 overflow-auto"
          tabIndex={0}
          aria-label="Erreichte Level nach aktuellem XP-Stand"
        >
          {Array.from({ length: level }, (_, i) => (
            <li className="py-1" key={i}>
              Level {level - i} · ab {levelToXp(level - i).toLocaleString("de-DE")} XP
            </li>
          ))}
        </ol>
      </details>
    </>
  );
}
