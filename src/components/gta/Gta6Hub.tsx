import { MiraMark } from "@/components/mira/MiraMark";
import { AppPageHeader } from "@/components/alo/AppPageHeader";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useRouterState } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { lazyPart, useWarmParts } from "@/components/alo/lazy-part";
import {
  browserGta6Storage,
  createGta6Progress,
  loadGta6Progress,
  saveGta6Progress,
  type Gta6Progress,
} from "@/lib/gta6-progress";
import { GTA6_SECTIONS, gtaSection, type Gta6Mutate } from "./gta6-sections";
import { Gta6Home } from "./Gta6Home";
import { clearGaragePhotos } from "@/lib/gta6-garage-media";
import "./hub.css";
import "./leonida-scene.css";

const Gta6Garage = lazyPart(() => import("./Gta6Garage").then((part) => part.Gta6Garage));
const Gta6Missions = lazyPart(() => import("./Gta6Missions").then((part) => part.Gta6Missions));
const Gta6MapPanel = lazyPart(() => import("./Gta6MapPanel").then((part) => part.Gta6MapPanel));
const Gta6Collections = lazyPart(() =>
  import("./Gta6Collections").then((part) => part.Gta6Collections),
);
const Gta6Trophies = lazyPart(() => import("./Gta6Trophies").then((part) => part.Gta6Trophies));
const Gta6News = lazyPart(() => import("./Gta6News").then((part) => part.Gta6News));
const later = [
  Gta6Missions,
  Gta6Collections,
  Gta6Trophies,
  Gta6Garage,
  Gta6MapPanel,
  Gta6News,
] as const;

export function Gta6Hub({ userId }: { userId: string }) {
  const hash = useRouterState({ select: (state) => state.location.hash });
  const section = gtaSection(hash);
  const storage = useMemo(() => browserGta6Storage(userId), [userId]);
  const [progress, setProgress] = useState<Gta6Progress | null>(null);
  const [resetError, setResetError] = useState("");
  const areaNav = useRef<HTMLElement>(null);
  const ready = progress !== null;
  useWarmParts(later);

  useEffect(() => {
    const nav = areaNav.current;
    const active = nav?.querySelector<HTMLAnchorElement>('[aria-current="page"]');
    if (!nav || !active) return;
    const left = active.offsetLeft - 4;
    const right = left + active.offsetWidth + 8;
    if (left < nav.scrollLeft) nav.scrollLeft = Math.max(left, 0);
    else if (right > nav.scrollLeft + nav.clientWidth) nav.scrollLeft = right - nav.clientWidth;
  }, [section, ready]);

  useEffect(() => {
    setProgress(loadGta6Progress(storage));
  }, [storage]);

  useEffect(() => {
    if (progress) saveGta6Progress(storage, progress);
  }, [storage, progress]);

  const mutate = useCallback<Gta6Mutate>((fn) => {
    setProgress((previous) => {
      if (!previous) return previous;
      const next = JSON.parse(JSON.stringify(previous)) as Gta6Progress;
      fn(next);
      return next;
    });
  }, []);

  const resetProgress = useCallback(async () => {
    if (
      typeof window !== "undefined" &&
      !window.confirm("Gesamten GTA VI Spielstand inklusive Fahrzeugfotos lokal löschen?")
    )
      return;
    setResetError("");
    try {
      await clearGaragePhotos(userId, progress?.garage.map(({ id }) => id) ?? []);
      setProgress(createGta6Progress());
    } catch {
      setResetError("Der Spielstand wurde nicht gelöscht: Fahrzeugfotos waren nicht erreichbar.");
    }
  }, [progress, userId]);

  if (section === "assistant") return <Navigate to="/ai" hash="gta" replace />;
  if (!progress)
    return (
      <p role="status" className="p-5">
        GTA VI Hub wird geladen …
      </p>
    );

  return (
    <div id="gta-hub" className="min-h-dvh bg-background text-foreground">
      <div className="gta-page">
        <AppPageHeader
          title="GTA VI Hub"
          subtitle={
            section === "home"
              ? "Inoffizielles Fan-Projekt – keine Verbindung zu Rockstar Games"
              : undefined
          }
          back={
            <Link
              to="/games"
              className="alo-page-header-button"
              aria-label="Zurück zu Spiele"
              title="Zurück zu Spiele"
            >
              <ChevronLeft size={20} aria-hidden="true" />
            </Link>
          }
          actions={
            <Link
              to="/ai"
              hash="gta"
              className="alo-page-header-button"
              aria-label="Mira zum GTA VI Hub öffnen"
              title="Mira fragen"
            >
              <MiraMark size={18} />
            </Link>
          }
        />
        <nav ref={areaNav} aria-label="GTA VI Bereiche" className="alo-gta-compact-nav">
          {GTA6_SECTIONS.filter((entry) => entry.id !== "assistant").map((entry) => (
            <Link
              key={entry.id}
              to="/gta6"
              hash={entry.id === "home" ? "" : entry.id}
              // Every tab is the same page; only the hash tells which one is open.
              activeOptions={{ includeHash: true }}
              aria-current={section === entry.id ? "page" : undefined}
            >
              {entry.label}
            </Link>
          ))}
        </nav>

        <main data-section={section}>
          {resetError && (
            <p role="alert" className="mb-3 text-sm text-destructive">
              {resetError}
            </p>
          )}
          {section === "home" && (
            <Gta6Home
              progress={progress}
              mutate={mutate}
              onReset={() => void resetProgress()}
              storage={storage}
            />
          )}
          {section === "garage" && (
            <Gta6Garage key={userId} userId={userId} progress={progress} mutate={mutate} />
          )}
          {section === "missions" && <Gta6Missions progress={progress} mutate={mutate} />}
          {section === "map" && <Gta6MapPanel progress={progress} mutate={mutate} />}
          {section === "collections" && <Gta6Collections progress={progress} mutate={mutate} />}
          {section === "trophies" && <Gta6Trophies progress={progress} mutate={mutate} />}
          {section === "news" && <Gta6News />}
        </main>
      </div>
    </div>
  );
}
