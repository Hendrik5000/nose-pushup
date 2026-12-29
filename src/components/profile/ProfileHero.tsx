import { Link } from "@tanstack/react-router";
import { Check, ChevronDown, History, Trophy, Users } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { CountUp } from "@/components/alo/CountUp";
import { EmojiIcon } from "@/components/alo/EmojiIcon";
import { scopedStorageKey } from "@/integrations/supabase/backendScope";
import { milestone } from "@/lib/alo-milestones";
import { levelProgress, levelToXp, MAX_LEVEL } from "@/lib/level";
import { readTrophyCards } from "@/lib/profile-trophies";
import "./profile-hero.css";

/** The number of a banner is what the device stores: only ever add new ones at the end. */
const BANNERS = ["Deine Farbe", "Dämmerung", "Lagune", "Morgenrot", "Nordlicht", "Kupfer"];
type Look = { banner: number; frame: boolean };

function useLook(owner: string) {
  const key = scopedStorageKey("alo-identity", owner);
  const [look, setLook] = useState<Look>({ banner: 0, frame: false });
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    try {
      const item = JSON.parse(localStorage.getItem(key) ?? "{}");
      setLook({
        banner: Number.isInteger(item?.banner) && BANNERS[item.banner] ? item.banner : 0,
        frame: item?.frame === true,
      });
    } catch {
      setFailed(true);
    }
  }, [key]);
  function change(next: Look) {
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setLook(next);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }
  return { look, change, failed };
}

/** Says a new level once, on the first visit after it was reached. */
function useNewLevel(owner: string, level: number) {
  const [reached, setReached] = useState(0);
  useEffect(() => {
    try {
      const marker = scopedStorageKey("alo-identity", owner) + ":level";
      const { celebrate, highest } = milestone(localStorage.getItem(marker), level);
      localStorage.setItem(marker, String(highest));
      if (celebrate) setReached(level);
    } catch {
      // Without storage a new level simply is not announced.
    }
  }, [owner, level]);
  return reached;
}

/** Who I am in one look: banner, picture inside the way to the next level, numbers and trophies. */
export function ProfileHero({
  owner,
  name,
  contact,
  avatar,
  xp,
  streak,
}: {
  owner: string;
  name: string;
  contact: string;
  avatar: ReactNode;
  xp: number;
  /** null while the workouts are not known. */
  streak: number | null;
}) {
  const { look, change, failed } = useLook(owner);
  const level = levelProgress(xp);
  const reached = useNewLevel(owner, level.level);
  const [trophies] = useState(() => readTrophyCards(owner));
  const share = level.isMax ? 1 : level.progress;
  const left = level.isMax
    ? "Höchstes Level erreicht"
    : `Noch ${level.xpToNext.toLocaleString("de-DE")} XP bis Level ${level.level + 1}`;

  return (
    <div className="alo-profile-hero" data-frame={look.frame || undefined}>
      <div className="alo-profile-banner" data-banner={look.banner} aria-hidden="true" />
      <div className="alo-profile-who">
        <div className="alo-profile-picture">
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle cx="50" cy="50" r="47" pathLength="100" />
            {share > 0 && (
              <circle
                cx="50"
                cy="50"
                r="47"
                pathLength="100"
                data-share=""
                style={{ strokeDasharray: `${share * 100} 100` }}
              />
            )}
          </svg>
          <div className="alo-profile-face">{avatar}</div>
        </div>
        <h2>{name}</h2>
        <p>{contact}</p>
      </div>
      {reached > 0 && (
        <p className="alo-level-up" role="status">
          Level {reached} erreicht!
        </p>
      )}
      <dl className="alo-profile-numbers">
        <div>
          <dt>{level.title}</dt>
          <dd>Level {level.level}</dd>
        </div>
        <div>
          <dt>{streak === 1 ? "Tag Serie" : "Tage Serie"}</dt>
          <dd>{streak === null ? "–" : <CountUp value={streak} />}</dd>
        </div>
        <div>
          <dt>XP</dt>
          <dd>
            <CountUp value={level.xp} />
          </dd>
        </div>
      </dl>
      <div className="alo-profile-next">
        <div
          role="progressbar"
          aria-label="Fortschritt zum nächsten Level"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(share * 100)}
          aria-valuetext={left}
        >
          <div data-fill style={{ width: `${share * 100}%` }} />
        </div>
        <p>{left}</p>
      </div>
      <nav className="alo-profile-ways" aria-label="Mein Profil">
        <Link to="/settings/$category" params={{ category: "community" }} hash="trophaeen">
          <span className="alo-profile-trophies">
            {trophies.length ? (
              trophies.map((trophy) => (
                <span key={trophy.id} title={trophy.title}>
                  <EmojiIcon value={trophy.icon} />
                </span>
              ))
            ) : (
              <Trophy aria-hidden="true" />
            )}
          </span>
          Trophäen
        </Link>
        <Link to="/settings/$category" params={{ category: "history" }}>
          <History aria-hidden="true" />
          Verlauf
        </Link>
        <Link to="/settings/$category" params={{ category: "community" }}>
          <Users aria-hidden="true" />
          Freunde
        </Link>
      </nav>
      <details className="alo-profile-look">
        <summary>
          Profil gestalten
          <ChevronDown aria-hidden="true" />
        </summary>
        <fieldset>
          <legend>Banner</legend>
          <div>
            {BANNERS.map((label, banner) => (
              <label key={label} title={label}>
                <input
                  type="radio"
                  name={`banner-${owner}`}
                  className="sr-only"
                  aria-label={label}
                  checked={look.banner === banner}
                  onChange={() => change({ ...look, banner })}
                />
                <span className="alo-profile-banner" data-banner={banner} aria-hidden="true">
                  {look.banner === banner && <Check />}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="alo-profile-frame">
          Leuchtender Rahmen
          <input
            type="checkbox"
            checked={look.frame}
            onChange={(event) => change({ ...look, frame: event.target.checked })}
          />
        </label>
        {failed && <p role="alert">Lokale Speicherung nicht verfügbar.</p>}
        <details>
          <summary>
            Erreichte Level
            <ChevronDown aria-hidden="true" />
          </summary>
          <ol tabIndex={0} aria-label="Erreichte Level nach aktuellem XP-Stand">
            {Array.from({ length: Math.min(level.level, MAX_LEVEL) }, (_, i) => (
              <li key={i}>
                <span>Level {level.level - i}</span>
                <span>ab {levelToXp(level.level - i).toLocaleString("de-DE")} XP</span>
              </li>
            ))}
          </ol>
        </details>
      </details>
    </div>
  );
}
