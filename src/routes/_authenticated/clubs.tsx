import { Standings } from "@/components/compete/Standings";
import { FieldLeft, LineField } from "@/components/alo/AloLineField";
import { LoadPlace } from "@/components/alo/LoadProblem";
import { useSavedText } from "@/hooks/useSavedText";
import { parseClubPlan } from "@/lib/club-planning";
import { ClubPlanningPanel } from "@/components/alo/ClubPlanningPanel";
import "@/alo-clubs-compact.css";
import { describeFailure } from "@/lib/failure-text";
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
import { PersonAvatar } from "@/components/compete/PersonAvatar";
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
type Post = {
  id: string;
  user_id: string;
  kind: string;
  body: string;
  created_at: string;
};
type ClubView = { club: Club | null; members: MemberStat[]; posts: Post[]; league: LeagueRow[] };

const ClubPrivacy = lazyPart(() =>
  import("@/components/social/ClubPrivacy").then((part) => part.ClubPrivacy),
);
const MyClubInvitations = lazyPart(() =>
  import("@/components/social/SocialPrivacy").then((part) => part.MyClubInvitations),
);
const ReportContent = lazyPart(() =>
  import("@/components/social/ReportContent").then((part) => part.ReportContent),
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
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <details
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
  const [posts, setPosts] = useState<Post[]>([]);
  const [league, setLeague] = useState<LeagueRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [leagueError, setLeagueError] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [busy, setBusy] = useState<null | "create" | "join" | "post" | "leave">(null);
  const [error, setError] = useState<string | null>(null);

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

  const accountScope = useRef(createClubAccountScope()).current;
  const clearPrivateState = useCallback(() => {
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
          clubTarget.current = null;
          confirmedClubTarget.current = null;
          postAttempt.current = null;
          setPostPreview(null);
          setOwnPostsOnly(false);
          setPostSearch("");
          setClub(null);
          setMembers([]);
          setPosts([]);
          setBusy((current) => (current === "post" ? null : current));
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
        const posts = (feed.data ?? []) as unknown as Post[];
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
    if (busy || !club || clubTarget.current?.id !== club.id) return;
    setError(null);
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
    setError(null);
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
      if (current()) setError("Der Beitrag konnte nicht gesendet werden. Dein Text ist noch da.");
    } finally {
      if (current()) {
        postAttempt.current = null;
        setBusy(null);
      }
    }
  };

  const handleLeave = async () => {
    if (!club || !userId || !confirmLeave || busy) return;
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

          <ClubFold title="Club-Feed" open>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                preparePost();
              }}
              className="alo-club-inline"
            >
              <label>
                Nachricht
                <LineField
                  value={message}
                  onChange={(e) => {
                    setMessage(e.target.value);
                    setPostPreview(null);
                  }}
                  disabled={busy !== null}
                  maxLength={280}
                  placeholder="Kurzer Post an den Club …"
                />
              </label>
              <button type="submit" disabled={busy !== null || !message.trim()}>
                Vorschau
              </button>
              <FieldLeft value={message} max={280} />
            </form>
            {visiblePreview && (
              <section className="alo-club-post-preview" aria-label="Beitragsvorschau">
                <strong>Vorschau · {visiblePreview.clubName}</strong>
                <p>{visiblePreview.body}</p>
                <small>Erst nach „Veröffentlichen“ für den Club sichtbar.</small>
                <div className="alo-club-actions">
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => setPostPreview(null)}
                  >
                    Weiter bearbeiten
                  </button>
                  <button type="button" disabled={busy !== null} onClick={() => void handlePost()}>
                    {busy === "post" ? "Sendet …" : "Veröffentlichen"}
                  </button>
                </div>
              </section>
            )}
            {posts.length > 0 && (
              <>
                <div
                  className="alo-club-actions"
                  role="group"
                  aria-label="Geladene Beiträge filtern"
                >
                  <button
                    type="button"
                    aria-pressed={!ownPostsOnly}
                    onClick={() => setOwnPostsOnly(false)}
                  >
                    Alle ({posts.length})
                  </button>
                  <button
                    type="button"
                    aria-pressed={ownPostsOnly}
                    onClick={() => setOwnPostsOnly(true)}
                  >
                    Meine ({ownPostCount})
                  </button>
                </div>
                <label>
                  Geladene Beiträge durchsuchen
                  <input
                    type="search"
                    value={postSearch}
                    onChange={(e) => setPostSearch(e.target.value)}
                    maxLength={100}
                    placeholder="Suchbegriff …"
                  />
                </label>
              </>
            )}
            {postSearch.trim() && (
              <small role="status">{visiblePosts.length} Treffer in den geladenen Beiträgen</small>
            )}
            {visiblePosts.length ? (
              <ul data-rise className="alo-club-posts">
                {visiblePosts.map((p) => {
                  const author = members.find((member) => member.user_id === p.user_id);
                  const name = author?.display_name ?? "Athlet";
                  return (
                    <li key={p.id} data-own-row={p.user_id === userId || undefined}>
                      <PersonAvatar id={p.user_id} name={name} picture={author?.avatar_url} />
                      <strong>{p.user_id === userId ? "Dein Beitrag" : name}</strong>
                      <p>
                        {(() => {
                          const plan = p.kind === "text" ? parseClubPlan(p.body) : null;
                          if (!plan) return p.body;
                          if (plan.type === "participation")
                            return "Challenge-Teilnahme aktualisiert";
                          return `${plan.type === "calendar" ? "Club-Termin" : plan.type === "challenge" ? "Club-Challenge" : "Club-Sammlung"}: ${plan.title}`;
                        })()}
                      </p>
                      <time dateTime={p.created_at}>
                        {new Date(p.created_at).toLocaleString("de-DE", {
                          dateStyle: "short",
                          timeStyle: "short",
                        })}
                      </time>
                      {p.user_id !== userId && (
                        <SocialArea>
                          <ReportContent kind="club_post" target={p.id} />
                        </SocialArea>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p>
                {postSearch.trim()
                  ? "Keine passenden Beiträge in der geladenen Liste."
                  : ownPostsOnly
                    ? "Keine eigenen Beiträge in der geladenen Liste."
                    : "Noch keine Beiträge."}
              </p>
            )}
          </ClubFold>

          <div className="alo-club-tiles">
            {confirmedClubTarget.current === club.id && (
              <ClubFold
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
