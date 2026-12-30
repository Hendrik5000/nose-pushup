import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { LineField } from "@/components/alo/AloLineField";
import { supabase } from "@/integrations/supabase/client";
import { ALO_GAMES } from "@/lib/games-catalog";
import {
  CLUB_PLAN_PREFIX,
  CLUB_PLAN_LOAD_LIMIT,
  clubPlanEntries,
  clubGame,
  clubApps,
  clubApp,
  clubChallengeRoster,
  encodeClubPlan,
  type ClubPlan,
  type ClubPlanRow,
} from "@/lib/club-planning";

type Props = { clubId: string; clubName: string; userId: string; current: () => boolean };
type Section = "calendar" | "challenge" | "collection";
const tabs: Record<Section, string> = {
  calendar: "Kalender",
  challenge: "Challenges",
  collection: "Sammlung",
};

export function ClubPlanningPanel({ clubId, clubName, userId, current }: Props) {
  const check = useRef(current);
  check.current = current;
  const mounted = useRef(false);
  const request = useRef(0);
  const busyRef = useRef(false);
  const retry = useRef<{ body: string; id: string } | null>(null);
  const [rows, setRows] = useState<ClubPlanRow[]>([]);
  const [ready, setReady] = useState(false);
  const [truncated, setTruncated] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [section, setSection] = useState<Section>("calendar");
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [category, setCategory] = useState<"meeting" | "training" | "game">("meeting");
  const [contentKind, setContentKind] = useState<"note" | "link" | "game" | "app">("note");
  const [value, setValue] = useState("");
  const [gameId, setGameId] = useState("");
  const [replaces, setReplaces] = useState<string>();
  const [showPast, setShowPast] = useState(false);
  const valid = () => mounted.current && check.current();
  const load = useCallback(async () => {
    const ticket = ++request.current;
    try {
      const { data, error } = await supabase
        .from("club_posts" as never)
        .select("id,user_id,kind,body,created_at")
        .eq("club_id", clubId)
        .eq("kind", "text")
        .like("body", CLUB_PLAN_PREFIX + "%")
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(CLUB_PLAN_LOAD_LIMIT + 1);
      if (!mounted.current || !check.current() || ticket !== request.current) return false;
      if (error) throw error;
      const loaded = (data ?? []) as unknown as ClubPlanRow[];
      setTruncated(loaded.length > CLUB_PLAN_LOAD_LIMIT);
      setRows(loaded.slice(0, CLUB_PLAN_LOAD_LIMIT));
      setReady(true);
      return loaded.length <= CLUB_PLAN_LOAD_LIMIT;
    } catch {
      if (mounted.current && check.current() && ticket === request.current) {
        setRows([]);
        setReady(false);
        setStatus("Club-Planung derzeit nicht verfügbar.");
      }
      return false;
    }
  }, [clubId]);
  useEffect(() => {
    mounted.current = true;
    void load();
    const timer = setInterval(() => {
      if (!busyRef.current && document.visibilityState === "visible") void load();
    }, 20000);
    return () => {
      mounted.current = false;
      request.current++;
      clearInterval(timer);
    };
  }, [load]);
  const entries = clubPlanEntries(rows);
  const save = async (plan: ClubPlan, confirm: string) => {
    if (!valid() || !ready || busyRef.current || truncated) return;
    const body = encodeClubPlan(plan);
    if (!body) {
      setStatus("Bitte Eingaben prüfen oder Text kürzen (maximal 280 Zeichen pro Beitrag).");
      return;
    }
    if (
      !window.confirm(
        `${confirm}\n\nNur Mitglieder von „${clubName}“ können den Beitrag im Club sehen. Keine XP oder automatische Buchung.`,
      )
    )
      return;
    if (!valid()) return;
    busyRef.current = true;
    setBusy(true);
    setStatus("");
    try {
      const id = retry.current?.body === body ? retry.current.id : crypto.randomUUID();
      retry.current = { body, id };
      const { error } = await supabase
        .from("club_posts" as never)
        .insert({ id, club_id: clubId, user_id: userId, kind: "text", body } as never);
      if (!valid()) return;
      if (error) {
        const { data, error: readError } = await supabase
          .from("club_posts" as never)
          .select("id,body")
          .eq("club_id", clubId)
          .eq("user_id", userId)
          .eq("id", id)
          .maybeSingle();
        if (!valid()) return;
        if (readError || (data as unknown as { body?: string } | null)?.body !== body) throw error;
      }
      retry.current = null;
      setCreating(false);
      setReplaces(undefined);
      setTitle("");
      setValue("");
      setDate("");
      setGameId("");
      const refreshed = await load();
      if (valid())
        setStatus(
          refreshed
            ? "Im Club gespeichert."
            : "Beitrag gespeichert; vollständige Aktualisierung noch offen.",
        );
    } catch {
      if (valid()) setStatus("Speicherung nicht bestätigt. Bitte erneut versuchen.");
    } finally {
      busyRef.current = false;
      if (valid()) setBusy(false);
    }
  };
  const submit = () => {
    if (section === "collection") {
      const plan: ClubPlan = {
        type: "collection",
        title: title.trim(),
        contentKind,
        value: contentKind === "game" ? gameId : value.trim(),
      };
      void save(
        plan,
        `Sammlungseintrag „${plan.title}“ teilen?\n${contentKind === "game" ? (clubGame(gameId)?.title ?? "") : plan.value}`,
      );
      return;
    }
    const millis = Date.parse(date);
    if (!date || !Number.isFinite(millis) || millis <= Date.now()) {
      setStatus("Wähle einen gültigen zukünftigen Zeitpunkt.");
      return;
    }
    const at = new Date(millis).toISOString();
    if (section === "calendar") {
      const plan: ClubPlan = {
        type: "calendar",
        ...(replaces ? { replaces } : {}),
        title: title.trim(),
        at,
        category,
        ...(category === "game" ? { gameId } : {}),
      };
      if (
        replaces &&
        !entries.some(
          (e) => e.row.id === replaces && e.row.user_id === userId && e.plan.type === "calendar",
        )
      ) {
        setStatus("Der Termin wurde zwischenzeitlich geändert. Bitte neu öffnen.");
        return;
      }
      void save(
        plan,
        `${replaces ? "Korrektur als neuen Clubbeitrag veröffentlichen? Die vorherige Fassung bleibt im Feed. " : ""}Termin „${plan.title}“ am ${new Date(millis).toLocaleString("de-DE")} teilen?${category === "game" ? `\n${clubGame(gameId)?.title ?? ""}` : ""}`,
      );
    } else {
      const plan: ClubPlan = { type: "challenge", title: title.trim(), until: at };
      void save(
        plan,
        `Freiwilliges Club-Ziel „${plan.title}“ bis ${new Date(millis).toLocaleString("de-DE")} erstellen?`,
      );
    }
  };
  const remove = async (row: ClubPlanRow) => {
    if (
      !valid() ||
      !ready ||
      busyRef.current ||
      row.user_id !== userId ||
      !rows.some((r) => r.id === row.id)
    )
      return;
    if (!window.confirm("Diesen eigenen Club-Eintrag für alle Club-Mitglieder entfernen?")) return;
    if (!valid()) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const { data, error } = await supabase
        .from("club_posts" as never)
        .delete()
        .eq("club_id", clubId)
        .eq("user_id", userId)
        .eq("id", row.id)
        .select("id");
      if (!valid()) return;
      if (error || !Array.isArray(data) || !data.length) throw Error();
      await load();
      if (valid()) setStatus("Club-Eintrag entfernt.");
    } catch {
      if (valid()) setStatus("Entfernen nicht bestätigt.");
    } finally {
      busyRef.current = false;
      if (valid()) setBusy(false);
    }
  };
  const now = Date.now();
  const shown = entries
    .filter((e) => e.plan.type === section)
    .filter((e) => e.plan.type !== "calendar" || showPast || Date.parse(e.plan.at) >= now)
    .sort((a, b) =>
      a.plan.type === "calendar" && b.plan.type === "calendar"
        ? Date.parse(a.plan.at) - Date.parse(b.plan.at)
        : Date.parse(b.row.created_at) - Date.parse(a.row.created_at),
    );
  const gameSelect = (
    <label>
      Spiel
      <select className="w-full" value={gameId} onChange={(e) => setGameId(e.target.value)}>
        <option value="">Spiel auswählen</option>
        {ALO_GAMES.map((g) => (
          <option key={g.game} value={g.game}>
            {g.title}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <section className="space-y-3">
      <div className="alo-club-actions" role="group" aria-label="Club-Planungsbereich">
        {(Object.keys(tabs) as Section[]).map((tab) => (
          <button
            type="button"
            key={tab}
            aria-pressed={section === tab}
            onClick={() => {
              setSection(tab);
              setCreating(false);
              setReplaces(undefined);
              setTitle("");
              setDate("");
              setValue("");
              setGameId("");
            }}
          >
            {tabs[tab]}
          </button>
        ))}
      </div>
      {!ready ? <p role="status">Club-Planung wird geladen oder ist nicht erreichbar.</p> : null}
      {truncated && (
        <p role="status">
          Nur die letzten {CLUB_PLAN_LOAD_LIMIT} Einträge sind geladen. Fortschritt ist
          unvollständig; neue Änderungen sind vorerst pausiert.
        </p>
      )}
      <div className="alo-club-actions">
        <button type="button" disabled={busy} onClick={() => void load()}>
          Aktualisieren
        </button>
        <button
          type="button"
          disabled={!ready || truncated || busy}
          onClick={() => {
            setReplaces(undefined);
            setCreating((v) => !v);
            setTitle("");
            setValue("");
            setDate("");
            setGameId("");
          }}
        >
          {creating ? "Schließen" : "Neu"}
        </button>
      </div>
      {creating && (
        <form
          className="alo-club-inline space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <label>
            Titel
            <LineField
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </label>
          {section === "calendar" && (
            <label>
              Art
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as typeof category)}
              >
                <option value="meeting">Termin</option>
                <option value="training">Training</option>
                <option value="game">Spieleabend</option>
              </select>
            </label>
          )}
          {section !== "collection" && (
            <label>
              {section === "challenge" ? "Ziel endet" : "Beginn"}
              <input
                type="datetime-local"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </label>
          )}
          {section === "collection" && (
            <label>
              Art
              <select
                value={contentKind}
                onChange={(e) => {
                  setValue("");
                  setContentKind(e.target.value as typeof contentKind);
                }}
              >
                <option value="note">Notiz</option>
                <option value="link">Link (HTTPS)</option>
                <option value="app">Alo-App</option>
                <option value="game">Alo-Spiel</option>
              </select>
            </label>
          )}
          {section === "collection" && contentKind === "app" && (
            <label>
              App ohne persönliche Inhalte
              <select
                required
                className="w-full"
                value={value}
                onChange={(e) => setValue(e.target.value)}
              >
                <option value="">App wählen</option>
                {clubApps.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          {section === "collection" && contentKind !== "game" && contentKind !== "app" && (
            <label>
              Inhalt
              <LineField
                value={value}
                onChange={(e) => setValue(e.target.value)}
                maxLength={180}
                required
              />
            </label>
          )}
          {((section === "calendar" && category === "game") ||
            (section === "collection" && contentKind === "game")) &&
            gameSelect}
          <button type="submit" disabled={busy || !ready || truncated}>
            Vorschau bestätigen & teilen
          </button>
        </form>
      )}
      {section === "calendar" && (
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={showPast}
            onChange={(e) => setShowPast(e.target.checked)}
          />{" "}
          Vergangene anzeigen
        </label>
      )}
      {ready &&
        (!shown.length ? (
          <p>Keine passenden Club-Einträge geladen.</p>
        ) : (
          shown.map(({ row, plan }) => {
            if (plan.type === "participation") return null;
            const app =
              plan.type === "collection" && plan.contentKind === "app" ? clubApp(plan.value) : null;
            const game =
              plan.type === "calendar"
                ? clubGame(plan.gameId)
                : plan.type === "collection" && plan.contentKind === "game"
                  ? clubGame(plan.value)
                  : null;
            const states = plan.type === "challenge" ? clubChallengeRoster(entries, row.id) : null;
            const own = states?.get(userId);
            const active = plan.type === "challenge" && Date.parse(plan.until) >= now;
            return (
              <article key={row.id} className="alo-club-post-preview space-y-2">
                <strong>{plan.title}</strong>
                {plan.type === "calendar" && (
                  <p>
                    {new Date(plan.at).toLocaleString("de-DE")} ·{" "}
                    {plan.category === "training"
                      ? "Training"
                      : plan.category === "game"
                        ? "Spieleabend"
                        : "Termin"}
                  </p>
                )}
                {app && (
                  <Link className="alo-btn inline-block" to={app.route}>
                    {app.title} öffnen
                  </Link>
                )}
                {plan.type === "calendar" && row.user_id === userId && !creating && (
                  <button
                    type="button"
                    disabled={busy || truncated}
                    onClick={() => {
                      const date = new Date(plan.at);
                      setDate(
                        new Date(date.getTime() - date.getTimezoneOffset() * 60000)
                          .toISOString()
                          .slice(0, 16),
                      );
                      setTitle(plan.title);
                      setCategory(plan.category);
                      setGameId(plan.gameId ?? "");
                      setReplaces(row.id);
                      setCreating(true);
                    }}
                  >
                    Termin korrigieren
                  </button>
                )}
                {plan.type === "calendar" && plan.replaces && (
                  <p className="text-xs">
                    Korrektur · Beim Entfernen erscheint ggf. die vorherige Fassung wieder.
                  </p>
                )}
                {game && (
                  <Link to="/games" search={{ game: game.game }} className="alo-btn inline-block">
                    {game.title} öffnen
                  </Link>
                )}
                {plan.type === "collection" && plan.contentKind === "note" && (
                  <p className="break-words">{plan.value}</p>
                )}
                {plan.type === "collection" && plan.contentKind === "link" && (
                  <a
                    href={plan.value}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="break-all"
                  >
                    {plan.value}
                  </a>
                )}
                {plan.type === "challenge" && states && (
                  <>
                    <p>Bis {new Date(plan.until).toLocaleString("de-DE")}</p>
                    <p>
                      {states.size} gemeldete Teilnahmen ·{" "}
                      {[...states.values()].filter((s) => s === "done").length} selbst bestätigt
                    </p>
                    <small>Freiwillig, keine verifizierten Trainingsdaten oder XP.</small>
                    {active && !truncated && (
                      <div className="alo-club-actions">
                        {!own && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void save(
                                { type: "participation", planId: row.id, state: "accepted" },
                                "Teilnahme bestätigen?",
                              )
                            }
                          >
                            Mitmachen
                          </button>
                        )}
                        {own === "accepted" && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void save(
                                { type: "participation", planId: row.id, state: "done" },
                                "Eigene Zielerreichung manuell bestätigen?",
                              )
                            }
                          >
                            Erledigt
                          </button>
                        )}
                        {own && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void save(
                                { type: "participation", planId: row.id, state: "withdrawn" },
                                "Eigene Teilnahme zurückziehen?",
                              )
                            }
                          >
                            Zurückziehen
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}
                {row.user_id === userId && (
                  <button type="button" disabled={busy} onClick={() => void remove(row)}>
                    Eigenen Eintrag entfernen
                  </button>
                )}
              </article>
            );
          })
        ))}
      {status && <p role="status">{status}</p>}
    </section>
  );
}
