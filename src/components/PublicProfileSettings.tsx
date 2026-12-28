import { getRouteApi } from "@tanstack/react-router";
import { useState } from "react";
import { LoadProblem, LoadWaiting } from "@/components/alo/LoadProblem";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { rowsOrThrow, usePageData } from "@/lib/page-data";

const authenticatedRoute = getRouteApi("/_authenticated");

/** Schalter für das öffentliche Profil + Einladungslink. */
export function PublicProfileSettings() {
  const { user } = authenticatedRoute.useRouteContext();
  const {
    data: stored,
    failed,
    reload,
  } = usePageData(user.id, async () =>
    rowsOrThrow(
      await supabase
        .from("profiles")
        .select("public_slug, public_enabled, display_name")
        .eq("id", user.id)
        .maybeSingle(),
    ),
  );
  if (stored) return <PublicProfileForm userId={user.id} stored={stored} />;
  // Never a guess here: saving a guessed address would replace the one people already know.
  return failed ? (
    <LoadProblem onRetry={() => void reload()}>
      Dein öffentliches Profil konnte nicht geladen werden.
    </LoadProblem>
  ) : (
    <LoadWaiting onRetry={() => void reload()}>Dein öffentliches Profil wird geladen …</LoadWaiting>
  );
}

type StoredProfile = {
  public_slug: string | null;
  public_enabled: boolean | null;
  display_name: string | null;
};

const suggestedSlug = (name: string | null, userId: string) =>
  `${(name ?? "athlet")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 24)}-${userId.slice(0, 4)}`;

function PublicProfileForm({ userId, stored }: { userId: string; stored: StoredProfile }) {
  const [slug, setSlug] = useState(
    () => stored.public_slug ?? suggestedSlug(stored.display_name, userId),
  );
  const [enabled, setEnabled] = useState(stored.public_enabled ?? false);
  const [hint, setHint] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const profileUrl = `${origin}/u/${slug}`;
  const inviteUrl = `${origin}/auth?ref=${encodeURIComponent(slug)}`;

  const save = async (nextEnabled: boolean) => {
    const clean = slug
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, "")
      .slice(0, 40);
    if (clean.length < 3) {
      setHint("Adresse braucht mindestens 3 Zeichen");
      return;
    }
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({ public_slug: clean, public_enabled: nextEnabled } as never)
      .eq("id", userId);
    setSaving(false);
    if (error) {
      setHint(error.code === "23505" ? "Adresse ist schon vergeben" : "Speichern fehlgeschlagen");
      return;
    }
    setSlug(clean);
    setEnabled(nextEnabled);
    setHint(nextEnabled ? "Profil ist öffentlich" : "Profil ist privat");
  };

  const copy = async (text: string, label: string) => {
    try {
      const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
      if (nav.share) {
        await nav.share({ title: "Alo · Öffentliches Trainingsprofil", url: text });
      } else {
        await navigator.clipboard.writeText(text);
        setHint(`${label} kopiert`);
      }
    } catch {
      /* abgebrochen */
    }
  };

  return (
    <div className="store-sharing">
      <div className="mb-4 flex items-center justify-between gap-3">
        <span className="text-xs text-muted-foreground">
          <strong className="block text-lg text-foreground">
            {enabled ? "Öffentlich" : "Privat"}
          </strong>
          Name, Level, Streak und Bestwert teilen
        </span>
        <Switch
          checked={enabled}
          onCheckedChange={(next) => void save(next)}
          disabled={saving}
          aria-label="Öffentliches Profil umschalten"
        />
      </div>

      <p className="text-xs text-muted-foreground break-all">Profiladresse · /u/{slug}</p>
      <div className="mt-1 flex gap-2">
        <input
          aria-label="Profil-Adresse"
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
          className="min-w-0 flex-1 rounded-xl border border-border bg-background/50 px-3 py-2 text-sm"
        />
        <button
          onClick={() => save(enabled)}
          disabled={saving}
          className="rounded-xl border border-border bg-secondary px-3 text-xs font-medium text-secondary-foreground"
        >
          Speichern
        </button>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          onClick={() => copy(profileUrl, "Profil-Link")}
          disabled={!enabled}
          className="rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-40"
        >
          Profil teilen
        </button>
        <button
          onClick={() => copy(inviteUrl, "Einladungslink")}
          className="rounded-xl border border-primary/30 bg-primary/10 px-3 py-2 text-xs font-semibold text-primary"
        >
          Freunde einladen
        </button>
      </div>
      {hint && (
        <p role="status" className="mt-2 text-center text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}
