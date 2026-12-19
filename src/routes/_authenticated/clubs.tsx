import "@/alo-clubs-compact.css";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { createClub, joinClubByCode } from "@/lib/club.functions";
import { AloHomeLink } from "@/components/AloHomeLink";
import { ChevronDown, Copy } from "lucide-react";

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
}: {
  title: string;
  summary?: string;
  children: ReactNode;
}) {
  return (
    <details className="alo-club-fold">
      <summary>
        <span>
          <strong>{title}</strong>
          {summary && <small>{summary}</small>}
        </span>
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      <div className="alo-club-fold-content">{children}</div>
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
  const [message, setMessage] = useState("");
  const [copyNotice, setCopyNotice] = useState("");

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setLoadError(false);
    setLeagueError(false);
    try {
      const session = await supabase.auth.getUser();
      if (session.error) throw session.error;
      const uid = session.data.user?.id ?? null;
      setUserId(uid);
      if (!uid) {
        setClub(null);
        setMembers([]);
        setPosts([]);
        setLeague([]);
        return;
      }

      const [membership, leagueResult] = await Promise.all([
        supabase
          .from("club_members" as never)
          .select("club_id")
          .eq("user_id", uid)
          .limit(1),
        supabase.rpc("club_league" as never),
      ]);
      if (membership.error) throw membership.error;
      setLeagueError(Boolean(leagueResult.error));
      setLeague((leagueResult.data ?? []) as unknown as LeagueRow[]);
      const clubId = ((membership.data ?? []) as unknown as { club_id: string }[])[0]?.club_id;
      if (!clubId) {
        setClub(null);
        setMembers([]);
        setPosts([]);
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
      if (clubResult.error || !clubResult.data || stats.error || feed.error)
        throw new Error("Club unavailable");
      setClub(clubResult.data as unknown as Club);
      setMembers((stats.data ?? []) as unknown as MemberStat[]);
      setPosts((feed.data ?? []) as unknown as Post[]);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async () => {
    setBusy("create");
    setError(null);
    try {
      await create({ data: { name, motto, weekly_goal: goal } });
      setName("");
      setMotto("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Fehler");
    } finally {
      setBusy(null);
    }
  };

  const handleJoin = async () => {
    setBusy("join");
    setError(null);
    try {
      await join({ data: { code } });
      setCode("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Club nicht gefunden");
    } finally {
      setBusy(null);
    }
  };

  const handlePost = async () => {
    if (!club || !userId || !message.trim()) return;
    setBusy("post");
    setError(null);
    const body = message.trim().slice(0, 280);
    try {
      const { error: postError } = await supabase
        .from("club_posts" as never)
        .insert({ club_id: club.id, user_id: userId, kind: "text", body } as never);
      if (postError) throw postError;
      setMessage("");
      await load(true);
    } catch {
      setError("Der Beitrag konnte nicht gesendet werden. Dein Text ist noch da.");
    } finally {
      setBusy(null);
    }
  };

  const handleLeave = async () => {
    if (!club || !userId || !confirmLeave || busy) return;
    setBusy("leave");
    setError(null);
    try {
      const { error: leaveError } = await supabase
        .from("club_members" as never)
        .delete()
        .eq("club_id", club.id)
        .eq("user_id", userId);
      if (leaveError) throw leaveError;
      setConfirmLeave(false);
      setCopyNotice("");
      await load();
    } catch {
      setError("Der Club konnte nicht verlassen werden.");
    } finally {
      setBusy(null);
    }
  };

  const totalReps = members.reduce((sum, m) => sum + (m.reps ?? 0), 0);
  const goalPct = club
    ? Math.min(100, Math.round((totalReps / Math.max(1, club.weekly_goal)) * 100))
    : 0;
  const tier = tierFor(totalReps);

  return (
    <main
      className="alo-clubs-page alo-clubs-compact"
      data-alo-menu-surface="true"
      aria-labelledby="clubs-title"
    >
      <header className="alo-clubs-header">
        <div>
          {club && !loading && !loadError && <p>Clubs</p>}
          <h1 id="clubs-title">{!loading && !loadError && club ? club.name : "Clubs"}</h1>
          {club?.motto && !loading && !loadError && <p>{club.motto}</p>}
        </div>
        <AloHomeLink />
      </header>

      {loading ? (
        <p role="status">Clubs werden geladen …</p>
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
              {totalReps} <span>/ {club.weekly_goal}</span>
            </strong>
            <progress aria-label="Anteil am Wochenziel" value={goalPct} max={100} />
            {goalPct === 100 && <p>Wochenziel erreicht!</p>}
          </section>

          <ClubFold title="Einladung" summary="Code ansehen und kopieren">
            <p>
              Einladungscode: <strong className="alo-club-code">{club.code}</strong>
            </p>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(club.code);
                  setCopyNotice("Code kopiert.");
                } catch {
                  setCopyNotice("Bitte markiere und kopiere den Code manuell.");
                }
              }}
            >
              <Copy size={16} aria-hidden="true" /> Code kopieren
            </button>
            <p role="status">{copyNotice}</p>
          </ClubFold>

          <ClubFold title="Mitglieder diese Woche" summary={`${members.length} Mitglieder`}>
            {members.length ? (
              <ol className="alo-club-list">
                {members.map((m, i) => (
                  <li key={m.user_id}>
                    <span>{i + 1}</span>
                    <div>
                      <strong title={m.display_name ?? "Athlet"}>
                        {m.display_name ?? "Athlet"}
                      </strong>
                      {m.level !== null && <p>Level {m.level}</p>}
                    </div>
                    <strong>{m.reps}</strong>
                  </li>
                ))}
              </ol>
            ) : (
              <p>Noch keine Wochenwerte gemeldet.</p>
            )}
          </ClubFold>

          <ClubFold title="Club-Feed" summary={`${posts.length} Beiträge geladen`}>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handlePost();
              }}
              className="alo-club-inline"
            >
              <label>
                Nachricht
                <input
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  maxLength={280}
                  placeholder="Kurzer Post an den Club …"
                />
              </label>
              <button type="submit" disabled={busy !== null || !message.trim()}>
                {busy === "post" ? "Sendet …" : "Senden"}
              </button>
            </form>
            {posts.length ? (
              <ul className="alo-club-posts">
                {posts.map((p) => (
                  <li key={p.id}>
                    <p>{p.body}</p>
                    <time dateTime={p.created_at}>
                      {new Date(p.created_at).toLocaleString("de-DE", {
                        dateStyle: "short",
                        timeStyle: "short",
                      })}
                    </time>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Noch keine Beiträge.</p>
            )}
          </ClubFold>
        </>
      ) : (
        <>
          <p>Trainiere mit anderen auf ein gemeinsames Wochenziel.</p>
          <ClubFold title="Club beitreten" summary="Ich habe einen Einladungscode">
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
          <ClubFold title="Club gründen" summary="Name, Motto und Wochenziel">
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
                <input maxLength={120} value={motto} onChange={(e) => setMotto(e.target.value)} />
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
        </>
      )}

      {!!userId && !loading && !loadError && (
        <ClubFold title="Club-Liga" summary="Platzierungen dieser Woche">
          {leagueError ? (
            <div className="alo-club-alert">
              <p role="alert">Club-Liga gerade nicht erreichbar.</p>
              <button type="button" onClick={() => void load()}>
                Erneut versuchen
              </button>
            </div>
          ) : league.length ? (
            <ol className="alo-club-list">
              {league.map((row, i) => (
                <li key={row.club_id} data-self={club?.id === row.club_id}>
                  <span>{i + 1}</span>
                  <div>
                    <strong>
                      {row.name}
                      {club?.id === row.club_id ? " · Dein Club" : ""}
                    </strong>
                    <p>
                      {row.members} Mitglieder · {tierFor(row.week_reps).label}
                    </p>
                  </div>
                  <strong>{row.week_reps}</strong>
                </li>
              ))}
            </ol>
          ) : (
            <p>Für diese Woche sind keine Clubs gelistet.</p>
          )}
        </ClubFold>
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
