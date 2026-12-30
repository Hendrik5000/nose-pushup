import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  AppWindow,
  ChevronDown,
  File as FileIcon,
  Folder,
  FolderOpen,
  Keyboard,
  LoaderCircle,
  Lock,
  MoreHorizontal,
  Settings2,
  Undo2,
  Volume1,
  Volume2,
  VolumeX,
  type LucideIcon,
} from "lucide-react";
import { LineField } from "@/components/alo/AloLineField";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  DEVICE_APPS,
  DEVICE_FOLDERS,
  DEVICE_KEYS,
  DEVICE_SETTINGS,
  DEVICE_TOOLS,
  deviceAllows,
  joinPath,
  levelName,
  parentPath,
  readRows,
  type DeviceAnswer,
  type DeviceFolder,
  type DeviceRow,
  type DeviceTool,
} from "@/lib/device-actions";
import { MIRA_DEVICE_CAPABILITIES } from "@/lib/mira-device-control";
import type { MiraGatewayDevice } from "@/lib/mira-device-control.server";
import { ConfirmStep } from "./ConfirmStep";

export type RunOnDevice = (
  tool: DeviceTool,
  args?: Record<string, unknown>,
  confirmed?: boolean,
) => Promise<DeviceAnswer>;

/** One action at a time, and its answer right where it was asked for. */
function useRun(run: RunOnDevice) {
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<DeviceAnswer | null>(null);
  const here = useRef(true);
  const pending = useRef(0);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  const ask: RunOnDevice = async (...request) => {
    pending.current++;
    setBusy(true);
    setAnswer(null);
    try {
      const result = await run(...request);
      if (here.current) setAnswer(result);
      return result;
    } finally {
      pending.current--;
      if (here.current) setBusy(pending.current > 0);
    }
  };
  return { busy, answer, ask, isBusy: () => pending.current > 0, quiet: () => setAnswer(null) };
}

function Answer({ busy, answer }: { busy: boolean; answer: DeviceAnswer | null }) {
  return (
    <div className="device-answer" aria-live="polite" data-ok={answer?.ok}>
      {busy ? (
        <p>
          <LoaderCircle className="motion-safe:animate-spin" aria-hidden="true" /> Das Gerät
          arbeitet …
        </p>
      ) : (
        answer && <p>{answer.text}</p>
      )}
    </div>
  );
}

/** A part of the remote. It never offers what the device would refuse, but says what is missing. */
function Part({
  icon: Icon,
  title,
  about,
  device,
  tools,
  open,
  children,
}: {
  icon: LucideIcon;
  title: string;
  about: string;
  device: MiraGatewayDevice;
  tools: DeviceTool[];
  open?: boolean;
  children: ReactNode;
}) {
  const missing = tools.filter((tool) => !deviceAllows(device.permissions, tool));
  const locked = missing.length === tools.length;
  const needs = [
    ...new Set(
      missing.map((tool) => {
        const [capability, level] = DEVICE_TOOLS[tool];
        const group = MIRA_DEVICE_CAPABILITIES.find(({ id }) => id === capability)?.label;
        return `${group} auf „${levelName(level)}“`;
      }),
    ),
  ];
  return (
    <details className="device-part" open={open && !locked} data-locked={locked || undefined}>
      <summary>
        <span className="device-part-icon" aria-hidden="true">
          <Icon />
        </span>
        <span>
          <strong>{title}</strong>
          <small>{locked ? "Noch nicht freigegeben" : about}</small>
        </span>
        {locked ? <Lock aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
      </summary>
      <div className="device-part-body">
        {!locked && children}
        {needs.length > 0 && (
          <p className="device-note">
            {locked ? "Dafür stellst du unten bei den Freigaben " : "Für den Rest stellst du "}
            {needs.join(" und ")}.
          </p>
        )}
      </div>
    </details>
  );
}

const Chips = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="device-chips" role="group" aria-label={label}>
    {children}
  </div>
);

