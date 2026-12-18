import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import {
  browserGta6Storage,
  createGta6Progress,
  loadGta6Progress,
  saveGta6Progress,
  type Gta6Progress,
} from "@/lib/gta6-progress";
import { GTA6_SECTIONS, type Gta6SectionId, type Gta6Mutate } from "./gta6-sections";
import { Gta6Home } from "./Gta6Home";
import { Gta6Garage } from "./Gta6Garage";
import { Gta6Missions } from "./Gta6Missions";
import { Gta6MapPanel } from "./Gta6MapPanel";
import { Gta6Collections } from "./Gta6Collections";
import { Gta6News } from "./Gta6News";
import { Gta6Assistant } from "./Gta6Assistant";

export function Gta6Hub({ userId }: { userId: string }) {
  const hash = useRouterState({ select: (state) => state.location.hash });
  const [section, setSection] = useState<Gta6SectionId>(() => {
    const match = GTA6_SECTIONS.find((entry) => entry.id === hash);
    return match ? match.id : "home";
  });
  const storage = useMemo(() => browserGta6Storage(userId), [userId]);
  const [progress, setProgress] = useState<Gta6Progress | null>(null);

  useEffect(() => {
    const match = GTA6_SECTIONS.find((entry) => entry.id === hash);
    if (match) setSection(match.id);
  }, [hash]);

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

  const resetProgress = useCallback(() => {
    if (
      typeof window !== "undefined" &&
      !window.confirm("Gesamten GTA VI Spielstand lokal löschen?")
    )
      return;
    setProgress(createGta6Progress());
  }, []);

  if (!progress)
    return (
      <p role="status" className="p-5">
        GTA VI Hub wird geladen …
      </p>
    );

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <div className="mx-auto w-full max-w-5xl px-3 py-4 sm:px-5">
        <header className="relative overflow-hidden rounded-2xl border border-border bg-gradient-to-br from-[#1a0b2e] via-[#0b1226] to-[#071018] p-5 text-white shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-fuchsia-300">
            Alo · GTA VI Hub
          </p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">GTA VI</h1>
          <p className="mt-1 max-w-xl text-sm text-white/75">
            Dein Begleiter für Leonida: Fortschritt, Garage, Missionen und Sammelobjekte – alles nur
            lokal in Alo gespeichert, keine Datenbank, keine Cloud.
          </p>
          <p className="mt-3 inline-block rounded-full bg-white/10 px-3 py-1 text-[11px] text-white/85">
            Inoffizielles Fan-Projekt – keine Verbindung zu Rockstar Games
          </p>
        </header>

        <nav aria-label="GTA VI Bereiche" className="mt-4 flex flex-wrap gap-2">
          {GTA6_SECTIONS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              aria-current={section === entry.id ? "page" : undefined}
              onClick={() => {
                if (typeof window !== "undefined")
                  window.location.hash = entry.id === "home" ? "" : entry.id;
                setSection(entry.id);
              }}
              className={
                "min-h-11 rounded-xl border px-4 text-sm font-medium transition-colors " +
                (section === entry.id
                  ? "border-fuchsia-400/60 bg-fuchsia-500/15 text-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground")
              }
            >
              {entry.label}
            </button>
          ))}
        </nav>

        <main className="mt-4">
          {section === "home" && (
            <Gta6Home
              progress={progress}
              mutate={mutate}
              onReset={resetProgress}
              storage={storage}
            />
          )}
          {section === "garage" && <Gta6Garage progress={progress} mutate={mutate} />}
          {section === "missions" && <Gta6Missions progress={progress} mutate={mutate} />}
          {section === "map" && <Gta6MapPanel progress={progress} mutate={mutate} />}
          {section === "collections" && <Gta6Collections progress={progress} mutate={mutate} />}
          {section === "news" && <Gta6News />}
          {section === "assistant" && <Gta6Assistant progress={progress} />}
        </main>
      </div>
    </div>
  );
}
