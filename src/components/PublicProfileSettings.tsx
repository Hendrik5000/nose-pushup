import { getRouteApi } from "@tanstack/react-router";
import { useRef, useState, useSyncExternalStore } from "react";
import { LoadProblem, LoadWaiting } from "@/components/alo/LoadProblem";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { rowsOrThrow, usePageData } from "@/lib/page-data";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";

const authenticatedRoute = getRouteApi("/_authenticated");

/** Schalter für das öffentliche Profil + Einladungslink. */
export function PublicProfileSettings() {
  const { user } = authenticatedRoute.useRouteContext();
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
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
  if (user.is_anonymous)
    return (
      <p className="text-sm text-muted-foreground">
        Für ein öffentliches Profil bitte mit einem regulären Konto anmelden.
      </p>
    );
  if (stored && getAloOwner() === user.id)
    return (
      <PublicProfileForm
        key={user.id + ":" + epoch}
        userId={user.id}
        stored={stored}
        reload={() => void reload()}
      />
    );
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

function PublicProfileForm({
  userId,
  stored,
  reload,
}: {
  userId: string;
  stored: StoredProfile;
  reload: () => void;
}) {
  const [slug, setSlug] = useState(
    () => stored.public_slug ?? suggestedSlug(stored.display_name, userId),
  );
  const [savedSlug, setSavedSlug] = useState(stored.public_slug);
  const [enabled, setEnabled] = useState(stored.public_enabled ?? false);
  const [hint, setHint] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const profileUrl = savedSlug ? `${origin}/u/${encodeURIComponent(savedSlug)}` : "";
  const inviteUrl = savedSlug ? `${origin}/auth?ref=${encodeURIComponent(savedSlug)}` : "";

  const save = async (nextEnabled: boolean, disableOnly = false) => {
    const clean = slug
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, "")
      .slice(0, 40);
    if (!disableOnly && clean.length < 3) {
      setHint("Adresse braucht mindestens 3 Zeichen");
      return;
    }
    const epoch = getAloOwnerEpoch();
    const current = () => getAloOwner() === userId && getAloOwnerEpoch() === epoch;
    if (!current() || inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    try {
      const { data, error } = await supabase.rpc(
        "alo_save_public_profile_visibility" as never,
        {
          p_expected_user: userId,
          p_slug: disableOnly ? null : clean,
          p_enabled: nextEnabled,
        } as never,
      );
      if (!current()) return;
      if (error) {
        setHint(error.code === "23505" ? "Adresse ist schon vergeben" : "Speichern fehlgeschlagen");
        return;
      }
      const rows: unknown = data;
      if (!Array.isArray(rows) || rows.length !== 1) throw Error("Keine Speicherbestätigung.");
      const row = rows[0] as Partial<StoredProfile> | null;
      if (
        !row ||
        row.public_enabled !== nextEnabled ||
        !(row.public_slug === null || typeof row.public_slug === "string") ||
        (!disableOnly && row.public_slug !== clean)
      )
        throw Error("Ungültige Speicherbestätigung.");
      setSavedSlug(row.public_slug);
      if (row.public_slug !== null) setSlug(row.public_slug);
      setEnabled(nextEnabled);
      setHint(nextEnabled ? "Profil ist öffentlich" : "Profil ist privat");
      reload();
    } catch {
      if (current()) setHint("Speichern nicht bestätigt. Bitte erneut prüfen.");
    } finally {
      inFlight.current = false;
      if (current()) setSaving(false);
    }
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
          Name, Level, Serie und Bestwert teilen
        </span>
        <Switch
          checked={enabled}
          onCheckedChange={(next) => void save(next, !next)}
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
          disabled={!enabled || !savedSlug || saving}
          className="rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-40"
        >
          Profil teilen
        </button>
        <button
          onClick={() => copy(inviteUrl, "Einladungslink")}
          disabled={!savedSlug || saving}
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
