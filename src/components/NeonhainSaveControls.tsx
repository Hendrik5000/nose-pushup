import { useEffect, useRef, useState, type RefObject } from "react";
import {
  NEONHAIN_SAVE_MAX,
  NEONHAIN_SAVE_SLOTS,
  neonhainSaveReply,
  normalizeNeonhainSave,
  parseNeonhainExport,
  readNeonhainSlot,
  writeNeonhainSlot,
  type NeonhainSaveSlot,
} from "@/lib/neonhain-local-saves";

import { readNeonhainAutoBackup } from "@/lib/neonhain-auto-backup";
import { getAloOwner, getAloOwnerEpoch } from "@/lib/alo-store";
import { lazyPart } from "@/components/alo/lazy-part";
import { useSocialReady } from "@/components/social/useSocialReady";

const GameCloudSave = lazyPart(() =>
  import("@/components/social/GameCloudSave").then((part) => part.GameCloudSave),
);

type Pending = {
  token: string;
  action: "capture" | "restore";
  slot: NeonhainSaveSlot;
};

function storage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function NeonhainSaveControls({
  userId,
  frame,
}: {
  userId: string;
  frame: RefObject<HTMLIFrameElement | null>;
}) {
  const cloud = useSocialReady();
  const ownerEpoch = getAloOwnerEpoch();
  const [slot, setSlot] = useState<NeonhainSaveSlot>(0);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [overwrite, setOverwrite] = useState<"capture" | "import" | null>(null);
  const [version, setVersion] = useState(0);
  const operation = useRef<Pending | null>(null);
  const timer = useRef<number | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const importSlot = useRef<NeonhainSaveSlot | null>(null);
  const alive = useRef(false);

  function lookup(index: NeonhainSaveSlot) {
    const target = storage();
    return target ? readNeonhainSlot(target, userId, index) : null;
  }

  useEffect(() => {
    alive.current = true;
    function receive(event: MessageEvent) {
      const current = operation.current;
      if (!current) return;
      const reply = neonhainSaveReply(
        event,
        frame.current?.contentWindow ?? null,
        current.token,
        current.action,
      );
      if (!reply) return;
      operation.current = null;
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = null;
      setBusy(false);
      if (current.action === "capture") {
        const target = storage();
        const saved =
          reply.ok &&
          reply.game &&
          target &&
          writeNeonhainSlot(target, userId, current.slot, reply.game);
        setMessage(
          saved
            ? "In Platz " + (current.slot + 1) + " gespeichert."
            : "Der Spielstand konnte nicht gespeichert werden.",
        );
        if (saved) setVersion((count) => count + 1);
      } else {
        setMessage(
          reply.ok
            ? "Geladen. Jetzt kannst du wie gewohnt starten."
            : "Laden geht nur vor dem Spielstart und wenn die Garage frei ist.",
        );
      }
    }
    window.addEventListener("message", receive);
    return () => {
      alive.current = false;
      window.removeEventListener("message", receive);
      operation.current = null;
      importSlot.current = null;
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = null;
    };
  }, [frame, userId]);

  function request(action: Pending["action"]) {
    const gameWindow = frame.current?.contentWindow;
    if (!gameWindow || operation.current) return;
    const saved = action === "restore" ? lookup(slot) : null;
    if (action === "restore" && !saved) return setMessage("Dieser Spielstand ist leer.");
    const token = globalThis.crypto.randomUUID();
    operation.current = { token, action, slot };
    setBusy(true);
    setOverwrite(null);
    setMessage("Warte auf Neonhain …");
    timer.current = window.setTimeout(() => {
      if (operation.current?.token !== token) return;
      operation.current = null;
      timer.current = null;
      setBusy(false);
      setMessage("Kein Signal vom Spiel. Starte die Seite neu und versuche es noch einmal.");
    }, 3500);
    gameWindow.postMessage(
      { type: "alo:neonhain:save-command:v1", token, action, game: saved?.game },
      "*",
    );
  }
  function begin(action: "capture" | "import") {
    if (busy) return;
    if (lookup(slot) && overwrite !== action) {
      setOverwrite(action);
      setMessage(
        "Platz " + (slot + 1) + " ist belegt. Noch einmal drücken ersetzt nur diesen Platz.",
      );
      return;
    }
    if (action === "capture") {
      request(action);
    } else {
      importSlot.current = slot;
      input.current?.click();
    }
  }
  async function importFile(file?: File) {
    const index = importSlot.current;
    importSlot.current = null;
    setOverwrite(null);
    if (!file || index === null) return;
    if (file.size > NEONHAIN_SAVE_MAX) {
      setMessage("Die Datei ist zu groß.");
      return;
    }
    setBusy(true);
    try {
      const value = parseNeonhainExport(await file.text());
      if (!alive.current) return;
      const target = storage();
      if (!value || !target || !writeNeonhainSlot(target, userId, index, value)) {
        setMessage("Ungültige Spielstanddatei. Es wurde nichts geändert.");
        return;
      }
      setVersion((count) => count + 1);
      setMessage("Nur Platz " + (index + 1) + " wurde importiert.");
    } catch {
      if (alive.current) setMessage("Die Datei konnte nicht gelesen werden.");
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  function exportFile() {
    const saved = lookup(slot);
    if (!saved) return setMessage("Dieser Spielstand ist leer.");
    download(
      JSON.stringify(saved.game, null, 2),
      "application/json",
      "neonhain-spielstand-" + (slot + 1) + ".json",
    );
  }
  function download(body: string, type: string, filename: string) {
    const url = URL.createObjectURL(new Blob([body], { type }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function exportAutoBackup() {
    if (getAloOwner() !== userId || getAloOwnerEpoch() !== ownerEpoch) {
      setMessage("Konto gewechselt. Es wurde keine Datei exportiert.");
      return;
    }
    const backup = readNeonhainAutoBackup(storage(), userId);
    if (!backup) return setMessage("Kein exportierbarer automatischer Spielstand gefunden.");
    download(backup.body, backup.type, backup.filename);
    setMessage(
      backup.valid
        ? "Automatischen Spielstand als Datei exportiert. Du kannst ihn in einen freien Platz importieren."
        : "Unveränderte Rohsicherung exportiert. Der automatische Spielstand bleibt geschützt.",
    );
  }

  return (
    <details data-revision={version}>
      <summary>Spielstände</summary>
      <p className="alo-game-menu-note">
        Lokal in diesem Browser, getrennt pro Alo-Konto.{" "}
        {cloud ? "Im Konto nur, wenn du es unten sicherst." : "Keine Cloud-Synchronisierung."}{" "}
        Speichert Garage, aktives Auto, Fahrprofile, Punkte, Budget und vorhandenen Story-Stand.
        Beim Laden startet die Fahrt am Startort oder an der Garage; freie Aktivitäten werden nicht
        fortgesetzt.
      </p>
      <label>
        Speicherplatz
        <select
          value={slot}
          disabled={busy}
          onChange={(event) => {
            const next = Number(event.currentTarget.value);
            if (next === 0 || next === 1 || next === 2) setSlot(next);
            setOverwrite(null);
            setMessage("");
          }}
        >
          {NEONHAIN_SAVE_SLOTS.map((index) => (
            <option key={index} value={index}>
              Platz {index + 1} · {lookup(index) ? "belegt" : "frei"}
            </option>
          ))}
        </select>
      </label>
      <div className="grid gap-2">
        <button
          className="alo-game-action"
          type="button"
          disabled={busy}
          onClick={() => begin("capture")}
        >
          {overwrite === "capture" ? "Platz überschreiben" : "Spielstand sichern"}
        </button>
        <button
          className="alo-game-action"
          type="button"
          disabled={busy || !lookup(slot)}
          onClick={() => request("restore")}
        >
          Vor Spielstart laden
        </button>
        <button
          className="alo-game-action"
          type="button"
          disabled={busy || !lookup(slot)}
          onClick={exportFile}
        >
          Datei exportieren
        </button>
        <button
          className="alo-game-action"
          type="button"
          disabled={busy}
          onClick={() => begin("import")}
        >
          {overwrite === "import" ? "Datei für diesen Platz auswählen" : "Datei importieren"}
        </button>
        <button
          className="alo-game-action"
          type="button"
          disabled={busy}
          onClick={exportAutoBackup}
        >
          Automatischen Stand als Datei sichern
        </button>
      </div>
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          void importFile(file);
        }}
      />
      <p role="status">{message}</p>
      {cloud && (
        <GameCloudSave
          key={`${userId}:${slot}`}
          userId={userId}
          game="neonhain-city-drive"
          slot={slot}
          local={() => lookup(slot)?.game ?? null}
          onFetched={(data) => {
            const target = storage();
            const game = normalizeNeonhainSave(data);
            const saved = !!game && !!target && writeNeonhainSlot(target, userId, slot, game);
            if (saved) setVersion((count) => count + 1);
            return !!saved;
          }}
        />
      )}
    </details>
  );
}