function Sound({ device, run }: { device: MiraGatewayDevice; run: RunOnDevice }) {
  const { busy, answer, ask } = useRun(run);
  const [volume, setVolume] = useState<number | null>(null);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  // Android takes a value in percent, Windows only knows louder and quieter.
  const android = device.platform === "android";
  return (
    <Part
      icon={Volume2}
      title="Ton"
      about="Lauter, leiser oder stumm"
      device={device}
      tools={["audio.lautstaerke", "audio.stummschalten"]}
      open
    >
      {android && (
        <label className="device-volume">
          <span>
            Lautstärke <b>{volume === null ? "Noch nicht gewählt" : `${volume} %`}</b>
          </span>
          <input
            type="range"
            aria-label="Lautstärke"
            min={0}
            max={100}
            step={5}
            value={volume ?? 50}
            data-unset={volume === null || undefined}
            aria-valuetext={volume === null ? "Noch nicht gewählt" : `${volume} Prozent`}
            onChange={(event) => {
              const next = Number(event.target.value);
              setVolume(next);
              // Only where the slider comes to rest, not every step on the way.
              window.clearTimeout(timer.current);
              timer.current = window.setTimeout(
                () => void ask("audio.lautstaerke", { volumePercent: next }),
                450,
              );
            }}
          />
        </label>
      )}
      <Chips label="Ton">
        {!android && (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => void ask("audio.lautstaerke", { direction: "down", steps: 3 })}
            >
              <Volume1 aria-hidden="true" /> Leiser
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void ask("audio.lautstaerke", { direction: "up", steps: 3 })}
            >
              <Volume2 aria-hidden="true" /> Lauter
            </button>
          </>
        )}
        {android ? (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => void ask("audio.stummschalten", { muted: true })}
            >
              <VolumeX aria-hidden="true" /> Stumm
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void ask("audio.stummschalten", { muted: false })}
            >
              <Volume2 aria-hidden="true" /> Ton an
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => void ask("audio.stummschalten", { muted: true })}
          >
            <VolumeX aria-hidden="true" /> Stumm an oder aus
          </button>
        )}
      </Chips>
      <Answer busy={busy} answer={answer} />
    </Part>
  );
}

type OpenWindow = { handle: string; processId: number; title: string };
const isWindow = (row: DeviceRow): row is OpenWindow =>
  typeof row.handle === "string" &&
  typeof row.processId === "number" &&
  typeof row.title === "string";
type Program = { id: number; name: string; window: string };
const isProgram = (row: DeviceRow): row is Program =>
  typeof row.id === "number" && typeof row.name === "string" && typeof row.window === "string";

const CutNote = () => (
  <p className="device-note">Das Gerät hat nur den Anfang der Liste geschickt.</p>
);

