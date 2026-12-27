import "@/studio-details.css";
import { SettingsFlow } from "@/components/settings/SettingsFlow";
import {
  ArrowLeft,
  ChevronDown,
  House,
  Search,
  Volume2,
  Vibrate,
  Users,
  Trash2,
} from "lucide-react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { supabase } from "@/integrations/supabase/client";
import { readWorkoutMetadata } from "@/lib/workout-session";
import { historyExercise } from "@/lib/workout-history";
import {
  recentWorkoutExerciseFilter,
  recentWorkoutExerciseOptions,
} from "@/lib/recent-workout-filter";
import { levelProgress } from "@/lib/level";
import { setSoundEnabled, setHapticsEnabled, feedbackSuccess } from "@/lib/feedback";
import { DesignView } from "@/components/DesignView";
import { CoachPanel } from "@/components/CoachPanel";
import { FriendsPanel } from "@/components/FriendsPanel";
import { BadgeGallery } from "@/components/BadgeGallery";
import { ThemePicker } from "@/components/ThemePicker";
import { DesignStylePicker } from "@/components/DesignStylePicker";
import { NavigationLayoutPicker } from "@/components/NavigationLayoutPicker";
import { ErrorReportsPanel } from "@/components/ErrorReportsPanel";
import { AloWebAppGuide } from "@/components/AloWebAppGuide";
import { NotificationSettings } from "@/components/NotificationSettings";
import { RemoteControlPanel } from "@/components/alo/RemoteControlPanel";
import { PublicProfileSettings } from "@/components/PublicProfileSettings";
import { AppsSettingsList } from "@/components/settings/AppsSettingsList";
import { MenuAccentPicker } from "@/components/settings/MenuAccentPicker";
import { SettingsCategoryRow } from "@/components/settings/SettingsCategoryRow";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { SettingsActionsSidebar } from "@/components/settings/SettingsActionsSidebar";
import { LocalDataPanel } from "@/components/settings/LocalDataPanel";
import { SecurityCenterPanel } from "@/components/settings/SecurityCenterPanel";
import { ALL_TUTORIALS } from "@/lib/tutorials";
import { searchTutorials } from "@/lib/tutorial-search";
import { MIRA_TUTORIAL_EVENT } from "@/lib/mira-tutorials";
import {
  filterProfileSettingsGroups,
  getProfileSettingsCategory,
  type ProfileSettingsCategoryId,
} from "@/lib/profile-settings";
import { AloPageSidebarTrigger, useAloPageSidebarCommands } from "@/components/alo/AloPageSidebar";
import { formatAloVersionLabel } from "@/lib/alo-version";

type Profile = {
  id: string;
  display_name: string | null;
  avatar_url: string | null;
  xp: number;
  current_streak: number;
  longest_streak?: number;
  best_count?: number;
  last_workout_date: string | null;
  streak_freezes?: number;
  share_activity: boolean;
  theme: string | null;
  sound_enabled: boolean;
  haptics_enabled: boolean;
};

type Workout = {
  id: string;
  count: number;
  duration_ms: number;
  created_at: string;
  exercise_id: string | null;
};

const PROFILE_SETTINGS_COLS =
  "id, display_name, avatar_url, xp, current_streak, last_workout_date, share_activity, theme, sound_enabled, haptics_enabled";
const PROFILE_TRAINING_COLS =
  "id, display_name, avatar_url, xp, current_streak, last_workout_date, share_activity, theme, sound_enabled, haptics_enabled, best_count, longest_streak, streak_freezes";

