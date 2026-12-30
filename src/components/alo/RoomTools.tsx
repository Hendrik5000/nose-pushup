import { FieldLeft, LineField } from "@/components/alo/AloLineField";
import { RecordingPlayback } from "./VoiceLevel";
import { ALO_GAMES } from "@/lib/games-catalog";
import { Link } from "@tanstack/react-router";
import {
  ROOM_PLAN_KINDS,
  roomPlanBody,
  readRoomPlan,
  roomPersonalTask,
  sortedRoomPlans,
  type RoomPlanKind,
} from "@/lib/nexus-room-planning";
import { RoomVoiceRecorder } from "@/components/alo/RoomVoiceRecorder";
import { roomPollResults, validRoomPollOptions } from "@/lib/nexus-room-poll";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import { Mic, FolderOpen } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { readAttachment } from "@/lib/alo-attachments";
import { useCallback, useEffect, useState, useRef, useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";
import { fileToData, putAlo, readRecords, type AloBody } from "@/lib/alo-store";
import type { ChatMode } from "@/lib/chat-backend";
type Tool = {
  id: string;
  room_id: string;
  user_id: string;
  kind: "info" | "file" | "poll" | "event";
  body: AloBody;
  created_at: string;
};
type Vote = { tool_id: string; user_id: string; choice: number };
type RoomToolsProps = { userId: string; roomId: string; roomName: string; mode: ChatMode };
export function RoomTools(props: RoomToolsProps) {
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  if (getAloOwner() !== props.userId) return null;
  return (
    <AccountRoomTools
      key={props.userId + ":" + epoch + ":" + props.roomId + ":" + props.mode}
      {...props}
      epoch={epoch}
    />
  );
}
function AccountRoomTools({
  userId,
  roomId,
  roomName,
  mode,
  epoch,
}: RoomToolsProps & { epoch: number }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const voiceTrigger = useRef<HTMLButtonElement>(null);
  const fromVoice = useRef(false);
  const [open, setOpen] = useState(false);
  const [section, setSection] = useState<"chat" | Tool["kind"]>("chat");
  const [creating, setCreating] = useState(false);
  const [items, setItems] = useState<Tool[]>([]);
  const [votes, setVotes] = useState<Vote[]>([]);
  const [votesReady, setVotesReady] = useState(false);
  const requestId = useRef(0);
  const busyRef = useRef(false);
  const currentOwner = () => getAloOwner() === userId && getAloOwnerEpoch() === epoch;
  const [kind, setKind] = useState<Tool["kind"]>("info");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [options, setOptions] = useState("");
  const [starts, setStarts] = useState("");
  const [planKind, setPlanKind] = useState<RoomPlanKind>("event");
  const [gameId, setGameId] = useState("");
  const [upcoming, setUpcoming] = useState(true);
  const [file, setFile] = useState<{ name: string; type: string; data: string } | null>(null);
  const [status, setStatus] = useState("");
  const [available, setAvailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const key = `alo-room-tools:${userId}:${roomId}`;
  const load = useCallback(async () => {
    const request = ++requestId.current;
    const valid = () =>
      request === requestId.current && getAloOwner() === userId && getAloOwnerEpoch() === epoch;
    if (!valid()) return;
    setVotesReady(false);
    if (mode === "local") {
      try {
        const saved = JSON.parse(window.localStorage.getItem(key) ?? '{"items":[],"votes":[]}');
        if (!Array.isArray(saved.items) || !Array.isArray(saved.votes))
          throw Error("Ungültige lokale Raumdaten.");
        setItems(saved.items);
        setVotes(saved.votes);
        setVotesReady(true);
        setAvailable(true);
      } catch {
        setAvailable(false);
        setStatus("Lokaler Raumspeicher nicht lesbar.");
      }
      return;
    }
    const { data, error } = await supabase
      .from("alo_room_tools" as never)
      .select("id,room_id,user_id,kind,body,created_at")
      .eq("room_id", roomId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (!valid()) return;
    if (error) {
      setAvailable(false);
      setStatus(
        "Raumfunktionen in der Cloud nicht eingerichtet oder nicht erreichbar. Alo-Datenbankmigration erforderlich. Es werden keine lokalen Ersatz-Cloudfunktionen vorgetäuscht.",
      );
      return;
    }
    const tools = (data ?? []) as unknown as Tool[];
    setItems(tools);
    setAvailable(true);
    if (tools.some((t) => t.kind === "poll")) {
      const { data: vs, error: voteError } = await supabase
        .from("alo_room_votes" as never)
        .select("tool_id,user_id,choice")
        .in(
          "tool_id",
          tools.filter((t) => t.kind === "poll").map((t) => t.id),
        );
      if (!valid()) return;
      if (voteError) {
        setVotes([]);
        setStatus("Umfragestimmen derzeit nicht abrufbar.");
        return;
      }
      setVotes((vs ?? []) as unknown as Vote[]);
      setVotesReady(true);
    } else {
      setVotes([]);
      setVotesReady(true);
    }
  }, [key, mode, roomId, userId, epoch]);
  useEffect(() => {
    void load().catch(() => {
      setAvailable(false);
      setStatus("Raumfunktionen nicht erreichbar.");
    });
    return () => {
      requestId.current++;
    };
  }, [load]);
  useEffect(() => {
    if (
      !open ||
      (section !== "poll" && section !== "event" && section !== "info") ||
      mode !== "supabase"
    )
      return;
    const refresh = () => {
      if (!busyRef.current && document.visibilityState === "visible")
        void load().catch(() => setVotesReady(false));
    };
    const interval = window.setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
    };
  }, [open, section, mode, load]);
  const persistLocal = (newItems: Tool[], newVotes: Vote[]) => {
    window.localStorage.setItem(key, JSON.stringify({ items: newItems, votes: newVotes }));
    setItems(newItems);
    setVotes(newVotes);
    setVotesReady(true);
  };
  const create = async () => {
    if (!title.trim() || busy || busyRef.current || !available || !currentOwner()) return;
    const choices = options
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    if (kind === "poll" && !validRoomPollOptions(choices)) {
      setStatus("Bitte 2 bis 10 unterschiedliche Antwortmöglichkeiten, eine je Zeile.");
      return;
    }
    if (kind === "file" && !file) {
      setStatus("Bitte zuerst eine Datei auswählen.");
      return;
    }
    const plan = kind === "event" ? roomPlanBody(planKind, starts, gameId) : null;
    if (kind === "event" && !plan) {
      setStatus("Bitte einen gültigen Termin und bei Spieleabend ein Spiel auswählen.");
      return;
    }
    const body: AloBody = {
      title: title.trim(),
      text: text.trim(),
      ...(kind === "poll" ? { options: choices } : {}),
      ...(plan ?? {}),
      ...(kind === "file" ? { attachment: file } : {}),
    };
    const planInfo = plan ? readRoomPlan(plan) : null;
    const preview = `${title.trim()}\n${text.trim()}${kind === "poll" ? `\nAntworten: ${choices.join(" / ")}` : ""}${kind === "event" ? `\n${ROOM_PLAN_KINDS.find((entry) => entry.id === planKind)?.label}: ${new Date(starts).toLocaleString("de-DE")}${planInfo?.game ? ` · ${planInfo.game.title}` : ""}` : ""}${file && kind === "file" ? `\nDatei: ${file.name}` : ""}`;
    if (
      !window.confirm(
        `In „${roomName}“ speichern?\n${mode === "supabase" ? "Für alle angemeldeten Nutzer dieses Nexus-Raums sichtbar (keine privaten Räume)." : "Nur auf diesem Gerät, nicht mit anderen Personen geteilt."}\n\n${preview}`,
      )
    )
      return;
    if (!currentOwner()) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const tool: Tool = {
        id: crypto.randomUUID(),
        room_id: roomId,
        user_id: userId,
        kind,
        body,
        created_at: new Date().toISOString(),
      };
      if (mode === "local") persistLocal([tool, ...items], votes);
      else {
        const { error } = await supabase.from("alo_room_tools" as never).insert(tool as never);
        if (error) throw new Error("Rauminhalt konnte nicht gespeichert werden.");
        await load();
      }
      setTitle("");
      setText("");
      setOptions("");
      setStarts("");
      setPlanKind("event");
      setGameId("");
      setFile(null);
      setStatus(
        mode === "local"
          ? "Lokal gespeichert. Keine Freigabe an andere Geräte oder Personen."
          : "Im Nexus-Raum gespeichert.",
      );
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Speichern fehlgeschlagen.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };
  const vote = async (tool: Tool, choice: number) => {
    const choices = validRoomPollOptions(tool.body.options);
    if (
      busy ||
      busyRef.current ||
      !currentOwner() ||
      !available ||
      !votesReady ||
      tool.room_id !== roomId ||
      tool.kind !== "poll" ||
      !items.some((item) => item.id === tool.id) ||
      !choices ||
      !Number.isInteger(choice) ||
      choice < 0 ||
      choice >= choices.length
    )
      return;
    busyRef.current = true;
    setBusy(true);
    try {
      if (mode === "local")
        persistLocal(items, [
          ...votes.filter((v) => !(v.tool_id === tool.id && v.user_id === userId)),
          { tool_id: tool.id, user_id: userId, choice },
        ]);
      else {
        const { error } = await supabase
          .from("alo_room_votes" as never)
          .upsert({ tool_id: tool.id, user_id: userId, choice } as never, {
            onConflict: "tool_id,user_id",
          });
        if (error) throw new Error("Stimme nicht gespeichert.");
        await load();
      }
      setStatus("Stimme gespeichert; du kannst deine Auswahl ändern.");
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Abstimmen fehlgeschlagen.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };
  const remove = async (tool: Tool) => {
    if (!currentOwner() || tool.room_id !== roomId || tool.user_id !== userId || busyRef.current)
      return;
    if (
      !window.confirm(
        `„${String(tool.body.title)}“ ${mode === "local" ? "nur auf diesem Gerät" : "für alle im Raum samt Umfragestimmen/Anhang"} löschen? Bereits heruntergeladene Dateien werden nicht entfernt.`,
      )
    )
      return;
    try {
      if (mode === "local")
        persistLocal(
          items.filter((t) => t.id !== tool.id),
          votes.filter((v) => v.tool_id !== tool.id),
        );
      else {
        const { error } = await supabase
          .from("alo_room_tools" as never)
          .delete()
          .eq("id", tool.id)
          .eq("user_id", userId);
        if (error) throw error;
        await load();
      }
      setStatus("Rauminhalt gelöscht.");
    } catch {
      setStatus("Löschen fehlgeschlagen.");
    }
  };
  return (
    <>
      <button
        ref={trigger}
        className="alo-room-open"
        type="button"
        onClick={() => {
          fromVoice.current = false;
          setOpen(true);
          void load();
        }}
      >
        <FolderOpen aria-hidden="true" /> Raumdetails öffnen
      </button>
      <button
        ref={voiceTrigger}
        className="alo-room-open"
        type="button"
        onClick={() => {
          fromVoice.current = true;
          setSection("file");
          setKind("file");
          setCreating(true);
          setOpen(true);
          void load();
        }}
      >
        <Mic aria-hidden="true" />
        Sprachnachricht im Raum
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className="alo-dialog alo-room-sheet"
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            (fromVoice.current ? voiceTrigger : trigger).current?.focus();
          }}
        >
          <DialogTitle>{roomName} · Raumdetails</DialogTitle>
          <DialogDescription>
            Infos, Dateien, Umfragen und Termine. Dein Chat bleibt im Hintergrund erhalten.
          </DialogDescription>
          <label>
            Inhalt
            <select
              aria-label="Raumdetail auswählen"
              value={section}
              onChange={(e) => {
                const value = e.target.value as typeof section;
                setSection(value);
                setCreating(false);
                if (value !== "chat") setKind(value);
              }}
            >
              <option value="chat">Chat</option>
              <option value="info">Angepinnte Infos</option>
              <option value="file">Dateien</option>
              <option value="poll">Umfragen</option>
              <option value="event">Termine</option>
            </select>
          </label>
          <div className="alo-room-sheet-content space-y-3">
            {section === "chat" && (
              <div className="alo-card space-y-3">
                <h3 className="font-semibold">Dein Gespräch</h3>
                <p className="text-sm text-muted-foreground">
                  Wähle oben einen Inhalt, um Infos, Raumdateien oder Abstimmungen zu öffnen.
                </p>
                <button className="alo-btn-primary" onClick={() => setOpen(false)}>
                  Zum Chat zurück
                </button>
              </div>
            )}
            {section !== "chat" && (
              <>
                <p className="text-xs text-muted-foreground">
                  {mode === "local"
                    ? "Nur auf diesem Gerät. Lokale Umfragen haben keine geräteübergreifenden Teilnehmer."
                    : "Cloud-Raum: für alle angemeldeten Nexus-Nutzer sichtbar. Kein privater Mitgliederraum. Bis zu 100 letzte Rauminhalte; Aktualisieren lädt neue Stimmen."}
                </p>
                <button className="alo-btn" onClick={() => void load()}>
                  Aktualisieren
                </button>
                <button
                  className="alo-btn-primary"
                  onClick={() => setCreating((v) => !v)}
                  aria-expanded={creating}
                >
                  {creating ? "Formular schließen" : "Neuen Eintrag erstellen"}
                </button>
                {creating && (
                  <div className="alo-card space-y-2">
                    <LineField
                      aria-label="Rauminhalt Titel"
                      placeholder="Titel"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      maxLength={200}
                    />
                    <textarea
                      aria-label="Rauminhalt Text"
                      placeholder="Inhalt / Beschreibung"
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      maxLength={10000}
                    />
                    <FieldLeft value={text} max={10000} />
                    {kind === "poll" && (
                      <textarea
                        aria-label="Umfrage Antworten"
                        placeholder="Eine Antwortmöglichkeit je Zeile (2–10)"
                        value={options}
                        onChange={(e) => setOptions(e.target.value)}
                        maxLength={2000}
                      />
                    )}
                    {kind === "event" && (
                      <>
                        <label>
                          Art
                          <select
                            aria-label="Terminart"
                            value={planKind}
                            onChange={(e) => setPlanKind(e.target.value as RoomPlanKind)}
                          >
                            {ROOM_PLAN_KINDS.map((entry) => (
                              <option key={entry.id} value={entry.id}>
                                {entry.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        {planKind === "game" && (
                          <label>
                            Spiel
                            <select
                              aria-label="Spiel für Spieleabend"
                              value={gameId}
                              onChange={(e) => setGameId(e.target.value)}
                            >
                              <option value="">Spiel auswählen</option>
                              {ALO_GAMES.map((entry) => (
                                <option key={entry.game} value={entry.game}>
                                  {entry.title}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                        <label>
                          Termin (Gerätezeitzone)
                          <input
                            aria-label="Raumtermin Beginn"
                            type="datetime-local"
                            value={starts}
                            onChange={(e) => setStarts(e.target.value)}
                          />
                        </label>
                        <p className="text-xs text-muted-foreground">
                          Gemeinsamer Raumtermin; Spielstart oder Training wird nicht automatisch
                          gebucht.
                        </p>
                      </>
                    )}
                    {kind === "file" && (
                      <>
                        <RoomVoiceRecorder
                          disabled={busy || !available}
                          current={currentOwner}
                          onSelect={async (recording) => {
                            const data = await fileToData(recording);
                            if (!currentOwner()) throw Error("Konto gewechselt.");
                            const attachment = readAttachment({
                              name: recording.name,
                              type: recording.type,
                              data,
                            });
                            if (!attachment) throw Error("Ungültige Audioaufnahme.");
                            setFile(attachment);
                            setTitle((previous) =>
                              previous.trim() ? previous : "Sprachnachricht",
                            );
                          }}
                        />
                        {file && (
                          <button type="button" className="alo-btn" onClick={() => setFile(null)}>
                            Ausgewählte Datei entfernen
                          </button>
                        )}
                        <input
                          type="file"
                          aria-label="Raumdatei auswählen"
                          accept="image/png,image/jpeg,image/gif,image/webp,audio/*,application/pdf,text/plain"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            setBusy(true);
                            void fileToData(f)
                              .then((data) => setFile({ name: f.name, type: f.type, data }))
                              .catch((e) =>
                                setStatus(e instanceof Error ? e.message : "Datei nicht lesbar."),
                              )
                              .finally(() => setBusy(false));
                          }}
                        />
                        <p>
                          Dateien bis 1 MB werden mit dem Raumdatensatz gespeichert, nicht
                          öffentlich verlinkt. {file?.name}
                        </p>
                      </>
                    )}
                    <button
                      type="button"
                      className="alo-btn-primary"
                      disabled={!available || busy || !title.trim()}
                      onClick={() => void create()}
                    >
                      {busy ? "Speichert …" : "Vorschau bestätigen & im Raum speichern"}
                    </button>
                  </div>
                )}
                {(
                  [
                    ["info", "Angepinnte Infos"],
                    ["file", "Dateien"],
                    ["poll", "Umfragen"],
                    ["event", "Termine"],
                  ] as const
                )
                  .filter(([type]) => type === section)
                  .map(([type, label]) => (
                    <section key={type} className="space-y-2">
                      <h3 className="font-semibold">{label}</h3>
                      {type === "event" && (
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={upcoming}
                            onChange={(e) => setUpcoming(e.target.checked)}
                          />{" "}
                          Nur kommende Termine
                        </label>
                      )}
                      {(type === "event"
                        ? sortedRoomPlans(items, roomId, upcoming, Date.now())
                        : items.filter((t) => t.kind === type && t.room_id === roomId)
                      ).map((tool) => {
                        const a = readAttachment(tool.body.attachment);
                        return (
                          <article className="alo-card space-y-2" key={tool.id}>
                            <h4 className="font-semibold">{String(tool.body.title)}</h4>
                            <p className="whitespace-pre-wrap break-words">
                              {String(tool.body.text ?? "")}
                            </p>
                            {tool.kind === "poll" &&
                              (() => {
                                const choices = validRoomPollOptions(tool.body.options);
                                if (!choices)
                                  return (
                                    <p role="status" className="text-xs text-muted-foreground">
                                      Ungültige Antwortmöglichkeiten. Abstimmung nicht verfügbar.
                                    </p>
                                  );
                                const result = roomPollResults(
                                  tool.id,
                                  choices,
                                  votesReady ? votes : null,
                                  userId,
                                );
                                return (
                                  <div className="space-y-2">
                                    <p className="text-xs text-muted-foreground" aria-live="polite">
                                      {result
                                        ? `${result.total} geladene gültige Stimme(n)${result.invalid ? " · Ungültige Stimmen wurden nicht gezählt" : ""}`
                                        : "Aktuelle Stimmen nicht verfügbar."}
                                    </p>
                                    {choices.map((option, i) => (
                                      <div key={i} className="rounded-xl border border-border p-2">
                                        <button
                                          type="button"
                                          className="alo-btn block w-full text-left"
                                          aria-pressed={result?.mine === i}
                                          disabled={busy || !available || !votesReady}
                                          onClick={() => void vote(tool, i)}
                                        >
                                          {option}
                                          {result?.mine === i ? " · Deine Wahl" : ""}
                                        </button>
                                        {result && (
                                          <div className="mt-1 px-2">
                                            <span className="text-xs text-muted-foreground">
                                              {result.options[i].count} Stimmen ·{" "}
                                              {result.options[i].percent}%
                                            </span>
                                            <progress
                                              className="h-2 w-full"
                                              aria-label={`Stimmenanteil ${option}`}
                                              value={result.options[i].count}
                                              max={Math.max(1, result.total)}
                                            />
                                          </div>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                );
                              })()}
                            {tool.kind === "event" &&
                              (() => {
                                const plan = readRoomPlan(tool.body);
                                return plan ? (
                                  <>
                                    <p className="text-sm">
                                      {
                                        ROOM_PLAN_KINDS.find((entry) => entry.id === plan.kind)
                                          ?.label
                                      }{" "}
                                      · {new Date(plan.starts).toLocaleString("de-DE")}
                                    </p>
                                    {plan.game && (
                                      <Link
                                        className="alo-btn inline-block"
                                        to="/games"
                                        search={{ game: plan.game.game }}
                                      >
                                        Spiel öffnen · {plan.game.title}
                                      </Link>
                                    )}
                                    {plan.game && (
                                      <p className="text-xs text-muted-foreground">
                                        Öffnet das Spiel, nicht automatisch eine gemeinsame Runde.
                                      </p>
                                    )}
                                  </>
                                ) : (
                                  <p className="text-sm text-muted-foreground">
                                    Termin oder Spiel nicht verfügbar.
                                  </p>
                                );
                              })()}
                            {(tool.kind === "event" ||
                              (tool.kind === "info" && tool.body.taskProposal === true)) && (
                              <button
                                className="alo-btn"
                                type="button"
                                disabled={!available || busy}
                                onClick={() => {
                                  try {
                                    if (
                                      !currentOwner() ||
                                      !available ||
                                      !items.some((entry) => entry.id === tool.id)
                                    )
                                      return;
                                    const task = roomPersonalTask(
                                      tool,
                                      roomId,
                                      roomName,
                                      readRecords(userId),
                                    );
                                    if (!task) {
                                      setStatus(
                                        "Bereits übernommen oder nicht verfügbar. Bestehende Aufgaben werden nicht überschrieben.",
                                      );
                                      return;
                                    }
                                    if (
                                      !window.confirm(
                                        `„${String(task.body.title)}“ als eigene Aufgabe übernehmen?`,
                                      )
                                    )
                                      return;
                                    if (
                                      !currentOwner() ||
                                      !roomPersonalTask(tool, roomId, roomName, readRecords(userId))
                                    )
                                      return;
                                    putAlo("task", task.body, task.id, userId);
                                    setStatus(
                                      "In deinen Aufgaben gespeichert. Keine automatische Zuteilung an andere.",
                                    );
                                  } catch {
                                    setStatus("Aufgabe nicht übernommen.");
                                  }
                                }}
                              >
                                {tool.kind === "event"
                                  ? "In Tagesübersicht übernehmen"
                                  : "Als eigene Aufgabe übernehmen"}
                              </button>
                            )}
                            {a?.type.startsWith("audio/") && (
                              <RecordingPlayback
                                key={a.data}
                                src={a.data}
                                label="Raum-Audio anhören"
                                preload="none"
                              />
                            )}
                            {a && (
                              <a className="alo-btn inline-block" href={a.data} download={a.name}>
                                Datei herunterladen · {a.name}
                              </a>
                            )}
                            {tool.user_id === userId && (
                              <button
                                className="ml-2 text-xs text-destructive"
                                onClick={() => void remove(tool)}
                              >
                                Löschen
                              </button>
                            )}
                          </article>
                        );
                      })}
                      {!(type === "event"
                        ? sortedRoomPlans(items, roomId, upcoming, Date.now()).length
                        : items.some((t) => t.kind === type && t.room_id === roomId)) && (
                        <p className="alo-empty-state">
                          Keine passenden Einträge. Wähle „Neuen Eintrag erstellen“, um diesen
                          Bereich zu füllen.
                        </p>
                      )}
                    </section>
                  ))}
                {status && <p role="status">{status}</p>}
              </>
            )}
            {section === "chat" && status && <p role="status">{status}</p>}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