function Programs({ device, run }: { device: MiraGatewayDevice; run: RunOnDevice }) {
  const { busy, answer, ask, quiet } = useRun(run);
  const can = (tool: DeviceTool) => deviceAllows(device.permissions, tool);
  const [windows, setWindows] = useState<{ rows: OpenWindow[]; cut: boolean } | null>(null);
  const [programs, setPrograms] = useState<{ rows: Program[]; cut: boolean } | null>(null);
  const [closing, setClosing] = useState<{ id: number; name: string } | null>(null);
  const [number, setNumber] = useState("");

  const showWindows = async () => {
    const list = readRows((await ask("fenster.liste")).detail);
    if (!list) return;
    setWindows({ rows: list.rows.filter(isWindow), cut: list.cut });
    setPrograms(null);
    quiet();
  };
  const showPrograms = async () => {
    const list = readRows((await ask("programme.liste")).detail);
    if (!list) return;
    setPrograms({ rows: list.rows.filter(isProgram), cut: list.cut });
    setWindows(null);
    quiet();
  };
  const close = async (id: number) => {
    setClosing(null);
    setNumber("");
    const result = await ask("programme.beenden", { processId: id }, true);
    if (!result.ok) return;
    setWindows(
      (list) => list && { ...list, rows: list.rows.filter((row) => row.processId !== id) },
    );
    setPrograms((list) => list && { ...list, rows: list.rows.filter((row) => row.id !== id) });
  };
  const askToClose = (id: number, name: string) => (
    <ConfirmStep
      open
      question={`„${name}“ schließen? Nicht Gespeichertes kann verloren gehen.`}
      yes="Ja, schließen"
      busy={busy}
      onYes={() => void close(id)}
      onNo={() => setClosing(null)}
    />
  );
  const withWindow = programs?.rows.filter((row) => row.window) ?? [];
  const pid = Number(number);

  return (
    <Part
      icon={AppWindow}
      title="Programme und Fenster"
      about="Öffnen, wechseln und schließen"
      device={device}
      tools={[
        "programme.starten",
        "programme.liste",
        "programme.beenden",
        "fenster.liste",
        "fenster.fokussieren",
      ]}
      open
    >
      {can("programme.starten") && (
        <>
          <h3>Programm öffnen</h3>
          <Chips label="Programm öffnen">
            {DEVICE_APPS.map(([app, name]) => (
              <button
                key={app}
                type="button"
                disabled={busy}
                onClick={() => void ask("programme.starten", { app })}
              >
                {name}
              </button>
            ))}
          </Chips>
        </>
      )}
      {(can("fenster.liste") || can("programme.liste")) && (
        <>
          <h3>Was gerade offen ist</h3>
          <Chips label="Was gerade offen ist">
            {can("fenster.liste") && (
              <button
                type="button"
                disabled={busy}
                aria-pressed={windows !== null}
                onClick={() => void showWindows()}
              >
                Fenster zeigen
              </button>
            )}
            {can("programme.liste") && (
              <button
                type="button"
                disabled={busy}
                aria-pressed={programs !== null}
                onClick={() => void showPrograms()}
              >
                Programme zeigen
              </button>
            )}
          </Chips>
        </>
      )}
      <Answer busy={busy} answer={answer} />
      {windows && (
        <ul className="device-rows" aria-label="Offene Fenster">
          {windows.rows.map((row) => (
            <li key={row.handle}>
              <AppWindow aria-hidden="true" />
              <span>{row.title}</span>
              {(can("fenster.fokussieren") || can("programme.beenden")) && (
                <DropdownMenu>
                  <DropdownMenuTrigger
                    className="device-more"
                    disabled={busy}
                    aria-label={`Mehr zu ${row.title}`}
                  >
                    <MoreHorizontal aria-hidden="true" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {can("fenster.fokussieren") &&
                      (
                        [
                          ["fenster.fokussieren", "Nach vorn holen"],
                          ["fenster.maximieren", "Ganz groß"],
                          ["fenster.minimieren", "Verkleinern"],
                        ] as const
                      ).map(([tool, name]) => (
                        <DropdownMenuItem
                          key={tool}
                          onSelect={() => void ask(tool, { handle: row.handle })}
                        >
                          {name}
                        </DropdownMenuItem>
                      ))}
                    {can("programme.beenden") && (
                      <DropdownMenuItem
                        onSelect={() => setClosing({ id: row.processId, name: row.title })}
                      >
                        Schließen …
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              {closing?.id === row.processId && askToClose(row.processId, closing.name)}
            </li>
          ))}
          {!windows.rows.length && <li>Kein Fenster ist offen.</li>}
        </ul>
      )}
      {windows?.cut && <CutNote />}
      {programs && (
        <>
          <ul className="device-rows" aria-label="Offene Programme">
            {withWindow.map((row) => (
              <li key={row.id}>
                <AppWindow aria-hidden="true" />
                <span>
                  {row.window}
                  <small>{row.name}</small>
                </span>
                {can("programme.beenden") && (
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`${row.window} schließen`}
                    onClick={() => setClosing({ id: row.id, name: row.window })}
                  >
                    Schließen
                  </button>
                )}
                {closing?.id === row.id && askToClose(row.id, closing.name)}
              </li>
            ))}
            {!withWindow.length && <li>Kein Programm mit Fenster in der Liste.</li>}
          </ul>
          {programs.rows.length > withWindow.length && (
            <p className="device-note">
              {programs.rows.length - withWindow.length} weitere laufen ohne Fenster im Hintergrund.
            </p>
          )}
          {programs.cut && <CutNote />}
          {programs.cut && can("programme.beenden") && (
            <form
              className="device-form"
              onSubmit={(event) => {
                event.preventDefault();
                setClosing({ id: pid, name: `Programm ${pid}` });
              }}
            >
              <label>
                Fehlt eins? Seine Nummer steht im Task-Manager unter „PID“.
                <input
                  inputMode="numeric"
                  value={number}
                  onChange={(event) => setNumber(event.target.value.replace(/\D/g, "").slice(0, 9))}
                />
              </label>
              {closing?.id === pid && pid > 0 ? (
                askToClose(pid, closing.name)
              ) : (
                <button type="submit" disabled={busy || pid < 1}>
                  Schließen …
                </button>
              )}
            </form>
          )}
        </>
      )}
    </Part>
  );
}

type Entry = { name: string; type: string };
const isEntry = (row: DeviceRow): row is Entry =>
  typeof row.name === "string" && typeof row.type === "string";
type FileTask =
  | { kind: "rename"; path: string; name: string }
  | { kind: "move"; path: string; name: string; root: DeviceFolder }
  | { kind: "write"; name: string; content: string };

function FolderChoice({
  label,
  value,
  disabled = false,
  onChange,
}: {
  label: string;
  value: DeviceFolder | null;
  disabled?: boolean;
  onChange: (root: DeviceFolder) => void;
}) {
  return (
    <Chips label={label}>
      {DEVICE_FOLDERS.map(([id, name]) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          disabled={disabled}
          onClick={() => onChange(id)}
        >
          {name}
        </button>
      ))}
    </Chips>
  );
}

function Files({ device, run }: { device: MiraGatewayDevice; run: RunOnDevice }) {
  const { busy, answer, ask, isBusy, quiet } = useRun(run);
  const can = (tool: DeviceTool) => deviceAllows(device.permissions, tool);
  const [root, setRoot] = useState<DeviceFolder | null>(null);
  const [path, setPath] = useState("");
  const [entries, setEntries] = useState<{ rows: Entry[]; cut: boolean } | null>(null);
  const [text, setText] = useState<{ name: string; content: string } | null>(null);
  const [task, setTask] = useState<FileTask | null>(null);
  const [sure, setSure] = useState(false);
  const [typed, setTyped] = useState("");

  // A file list or confirmed change must stay bound to the folder that requested it.
  const browse = async (nextRoot: DeviceFolder, nextPath: string) => {
    if (isBusy()) return;
    setTask(null);
    setText(null);
    setRoot(nextRoot);
    setPath(nextPath);
    setEntries(null);
    if (!can("dateien.auflisten")) return;
    const result = await ask("dateien.auflisten", { root: nextRoot, path: nextPath });
    const list = result.ok ? readRows(result.detail) : null;
    if (!list) return;
    setEntries({ rows: list.rows.filter(isEntry), cut: list.cut });
    quiet();
  };
  const read = async (file: string) => {
    if (isBusy() || !root) return;
    setTask(null);
    setText(null);
    const result = await ask("dateien.lesen", { root, path: file });
    if (!result.ok) return;
    setText({ name: file.split("/").at(-1) ?? file, content: result.detail ?? "" });
    quiet();
  };
  const finish = async () => {
    if (!task || !root || isBusy() || !sure) return;
    const result =
      task.kind === "rename"
        ? await ask(
            "dateien.umbenennen",
            { root, path: task.path, newName: task.name.trim() },
            true,
          )
        : task.kind === "move"
          ? await ask(
              "dateien.verschieben",
              {
                sourceRoot: root,
                sourcePath: task.path,
                destinationRoot: task.root,
                destinationPath: task.name.trim(),
              },
              true,
            )
          : await ask(
              "dateien.schreiben",
              { root, path: joinPath(path, task.name.trim()), content: task.content },
              true,
            );
    setSure(false);
    if (result.ok) await browse(root, path);
  };
  const begin = (next: FileTask | null) => {
    setSure(false);
    setTask(next);
  };
  const place = DEVICE_FOLDERS.find(([id]) => id === root)?.[1];

  return (
    <Part
      icon={FolderOpen}
      title="Dateien"
      about="Desktop, Dokumente und Downloads"
      device={device}
      tools={["dateien.auflisten", "dateien.schreiben"]}
    >
      <FolderChoice
        label="Ordner"
        value={root}
        disabled={busy}
        onChange={(next) => void browse(next, "")}
      />
      {root && path && (
        <p className="device-path">
          <button type="button" disabled={busy} onClick={() => void browse(root, parentPath(path))}>
            <Undo2 aria-hidden="true" /> Zurück
          </button>
          <span>
            {place} / {path.split("/").join(" / ")}
          </span>
        </p>
      )}
      <Answer busy={busy} answer={answer} />
      {entries && (
        <ul className="device-rows" aria-label={`Inhalt von ${path || place}`}>
          {entries.rows.map((entry) => {
            const full = joinPath(path, entry.name);
            const folder = entry.type === "folder";
            return (
              <li key={entry.name}>
                <button
                  type="button"
                  className="device-entry"
                  disabled={busy}
                  onClick={() => void (folder ? browse(root!, full) : read(full))}
                >
                  {folder ? <Folder aria-hidden="true" /> : <FileIcon aria-hidden="true" />}
                  <span>{entry.name}</span>
                </button>
                {can("dateien.umbenennen") && (
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      className="device-more"
                      disabled={busy}
                      aria-label={`Mehr zu ${entry.name}`}
                    >
                      <MoreHorizontal aria-hidden="true" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem
                        onSelect={() => begin({ kind: "rename", path: full, name: entry.name })}
                      >
                        Umbenennen …
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() =>
                          begin({ kind: "move", path: full, name: entry.name, root: root! })
                        }
                      >
                        Verschieben …
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </li>
            );
          })}
          {!entries.rows.length && <li>Hier liegt nichts.</li>}
        </ul>
      )}
      {entries?.cut && <CutNote />}
      {text && (
        <figure className="device-text">
          <figcaption>
            <strong>{text.name}</strong>
            <button type="button" onClick={() => setText(null)}>
              Schließen
            </button>
          </figcaption>
          <pre tabIndex={0}>{text.content || "Die Datei ist leer."}</pre>
          {text.content.length >= 500 && (
            <p className="device-note">Das Gerät schickt nur die ersten 500 Zeichen.</p>
          )}
        </figure>
      )}
      {root && can("dateien.auflisten") && entries?.cut && (
        <form
          className="device-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (typed.trim()) void browse(root, joinPath(path, typed.trim()));
          }}
        >
          <label>
            Fehlt etwas? Schreib den Namen, so wie er am Gerät heißt.
            <LineField
              value={typed}
              maxLength={200}
              onChange={(event) => setTyped(event.target.value)}
            />
          </label>
          <Chips label="Öffnen als">
            <button type="submit" disabled={busy || !typed.trim()}>
              Ordner öffnen
            </button>
            <button
              type="button"
              disabled={busy || !typed.trim()}
              onClick={() => void read(joinPath(path, typed.trim()))}
            >
              Datei lesen
            </button>
          </Chips>
        </form>
      )}
      {root && can("dateien.schreiben") && !task && (
        <Chips label="Neu">
          <button
            type="button"
            disabled={busy}
            onClick={() => begin({ kind: "write", name: "notiz.txt", content: "" })}
          >
            Neue Textdatei …
          </button>
        </Chips>
      )}
      {task && (
        <form
          className="device-form"
          onSubmit={(event) => {
            event.preventDefault();
            setSure(true);
          }}
        >
          <h3>
            {task.kind === "rename"
              ? "Umbenennen"
              : task.kind === "move"
                ? "Verschieben"
                : `Neue Textdatei in ${path || place}`}
          </h3>
          {task.kind === "move" && (
            <FolderChoice
              label="Wohin"
              value={task.root}
              disabled={busy}
              onChange={(next) => begin({ ...task, root: next })}
            />
          )}
          <label>
            {task.kind === "move" ? "Ort und Name im neuen Ordner" : "Name"}
            <LineField
              value={task.name}
              disabled={busy}
              required
              maxLength={task.kind === "rename" ? 120 : 300}
              onChange={(event) => begin({ ...task, name: event.target.value })}
            />
          </label>
          {task.kind === "write" && (
            <label>
              Inhalt
              <textarea
                value={task.content}
                disabled={busy}
                required
                maxLength={16_384}
                onChange={(event) => begin({ ...task, content: event.target.value })}
              />
            </label>
          )}
          {sure ? (
            <ConfirmStep
              open
              question={
                task.kind === "write"
                  ? `„${task.name.trim()}“ auf ${device.name} anlegen?`
                  : `„${task.path.split("/").at(-1)}“ auf ${device.name} wirklich ändern?`
              }
              yes={task.kind === "write" ? "Ja, anlegen" : "Ja, ändern"}
              busy={busy}
              onYes={() => void finish()}
              onNo={() => setSure(false)}
            />
          ) : (
            <Chips label="Auswahl">
              <button type="submit" data-main disabled={busy || !task.name.trim()}>
                Weiter
              </button>
              <button type="button" disabled={busy} onClick={() => begin(null)}>
                Abbrechen
              </button>
            </Chips>
          )}
        </form>
      )}
    </Part>
  );
}

function Input({ device, run }: { device: MiraGatewayDevice; run: RunOnDevice }) {
  const { busy, answer, ask } = useRun(run);
  const [text, setText] = useState("");
  const [x, setX] = useState("");
  const [y, setY] = useState("");
  const mouse = (args: Record<string, unknown>) =>
    void ask("eingabe.maus", { x: Number(x), y: Number(y), ...args });
  const nowhere = busy || !x || !y;
  const digits = (value: string) => value.replace(/\D/g, "").slice(0, 4);
  return (
    <Part
      icon={Keyboard}
      title="Tastatur und Maus"
      about="Tippen, Tasten drücken und klicken"
      device={device}
      tools={["eingabe.tastatur", "eingabe.maus"]}
    >
      <form
        className="device-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (text) void ask("eingabe.tastatur", { text }).then(({ ok }) => ok && setText(""));
        }}
      >
        <label>
          Text für das Fenster, das vorn ist
          <textarea
            value={text}
            maxLength={500}
            onChange={(event) => setText(event.target.value)}
          />
        </label>
        <button type="submit" data-main disabled={busy || !text}>
          Dort eintippen
        </button>
      </form>
      <h3>Tasten</h3>
      <Chips label="Tasten">
        {DEVICE_KEYS.map(([key, name]) => (
          <button
            key={key}
            type="button"
            disabled={busy}
            onClick={() => void ask("eingabe.tastatur", { key })}
          >
            {name}
          </button>
        ))}
      </Chips>
      <h3>Maus</h3>
      <div className="device-point">
        <label>
          Von links
          <input
            inputMode="numeric"
            placeholder="500"
            value={x}
            onChange={(event) => setX(digits(event.target.value))}
          />
        </label>
        <label>
          Von oben
          <input
            inputMode="numeric"
            placeholder="300"
            value={y}
            onChange={(event) => setY(digits(event.target.value))}
          />
        </label>
      </div>
      <Chips label="Maus">
        <button
          type="button"
          disabled={nowhere}
          onClick={() => mouse({ action: "click", button: "left" })}
        >
          Klicken
        </button>
        <button
          type="button"
          disabled={nowhere}
          onClick={() => mouse({ action: "click", button: "right" })}
        >
          Rechtsklick
        </button>
        <button
          type="button"
          disabled={nowhere}
          onClick={() => mouse({ action: "click", button: "middle" })}
        >
          Mittlere Taste
        </button>
        <button type="button" disabled={nowhere} onClick={() => mouse({ action: "move" })}>
          Nur bewegen
        </button>
      </Chips>
      <p className="device-note">Gezählt wird in Bildpunkten von der Ecke oben links.</p>
      <Answer busy={busy} answer={answer} />
    </Part>
  );
}

