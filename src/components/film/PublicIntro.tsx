import { useState, useSyncExternalStore } from "react";
import { useRouterState } from "@tanstack/react-router";
import { getAloOwner, subscribeAloOwner } from "@/lib/alo-store";
import { backgroundPart } from "@/components/alo/lazy-part";
import {
  introForPage,
  markIntro,
  setIntros,
  wantsIntro,
  type FeatureIntro as Intro,
} from "@/lib/feature-intros";
import { MIRA_TUTORIAL_EVENT } from "@/lib/mira-tutorials";

const DeferredFeatureIntro = backgroundPart(
  () => import("./FeatureIntro").then((part) => part.FeatureIntro),
  {},
);

function OptionalPublicIntro({ userId, intro }: { userId: string; intro: Intro }) {
  const [visible, setVisible] = useState(() => {
    try {
      return wantsIntro(window.localStorage, userId, intro.id);
    } catch {
      return false;
    }
  });
  const seen = () => {
    try {
      markIntro(window.localStorage, userId, intro.id);
    } catch {
      // The public page remains usable when device storage is unavailable.
    }
  };
  if (!visible) return null;
  return (
    <section
      aria-label={intro.title + " kurz erklärt"}
      className="mx-auto w-full max-w-3xl px-3 py-1"
    >
      <details
        className="rounded-xl border bg-background px-3 text-sm text-foreground"
        onToggle={(event) => {
          if (event.currentTarget.open) seen();
        }}
      >
        <summary className="cursor-pointer py-3 font-medium">{intro.title} kurz erklärt</summary>
        <ul className="space-y-1 pb-2 text-muted-foreground">
          {intro.points.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2 pb-2">
          {intro.tour && (
            <button
              type="button"
              className="min-h-11 rounded-lg border px-3"
              onClick={() => {
                seen();
                setVisible(false);
                window.dispatchEvent(
                  new CustomEvent(MIRA_TUTORIAL_EVENT, { detail: { tutorialId: intro.tour } }),
                );
              }}
            >
              Mehr zeigen
            </button>
          )}
          <button
            type="button"
            className="min-h-11 rounded-lg border px-3"
            onClick={() => {
              seen();
              setVisible(false);
            }}
          >
            Verstanden
          </button>
          <button
            type="button"
            className="min-h-11 rounded-lg px-2 text-muted-foreground"
            onClick={() => {
              try {
                setIntros(window.localStorage, userId, false);
              } catch {
                // Storage may be blocked; dismiss for this visit anyway.
              }
              setVisible(false);
            }}
          >
            Keine Einführungen mehr zeigen
          </button>
        </div>
      </details>
    </section>
  );
}

const publicOwner = () => getAloOwner() ?? "besuch";

/** Public Sports and Marketplace never cover their content on first visit. */
export function PublicIntro() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const userId = useSyncExternalStore<string | null>(subscribeAloOwner, publicOwner, () => null);
  if (!userId) return null;
  const intro = introForPage(pathname);
  if (intro && ["sports", "football", "marketplace"].includes(intro.id)) {
    return <OptionalPublicIntro key={userId + ":" + intro.id} userId={userId} intro={intro} />;
  }
  return <DeferredFeatureIntro userId={userId} pathname={pathname} />;
}