export function ProfilePage({ sectionId }: { sectionId?: ProfileSettingsCategoryId } = {}) {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [email, setEmail] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [profileLoading, setProfileLoading] = useState(true);
  const [workoutsLoading, setWorkoutsLoading] = useState(true);
  const [profileError, setProfileError] = useState(false);
  const [workoutsError, setWorkoutsError] = useState(false);
  const [workoutDeleteMessage, setWorkoutDeleteMessage] = useState<string | null>(null);
  const [deletingWorkout, setDeletingWorkout] = useState<string | null>(null);
  const [showAllWorkouts, setShowAllWorkouts] = useState(false);
  const [workoutSearch, setWorkoutSearch] = useState("");
  const [workoutExercise, setWorkoutExercise] = useState("");
  const workoutScope = useRef(0);
  const workoutDeleteLock = useRef(false);
  const profileSaveScope = useRef<number | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [shareActivity, setShareActivity] = useState(true);
  const [soundOn, setSoundOn] = useState(true);
  const [hapticsOn, setHapticsOn] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [settingsSearch, setSettingsSearch] = useState("");
  const [upgradeEmail, setUpgradeEmail] = useState("");
  const [upgradePassword, setUpgradePassword] = useState("");
  const [upgrading, setUpgrading] = useState(false);
  const [upgradeMsg, setUpgradeMsg] = useState<string | null>(null);
  const sidebarCommands = useMemo(() => ({}), []);
  useAloPageSidebarCommands(sidebarCommands, sectionId ? undefined : "settings-home");
  const needsWorkouts = sectionId === "training" || sectionId === "history";

  const applyProfile = useCallback((prof: Profile) => {
    setProfile(prof);
    setDisplayName(prof.display_name ?? "");
    setAvatarUrl(prof.avatar_url ?? "");
    const sound = prof.sound_enabled ?? true;
    const haptics = prof.haptics_enabled ?? true;
    setShareActivity(prof.share_activity ?? true);
    setSoundOn(sound);
    setHapticsOn(haptics);
    setSoundEnabled(sound);
    setHapticsEnabled(haptics);
  }, []);

  useEffect(() => {
    let cancelled = false;
    workoutScope.current += 1;
    setSaving(false);
    setMsg(null);
    setWorkoutDeleteMessage(null);
    setShowAllWorkouts(false);
    setWorkoutSearch("");
    setWorkoutExercise("");
    setWorkouts([]);
    setProfileLoading(true);
    setProfileError(false);
    setWorkoutsError(false);
    if (needsWorkouts) setWorkoutsLoading(true);
    else setWorkoutsLoading(false);
    (async () => {
      try {
        const { data: auth, error: authError } = await supabase.auth.getUser();
        if (cancelled) return;
        if (authError || !auth.user) {
          setProfileError(true);
          setWorkoutsError(true);
          return;
        }
        setEmail(auth.user.email ?? "");
        setIsAnonymous(!!auth.user.is_anonymous);
        const profileRequest = needsWorkouts
          ? supabase
              .from("profiles")
              .select(PROFILE_TRAINING_COLS)
              .eq("id", auth.user.id)
              .maybeSingle()
          : supabase
              .from("profiles")
              .select(PROFILE_SETTINGS_COLS)
              .eq("id", auth.user.id)
              .maybeSingle();
        const workoutRequest = needsWorkouts
          ? supabase
              .from("workouts")
              .select("id, count, duration_ms, created_at, exercise_id")
              .eq("user_id", auth.user.id)
              .order("created_at", { ascending: false })
              .limit(20)
          : Promise.resolve(null);
        const [profileResult, workoutResult] = await Promise.all([profileRequest, workoutRequest]);
        if (cancelled) return;
        if (needsWorkouts) {
          const { data: currentAuth, error: currentAuthError } = await supabase.auth.getUser();
          if (cancelled) return;
          if (currentAuthError || currentAuth.user?.id !== auth.user.id) {
            setWorkoutsError(true);
            setProfileError(true);
            return;
          }
        }

        if (workoutResult?.error) setWorkoutsError(true);
        else if (workoutResult) setWorkouts((workoutResult.data ?? []) as Workout[]);
        setWorkoutsLoading(false);

        if (profileResult.error) {
          setProfileError(true);
          return;
        }
        let prof = profileResult.data;
        if (!prof) {
          const { data: created, error: createError } = await supabase
            .from("profiles")
            .insert({
              id: auth.user.id,
              display_name: auth.user.is_anonymous
                ? "Gast"
                : (auth.user.email?.split("@")[0] ?? null),
            })
            .select(PROFILE_SETTINGS_COLS)
            .maybeSingle();
          if (cancelled) return;
          if (createError) {
            setProfileError(true);
            return;
          }
          prof = created;
        }
        if (prof) applyProfile(prof as Profile);
        else setProfileError(true);
      } catch {
        if (!cancelled) {
          setProfileError(true);
          setWorkoutsError(true);
        }
      } finally {
        if (!cancelled) {
          setProfileLoading(false);
          setWorkoutsLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
      workoutScope.current += 1;
    };
  }, [applyProfile, needsWorkouts, sectionId]);

  const save = async () => {
    if (!profile || profileLoading || profileError) return;
    const owner = profile.id;
    const scope = workoutScope.current;
    if (profileSaveScope.current === scope) return;
    const patch = {
      display_name: displayName.trim() || null,
      avatar_url: avatarUrl.trim() || null,
    };
    if (
      patch.display_name === ((profile.display_name ?? "").trim() || null) &&
      patch.avatar_url === ((profile.avatar_url ?? "").trim() || null)
    )
      return;
    profileSaveScope.current = scope;
    setSaving(true);
    setMsg(null);
    try {
      const { data: before, error: beforeError } = await supabase.auth.getUser();
      if (workoutScope.current !== scope) return;
      if (beforeError || before.user?.id !== owner) {
        setMsg("Profilzugriff konnte nicht bestätigt werden.");
        return;
      }
      const { data, error } = await supabase
        .from("profiles")
        .update(patch)
        .eq("id", owner)
        .select(PROFILE_SETTINGS_COLS)
        .single();
      const { data: after, error: afterError } = await supabase.auth.getUser();
      if (workoutScope.current !== scope || afterError || after.user?.id !== owner) return;
      if (
        error ||
        !data ||
        data.id !== owner ||
        data.display_name !== patch.display_name ||
        data.avatar_url !== patch.avatar_url
      ) {
        setMsg("Speichern konnte nicht bestätigt werden. Deine Änderungen bleiben verfügbar.");
        return;
      }
      applyProfile(data as Profile);
      setMsg("Profil aktualisiert");
    } catch {
      if (workoutScope.current === scope)
        setMsg("Speichern fehlgeschlagen. Deine Änderungen bleiben verfügbar.");
    } finally {
      if (profileSaveScope.current === scope) profileSaveScope.current = null;
      if (workoutScope.current === scope) setSaving(false);
    }
  };

  const saveSetting = async (patch: Partial<Profile>) => {
    if (!profile) return;
    const { error } = await supabase
      .from("profiles")
      .update(patch as never)
      .eq("id", profile.id);
    if (!error) setProfile({ ...profile, ...patch } as Profile);
  };

  const toggleShare = async () => {
    const next = !shareActivity;
    setShareActivity(next);
    await saveSetting({ share_activity: next });
  };
  const toggleSound = async () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
    if (next) feedbackSuccess();
    await saveSetting({ sound_enabled: next });
  };
  const toggleHaptics = async () => {
    const next = !hapticsOn;
    setHapticsOn(next);
    setHapticsEnabled(next);
    if (next && typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate(20);
    await saveSetting({ haptics_enabled: next });
  };

  const deleteWorkout = async (id: string) => {
    const owner = profile?.id;
    const workout = workouts.find((entry) => entry.id === id);
    if (!owner || !workout || workoutDeleteLock.current || workoutsLoading || workoutsError) return;
    if (!window.confirm("Dieses Training aus deinem Verlauf löschen?")) return;
    const scope = workoutScope.current;
    workoutDeleteLock.current = true;
    setDeletingWorkout(id);
    setWorkoutDeleteMessage(null);
    try {
      const { data: before, error: beforeError } = await supabase.auth.getUser();
      if (beforeError || before.user?.id !== owner || workoutScope.current !== scope) return;
      const { data, error } = await supabase
        .from("workouts")
        .delete()
        .eq("id", id)
        .eq("user_id", owner)
        .select("id");
      const { data: after, error: afterError } = await supabase.auth.getUser();
      if (afterError || after.user?.id !== owner || workoutScope.current !== scope) return;
      if (error || data?.length !== 1 || data[0].id !== id) {
        setWorkoutDeleteMessage(
          "Löschen konnte nicht bestätigt werden. Bitte lade den Verlauf erneut.",
        );
        return;
      }
      setWorkouts((current) => current.filter((entry) => entry.id !== id));
      setWorkoutDeleteMessage("Training gelöscht.");
    } catch {
      if (workoutScope.current === scope) {
        setWorkoutDeleteMessage(
          "Löschen konnte nicht bestätigt werden. Bitte lade den Verlauf erneut.",
        );
      }
    } finally {
      workoutDeleteLock.current = false;
      setDeletingWorkout(null);
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  };

  const upgradeAccount = async (event: FormEvent) => {
    event.preventDefault();
    setUpgradeMsg(null);
    if (!upgradeEmail.includes("@") || upgradePassword.length < 6) {
      setUpgradeMsg("E-Mail und Passwort (min. 6 Zeichen) erforderlich");
      return;
    }
    setUpgrading(true);
    const { error } = await supabase.auth.updateUser({
      email: upgradeEmail.trim(),
      password: upgradePassword,
    });
    setUpgrading(false);
    if (error) setUpgradeMsg(error.message);
    else {
      setUpgradeMsg("Konto erstellt! Bitte E-Mail zur Bestätigung prüfen.");
      setIsAnonymous(false);
      setEmail(upgradeEmail.trim());
    }
  };

  const lp = levelProgress(profile?.xp ?? 0);
  const streak = profile?.current_streak ?? 0;
  const streakActive = (() => {
    if (!profile?.last_workout_date) return false;
    const today = new Date().toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    return profile.last_workout_date === today || profile.last_workout_date === yesterday;
  })();
  const category = sectionId ? getProfileSettingsCategory(sectionId) : null;

  const categoryContent = sectionId ? (
    <SettingsCategoryContent
      categoryId={sectionId}
      profile={profile}
      profileLoading={profileLoading}
      profileError={profileError}
      workouts={workouts}
      workoutsLoading={workoutsLoading}
      workoutsError={workoutsError}
      displayName={displayName}
      setDisplayName={setDisplayName}
      avatarUrl={avatarUrl}
      setAvatarUrl={setAvatarUrl}
      saving={saving}
      message={msg}
      onSave={save}
      isAnonymous={isAnonymous}
      upgradeEmail={upgradeEmail}
      setUpgradeEmail={setUpgradeEmail}
      upgradePassword={upgradePassword}
      setUpgradePassword={setUpgradePassword}
      upgrading={upgrading}
      upgradeMessage={upgradeMsg}
      onUpgrade={upgradeAccount}
      onSignOut={() => void signOut()}
      shareActivity={shareActivity}
      onToggleShare={() => void toggleShare()}
      soundOn={soundOn}
      onToggleSound={() => void toggleSound()}
      hapticsOn={hapticsOn}
      onToggleHaptics={() => void toggleHaptics()}
      onDeleteWorkout={(id) => void deleteWorkout(id)}
      workoutDeleteMessage={workoutDeleteMessage}
      deletingWorkout={deletingWorkout}
      showAllWorkouts={showAllWorkouts}
      onShowAllWorkouts={() => setShowAllWorkouts((current) => !current)}
      workoutSearch={workoutSearch}
      workoutExercise={workoutExercise}
      onWorkoutExercise={(value) => {
        setWorkoutExercise(value);
        setShowAllWorkouts(false);
      }}
      onWorkoutSearch={(value) => {
        setWorkoutSearch(value);
        setShowAllWorkouts(false);
      }}
      onStartTutorial={(id) => {
        if (!profile) return;
        window.dispatchEvent(new CustomEvent(MIRA_TUTORIAL_EVENT, { detail: { tutorialId: id } }));
      }}
    />
  ) : null;

  return (
    <>
      <DesignView variant="classic">
        <main
          data-preferences={sectionId ?? "overview"}
          className="classic-only mx-auto flex min-h-[100dvh] w-full max-w-5xl flex-col gap-4 px-4 pt-5 pb-28 sm:px-8 alo-profile-page"
        >
          <SettingsPageHeader
            sectionId={sectionId}
            title={category?.title ?? "Einstellungen"}
            profile={profile}
          />
          <div
            className={
              sectionId && category
                ? "grid min-w-0 gap-4 lg:grid-cols-[240px_minmax(0,1fr)] lg:items-start"
                : "settings-overview flex min-w-0 flex-col gap-4"
            }
          >
            {sectionId && category ? (
              <>
                <SettingsActionsSidebar activeCategoryId={sectionId} />
                <div className="flex min-w-0 flex-col gap-4">
                  <SettingsCategoryScreen subtitle={category.subtitle}>
                    {categoryContent}
                  </SettingsCategoryScreen>
                </div>
              </>
            ) : (
              <>
                <ProfileSummaryCard
                  variant="classic"
                  profile={profile}
                  email={email}
                  isAnonymous={isAnonymous}
                  loading={profileLoading}
                  profileError={profileError}
                  workoutsLoading={workoutsLoading}
                  workoutsError={workoutsError}
                  lp={lp}
                  streak={streak}
                  streakActive={streakActive}
                />
                <SettingsCategoryGroups query={settingsSearch} onQueryChange={setSettingsSearch} />
              </>
            )}
          </div>
        </main>
      </DesignView>
      <DesignView variant="sport">
        <main
          data-preferences={sectionId ?? "overview"}
          className="sport-only mx-auto flex min-h-[100dvh] w-full max-w-5xl flex-col gap-5 px-5 py-6 pb-28 sm:px-8 alo-profile-page"
        >
          <SettingsPageHeader
            sectionId={sectionId}
            title={category?.title ?? "Einstellungen"}
            profile={profile}
            sport
          />
          <div
            className={
              sectionId && category
                ? "grid min-w-0 gap-5 lg:grid-cols-[240px_minmax(0,1fr)] lg:items-start"
                : "settings-overview flex min-w-0 flex-col gap-5"
            }
          >
            {sectionId && category ? (
              <>
                <SettingsActionsSidebar activeCategoryId={sectionId} />
                <div className="flex min-w-0 flex-col gap-5">
                  <SettingsCategoryScreen subtitle={category.subtitle}>
                    {categoryContent}
                  </SettingsCategoryScreen>
                </div>
              </>
            ) : (
              <>
                <ProfileSummaryCard
                  variant="sport"
                  profile={profile}
                  email={email}
                  isAnonymous={isAnonymous}
                  loading={profileLoading}
                  profileError={profileError}
                  workoutsLoading={workoutsLoading}
                  workoutsError={workoutsError}
                  lp={lp}
                  streak={streak}
                  streakActive={streakActive}
                />
                <SettingsCategoryGroups query={settingsSearch} onQueryChange={setSettingsSearch} />
              </>
            )}
          </div>
        </main>
      </DesignView>
    </>
  );
}

function SettingsPageHeader({
  sectionId,
  title,
  profile,
  sport = false,
}: {
  sectionId?: ProfileSettingsCategoryId;
  title: string;
  profile: Profile | null;
  sport?: boolean;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (sectionId) titleRef.current?.focus();
  }, [sectionId, title]);

  return (
    <header
      className={`settings-page-header flex min-h-12 items-center justify-between gap-3 ${sport ? "settings-page-header-sport" : ""}`}
      data-settings-page-header="true"
    >
      <div className="settings-nav-leading">
        {sectionId ? (
          <Link
            to="/profile"
            aria-label="Zurück zu Einstellungen"
            className="settings-header-back inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border/70 bg-card/70 text-foreground transition hover:border-[var(--menu-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--menu-accent)]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </Link>
        ) : (
          <AloPageSidebarTrigger />
        )}
      </div>
      <h1 ref={titleRef} tabIndex={sectionId ? -1 : undefined}>
        {title}
      </h1>
      <div className="settings-nav-trailing flex shrink-0 items-center justify-end gap-1">
        <Link
          to="/"
          aria-label="Zur Alo-Startseite"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border/70 bg-card/70 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--menu-accent)]"
        >
          <House size={18} aria-hidden="true" />
        </Link>
        {sectionId !== "profile" && (
          <Link
            to="/settings/$category"
            params={{ category: "profile" }}
            aria-label="Profil & Konto öffnen"
            title="Profil & Konto"
            className="settings-header-profile-shortcut inline-flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--menu-accent-border)] bg-[var(--menu-accent-soft)] text-sm font-bold text-[var(--menu-accent)] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--menu-accent)]"
          >
            <ProfileAvatar profile={profile} />
          </Link>
        )}
      </div>
    </header>
  );
}

function ProfileAvatar({ profile }: { profile: Profile | null }) {
  if (profile?.avatar_url) {
    return (
      <img
        loading="lazy"
        decoding="async"
        src={profile.avatar_url}
        alt=""
        className="h-full w-full object-cover"
      />
    );
  }
  return <span aria-hidden="true">{(profile?.display_name || "?").slice(0, 1).toUpperCase()}</span>;
}

function ProfileSummaryCard({
  variant,
  profile,
  email,
  isAnonymous,
  loading,
  profileError,
  workoutsLoading,
  workoutsError,
  lp,
  streak,
  streakActive,
}: {
  variant: "classic" | "sport";
  profile: Profile | null;
  email: string;
  isAnonymous: boolean;
  loading: boolean;
  profileError: boolean;
  workoutsLoading: boolean;
  workoutsError: boolean;
  lp: ReturnType<typeof levelProgress>;
  streak: number;
  streakActive: boolean;
}) {
  const sport = variant === "sport";
  return (
    <section
      className={sport ? "settings-profile-card sport-identity-card" : "settings-profile-card"}
      aria-label="Athletenprofil"
      data-profile-summary-card="true"
    >
      <div className="settings-identity relative flex items-center gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-secondary text-lg font-semibold">
          <ProfileAvatar profile={profile} />
        </div>
        <div className="min-w-0 flex-1">
          <h2
            title={profile?.display_name || undefined}
            className="truncate text-base font-semibold tracking-tight"
          >
            {profile?.display_name || (loading ? "Profil wird geladen…" : "Ohne Namen")}
          </h2>
          <p className="mt-1 break-words text-sm text-muted-foreground">
            {isAnonymous ? "Gastzugang · Kein Konto verknüpft" : email}
          </p>
        </div>
      </div>
      <details className="settings-profile-progress">
        <summary>
          <span>Trainingsfortschritt</span>
          <span className="settings-progress-status">
            {loading ? "Lädt…" : profileError ? "Nicht verfügbar" : `Level ${lp.level}`}
          </span>
          <ChevronDown size={16} aria-hidden="true" />
        </summary>
        <div className="settings-progress-content">
          {loading || profileError ? (
            <p>{loading ? "Profil wird geladen…" : "Profil nicht verfügbar"}</p>
          ) : (
            <>
              <p>
                {lp.title} · {lp.xp.toLocaleString("de-DE")} XP
              </p>
              <p>
                {workoutsLoading
                  ? "Trainings werden geladen…"
                  : workoutsError
                    ? "Serie nicht verfügbar"
                    : streak > 0 && streakActive
                      ? `${streak} Tage Serie`
                      : "Noch keine Trainingsserie"}
              </p>
              <div className="mt-3 flex justify-between gap-3">
                <span>Zum nächsten Level</span>
                <span>{Math.round(lp.progress * 100)} %</span>
              </div>
              <div
                className="mt-1 h-2 w-full overflow-hidden rounded-full bg-secondary"
                role="progressbar"
                aria-label="Fortschritt zum nächsten Level"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(lp.progress * 100)}
              >
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${lp.progress * 100}%` }}
                />
              </div>
            </>
          )}
        </div>
      </details>
    </section>
  );
}

function SettingsCategoryGroups({
  query,
  onQueryChange,
}: {
  query: string;
  onQueryChange: (query: string) => void;
}) {
  const searchId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const groups = filterProfileSettingsGroups(query);
  const count = groups.reduce((sum, group) => sum + group.categories.length, 0);

  return (
    <div className="space-y-5">
      <div className="settings-quick-search" role="search" aria-label="Einstellungen durchsuchen">
        <label htmlFor={searchId} className="sr-only">
          Einstellungsbereiche durchsuchen
        </label>
        <div className="settings-search-field">
          <Search aria-hidden="true" size={19} className="shrink-0 text-muted-foreground" />
          <Input
            ref={searchRef}
            id={searchId}
            type="search"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="In Einstellungen suchen"
            autoComplete="off"
            aria-describedby={`${searchId}-hint`}
            className="settings-search-input min-h-11 w-full"
          />
        </div>
        <p id={`${searchId}-hint`} className="sr-only">
          <span aria-live="polite">
            {query.trim()
              ? count === 1
                ? "Ein Bereich gefunden"
                : `${count} Bereiche gefunden`
              : "Suche nach Namen oder Kurzbeschreibung."}
          </span>
        </p>
      </div>
      {groups.length > 0 ? (
        <nav
          aria-label="Einstellungsbereiche"
          className="settings-compact-groups"
          data-settings-category-list="true"
        >
          {groups.map((group, index) => {
            const headingId = `${searchId}-group-${index}`;
            return (
              <section key={group.title} aria-labelledby={headingId}>
                <h2 id={headingId} className="settings-compact-group-title">
                  {group.title}
                </h2>
                <div className="settings-category-group">
                  {group.categories.map((categoryId) => (
                    <SettingsCategoryRow
                      key={categoryId}
                      categoryId={categoryId}
                      showSubtitle={Boolean(query.trim())}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </nav>
      ) : (
        <p className="px-2 py-4 text-sm text-muted-foreground" role="status">
          Keine passenden Einstellungsbereiche.{" "}
          <button
            type="button"
            className="min-h-11 font-semibold text-primary"
            onClick={() => {
              onQueryChange("");
              searchRef.current?.focus();
            }}
          >
            Suche zurücksetzen
          </button>
        </p>
      )}
    </div>
  );
}

function SettingsCategoryScreen({ subtitle, children }: { subtitle: string; children: ReactNode }) {
  return (
    <div className="settings-category-screen space-y-4" data-settings-category-screen="true">
      <p className="px-1 text-sm leading-relaxed text-muted-foreground">{subtitle}</p>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

function SettingsBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section
      tabIndex={-1}
      data-preference={title}
      className="rounded-2xl border border-border/70 bg-card/70 p-4 sm:p-5"
    >
      <h2 className="text-sm font-bold">{title}</h2>
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  );
}

type SettingsCategoryContentProps = {
  categoryId: ProfileSettingsCategoryId;
  profile: Profile | null;
  profileLoading: boolean;
  profileError: boolean;
  workouts: Workout[];
  workoutsLoading: boolean;
  workoutsError: boolean;
  displayName: string;
  setDisplayName: (value: string) => void;
  avatarUrl: string;
  setAvatarUrl: (value: string) => void;
  saving: boolean;
  message: string | null;
  onSave: () => void;
  isAnonymous: boolean;
  upgradeEmail: string;
  setUpgradeEmail: (value: string) => void;
  upgradePassword: string;
  setUpgradePassword: (value: string) => void;
  upgrading: boolean;
  upgradeMessage: string | null;
  onUpgrade: (event: FormEvent) => void;
  onSignOut: () => void;
  shareActivity: boolean;
  onToggleShare: () => void;
  soundOn: boolean;
  onToggleSound: () => void;
  hapticsOn: boolean;
  onToggleHaptics: () => void;
  onDeleteWorkout: (id: string) => void;
  workoutDeleteMessage: string | null;
  deletingWorkout: string | null;
  showAllWorkouts: boolean;
  onShowAllWorkouts: () => void;
  workoutSearch: string;
  workoutExercise: string;
  onWorkoutExercise: (value: string) => void;
  onWorkoutSearch: (value: string) => void;
  onStartTutorial: (id: string) => void;
};

function normalizedWorkoutSearch(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("de-DE")
    .trim();
}

function filterRecentWorkouts(workouts: Workout[], query: string) {
  const search = normalizedWorkoutSearch(query);
  if (!search) return workouts;
  return workouts.filter((workout) => {
    const name = historyExercise(workout.exercise_id).name;
    const date = new Date(workout.created_at).toLocaleDateString("de-DE");
    const text = normalizedWorkoutSearch(name + " " + date);
    return search.split(/\s+/).every((part) => text.includes(part));
  });
}

function SettingsCategoryContent(props: SettingsCategoryContentProps) {
  const {
    categoryId,
    profile,
    profileLoading,
    profileError,
    workouts,
    workoutsLoading,
    workoutsError,
  } = props;

  switch (categoryId) {
    case "profile": {
      const changed = Boolean(
        profile &&
        (props.displayName.trim() !== (profile.display_name ?? "").trim() ||
          props.avatarUrl.trim() !== (profile.avatar_url ?? "").trim()),
      );
      return (
        <SettingsFlow>
          <SettingsBlock title="Profil bearbeiten">
            <Field
              label="Anzeigename"
              value={props.displayName}
              onChange={props.setDisplayName}
              maxLength={60}
              disabled={props.saving || !profile}
            />
            <Field
              label="Avatar-URL"
              value={props.avatarUrl}
              onChange={props.setAvatarUrl}
              placeholder="https://…"
              maxLength={500}
              disabled={props.saving || !profile}
            />
            {props.message && (
              <p role="status" className="text-sm text-muted-foreground">
                {props.message}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground" aria-live="polite">
                {!profile
                  ? "Profil nicht verfügbar"
                  : changed
                    ? "Ungespeicherte Änderungen"
                    : "Keine Änderungen"}
              </p>
              <div className="flex flex-wrap gap-2">
                {changed && (
                  <button
                    type="button"
                    disabled={props.saving || !profile}
                    onClick={() => {
                      if (!profile) return;
                      props.setDisplayName(profile.display_name ?? "");
                      props.setAvatarUrl(profile.avatar_url ?? "");
                    }}
                    className="min-h-11 rounded-full border border-border px-4 text-sm font-medium disabled:opacity-60"
                  >
                    Verwerfen
                  </button>
                )}
                <button
                  type="button"
                  onClick={props.onSave}
                  disabled={props.saving || !profile || !changed}
                  className="min-h-11 rounded-full bg-foreground px-5 text-sm font-semibold text-background disabled:opacity-40"
                >
                  {props.saving ? "Speichere…" : "Profil speichern"}
                </button>
              </div>
            </div>
          </SettingsBlock>
          {props.isAnonymous && (
            <SettingsBlock title="Fortschritt sichern">
              <p className="text-sm text-muted-foreground">
                Erstelle ein Konto, um XP, Trainingsserien und Bestwerte zu behalten.
              </p>
              <form onSubmit={props.onUpgrade} className="space-y-3">
                <Field
                  label="E-Mail"
                  value={props.upgradeEmail}
                  onChange={props.setUpgradeEmail}
                  placeholder="name@example.com"
                  autoComplete="email"
                />
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-muted-foreground">
                    Passwort
                  </span>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={props.upgradePassword}
                    onChange={(event) => props.setUpgradePassword(event.target.value)}
                    placeholder="Mindestens 6 Zeichen"
                    className="w-full rounded-xl border border-border bg-background/60 px-3 py-2.5 text-base outline-none focus:border-primary"
                  />
                </label>
                {props.upgradeMessage && (
                  <p role="status" className="text-sm text-muted-foreground">
                    {props.upgradeMessage}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={props.upgrading}
                  className="min-h-11 w-full rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground disabled:opacity-60"
                >
                  {props.upgrading ? "Erstelle…" : "Konto erstellen"}
                </button>
              </form>
            </SettingsBlock>
          )}
          <SettingsBlock title="Konto">
            <p className="text-sm text-muted-foreground">
              {props.isAnonymous ? "Gastzugang" : "Angemeldet"} ·{" "}
              {props.isAnonymous
                ? "Kein Konto verknüpft"
                : "Dein Fortschritt bleibt deinem Konto zugeordnet."}
            </p>
            <button
              type="button"
              data-studio-detail="leave"
              onClick={props.onSignOut}
              className="min-h-11 w-full rounded-xl border border-border px-4 py-3 text-left text-sm font-semibold text-muted-foreground transition hover:text-destructive"
            >
              Abmelden
            </button>
          </SettingsBlock>
        </SettingsFlow>
      );
    }
    case "apps":
      return (
        <SettingsBlock title="Apps mit eigenen Einstellungen">
          <AppsSettingsList />
        </SettingsBlock>
      );
    case "appearance":
      return (
        <SettingsFlow>
          <SettingsBlock title="Menüfarbe">
            <MenuAccentPicker />
          </SettingsBlock>
          <SettingsBlock title="Farbwelt">
            <ThemePicker profileId={profile?.id} initialTheme={profile?.theme ?? null} />
          </SettingsBlock>
          <SettingsBlock title="Designstil">
            <DesignStylePicker />
          </SettingsBlock>
          <SettingsBlock title="Homebar & Navigation">
            <NavigationLayoutPicker />
          </SettingsBlock>
        </SettingsFlow>
      );
    case "training":
      return (
        <SettingsBlock title="Smart Coach">
          {profile ? (
            <CoachPanel
              profile={{
                ...profile,
                best_count: profile.best_count ?? 0,
                longest_streak: profile.longest_streak ?? 0,
                streak_freezes: profile.streak_freezes ?? 0,
              }}
              workouts={workouts}
            />
          ) : (
            <p role={profileError ? "alert" : "status"} className="text-sm text-muted-foreground">
              {profileLoading ? "Profil wird geladen…" : "Coach ist nicht verfügbar."}
            </p>
          )}
        </SettingsBlock>
      );
    case "community":
      return (
        <SettingsFlow>
          {profile && (
            <SettingsBlock title="Freunde">
              <FriendsPanel userId={profile.id} />
            </SettingsBlock>
          )}
          <SettingsBlock title="Badges">
            <BadgeGallery />
          </SettingsBlock>
          {profile && (
            <SettingsBlock title="Öffentliches Profil">
              <PublicProfileSettings />
            </SettingsBlock>
          )}
        </SettingsFlow>
      );
    case "notifications":
      return (
        <SettingsFlow>
          <SettingsBlock title="Erinnerungen">
            <NotificationSettings />
          </SettingsBlock>
          <SettingsBlock title="Alo-Fernbedienung">
            <RemoteControlPanel />
          </SettingsBlock>
        </SettingsFlow>
      );
    case "controls":
      return (
        <SettingsBlock title="Feedback">
          <ToggleRow
            label="Sound"
            description="Kurze Signaltöne, zum Beispiel bei Wiederholungen und Erfolgen."
            on={props.soundOn}
            onToggle={props.onToggleSound}
          />
          <ToggleRow
            label="Vibration"
            description="Haptische Rückmeldung auf unterstützten Geräten."
            on={props.hapticsOn}
            onToggle={props.onToggleHaptics}
          />
          <FeedbackPreview enabled={props.soundOn || props.hapticsOn} />
        </SettingsBlock>
      );
    case "privacy":
      return (
        <SettingsFlow>
          <SettingsBlock title="Aktivität teilen">
            <ToggleRow
              label="Aktivität mit anderen teilen"
              on={props.shareActivity}
              onToggle={props.onToggleShare}
            />
          </SettingsBlock>
          <SettingsBlock title="Daten & Datenschutz">
            <p className="text-sm leading-relaxed text-muted-foreground">
              Öffne die geräteübergreifenden Datenschutzoptionen oder verwalte Mira-Datenfreigaben
              getrennt in den Einstellungen der Mira-App.
            </p>
            <button
              type="button"
              onClick={() =>
                window.dispatchEvent(new CustomEvent("alo-open", { detail: "privacy" }))
              }
              className="min-h-11 w-full rounded-xl border border-border px-4 py-3 text-left text-sm font-semibold transition hover:border-[var(--menu-accent)]"
            >
              Daten & Datenschutz · Auf allen Geräten
            </button>
            <Link
              to="/settings/apps/$appId"
              params={{ appId: "mira" }}
              search={{ from: "/ai" }}
              className="inline-flex min-h-11 w-full items-center rounded-xl border border-border px-4 py-3 text-sm font-semibold transition hover:border-[var(--menu-accent)]"
            >
              Mira-Datenfreigaben öffnen
            </Link>
          </SettingsBlock>
        </SettingsFlow>
      );
    case "history": {
      const exerciseName = (workout: Workout) =>
        historyExercise(workout.exercise_id).name || "Training";
      const exercises = recentWorkoutExerciseOptions(workouts, exerciseName);
      const filtered = filterRecentWorkouts(
        recentWorkoutExerciseFilter(workouts, props.workoutExercise, exerciseName),
        props.workoutSearch,
      );
      return (
        <SettingsBlock title="Letzte Trainings">
          {workoutsLoading ? (
            <p role="status" className="text-sm text-muted-foreground">
              Trainings werden geladen…
            </p>
          ) : workoutsError ? (
            <p role="alert" className="text-sm text-muted-foreground">
              Trainingsverlauf konnte nicht geladen werden.
            </p>
          ) : workouts.length === 0 ? (
            <p className="text-sm text-muted-foreground">Noch keine Trainings erfasst.</p>
          ) : (
            <>
              <label className="block">
                <span className="sr-only">Geladene Trainings durchsuchen</span>
                <Input
                  type="search"
                  value={props.workoutSearch}
                  onChange={(event) => props.onWorkoutSearch(event.target.value)}
                  placeholder="Übung oder Datum suchen"
                  className="min-h-11 rounded-xl"
                />
              </label>
              {(exercises.length > 1 || props.workoutExercise) && (
                <label className="block">
                  <span className="mb-1 block text-xs text-muted-foreground">Übung filtern</span>
                  <select
                    value={props.workoutExercise}
                    onChange={(event) => props.onWorkoutExercise(event.target.value)}
                    className="min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground"
                  >
                    <option value="">Alle Übungen ({workouts.length})</option>
                    {props.workoutExercise &&
                      !exercises.some((exercise) => exercise.name === props.workoutExercise) && (
                        <option value={props.workoutExercise}>{props.workoutExercise} (0)</option>
                      )}
                    {exercises.map((exercise) => (
                      <option key={exercise.name} value={exercise.name}>
                        {exercise.name} ({exercise.sessions})
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground" role="status">
                  {filtered.length} von {workouts.length} geladenen Einheiten · maximal 20
                </p>
                {(props.workoutExercise || props.workoutSearch) && (
                  <button
                    type="button"
                    className="min-h-11 rounded-full border border-border px-3 text-xs font-medium"
                    onClick={() => {
                      props.onWorkoutExercise("");
                      props.onWorkoutSearch("");
                    }}
                  >
                    Filter zurücksetzen
                  </button>
                )}
              </div>
              {!filtered.length && (
                <p role="status" className="text-sm text-muted-foreground">
                  Keine passenden Einheiten in den geladenen Trainings.
                </p>
              )}
              <ul className="preferences-history space-y-2">
                {filtered.slice(0, props.showAllWorkouts ? 20 : 8).map((workout) => (
                  <li
                    key={workout.id}
                    className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-border px-3 py-2 text-sm"
                  >
                    <span className="min-w-0 break-words">
                      <span className="block font-semibold">
                        {historyExercise(workout.exercise_id)?.name ?? "Training"}
                      </span>
                      {workout.count}{" "}
                      {historyExercise(workout.exercise_id)?.unit === "seconds"
                        ? "Sekunden"
                        : historyExercise(workout.exercise_id)?.unit === "reps"
                          ? "Wiederholungen"
                          : ""}{" "}
                      · {new Date(workout.created_at).toLocaleDateString("de-DE")}
                      {profile && readWorkoutMetadata(localStorage, profile.id, workout.id)?.partial
                        ? " · Teiltraining"
                        : ""}
                    </span>
                    <button
                      type="button"
                      onClick={() => props.onDeleteWorkout(workout.id)}
                      disabled={props.deletingWorkout !== null || !profile}
                      className="min-h-11 shrink-0 px-2 text-xs font-semibold text-muted-foreground hover:text-destructive disabled:opacity-50"
                      aria-label={`Training vom ${new Date(workout.created_at).toLocaleDateString("de-DE")} löschen`}
                    >
                      <Trash2 className="inline mr-1" size={15} aria-hidden="true" />
                      {props.deletingWorkout === workout.id ? "Löscht…" : "Löschen"}
                    </button>
                  </li>
                ))}
              </ul>
              {filtered.length > 8 && (
                <button
                  type="button"
                  aria-expanded={props.showAllWorkouts}
                  onClick={props.onShowAllWorkouts}
                  className="min-h-11 w-full rounded-full border border-border px-3 text-sm font-medium"
                >
                  {props.showAllWorkouts ? "Weniger anzeigen" : "Alle passenden Einheiten anzeigen"}
                </button>
              )}
            </>
          )}
          {props.workoutDeleteMessage && (
            <p role="status" className="text-sm text-muted-foreground">
              {props.workoutDeleteMessage}
            </p>
          )}
        </SettingsBlock>
      );
    }
    case "security":
      return <SecurityCenterPanel userId={profile?.id ?? null} />;
    case "alo-lokal":
      return <LocalDataPanel />;
    case "support":
      return (
        <SettingsFlow>
          <SettingsBlock title="Tutorials">
            <TutorialDirectory onStartTutorial={props.onStartTutorial} />
          </SettingsBlock>
          <SettingsBlock title="Kurzanleitung">
            <AloWebAppGuide />
          </SettingsBlock>
          <SettingsBlock title="Fehlerberichte">
            <ErrorReportsPanel />
          </SettingsBlock>
          <SettingsBlock title="Alo-Version">
            <p className="text-sm text-muted-foreground" data-alo-version-support="true">
              {formatAloVersionLabel()}
            </p>
            <p className="text-xs text-muted-foreground">
              Bitte gib diese Version an, wenn du einen Fehler meldest.
            </p>
          </SettingsBlock>
        </SettingsFlow>
      );
  }
}

function TutorialDirectory({ onStartTutorial }: { onStartTutorial: (id: string) => void }) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const matches = useMemo(() => searchTutorials(ALL_TUTORIALS, query), [query]);
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Wähle ein Thema. Du kannst jeden Schritt nachlesen oder die Tour jederzeit beenden.
      </p>
      <div className="flex min-h-11 items-center gap-2 rounded-full border border-border px-3 focus-within:ring-2 focus-within:ring-foreground/30">
        <Search className="shrink-0 text-muted-foreground" size={18} aria-hidden="true" />
        <input
          ref={inputRef}
          type="search"
          aria-label="Tutorials durchsuchen"
          placeholder="Thema oder Schritt suchen"
          value={query}
          maxLength={120}
          onChange={(event) => setQuery(event.target.value)}
          className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none"
        />
        {query && (
          <button
            type="button"
            aria-label="Tutorialsuche löschen"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            className="min-h-11 shrink-0 rounded-full px-2 text-xs font-medium text-muted-foreground"
          >
            Löschen
          </button>
        )}
      </div>
      {query.trim() && (
        <p role="status" className="text-xs text-muted-foreground">
          {matches.length} von {ALL_TUTORIALS.length} Tutorials
        </p>
      )}
      {!matches.length && (
        <p className="px-2 py-3 text-sm text-muted-foreground">
          Keine passende Tour. Probiere einen anderen Begriff.
        </p>
      )}
      <ul className="preferences-tours flex flex-col gap-2">
        {matches.map(({ tutorial, stepTitle }) => (
          <li key={tutorial.id}>
            <button
              type="button"
              onClick={() => onStartTutorial(tutorial.id)}
              className="min-h-11 w-full rounded-xl border border-border px-4 py-3 text-left hover:border-[var(--menu-accent)]"
            >
              <span className="flex flex-wrap items-baseline justify-between gap-x-2">
                <span className="text-sm font-semibold">{tutorial.title}</span>
                <span className="text-xs text-muted-foreground">
                  {tutorial.steps.length} Schritte →
                </span>
              </span>
              <span className="mt-1 block text-sm leading-5 text-muted-foreground">
                {tutorial.description}
              </span>
              {stepTitle && (
                <span className="mt-1 block text-xs text-muted-foreground">
                  Passender Schritt: {stepTitle}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  maxLength,
  autoComplete,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
  autoComplete?: string;
  disabled?: boolean;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-muted-foreground">{label}</span>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        autoComplete={autoComplete}
        disabled={disabled}
        className="w-full rounded-xl border border-border bg-background/60 px-3 py-2.5 text-base outline-none focus:border-primary"
      />
    </label>
  );
}

function FeedbackPreview({ enabled }: { enabled: boolean }) {
  const [requested, setRequested] = useState(false);
  return (
    <div className="space-y-2 px-3 pt-1">
      <button
        type="button"
        disabled={!enabled}
        onClick={() => {
          if (!enabled) return;
          feedbackSuccess();
          setRequested(true);
        }}
        className="min-h-11 rounded-full bg-foreground px-4 text-sm font-semibold text-background disabled:opacity-40"
      >
        Feedback testen
      </button>
      <p role="status" className="text-xs leading-relaxed text-muted-foreground">
        {!enabled
          ? "Aktiviere Sound oder Vibration, um das Feedback zu testen."
          : requested
            ? "Test angefordert. Ob du etwas hörst oder spürst, hängt von deinem Gerät ab."
            : "Probiere die aktivierten Rückmeldungen aus, ohne Einstellungen zu ändern."}
      </p>
    </div>
  );
}

function ToggleRow({
  label,
  description,
  on,
  onToggle,
}: {
  label: string;
  description?: string;
  on: boolean;
  onToggle: () => void;
}) {
  const switchId = useId();
  const descriptionId = useId();
  return (
    <label
      htmlFor={switchId}
      data-feedback-switch=""
      className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-1 text-left text-sm"
    >
      <span className="flex min-w-0 flex-1 items-center gap-3 font-semibold">
        {label === "Sound" ? (
          <Volume2 aria-hidden="true" size={20} />
        ) : label === "Vibration" ? (
          <Vibrate aria-hidden="true" size={20} />
        ) : (
          <Users aria-hidden="true" size={20} />
        )}
        <span className="min-w-0 space-y-0.5 break-words">
          <span className="block">{label}</span>
          {description && (
            <span id={descriptionId} className="block text-xs font-normal text-muted-foreground">
              {description}
            </span>
          )}
        </span>
      </span>
      <span aria-hidden="true" className="shrink-0 text-xs text-muted-foreground">
        {on ? "Ein" : "Aus"}
      </span>
      <Switch
        id={switchId}
        aria-label={label}
        checked={on}
        aria-describedby={description ? descriptionId : undefined}
        onCheckedChange={onToggle}
      />
    </label>
  );
}
