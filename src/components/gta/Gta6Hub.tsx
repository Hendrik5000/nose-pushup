import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, Navigate, useRouterState } from "@tanstack/react-router";
import {
  browserGta6Storage,
  createGta6Progress,
  loadGta6Progress,
  saveGta6Progress,
  type Gta6Progress,
} from "@/lib/gta6-progress";
import { GTA6_SECTIONS, gtaSection, type Gta6Mutate } from "./gta6-sections";
import { Gta6Home } from "./Gta6Home";
import { Gta6Garage } from "./Gta6Garage";
import { Gta6Missions } from "./Gta6Missions";
import { Gta6MapPanel } from "./Gta6MapPanel";
import { Gta6Collections } from "./Gta6Collections";
import { Gta6News } from "./Gta6News";
import { clearGaragePhotos } from "@/lib/gta6-garage-media";
import { Coast } from "./Coast";

export function Gta6Hub({ userId }: { userId: string }) {
  const hash = useRouterState({ select: (state) => state.location.hash });
  const section = gtaSection(hash);
  const storage = useMemo(() => browserGta6Storage(userId), [userId]);
  const [progress, setProgress] = useState<Gta6Progress | null>(null);
  const [resetError, setResetError] = useState("");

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
    <div className="studio-hub min-h-dvh bg-background text-foreground">
      <div
        className={`mx-auto w-full py-4 ${section === "garage" ? "alo-gta-garage-width max-w-6xl px-2.5 sm:px-5" : "max-w-5xl px-3 sm:px-5"}`}
      >
        <div className="hub-switch">
          <a href="/?view=dashboard">← Dashboard</a>
          <Link to="/settings/$category" params={{ category: "appearance" }}>
            Startseite wählen
          </Link>
        </div>
        <header className="hub-coast" data-compact={section !== "home"}>
          <Coast />
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-fuchsia-300">
            Alo · Leonida
          </p>
          <h1>GTA VI Hub</h1>
          <p className="mt-3 inline-block rounded-full bg-white/10 px-3 py-1 text-[11px] text-white/85">
            Inoffizielles Fan-Projekt – keine Verbindung zu Rockstar Games
          </p>
        </header>

        <nav aria-label="GTA VI Bereiche" className="mt-4 flex flex-wrap gap-2">
          {GTA6_SECTIONS.map((entry) => (
            <Link
              key={entry.id}
              to={entry.id === "assistant" ? "/ai" : "/gta6"}
              hash={entry.id === "assistant" ? "gta" : entry.id === "home" ? "" : entry.id}
              aria-current={section === entry.id ? "page" : undefined}
              className={
                "min-h-11 rounded-xl border px-4 text-sm font-medium transition-colors " +
                (section === entry.id
                  ? "border-fuchsia-400/60 bg-fuchsia-500/15 text-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground")
              }
            >
              {entry.label}
            </Link>
          ))}
        </nav>

        <main className="mt-4" data-section={section}>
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
          {section === "news" && <Gta6News />}
        </main>
      </div>
    </div>
  );
}