function System({ device, run }: { device: MiraGatewayDevice; run: RunOnDevice }) {
  const { busy, answer, ask } = useRun(run);
  const [sure, setSure] = useState(false);
  const can = (tool: DeviceTool) => deviceAllows(device.permissions, tool);
  return (
    <Part
      icon={Settings2}
      title="Windows"
      about="Einstellungen öffnen und ausschalten"
      device={device}
      tools={["einstellungen.oeffnen", "einstellungen.herunterfahren"]}
    >
      <h3>Einstellungen dort öffnen</h3>
      <Chips label="Einstellungen dort öffnen">
        {DEVICE_SETTINGS.map(([page, name]) => (
          <button
            key={page}
            type="button"
            disabled={busy}
            onClick={() => void ask("einstellungen.oeffnen", { page })}
          >
            {name}
          </button>
        ))}
      </Chips>
      <h3>Ausschalten</h3>
      {can("einstellungen.herunterfahren") && (
        <ConfirmStep
          open={sure}
          ask="Herunterfahren …"
          question={`${device.name} in 60 Sekunden herunterfahren? Bis dahin kannst du es abbrechen.`}
          yes="Ja, herunterfahren"
          busy={busy}
          onAsk={() => setSure(true)}
          onYes={() => {
            setSure(false);
            void ask("einstellungen.herunterfahren", {}, true);
          }}
          onNo={() => setSure(false)}
        />
      )}
      <Chips label="Herunterfahren abbrechen">
        <button
          type="button"
          disabled={busy}
          onClick={() => void ask("einstellungen.abbrechen-herunterfahren")}
        >
          Herunterfahren abbrechen
        </button>
      </Chips>
      <Answer busy={busy} answer={answer} />
    </Part>
  );
}

/** What can be done on a device that is connected right now. */
export function DeviceRemote({ device, run }: { device: MiraGatewayDevice; run: RunOnDevice }) {
  return (
    <div className="device-parts">
      <div>
        <Sound device={device} run={run} />
        {device.platform === "windows" && <Programs device={device} run={run} />}
      </div>
      {device.platform === "windows" && (
        <div>
          <Files device={device} run={run} />
          <Input device={device} run={run} />
          <System device={device} run={run} />
        </div>
      )}
    </div>
  );
}
