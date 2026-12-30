import { Standings } from "@/components/compete/Standings";
import { ClubFeed, type ClubPost } from "@/components/clubs/ClubFeed";
import { LineField } from "@/components/alo/AloLineField";
import { LoadPlace } from "@/components/alo/LoadProblem";
import { useSavedText } from "@/hooks/useSavedText";
import { parseClubPlan } from "@/lib/club-planning";
import { ClubPlanningPanel } from "@/components/alo/ClubPlanningPanel";
import "@/alo-clubs-compact.css";
import { describeFailure } from "@/lib/failure-text";
import { scrollMotion } from "@/lib/alo-motion";
import { offerUndo } from "@/lib/undo";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { supabase } from "@/integrations/supabase/client";
import { recallPage, rememberPage } from "@/lib/page-memory";
import { createClub, joinClubByCode } from "@/lib/club.functions";
import { AppPageHeader } from "@/components/alo/AppPageHeader";
import { createClubAccountScope } from "@/lib/club-account-scope";
import {
  createClubPostPreview,
  matchesClubPostPreview,
  filterClubPosts,
  searchClubPosts,
  type ClubPostPreview,
} from "@/lib/club-feed-preview";
import {
  CalendarDays,
  ChevronDown,
  Copy,
  Flag,
  KeyRound,
  Mail,
  Trophy,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import { lazyPart } from "@/components/alo/lazy-part";
import { SocialArea } from "@/components/social/SocialArea";

export const Route = createFileRoute("/_authenticated/clubs")({
  head: () => ({
    meta: [
      { title: "Gemeinschaft — Alo" },
      {
        name: "description",
        content:
          "Gründe einen Club, erreicht gemeinsam das Wochenziel und klettert in der Club-Liga nach oben.",
      },
      { property: "og:title", content: "Gemeinschaft — Alo" },
      {
        property: "og:description",
        content: "Gemeinsames Wochenziel, Club-Feed und Liga-Rangliste.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ClubsPage,
});

type Club = {
  id: string;
  name: string;
  motto: string;
  color: string;
  code: string;
  owner_id: string;
  weekly_goal: number;
  /** Missing until the database knows private clubs. */
  is_private?: boolean;
};
type MemberStat = {
  user_id: string;
  display_name: string | null;
  avatar_url: string | null;
  reps: number;
  level: number | null;
};
type LeagueRow = {
  club_id: string;
  name: string;
  color: string;
  members: number;
  week_reps: number;
  weekly_goal: number;
};
type ClubView = {
  club: Club | null;
  members: MemberStat[];
  posts: ClubPost[];
  league: LeagueRow[];
};

const ClubPrivacy = lazyPart(() =>
  import("@/components/social/ClubPrivacy").then((part) => part.ClubPrivacy),
);
const MyClubInvitations = lazyPart(() =>
  import("@/components/social/SocialPrivacy").then((part) => part.MyClubInvitations),
);

const TIERS = [
  { min: 5000, label: "Elite", icon: "💎" },
  { min: 2500, label: "Gold", icon: "🥇" },
  { min: 1000, label: "Silber", icon: "🥈" },
  { min: 0, label: "Bronze", icon: "🥉" },
];

function tierFor(reps: number) {
  return TIERS.find((t) => reps >= t.min) ?? TIERS[TIERS.length - 1];
}

function ClubFold({
  title,
  summary,
  children,
  defer = false,
  open = false,
  id,
  icon: Icon,
  hue = 250,
}: {
  title: string;
  /** Makes it a coloured tile that opens across the whole width. */
  icon?: LucideIcon;
  hue?: number;
  summary?: string;
  children: ReactNode;
  defer?: boolean;
  open?: boolean;
  id?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <details
      id={id}
      className="alo-club-fold"
      style={Icon && ({ "--hue": hue } as CSSProperties)}
      open={open || undefined}
      onToggle={(event) => {
        if (defer) setExpanded(event.currentTarget.open);
      }}
    >
      <summary>
        {Icon && <Icon size={24} aria-hidden="true" />}
        <span>
          <strong>{title}</strong>
          {summary && <small>{summary}</small>}
        </span>
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      <div className="alo-club-fold-content">{(!defer || expanded) && children}</div>
    </details>
  );
}

function ClubsPage() {
  const create = useServerFn(createClub);
  const join = useServerFn(joinClubByCode);

  const [userId, setUserId] = useState<string | null>(null);
  const [club, setClub] = useState<Club | null>(null);
  const [members, setMembers] = useState<MemberStat[]>([]);
  const [posts, setPosts] = useState<ClubPost[]>([]);
  const [league, setLeague] = useState<LeagueRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [leagueError, setLeagueError] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [busy, setBusy] = useState<null | "create" | "join" | "post" | "remove" | "leave">(null);
  const [error, setError] = useState<string | null>(null);
  const [feedError, setFeedError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [motto, setMotto] = useState("");
  const [goal, setGoal] = useState(1000);
  const [code, setCode] = useState("");
  const [message, setMessage] = useSavedText("club-post", userId);
  const [copyNotice, setCopyNotice] = useState("");
  const [postPreview, setPostPreview] = useState<ClubPostPreview | null>(null);
  const [ownPostsOnly, setOwnPostsOnly] = useState(false);
  const [postSearch, setPostSearch] = useState("");
  const clubTarget = useRef<Club | null>(null);
  const confirmedClubTarget = useRef<string | null>(null);
  const postAttempt = useRef<symbol | null>(null);
  const clubGeneration = useRef(0);

  const accountScope = useRef(createClubAccountScope()).current;
  const clearPrivateState = useCallback(() => {
    clubGeneration.current++;
    clubTarget.current = null;
    confirmedClubTarget.current = null;
    postAttempt.current = null;
    setPostPreview(null);
    setOwnPostsOnly(false);
    setPostSearch("");
    setClub(null);
    setMembers([]);
    setPosts([]);
    setLeague([]);
    setConfirmLeave(false);
    setCopyNotice("");
    setMessage("");
    setName("");
    setMotto("");
    setCode("");
    setError(null);
    setFeedError(null);
    setBusy(null);
    setLeagueError(false);
    setLoadError(false);
  }, []);

  const load = useCallback(
    async (quiet = false) => {
      let request = accountScope.beginLoad();
      if (!quiet) {
        confirmedClubTarget.current = null;
        setLoading(true);
      }
      setLoadError(false);
      setLeagueError(false);
      try {
        const session = await supabase.auth.getSession();
        if (!accountScope.isLoadCurrent(request)) return;
        if (session.error) throw session.error;
        const uid = session.data.session?.user.id ?? null;
        if (accountScope.setIdentity(uid)) {
          clearPrivateState();
          request = accountScope.beginLoad();
        }
        const account = accountScope.snapshot();
        const current = () =>
          accountScope.isLoadCurrent(request) && accountScope.isCurrent(account);
        setUserId(uid);
        if (!uid) {
          clearPrivateState();
          return;
        }
        const slot = `clubs:${uid}`;
        const before = quiet ? null : recallPage<ClubView>(slot);
        if (before) {
          clubTarget.current = before.club;
          setClub(before.club);
          setMembers(before.members);
          setPosts(before.posts);
          setLeague(before.league);
          setLoading(false);
        }
        const [membership, leagueResult] = await Promise.all([
          supabase
            .from("club_members" as never)
            .select("club_id")
            .eq("user_id", uid)
            .limit(1),
          supabase.rpc("club_league" as never),
        ]);
        if (!current()) return;
        if (membership.error) throw membership.error;
        setLeagueError(Boolean(leagueResult.error));
        const league = (leagueResult.data ?? []) as unknown as LeagueRow[];
        setLeague(league);
        const clubId = ((membership.data ?? []) as unknown as { club_id: string }[])[0]?.club_id;
        if (clubTarget.current?.id !== clubId) {
          // A saved text comes back with the first club shown; it never moves on to another one.
          if (clubTarget.current) setMessage("");
          clubGeneration.current++;
          clubTarget.current = null;
          confirmedClubTarget.current = null;
          postAttempt.current = null;
          setPostPreview(null);
          setOwnPostsOnly(false);
          setPostSearch("");
          setFeedError(null);
          setClub(null);
          setMembers([]);
          setPosts([]);
          setBusy((current) => (current === "post" || current === "remove" ? null : current));
          setConfirmLeave(false);
        }
        if (!clubId) {
          confirmedClubTarget.current = null;
          setClub(null);
          setMembers([]);
          setPosts([]);
          rememberPage(slot, { club: null, members: [], posts: [], league } satisfies ClubView);
          return;
        }
        const [clubResult, stats, feed] = await Promise.all([
          supabase
            .from("clubs" as never)
            .select("*")
            .eq("id", clubId)
            .maybeSingle(),
          supabase.rpc("club_week_stats" as never, { _club_id: clubId } as never),
          supabase
            .from("club_posts" as never)
            .select("id, user_id, kind, body, created_at")
            .eq("club_id", clubId)
            .order("created_at", { ascending: false })
            .limit(25),
        ]);
        if (!current()) return;
        if (clubResult.error || !clubResult.data || stats.error || feed.error)
          throw new Error("Club unavailable");
        const nextClub = clubResult.data as unknown as Club;
        if (clubTarget.current?.name !== nextClub.name) setPostPreview(null);
        clubTarget.current = nextClub;
        confirmedClubTarget.current = nextClub.id;
        setClub(nextClub);
        const members = (stats.data ?? []) as unknown as MemberStat[];
        const posts = (feed.data ?? []) as unknown as ClubPost[];
        setMembers(members);
        setPosts(posts);
        rememberPage(slot, { club: nextClub, members, posts, league } satisfies ClubView);
      } catch {
        if (accountScope.isLoadCurrent(request)) {
          confirmedClubTarget.current = null;
          setLoadError(true);
        }
      } finally {
        if (accountScope.isLoadCurrent(request)) setLoading(false);
      }
    },
    [accountScope, clearPrivateState],
  );

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const uid = session?.user?.id ?? null;
      if (!accountScope.setIdentity(uid)) return;
      clearPrivateState();
      setUserId(uid);
      setLoading(Boolean(uid));
      if (timer !== null) clearTimeout(timer);
      // Do not call another Supabase auth operation inside its callback.
      if (uid) timer = setTimeout(() => void load(), 0);
    });
    void load();
    return () => {
      if (timer !== null) clearTimeout(timer);
      subscription.unsubscribe();
      accountScope.invalidate();
    };
  }, [accountScope, clearPrivateState, load]);

  const handleCreate = async () => {
    const account = accountScope.snapshot();
    if (!account.userId || account.userId !== userId) return;
    setBusy("create");
    setError(null);
    try {
      await create({ data: { name, motto, weekly_goal: goal } });
      if (!accountScope.isCurrent(account)) return;
      setName("");
      setMotto("");
      await load();
    } catch (e) {
      if (accountScope.isCurrent(account))
        setError(describeFailure(e, "Das hat nicht geklappt. Bitte versuche es noch einmal."));
    } finally {
      if (accountScope.isCurrent(account)) setBusy(null);
    }
  };

  const handleJoin = async () => {
    const account = accountScope.snapshot();
    if (!account.userId || account.userId !== userId) return;
    setBusy("join");
    setError(null);
    try {
      await join({ data: { code } });
      if (!accountScope.isCurrent(account)) return;
      setCode("");
      await load();
    } catch (e) {
      if (accountScope.isCurrent(account))
        setError(describeFailure(e, "Der Club konnte nicht gesucht werden."));
    } finally {
      if (accountScope.isCurrent(account)) setBusy(null);
    }
  };

  const preparePost = () => {
    if (busy || postAttempt.current || !club || clubTarget.current?.id !== club.id) return;
    setFeedError(null);
    setPostPreview(createClubPostPreview(accountScope.snapshot(), club, message));
  };

  const handlePost = async () => {
    if (!postPreview || !club || !userId || busy || postAttempt.current) return;
    const account = accountScope.snapshot();
    if (
      account.userId !== userId ||
      !matchesClubPostPreview(postPreview, account, clubTarget.current, message)
    )
      return;
    const attempt = Symbol();
    postAttempt.current = attempt;
    const current = () =>
      accountScope.isCurrent(account) &&
      clubTarget.current?.id === postPreview.clubId &&
      postAttempt.current === attempt;
    setBusy("post");
    setFeedError(null);
    try {
      const { error: postError } = await supabase.from("club_posts" as never).insert({
        club_id: postPreview.clubId,
        user_id: postPreview.userId,
        kind: "text",
        body: postPreview.body,
      } as never);
      if (postError) throw postError;
      if (!current()) return;
      setMessage("");
      setPostPreview(null);
      await load(true);
    } catch {
      if (current())
        setFeedError("Der Beitrag konnte nicht gesendet werden. Dein Text ist noch da.");
    } finally {
      if (current()) {
        postAttempt.current = null;
        setBusy(null);
      }
    }
  };

  /** Remove one confirmed own text post; never roll back a stale feed snapshot. */
  const removePost = async (post: ClubPost) => {
    const account = accountScope.snapshot();
    const clubId = clubTarget.current?.id;
    const generation = clubGeneration.current;
    if (
      !clubId ||
      confirmedClubTarget.current !== clubId ||
      !userId ||
      account.userId !== userId ||
      post.user_id !== userId ||
      post.kind !== "text" ||
      parseClubPlan(post.body) ||
      !posts.some((entry) => entry.id === post.id && entry.user_id === userId) ||
      busy ||
      postAttempt.current
    )
      return;
    const current = () =>
      accountScope.isCurrent(account) &&
      clubGeneration.current === generation &&
      clubTarget.current?.id === clubId &&
      confirmedClubTarget.current === clubId;
    const attempt = Symbol();
    postAttempt.current = attempt;
    setBusy("remove");
    setFeedError(null);
    const exact = (data: unknown) =>
      Array.isArray(data) && data.length === 1 && data[0]?.id === post.id;
    try {
      const { data, error: removeError } = await supabase
        .from("club_posts" as never)
        .delete()
        .eq("club_id", clubId)
        .eq("user_id", userId)
        .eq("id", post.id)
        .select("id");
      if (removeError || !exact(data)) throw removeError ?? new Error();
      if (!current()) return;
      setPosts((all) => all.filter((entry) => entry.id !== post.id));
      await load(true);
      if (!current()) return;
      offerUndo("Beitrag gelöscht", () => {
        if (!current() || postAttempt.current)
          throw new Error("Der Club oder der Vorgang hat sich inzwischen geändert.");
        const restore = Symbol();
        postAttempt.current = restore;
        setBusy("remove");
        void (async () => {
          try {
            const { data: restored, error: undoError } = await supabase
              .from("club_posts" as never)
              .insert({ ...post, club_id: clubId } as never)
              .select("id");
            if (undoError || !exact(restored)) throw undoError ?? new Error();
            if (current()) await load(true);
          } catch {
            if (current()) setFeedError("Der Beitrag konnte nicht zurückgeholt werden.");
          } finally {
            if (postAttempt.current === restore) {
              postAttempt.current = null;
              if (accountScope.isCurrent(account)) setBusy(null);
            }
          }
        })();
      });
    } catch {
      if (current()) setFeedError("Der Beitrag konnte nicht gelöscht werden.");
    } finally {
      if (postAttempt.current === attempt) {
        postAttempt.current = null;
        if (accountScope.isCurrent(account)) setBusy(null);
      }
    }
  };

  const openPlanning = () => {
    const fold = document.getElementById("club-planning") as HTMLDetailsElement | null;
    if (!fold) return;
    fold.open = true;
    fold.scrollIntoView({ block: "start", behavior: scrollMotion() });
    fold.querySelector("summary")?.focus({ preventScroll: true });
  };

  const handleLeave = async () => {
    if (!club || !userId || !confirmLeave || busy || postAttempt.current) return;
    const account = accountScope.snapshot();
    if (account.userId !== userId) return;
    setBusy("leave");
    setError(null);
    try {
      const { error: leaveError } = await supabase
        .from("club_members" as never)
        .delete()
        .eq("club_id", club.id)
        .eq("user_id", userId);
      if (leaveError) throw leaveError;
      if (!accountScope.isCurrent(account)) return;
      setConfirmLeave(false);
      setCopyNotice("");
      await load();
    } catch {
      if (accountScope.isCurrent(account)) setError("Der Club konnte nicht verlassen werden.");
    } finally {
      if (accountScope.isCurrent(account)) setBusy(null);
    }
  };

  const planningAccount = accountScope.snapshot();
  const totalReps = members.reduce((sum, m) => sum + (m.reps ?? 0), 0);
  const goalPct = club
    ? Math.min(100, Math.round((totalReps / Math.max(1, club.weekly_goal)) * 100))
    : 0;
  const tier = tierFor(totalReps);
  const visiblePosts = searchClubPosts(filterClubPosts(posts, userId, ownPostsOnly), postSearch);
  const ownPostCount = filterClubPosts(posts, userId, true).length;
  const visiblePreview =
    postPreview && matchesClubPostPreview(postPreview, accountScope.snapshot(), club, message)
      ? postPreview
      : null;

  const clubLeague = (
    <ClubFold title="Club-Liga" summary="Platzierungen dieser Woche" icon={Trophy} hue={80}>
      {leagueError ? (
        <div className="alo-club-alert">
          <p role="alert">Club-Liga gerade nicht erreichbar.</p>
          <button type="button" onClick={() => void load()}>
            Erneut versuchen
          </button>
        </div>
      ) : league.length ? (
        <Standings
          people={league.map((row) => ({
            id: row.club_id,
            name: row.name,
            detail: `${row.members} ${row.members === 1 ? "Mitglied" : "Mitglieder"} · ${tierFor(row.week_reps).label}`,
            value: row.week_reps,
          }))}
          me={club?.id}
          own="Dein Club"
          unit={["Wiederholung", "Wdh."]}
        />
      ) : (
        <p>Für diese Woche sind keine Clubs gelistet.</p>
      )}
    </ClubFold>
  );

  return (
    <main
      className="alo-clubs-page alo-clubs-compact"
      data-alo-menu-surface="true"
      aria-labelledby="clubs-title"
    >
      <AppPageHeader
        titleId="clubs-title"
        title={!loading && !loadError && club ? club.name : "Clubs"}
        subtitle={!loading && !loadError ? club?.motto : undefined}
      />

      {loading ? (
        <LoadPlace shape="cards">Clubs werden geladen …</LoadPlace>
      ) : loadError ? (
        <div className="alo-club-alert">
          <p role="alert">Club-Daten konnten nicht geladen werden.</p>
          <button type="button" onClick={() => void load()}>
            Erneut versuchen
          </button>
        </div>
      ) : !userId ? (
        <p>Melde dich an, um auf Clubs und die Club-Liga zuzugreifen.</p>
      ) : club ? (
        <>
          <section className="alo-club-goal" aria-labelledby="club-goal-title">
            <div>
              <h2 id="club-goal-title">Wochenziel</h2>
              <p>
                {members.length} Mitglieder · {tier.label}
              </p>
            </div>
            <strong>
              {totalReps.toLocaleString("de-DE")}{" "}
              <span>/ {club.weekly_goal.toLocaleString("de-DE")}</span>
            </strong>
            <progress aria-label="Anteil am Wochenziel" value={goalPct} max={100} />
            <p>
              {goalPct === 100
                ? "Wochenziel erreicht!"
                : `Noch ${Math.max(0, club.weekly_goal - totalReps).toLocaleString("de-DE")} Wiederholungen bis zum Ziel`}
            </p>
          </section>

          <ClubFold title="Mitglieder diese Woche" open>
            {members.length ? (
              <Standings
                people={members.map((member) => ({
                  id: member.user_id,
                  name: member.display_name ?? "Athlet",
                  detail: member.level === null ? undefined : `Level ${member.level}`,
                  value: member.reps,
                }))}
                me={userId}
                unit={["Wiederholung", "Wdh."]}
              />
            ) : (
              <p>Noch keine Wochenwerte gemeldet.</p>
            )}
          </ClubFold>

          <ClubFold title="Beiträge" open>
            <ClubFeed
              clubName={club.name}
              userId={userId}
              members={members}
              posts={visiblePosts}
              total={posts.length}
              own={ownPostCount}
              message={message}
              preview={visiblePreview}
              search={postSearch}
              ownOnly={ownPostsOnly}
              busy={busy !== null}
              sending={busy === "post"}
              error={feedError}
              onMessage={(text) => {
                setMessage(text);
                setPostPreview(null);
              }}
              onPrepare={preparePost}
              onEdit={() => setPostPreview(null)}
              onPublish={() => void handlePost()}
              onSearch={setPostSearch}
              onOwnOnly={setOwnPostsOnly}
              onPlan={openPlanning}
              onRemove={(post) => void removePost(post)}
            />
          </ClubFold>

          <div className="alo-club-tiles">
            {confirmedClubTarget.current === club.id && (
              <ClubFold
                id="club-planning"
                title="Gemeinsame Planung"
                summary="Kalender, Challenges und Sammlung"
                icon={CalendarDays}
                defer
              >
                <ClubPlanningPanel
                  key={`${userId}:${planningAccount.generation}:${club.id}`}
                  clubId={club.id}
                  clubName={club.name}
                  userId={userId}
                  current={() =>
                    planningAccount.userId === userId &&
                    accountScope.isCurrent(planningAccount) &&
                    confirmedClubTarget.current === club.id &&
                    clubTarget.current?.id === club.id
                  }
                />
              </ClubFold>
            )}

            {club.is_private && club.owner_id !== userId ? null : (
              <ClubFold
                title="Einladung"
                icon={UserPlus}
                hue={155}
                summary={
                  club.is_private ? "Freunde persönlich einladen" : "Code ansehen und kopieren"
                }
              >
                {!club.is_private && (
                  <>
                    <p>
                      Einladungscode: <strong className="alo-club-code">{club.code}</strong>
                    </p>
                    <button
                      type="button"
                      onClick={async () => {
                        const account = accountScope.snapshot();
                        if (account.userId !== userId) return;
                        try {
                          await navigator.clipboard.writeText(club.code);
                          if (accountScope.isCurrent(account)) setCopyNotice("Code kopiert.");
                        } catch {
                          if (accountScope.isCurrent(account))
                            setCopyNotice("Bitte markiere und kopiere den Code manuell.");
                        }
                      }}
                    >
                      <Copy size={16} aria-hidden="true" /> Code kopieren
                    </button>
                    <p role="status">{copyNotice}</p>
                  </>
                )}
                {club.owner_id === userId && (
                  <SocialArea>
                    <ClubPrivacy
                      key={club.id}
                      userId={userId}
                      clubId={club.id}
                      isPrivate={!!club.is_private}
                      members={members.map((member) => member.user_id)}
                      onChanged={() => void load(true)}
                    />
                  </SocialArea>
                )}
              </ClubFold>
            )}
            {clubLeague}
          </div>
        </>
      ) : (
        <>
          <p>Trainiere mit anderen auf ein gemeinsames Wochenziel.</p>
          <div className="alo-club-tiles">
            <ClubFold
              title="Club beitreten"
              summary="Ich habe einen Einladungscode"
              icon={KeyRound}
              hue={155}
            >
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleJoin();
                }}
                className="alo-club-inline"
              >
                <label>
                  Einladungscode
                  <input
                    value={code}
                    onChange={(e) => setCode(e.target.value.trim().toUpperCase())}
                    placeholder="CODE"
                    autoCapitalize="characters"
                    maxLength={8}
                  />
                </label>
                <button type="submit" disabled={busy !== null || code.length < 4}>
                  {busy === "join" ? "Tritt bei …" : "Beitreten"}
                </button>
              </form>
            </ClubFold>
            <SocialArea>
              <ClubFold
                title="Einladungen an dich"
                summary="Von Freunden in private Clubs"
                icon={Mail}
                hue={310}
              >
                <MyClubInvitations key={userId} onJoined={() => void load(true)} />
              </ClubFold>
            </SocialArea>
            <ClubFold
              title="Club gründen"
              summary="Name, Motto und Wochenziel"
              icon={Flag}
              hue={25}
            >
              <form
                className="alo-club-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleCreate();
                }}
              >
                <label>
                  Clubname
                  <input
                    required
                    minLength={2}
                    maxLength={40}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
                <label>
                  Motto (optional)
                  <LineField
                    maxLength={120}
                    value={motto}
                    onChange={(e) => setMotto(e.target.value)}
                  />
                </label>
                <label>
                  Wiederholungen pro Woche
                  <select value={goal} onChange={(e) => setGoal(Number(e.target.value))}>
                    {[500, 1000, 2500, 5000].map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="submit" disabled={busy !== null || name.trim().length < 2}>
                  {busy === "create" ? "Erstelle …" : "Club gründen"}
                </button>
              </form>
            </ClubFold>
            {clubLeague}
          </div>
        </>
      )}

      {club && !loading && !loadError && (
        <ClubFold title="Mitgliedschaft" summary="Club verlassen">
          {!confirmLeave ? (
            <button type="button" disabled={busy !== null} onClick={() => setConfirmLeave(true)}>
              Club verlassen
            </button>
          ) : (
            <>
              <p>Möchtest du diesen Club verlassen?</p>
              <div className="alo-club-actions">
                <button
                  type="button"
                  onClick={() => setConfirmLeave(false)}
                  disabled={busy !== null}
                >
                  Abbrechen
                </button>
                <button type="button" onClick={() => void handleLeave()} disabled={busy !== null}>
                  Ja, Club verlassen
                </button>
              </div>
            </>
          )}
        </ClubFold>
      )}
      {error && (
        <p className="alo-club-alert" role="alert">
          {error}
        </p>
      )}
    </main>
  );
}
