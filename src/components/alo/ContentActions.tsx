import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { readAttachment } from "@/lib/alo-attachments";
import { saveAloSharedCopy } from "@/lib/alo-share-copy";
import { LayoutGrid } from "lucide-react";
import { ContentActionButton } from "./ContentActionButton";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { listAlo, type AloBody } from "@/lib/alo-store";
import { loadRoomsForUser, detectChatMode, postMessage, type LocalRoom } from "@/lib/chat-backend";
import { addWorkoutNote } from "@/lib/extra-features";
import { useNavigate } from "@tanstack/react-router";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import { getDraft } from "@/lib/chat-extras";
import {
  handoffMiraTextToNexus,
  previewMiraNexusDraft,
  type MiraNexusDraftChoice,
} from "@/lib/mira-nexus-draft";
import { MiraHandoff } from "./MiraHandoff";
export function ContentActions({
  userId,
  text,
  title,
  source,
  triggerLabel = "Alo-Aktionen",
  extra = {},
  onMiraNavigate,
  enableNexusDraft = false,
  draftOnly = false,
  iconOnly = false,
  withIcon,
}: {
  userId: string;
  text: string;
  title: string;
  source: string;
  triggerLabel?: string;
  extra?: AloBody;
  onMiraNavigate?: () => void;
  enableNexusDraft?: boolean;
  draftOnly?: boolean;
  iconOnly?: boolean;
  withIcon?: boolean;
}) {
  const navigate = useNavigate();
  const draftEnabled = enableNexusDraft || draftOnly;
  const [open, setOpen] = useState(false);
  const [includeAttachment, setIncludeAttachment] = useState(false);
  const attachment = readAttachment(extra.attachment);
  const requestIds = useRef(new Map<string, string>());
  const [rooms, setRooms] = useState<LocalRoom[]>([]);
  const [room, setRoom] = useState("");
  const [collection, setCollection] = useState("");
  const [collections, setCollections] = useState<ReturnType<typeof listAlo>>([]);
  const [status, setStatus] = useState("");
  const [mode, setMode] = useState("lokal");
  const [busy, setBusy] = useState(false);
  const [roomDraftSnapshot, setRoomDraftSnapshot] = useState("");
  const [draftChoice, setDraftChoice] = useState<MiraNexusDraftChoice | null>(null);
  const [draftText, setDraftText] = useState(text);
  const accountEpoch = useRef(getAloOwnerEpoch());
  const ownerEpoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  const [draftBusy, setDraftBusy] = useState(false);
  // A closed dialog or changed preview must never revive an older async share.
  const epoch = useRef(0);
  const operation = useRef<number | null>(null);
  const current = (generation: number) =>
    epoch.current === generation &&
    getAloOwner() === userId &&
    getAloOwnerEpoch() === accountEpoch.current;
  const invalidate = useCallback(() => {
    epoch.current += 1;
    operation.current = null;
  }, []);
  useLayoutEffect(() => {
    invalidate();
    setOpen(false);
    setBusy(false);
    setDraftBusy(false);
    setRooms([]);
    setCollections([]);
    return invalidate;
  }, [invalidate, userId, ownerEpoch, title, text, source, attachment?.data, draftOnly]);
  const begin = async () => {
    if (getAloOwner() !== userId) return;
    invalidate();
    const generation = epoch.current;
    accountEpoch.current = getAloOwnerEpoch();
    setDraftText(text);
    setOpen(true);
    setBusy(false);
    setDraftBusy(false);
    setMode("Nexus-Verbindung wird geprüft");
    setStatus("");
    setRoom("");
    setRooms([]);
    setIncludeAttachment(false);
    requestIds.current.clear();
    setRoomDraftSnapshot("");
    setDraftChoice(null);
    setCollection("");
    try {
      if (!draftOnly) setCollections(listAlo("collection", userId));
      const detectedMode = await detectChatMode();
      if (!current(generation)) return;
      const availableRooms = await loadRoomsForUser(userId);
      if (!current(generation)) return;
      setMode(
        detectedMode === "supabase"
          ? "Cloud · für alle angemeldeten Raumteilnehmer sichtbar"
          : "nur lokal auf diesem Gerät · kein Versand an andere Personen",
      );
      setRooms(availableRooms);
    } catch {
      if (current(generation)) {
        setMode("Nexus nicht verfügbar");
        setStatus("Nexus-Räume nicht verfügbar.");
      }
    }
  };
  const selectRoom = (nextRoom: string) => {
    if (getAloOwner() !== userId || operation.current !== null) return;
    setRoom(nextRoom);
    setRoomDraftSnapshot(nextRoom ? getDraft(userId, "room", nextRoom) : "");
    setDraftChoice(null);
    setStatus("");
  };
  const saveNote = () => {
    try {
      if (getAloOwner() !== userId) throw new Error("Konto geändert.");
      addWorkoutNote(`${source}: ${text}`);
      setStatus("Als Trainingsnotiz gespeichert.");
    } catch {
      setStatus("Speichern fehlgeschlagen. Gerätespeicher prüfen.");
    }
  };
  const saveToInbox = async () => {
    const generation = epoch.current;
    if (!current(generation) || operation.current !== null) return;
    operation.current = generation;
    setDraftBusy(true);
    try {
      const { newItem, entries } = await import("@/lib/studio");
      if (!current(generation)) return;
      let file: File | undefined;
      if (includeAttachment && attachment) {
        const bytes = Uint8Array.from(
          atob(attachment.data.slice(attachment.data.indexOf(",") + 1)),
          (c) => c.charCodeAt(0),
        );
        file = new File([bytes], attachment.name, { type: attachment.type });
      }
      const row = newItem(title.trim().slice(0, 160) || "Aus Alo", text, file);
      await entries({ owner: userId, epoch: accountEpoch.current }, "inbox", row);
      if (current(generation)) setStatus("In der lokalen Sharebox gespeichert.");
    } catch {
      if (current(generation))
        setStatus("Sharebox nicht gespeichert. Bitte Gerätespeicher prüfen.");
    } finally {
      if (current(generation)) {
        operation.current = null;
        setDraftBusy(false);
      }
    }
  };
  const savePrivateCopy = (collectionId = "") => {
    try {
      const key = JSON.stringify([collectionId, includeAttachment, title, text]);
      let requestId = requestIds.current.get(key);
      if (!requestId) {
        requestId = crypto.randomUUID();
        requestIds.current.set(key, requestId);
      }
      saveAloSharedCopy({
        userId,
        title,
        text,
        source,
        collectionId,
        attachment,
        includeAttachment,
        requestId,
        plan: extra.plan,
      });
      setStatus(
        collectionId
          ? "Kopie in der Sammlung gespeichert."
          : "Notiz in deiner Alo-Schnellablage gespeichert.",
      );
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Nicht gespeichert. Gerätespeicher prüfen.",
      );
    }
  };
  const saveCollection = () => {
    if (!collection) return;
    savePrivateCopy(collection);
  };
  const share = async () => {
    if (draftOnly || !room || operation.current !== null || getAloOwner() !== userId) return;
    const generation = epoch.current;
    operation.current = generation;
    setBusy(true);
    try {
      if (getAloOwner() !== userId) throw Error("Konto geändert");
      const currentRooms = await loadRoomsForUser(userId);
      if (!current(generation)) return;
      if (getAloOwner() !== userId || !currentRooms.some((candidate) => candidate.id === room))
        throw Error("Raum nicht verfügbar");
      const currentMode =
        (await detectChatMode()) === "supabase"
          ? "Cloud · für alle angemeldeten Raumteilnehmer sichtbar"
          : "nur lokal auf diesem Gerät · kein Versand an andere Personen";
      if (!current(generation)) return;
      if (currentMode !== mode) {
        setMode(currentMode);
        setStatus("Nexus-Ziel oder Verbindung geändert. Bitte erneut prüfen.");
        return;
      }
      const posted = await postMessage(userId, { roomId: room, content: `${title}\n\n${text}` });
      if (!current(generation)) return;
      setStatus(
        posted ? "Nachricht gespeichert. " + mode : "Nicht gesendet. Bitte erneut versuchen.",
      );
      if (posted) setRoom("");
    } catch {
      if (current(generation)) setStatus("Nicht gesendet. Deine Vorschau bleibt erhalten.");
    } finally {
      if (current(generation)) {
        operation.current = null;
        setBusy(false);
      }
    }
  };
  const openNexusDraft = async () => {
    const selectedRoom = room;
    const expectedDraft = roomDraftSnapshot;
    const selectedText = draftText;
    if (
      !draftEnabled ||
      !selectedRoom ||
      !selectedText.trim() ||
      getAloOwnerEpoch() !== accountEpoch.current ||
      operation.current !== null ||
      getAloOwner() !== userId
    )
      return;
    const generation = epoch.current;
    operation.current = generation;
    setDraftBusy(true);
    try {
      if (getAloOwner() !== userId)
        throw new Error("Konto geändert. Bitte die Aktion erneut öffnen.");
      const currentRooms = await loadRoomsForUser(userId);
      if (!current(generation)) return;
      if (!currentRooms.some((candidate) => candidate.id === selectedRoom)) {
        setRooms(currentRooms);
        setRoom("");
        setRoomDraftSnapshot("");
        setDraftChoice(null);
        throw new Error(
          "Der ausgewählte Nexus-Raum ist nicht mehr verfügbar. Der Entwurf blieb unverändert.",
        );
      }
      const currentDraft = getDraft(userId, "room", selectedRoom);
      if (currentDraft !== expectedDraft) {
        setRoomDraftSnapshot(currentDraft);
        setDraftChoice(null);
        setStatus(
          "Der Nexus-Entwurf wurde inzwischen geändert. Bitte erneut prüfen und Anhängen oder Ersetzen wählen.",
        );
        return;
      }
      handoffMiraTextToNexus({
        userId,
        roomId: selectedRoom,
        availableRoomIds: currentRooms.map((candidate) => candidate.id),
        text: selectedText,
        expectedDraft,
        choice: draftChoice,
        expectedOwnerEpoch: accountEpoch.current,
      });
      setOpen(false);
      await navigate({ to: "/chat" });
    } catch (error) {
      if (current(generation))
        setStatus(
          error instanceof Error
            ? error.message
            : "Der Nexus-Entwurf konnte nicht geöffnet werden.",
        );
    } finally {
      if (current(generation)) {
        operation.current = null;
        setDraftBusy(false);
      }
    }
  };
  const hasExistingDraft = Boolean(roomDraftSnapshot.trim());
  const draftPreview = previewMiraNexusDraft(roomDraftSnapshot, draftText, draftChoice);
  return (
    <>
      {!draftOnly && (
        <MiraHandoff
          userId={userId}
          text={text}
          source={source}
          onNavigate={onMiraNavigate}
          iconOnly={iconOnly}
          withIcon={withIcon}
        />
      )}
      <ContentActionButton
        label={triggerLabel}
        icon={LayoutGrid}
        iconOnly={iconOnly}
        withIcon={withIcon}
        onClick={() => void begin()}
      />
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) {
            invalidate();
            setBusy(false);
            setDraftBusy(false);
          }
        }}
      >
        <DialogContent className="alo-dialog">
          <DialogTitle>
            {draftOnly ? "Einladung als Nexus-Entwurf" : "Mit Alo weiterverwenden"}
          </DialogTitle>
          <DialogDescription>
            {draftOnly
              ? "Wähle einen Raum und prüfe den Text. Es wird nichts automatisch gesendet."
              : `Quelle: ${source}. Es wird eine Kopie gespeichert; das Original bleibt unverändert.`}
          </DialogDescription>
          <div className="alo-steps">
            <section>
              <h3>{title}</h3>
              <pre className="alo-quote">{text}</pre>
              {!draftOnly && attachment && (
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={includeAttachment}
                    onChange={(event) => setIncludeAttachment(event.target.checked)}
                  />
                  <span className="min-w-0 break-words">
                    Datei mit der privaten Kopie speichern: {attachment.name}
                  </span>
                </label>
              )}
            </section>
            {!draftOnly && (
              <section>
                <h3>Für dich speichern</h3>
                <button
                  type="button"
                  className="alo-btn min-h-11"
                  disabled={draftBusy || (!text.trim() && !includeAttachment)}
                  onClick={() => void saveToInbox()}
                >
                  In lokale Sharebox legen
                </button>
                <button
                  type="button"
                  className="alo-btn-primary min-h-11"
                  disabled={!text.trim() && !includeAttachment}
                  onClick={() => savePrivateCopy()}
                >
                  In Alo-Schnellablage speichern
                </button>
                <button type="button" className="alo-btn" onClick={saveNote}>
                  Als Trainingsnotiz speichern
                </button>
                {collections.length > 0 ? (
                  <>
                    <label>
                      Sammlung
                      <select
                        aria-label="Zielsammlung"
                        value={collection}
                        onChange={(e) => setCollection(e.target.value)}
                      >
                        <option value="">Sammlung wählen</option>
                        {collections.map((c) => (
                          <option key={c.id} value={c.id}>
                            {String(c.body.title)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      className="alo-btn"
                      disabled={!collection}
                      onClick={saveCollection}
                    >
                      In Sammlung ablegen
                    </button>
                  </>
                ) : (
                  <p>Sammlungen legst du unter Alo → Sammlungen an.</p>
                )}
                <p>
                  Private Notiz für dein Konto, Cloud nur mit deiner Workspace-Synchronisierung.
                  Kein automatischer Versand an Mira oder Nexus.
                </p>
              </section>
            )}
            <section>
              <h3>{draftOnly ? "Nexus-Raum wählen" : "In Nexus teilen"}</h3>
              <label>
                Nexus-Empfänger
                <select
                  aria-label="Nexus-Empfänger"
                  value={room}
                  disabled={draftBusy || busy}
                  onChange={(e) => selectRoom(e.target.value)}
                >
                  <option value="">Raum wählen</option>
                  {rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
              {!draftOnly && (
                <button
                  type="button"
                  className="alo-btn-primary"
                  disabled={!room || busy || draftBusy}
                  onClick={() => void share()}
                >
                  {busy
                    ? "Wird gesendet …"
                    : `In Nexus teilen · ${rooms.find((r) => r.id === room)?.name ?? "Raum wählen"}`}
                </button>
              )}
              <p>
                {draftOnly
                  ? "Nur ein Entwurf für den ausgewählten Raum. Im Chat kannst du ihn vor dem Versand weiterbearbeiten."
                  : `${mode}. Inhalt der Nachricht: obiger Titel und vollständiger Text. Anhänge werden nicht mitgesendet. Vorhandene Nexus-Cloudräume sind keine privaten Räume.`}
              </p>
            </section>
          </div>
          {draftEnabled && (
            <section
              className="space-y-3 rounded-xl border border-primary/30 bg-primary/5 p-3"
              aria-label={
                draftOnly
                  ? "Einladung als Nexus-Entwurf vorbereiten"
                  : "Mira-Antwort als Nexus-Entwurf öffnen"
              }
            >
              <h3 className="font-semibold">Als Nexus-Entwurf öffnen</h3>
              <p className="text-xs text-muted-foreground">
                Übernimmt nur diesen ausgewählten {draftOnly ? "Einladungstext" : "Mira-Text"} in
                den Composer des gewählten Raums. Es wird keine Nachricht gesendet; Chatverläufe und
                Anhänge werden nicht übernommen. Bei aktiver Alo-Synchronisierung kann der Entwurf
                wie andere persönliche Entwürfe synchronisiert werden.
              </p>
              {room ? (
                <>
                  {hasExistingDraft ? (
                    <>
                      <p className="text-sm">
                        Für „
                        {rooms.find((candidate) => candidate.id === room)?.name ?? "diesen Raum"}"
                        gibt es bereits einen Entwurf. Wähle zuerst, wie du ihn übernehmen möchtest.
                      </p>
                      <pre
                        className="max-h-32 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-background/70 p-2 text-xs"
                        aria-label="Vorhandener Nexus-Entwurf"
                      >
                        {roomDraftSnapshot}
                      </pre>
                      <div
                        role="group"
                        aria-label="Umgang mit bestehendem Nexus-Entwurf"
                        className="flex gap-2"
                      >
                        <button
                          type="button"
                          className="alo-btn"
                          aria-pressed={draftChoice === "append"}
                          onClick={() => setDraftChoice("append")}
                        >
                          Anhängen
                        </button>
                        <button
                          type="button"
                          className="alo-btn"
                          aria-pressed={draftChoice === "replace"}
                          onClick={() => setDraftChoice("replace")}
                        >
                          Ersetzen
                        </button>
                      </div>
                    </>
                  ) : (
                    <p className="text-sm">
                      Für diesen Raum ist noch kein Nexus-Entwurf gespeichert.
                    </p>
                  )}
                  <label className="block text-xs font-medium">
                    Text nur für diesen Entwurf bearbeiten
                    <textarea
                      aria-label={
                        draftOnly
                          ? "Nexus-Einladungsentwurf bearbeiten"
                          : "Mira-Nexus-Entwurf bearbeiten"
                      }
                      disabled={draftBusy || busy}
                      rows={4}
                      className="mt-1 w-full min-w-0 rounded-xl border border-border bg-background p-2 text-sm"
                      value={draftText}
                      onChange={(e) => {
                        setDraftText(e.target.value);
                        setStatus("");
                      }}
                    />
                  </label>
                  {draftText !== text && (
                    <button
                      type="button"
                      disabled={draftBusy || busy}
                      className="alo-btn text-xs"
                      onClick={() => setDraftText(text)}
                    >
                      Originaltext wiederherstellen
                    </button>
                  )}
                  <div>
                    <p className="text-xs font-semibold">Vorschau des Composer-Entwurfs</p>
                    <pre className="max-h-32 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-background/70 p-2 text-xs">
                      {draftPreview}
                    </pre>
                  </div>
                  <button
                    type="button"
                    className="alo-btn-primary"
                    disabled={
                      busy || draftBusy || !draftText.trim() || (hasExistingDraft && !draftChoice)
                    }
                    onClick={() => void openNexusDraft()}
                  >
                    {draftBusy ? "Entwurf wird geprüft …" : "Entwurf im Nexus-Composer öffnen"}
                  </button>
                </>
              ) : (
                <p className="text-sm">Wähle oben zuerst den Nexus-Raum und prüfe den Empfänger.</p>
              )}
            </section>
          )}
          {status && (
            <p role="status" className="text-sm">
              {status}
            </p>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
