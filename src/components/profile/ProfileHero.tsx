import { Link } from "@tanstack/react-router";
import {
  Camera,
  Check,
  ChevronDown,
  History,
  ImagePlus,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { CountUp } from "@/components/alo/CountUp";
import { EmojiIcon } from "@/components/alo/EmojiIcon";
import { scopedStorageKey } from "@/integrations/supabase/backendScope";
import { getAloOwner, getAloOwnerEpoch } from "@/lib/alo-store";
import { normalizeProfileLook } from "@/lib/account-preferences";
import {
  getAccountPreferenceStatus,
  readAccountPreference,
  saveAccountPreference,
  subscribeAccountPreference,
} from "@/lib/account-preferences-sync";
import { openAloTool } from "@/lib/alo-tools";
import { saveLifeLook, useLifeLook, useLifeLookStatus } from "@/lib/life-look";
import { SKILLS, type SkillId } from "@/lib/life-rpg";
import { LifeBadge } from "./LifeBadge";
import { skillTone } from "./life-skills";
import { milestone } from "@/lib/alo-milestones";
import { levelProgress, levelToXp, MAX_LEVEL } from "@/lib/level";
import { photoCopy } from "@/lib/photo-copy";
import { readTrophyCards } from "@/lib/profile-trophies";
import "@/alo-frames.css";
import "./profile-hero.css";

/** The number of a banner is what the device stores: only ever add new ones at the end. */
const BANNERS = ["Deine Farbe", "Dämmerung", "Lagune", "Morgenrot", "Nordlicht", "Kupfer"];
/** "own" is a picture of the person; `place` says which part of it shows, from top to bottom. */
type Look = { banner: number | "own"; frame: boolean; place: number };
const NO_STORAGE = "Änderung konnte nicht vollständig gespeichert werden.";

function useLook(owner: string) {
  const [look, setLook] = useState<Look>({ banner: 0, frame: false, place: 50 });
  const [picture, setPicture] = useState("");
  const [failed, setFailed] = useState("");
  useEffect(() => {
    const refresh = () => {
      const account = normalizeProfileLook(readAccountPreference(owner, "profile-look"));
      const { picture: photo, ...choice } = account;
      setPicture(photo);
      setLook(choice);
    };
    refresh();
    return subscribeAccountPreference(owner, "profile-look", refresh, true);
  }, [owner]);
  function change(next: Look, photo = picture) {
    if (getAloOwner() !== owner) return;
    if (!saveAccountPreference(owner, "profile-look", { ...next, picture: photo })) {
      setFailed(NO_STORAGE);
      return;
    }
    setLook(next);
    setPicture(photo);
    setFailed("");
  }
  async function choosePicture(file: File) {
    const epoch = getAloOwnerEpoch();
    let copy: string;
    try {
      copy = await photoCopy(file, 1280, 600_000);
    } catch {
      setFailed("Dieses Bild lässt sich nicht verwenden. Versuche ein anderes Foto.");
      return;
    }
    if (getAloOwner() !== owner || getAloOwnerEpoch() !== epoch) return;
    change({ ...look, banner: "own", place: 50 }, copy);
  }
  function removePicture() {
    change({ ...look, banner: 0, place: 50 }, "");
  }
  return {
    look,
    change,
    picture,
    choosePicture,
    removePicture,
    failed,
    sync: getAccountPreferenceStatus(owner, "profile-look"),
  };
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
  const { look, change, picture, choosePicture, removePicture, failed, sync } = useLook(owner);
  const [designing, setDesigning] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const own = {
    backgroundImage: `url("${picture}")`,
    backgroundPosition: `50% ${look.place}%`,
  } satisfies CSSProperties;
  const life = useLifeLook(owner);
  const lifeSync = useLifeLookStatus(owner);
  const [lifeError, setLifeError] = useState("");
  const removeLifeCosmetic = (kind: "frame" | "badge") => {
    setLifeError(saveLifeLook(owner, { ...life, [kind]: "" }) ? "" : NO_STORAGE);
  };
  const frameSkill = life.frame.replace("frame-", "");
  const level = levelProgress(xp);
  const reached = useNewLevel(owner, level.level);
  const [trophies] = useState(() => readTrophyCards(owner));
  const share = level.isMax ? 1 : level.progress;
  const left = level.isMax
    ? "Höchstes Level erreicht"
    : `Noch ${level.xpToNext.toLocaleString("de-DE")} XP bis Level ${level.level + 1}`;

  return (
    <div className="alo-profile-hero" data-frame={look.frame || undefined}>
      <div className="alo-profile-top">
        <div
          className="alo-profile-banner"
          data-banner={look.banner}
          style={look.banner === "own" ? own : undefined}
          aria-hidden="true"
        />
        <button
          type="button"
          aria-label="Eigenes Bild als Banner wählen"
          title="Eigenes Bild als Banner wählen"
          onClick={() => file.current?.click()}
        >
          <Camera aria-hidden="true" />
        </button>
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          aria-label="Bild für den Banner"
          onChange={(event) => {
            const [chosen] = event.target.files ?? [];
            // The same picture can be chosen again after it was removed.
            event.target.value = "";
            if (!chosen) return;
            setDesigning(true);
            void choosePicture(chosen);
          }}
        />
      </div>
      <div className="alo-profile-who">
        <div
          className="alo-profile-picture"
          data-life-frame={life.frame || undefined}
          style={Object.hasOwn(SKILLS, frameSkill) ? skillTone(frameSkill as SkillId) : undefined}
        >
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
        {life.badge && <LifeBadge id={life.badge} named />}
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
        <button type="button" aria-haspopup="dialog" onClick={() => openAloTool("life")}>
          <Sparkles aria-hidden="true" />
          Charakter
        </button>
        <Link to="/settings/$category" params={{ category: "community" }}>
          <Users aria-hidden="true" />
          Freunde
        </Link>
      </nav>
      <details
        className="alo-profile-look"
        open={designing}
        onToggle={(event) => {
          if (event.target === event.currentTarget) setDesigning(event.currentTarget.open);
        }}
      >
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
            {picture ? (
              <label title="Eigenes Bild">
                <input
                  type="radio"
                  name={`banner-${owner}`}
                  className="sr-only"
                  aria-label="Eigenes Bild"
                  checked={look.banner === "own"}
                  onChange={() => change({ ...look, banner: "own" })}
                />
                <span
                  className="alo-profile-banner"
                  data-banner="own"
                  style={own}
                  aria-hidden="true"
                >
                  {look.banner === "own" && <Check />}
                </span>
              </label>
            ) : (
              <button
                type="button"
                className="alo-profile-add"
                aria-label="Eigenes Bild hinzufügen"
                title="Eigenes Bild hinzufügen"
                onClick={() => file.current?.click()}
              >
                <ImagePlus aria-hidden="true" />
              </button>
            )}
          </div>
          {look.banner === "own" && (
            <div className="alo-profile-own">
              <label>
                Ausschnitt
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={look.place}
                  aria-valuetext={`${look.place} % von oben`}
                  onChange={(event) => change({ ...look, place: Number(event.target.value) })}
                />
              </label>
              <button type="button" onClick={() => file.current?.click()}>
                Anderes Bild
              </button>
              <button type="button" onClick={removePicture}>
                Entfernen
              </button>
            </div>
          )}
          <p aria-live="polite">
            {sync === "synced"
              ? "Im Konto gespeichert. Andere sehen ihn nicht."
              : sync === "pending"
                ? "Auf diesem Gerät gespeichert. Wird mit dem Konto synchronisiert."
                : sync === "conflict"
                  ? "Auf einem anderen Gerät geändert. Wähle erneut, um deine Auswahl zu übernehmen."
                  : "Auf diesem Gerät gespeichert. Andere sehen ihn nicht."}
          </p>
        </fieldset>
        <label className="alo-profile-frame">
          Leuchtender Rahmen
          <input
            type="checkbox"
            checked={look.frame}
            onChange={(event) => change({ ...look, frame: event.target.checked })}
          />
        </label>
        {(life.frame || life.badge || lifeSync !== "local") && (
          <section aria-label="Dein Charakter" className="space-y-2 border-t border-border pt-3">
            <h3 className="text-sm font-semibold">Charakter-Look</h3>
            <p aria-live="polite">
              {lifeSync === "synced"
                ? "Privat im Konto gespeichert."
                : lifeSync === "pending"
                  ? "Lokal gespeichert. Konto-Synchronisierung ausstehend."
                  : lifeSync === "conflict"
                    ? "Auf einem anderen Gerät geändert. Wähle erneut, um deine Auswahl zu übernehmen."
                    : "Auf diesem Gerät gespeichert."}
            </p>
            <div className="flex flex-wrap gap-2">
              {life.frame && (
                <button
                  type="button"
                  className="min-h-11"
                  onClick={() => removeLifeCosmetic("frame")}
                >
                  Charakterrahmen ablegen
                </button>
              )}
              {life.badge && (
                <button
                  type="button"
                  className="min-h-11"
                  onClick={() => removeLifeCosmetic("badge")}
                >
                  Charakterabzeichen ablegen
                </button>
              )}
            </div>
            {lifeError && <p role="alert">{lifeError}</p>}
          </section>
        )}
        {failed && <p role="alert">{failed}</p>}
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
