import "@/components/devices/devices.css";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  Laptop,
  MonitorPlay,
  OctagonX,
  Plus,
  RefreshCw,
  Smartphone,
  Tablet,
  type LucideIcon,
} from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { AppPageHeader } from "@/components/alo/AppPageHeader";
import { LoadProblem, LoadWaiting } from "@/components/alo/LoadProblem";
import { ConfirmStep } from "@/components/devices/ConfirmStep";
import { DevicePairing, type PairingCode } from "@/components/devices/DevicePairing";
import { DevicePermissions } from "@/components/devices/DevicePermissions";
import { DeviceRemote, type RunOnDevice } from "@/components/devices/DeviceRemote";
import { deviceAllows, deviceReason, readDispatch, readInfo } from "@/lib/device-actions";
import { describeFailure } from "@/lib/failure-text";
import {
  miraDeviceControlMutation,
  miraDeviceControlState,
  miraDeviceScreenFrame,
} from "@/lib/mira-device-control.functions";
import type {
  MiraDeviceControlMutationRequest,
  MiraDeviceControlMutationResponse,
} from "@/lib/mira-device-control.functions";
import {
  MIRA_PLATFORM_LABELS,
  type MiraDeviceCapability,
  type MiraDevicePlatform,
  type MiraPermissionLevel,
} from "@/lib/mira-device-control";
import type {
  MiraGatewayActivity,
  MiraGatewayDevice,
  MiraGatewaySnapshot,
} from "@/lib/mira-device-control.server";

const EMPTY_SNAPSHOT: MiraGatewaySnapshot = {
  configured: false,
  reachable: false,
  devices: [],
  activity: [],
  emergencyStopActive: false,
};

const PICTURES: Record<MiraDevicePlatform, LucideIcon> = {
  android: Smartphone,
  windows: Laptop,
  ipad: Tablet,
};
const deviceState = (device: MiraGatewayDevice) =>
  device.revokedAt ? "Entkoppelt" : device.online ? "Verbunden" : "Offline";

/** Every look at the devices is three requests, and the gateway allows sixty a minute. */
const SETTLE_MS = 4000;
const PAIRING_LOOK_MS = 6000;

type Frame = { frameBase64: string; capturedAt: string };

export function MiraDevicesPage() {
  const [snapshot, setSnapshot] = useState<MiraGatewaySnapshot>(EMPTY_SNAPSHOT);
  /** Before the first answer the empty snapshot says nothing about devices or their setup. */
  const [known, setKnown] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [pairing, setPairing] = useState<PairingCode | null>(null);
  const [confirmStop, setConfirmStop] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [screen, setScreen] = useState<{ deviceId: string; sessionId: string } | null>(null);
  const [frame, setFrame] = useState<Frame | null>(null);
  const [frameError, setFrameError] = useState<string | null>(null);

  const loadState = useServerFn(miraDeviceControlState);
  const loadScreenFrame = useServerFn(miraDeviceScreenFrame) as unknown as (options: {
    data: { deviceId: string };
  }) => Promise<{
    active: boolean;
    sessionId: string | null;
    frameBase64: string | null;
    capturedAt: string | null;
  }>;
  const mutate = useServerFn(miraDeviceControlMutation) as unknown as (options: {
    data: MiraDeviceControlMutationRequest;
  }) => Promise<MiraDeviceControlMutationResponse>;

  const take = useCallback((next: MiraGatewaySnapshot) => {
    setSnapshot(next);
    setKnown(true);
    setSelectedId((id) =>
      next.devices.some((device) => device.deviceId === id)
        ? id
        : (next.devices[0]?.deviceId ?? null),
    );
  }, []);
  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const next = await loadState();
      take(next);
      setError(next.configured && !next.reachable ? null : (next.message ?? null));
    } catch (cause) {
      setError(describeFailure(cause, "Deine Geräte konnten nicht geladen werden."));
    } finally {
      setLoading(false);
    }
  }, [loadState, take]);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  /** After a row of actions one look is enough. */
  const settle = useRef(0);
  const lookLater = useCallback(() => {
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(
      () =>
        void loadState().then(
          (next) => next.reachable && take(next),
          () => {},
        ),
      SETTLE_MS,
    );
  }, [loadState, take]);
  useEffect(() => () => window.clearTimeout(settle.current), []);

  const selected = snapshot.devices.find((device) => device.deviceId === selectedId) ?? null;

  // While a code waits to be typed in, the new device appears by itself.
  const before = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!pairing) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible" || Date.parse(pairing.expiresAt) < Date.now())
        return;
      void loadState().then(
        (next) => {
          if (!next.reachable) return;
          take(next);
          const added = next.devices.find((device) => !before.current.has(device.deviceId));
          if (!added) return;
          setPairing(null);
          setAdding(false);
          setSelectedId(added.deviceId);
          setMessage(`${added.name} ist gekoppelt. Gib unten frei, was Mira dort darf.`);
        },
        () => {},
      );
    }, PAIRING_LOOK_MS);
    return () => window.clearInterval(timer);
  }, [pairing, loadState, take]);

  useEffect(() => {
    if (!screen) return;
    let cancelled = false;
    let polling = false;
    const poll = async () => {
      if (polling || cancelled) return;
      polling = true;
      try {
        const next = await loadScreenFrame({ data: { deviceId: screen.deviceId } });
        if (cancelled) return;
        if (!next.active || next.sessionId !== screen.sessionId) {
          setScreen(null);
          setFrame(null);
          return;
        }
        if (next.frameBase64 && next.capturedAt) {
          setFrame({ frameBase64: next.frameBase64, capturedAt: next.capturedAt });
          setFrameError(null);
        } else setFrame(null);
      } catch (cause) {
        if (cancelled) return;
        setFrame(null);
        setFrameError(describeFailure(cause, "Das Bild konnte nicht geladen werden."));
      } finally {
        polling = false;
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 1500);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [loadScreenFrame, screen]);

  async function perform(data: MiraDeviceControlMutationRequest, done?: string) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const result = await mutate({ data });
      if (result.action !== "pairing-code" && result.ok === false) {
        setError(deviceReason(result.reason));
        return null;
      }
      if (done) setMessage(done);
      return result;
    } catch (cause) {
      setError(describeFailure(cause, "Das hat gerade nicht geklappt."));
      return null;
    } finally {
      setBusy(false);
    }
  }
  const change = async (data: MiraDeviceControlMutationRequest, done?: string) => {
    if (await perform(data, done)) await refresh();
  };

  const pair = async (name: string, platform: MiraDevicePlatform) => {
    before.current = new Set(snapshot.devices.map((device) => device.deviceId));
    const result = await perform({ action: "pairing-code", name, platform });
    if (result?.action !== "pairing-code") return;
    setPairing({
      code: result.code,
      expiresAt: result.expiresAt,
      gatewayUrl: snapshot.gatewayUrl ?? "",
      deviceName: result.deviceName,
      platform: result.platform,
    });
  };

  const runOn =
    (deviceId: string): RunOnDevice =>
    async (toolId, args = {}, confirmation = false) => {
      try {
        const result = await mutate({
          data: { action: "dispatch", deviceId, toolId, args, confirmation },
        });
        if (result.action !== "dispatch") throw new Error();
        return readDispatch(result);
      } catch (cause) {
        const text = describeFailure(cause, "Das hat gerade nicht geklappt.");
        return { ok: false, text, detail: null };
      } finally {
        lookLater();
      }
    };

  const showScreen = async (deviceId: string, active: boolean) => {
    const result = await perform({ action: "screen", deviceId, active });
    if (!active) {
      setScreen(null);
      setFrame(null);
    } else if (result?.action === "screen" && result.ok === true && result.sessionId) {
      setFrame(null);
      setFrameError(null);
      setScreen({ deviceId, sessionId: result.sessionId });
    }
  };

  const stopped = snapshot.emergencyStopActive;
  // The stop is there as soon as there is anything it could stop, or while it is active.
  const canStop = snapshot.reachable && (snapshot.devices.length > 0 || stopped);
  const ready = known && snapshot.reachable;
  const pairingOpen = ready && (adding || snapshot.devices.length === 0);

  return (
    <main className="mira-devices">
      <AppPageHeader
        title="Geräte"
        subtitle="Android und Windows mit Mira verbinden"
        actions={
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={loading || busy}
            className="alo-page-header-button disabled:opacity-50"
            aria-label={loading ? "Status wird aktualisiert" : "Status aktualisieren"}
            title="Status aktualisieren"
          >
            <RefreshCw
              size={18}
              className={loading ? "motion-safe:animate-spin" : undefined}
              aria-hidden="true"
            />
          </button>
        }
      />

      {!known &&
        (loading ? (
          <LoadWaiting onRetry={() => void refresh()}>Deine Geräte werden geladen …</LoadWaiting>
        ) : (
          <LoadProblem onRetry={() => void refresh()}>{error}</LoadProblem>
        ))}
      {known && !snapshot.configured && (
        <Welcome title="Noch keine Geräteverbindung">
          Geräte lassen sich in diesem Alo noch nicht verbinden, dafür fehlt die Einrichtung durch
          den Betreiber. Danach geht hier das:
        </Welcome>
      )}
      {known && snapshot.configured && !snapshot.reachable && (
        <LoadProblem onRetry={() => void refresh()}>
          {snapshot.message ?? "Die Verbindung zu deinen Geräten ist gerade nicht erreichbar."}
        </LoadProblem>
      )}
      {ready && error && (
        <p role="alert" className="device-message" data-bad>
          {error}
        </p>
      )}
      <p role="status" className="device-message" hidden={!message}>
        {message}
      </p>

      {canStop && (
        <section className="device-stop" data-active={stopped || undefined} aria-label="Not-Aus">
          <OctagonX aria-hidden="true" />
          <div>
            <h2 id="mira-stop" tabIndex={-1}>
              {stopped ? "Not-Aus ist aktiv" : "Not-Aus"}
            </h2>
            <p>
              {stopped
                ? "Kein Gerät führt gerade etwas aus."
                : "Stoppt sofort alles auf allen Geräten."}
            </p>
          </div>
          {stopped ? (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void change(
                  { action: "not-aus", active: false, reason: "Manuell zurückgesetzt" },
                  "Der Not-Aus ist zurückgesetzt. Deine Geräte machen nichts von allein weiter.",
                )
              }
            >
              Zurücksetzen
            </button>
          ) : (
            <ConfirmStep
              open={confirmStop}
              ask="Alles stoppen"
              question="Wirklich alle Geräte stoppen?"
              yes="Ja, alle Geräte stoppen"
              busy={busy}
              onAsk={() => setConfirmStop(true)}
              onNo={() => setConfirmStop(false)}
              onYes={() => {
                setConfirmStop(false);
                void change({ action: "not-aus", active: true, reason: "Vom Nutzer ausgelöst" });
              }}
            />
          )}
        </section>
      )}

      {ready && snapshot.devices.length === 0 && (
        <Welcome title="Verbinde dein erstes Gerät">
          Danach bedienst du es von hier aus. Was erlaubt ist, bestimmst du selbst:
        </Welcome>
      )}

      {snapshot.devices.length > 0 && (
        <section aria-labelledby="mira-list">
          <h2 id="mira-list" tabIndex={-1} className="sr-only">
            Deine Geräte
          </h2>
          <ul className="device-picks" data-rise>
            {snapshot.devices.map((device) => {
              const Picture = PICTURES[device.platform];
              return (
                <li key={device.deviceId}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(device.deviceId)}
                    aria-pressed={selectedId === device.deviceId}
                    data-online={device.online || undefined}
                  >
                    <Picture aria-hidden="true" />
                    <strong>{device.name}</strong>
                    <small>{deviceState(device)}</small>
                  </button>
                </li>
              );
            })}
            {ready && !adding && (
              <li>
                <button type="button" data-new onClick={() => setAdding(true)}>
                  <Plus aria-hidden="true" />
                  <strong>Neues Gerät</strong>
                  <small>Koppeln</small>
                </button>
              </li>
            )}
          </ul>
        </section>
      )}

      {pairingOpen && (
        <DevicePairing
          pairing={pairing}
          busy={busy}
          onPair={(name, platform) => void pair(name, platform)}
          onClose={
            snapshot.devices.length
              ? () => {
                  setAdding(false);
                  setPairing(null);
                }
              : null
          }
        />
      )}

      {selected && (
        <Device
          key={selected.deviceId}
          device={selected}
          busy={busy}
          stopped={stopped}
          run={runOn(selected.deviceId)}
          screen={screen?.deviceId === selected.deviceId ? { frame, error: frameError } : null}
          onScreen={(active) => void showScreen(selected.deviceId, active)}
          onPermission={(capability, level) =>
            void change({
              action: "permissions",
              deviceId: selected.deviceId,
              permissions: { ...selected.permissions, [capability]: level },
            })
          }
          onRevoke={() =>
            void change(
              {
                action: "revoke",
                deviceId: selected.deviceId,
                reason: "Vom Nutzer widerrufen",
              },
              `${selected.name} ist entkoppelt.`,
            )
          }
        />
      )}

      {snapshot.activity.length > 0 && (
        <details className="device-card device-log">
          <summary>
            <h2 id="mira-log">Was zuletzt passiert ist</h2>
            <ChevronDown aria-hidden="true" />
          </summary>
          <ol>
            {snapshot.activity.slice(0, 30).map((entry) => (
              <ActivityRow
                key={entry.id}
                entry={entry}
                name={snapshot.devices.find(({ deviceId }) => deviceId === entry.deviceId)?.name}
              />
            ))}
          </ol>
        </details>
      )}
    </main>
  );
}

function Welcome({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="device-welcome">
      <div aria-hidden="true">
        <Smartphone />
        <i />
        <Laptop />
      </div>
      <h2>{title}</h2>
      <p>{children}</p>
      <dl>
        <div>
          <dt>Android</dt>
          <dd>Akku und Status sehen, Lautstärke ändern, stumm schalten</dd>
        </div>
        <div>
          <dt>Windows</dt>
          <dd>Programme öffnen, Dateien finden, tippen, Bildschirm ansehen</dd>
        </div>
      </dl>
    </section>
  );
}

function Device({
  device,
  busy,
  stopped,
  run,
  screen,
  onScreen,
  onPermission,
  onRevoke,
}: {
  device: MiraGatewayDevice;
  busy: boolean;
  stopped: boolean;
  run: RunOnDevice;
  screen: { frame: Frame | null; error: string | null } | null;
  onScreen: (active: boolean) => void;
  onPermission: (capability: MiraDeviceCapability, level: MiraPermissionLevel) => void;
  onRevoke: () => void;
}) {
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [info, setInfo] = useState<[string, string][]>([]);
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  const Picture = PICTURES[device.platform];
  const working = device.online && !stopped;

  const look = async () => {
    setAsking(true);
    setNote(null);
    const answer = await run("status.info");
    if (!here.current) return;
    setAsking(false);
    const pairs = answer.ok ? readInfo(answer.detail) : [];
    setInfo(pairs);
    if (!pairs.length) setNote(answer.text);
  };

  return (
    <section className="device" aria-label={`${device.name} bedienen`}>
      <div className="device-card device-head" data-online={device.online || undefined}>
        <span className="device-picture" aria-hidden="true">
          <Picture />
        </span>
        <div>
          <h2>{device.name}</h2>
          <p>
            {MIRA_PLATFORM_LABELS[device.platform]} · {deviceState(device)}
          </p>
        </div>
        {working && deviceAllows(device.permissions, "status.info") && (
          <button
            type="button"
            className="device-look"
            disabled={asking}
            onClick={() => void look()}
          >
            {asking ? "Fragt nach …" : info.length ? "Neu abfragen" : "Zustand abfragen"}
          </button>
        )}
        {info.length > 0 && (
          <dl aria-live="polite">
            {info.map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        )}
        <p className="device-note" role="status" hidden={!note}>
          {note}
        </p>
        {!device.online && (
          <p className="device-note">
            {device.platform === "windows"
              ? "Schalte den PC ein und starte dort den „Mira Device Agent“."
              : "Öffne auf dem Gerät die App „Mira Geräte-Agent“."}{" "}
            Dann kannst du es hier wieder bedienen.
          </p>
        )}
      </div>

      {working &&
        device.platform === "windows" &&
        (device.permissions.bildschirm === "steuern" ||
          device.permissions.bildschirm === "kritisch") && (
          <Screen device={device} busy={busy} screen={screen} onScreen={onScreen} />
        )}
      {working && <DeviceRemote device={device} run={run} />}

      <DevicePermissions device={device} busy={busy} onChange={onPermission} />

      <details className="device-card device-about">
        <summary>
          <h3>Über dieses Gerät</h3>
          <ChevronDown aria-hidden="true" />
        </summary>
        <dl>
          <div>
            <dt>Gekoppelt</dt>
            <dd>{new Date(device.createdAt).toLocaleString("de-DE")}</dd>
          </div>
          <div>
            <dt>Version der App</dt>
            <dd>{device.agentVersion}</dd>
          </div>
          <div>
            <dt>Fingerabdruck</dt>
            <dd>
              <code>
                {device.fingerprint
                  .toUpperCase()
                  .match(/.{1,4}/g)
                  ?.join(" ") ?? "Unbekannt"}
              </code>
            </dd>
          </div>
        </dl>
        <p className="device-note">
          Der Fingerabdruck steht auch in der App auf dem Gerät. Stimmen beide überein, ist es
          wirklich deins.
        </p>
        <ConfirmStep
          open={confirmRevoke}
          ask="Gerät entkoppeln …"
          question={`${device.name} entkoppeln? Danach braucht es einen neuen Code.`}
          yes="Ja, entkoppeln"
          busy={busy}
          onAsk={() => setConfirmRevoke(true)}
          onNo={() => setConfirmRevoke(false)}
          onYes={() => {
            setConfirmRevoke(false);
            onRevoke();
          }}
        />
      </details>
    </section>
  );
}

function Screen({
  device,
  busy,
  screen,
  onScreen,
}: {
  device: MiraGatewayDevice;
  busy: boolean;
  screen: { frame: Frame | null; error: string | null } | null;
  onScreen: (active: boolean) => void;
}) {
  const frame = screen?.frame;
  // A transmission may still run from an earlier visit; then a new one does not start.
  const [tried, setTried] = useState(false);
  return (
    <section
      className="device-screen"
      data-live={screen ? true : undefined}
      aria-label="Bildschirm"
    >
      {screen ? (
        <>
          <p>
            <b>Live</b>
            {frame && <time>{new Date(frame.capturedAt).toLocaleTimeString("de-DE")}</time>}
          </p>
          {frame ? (
            <img
              src={`data:image/jpeg;base64,${frame.frameBase64}`}
              alt={`Bildschirm von ${device.name}`}
            />
          ) : (
            <span role="status">{screen.error ?? "Das erste Bild ist unterwegs …"}</span>
          )}
        </>
      ) : (
        <span>
          <MonitorPlay aria-hidden="true" />
          Sieh hier, was auf {device.name} gerade zu sehen ist.
        </span>
      )}
      <div>
        {!screen && (
          <button
            type="button"
            data-main
            disabled={busy}
            onClick={() => {
              setTried(true);
              onScreen(true);
            }}
          >
            Bildschirm ansehen
          </button>
        )}
        {(screen || tried) && (
          <button type="button" disabled={busy} onClick={() => onScreen(false)}>
            {screen ? "Beenden" : "Laufende Übertragung beenden"}
          </button>
        )}
      </div>
    </section>
  );
}

const KINDS: Record<string, string> = {
  aktion: "Aktion",
  ablehnung: "Abgelehnt",
  "not-aus": "Not-Aus",
  widerruf: "Entkoppelt",
  sitzung: "Bildschirm",
  kopplung: "Kopplung",
  verbindung: "Verbindung",
  berechtigung: "Freigabe",
};
const STATES: Record<string, string> = {
  ok: "erledigt",
  gesendet: "gesendet",
  error: "nicht geklappt",
  timeout: "keine Antwort",
  aktiviert: "aktiviert",
  deaktiviert: "zurückgesetzt",
  aufgebaut: "verbunden",
  getrennt: "getrennt",
  gekoppelt: "gekoppelt",
  "berechtigung-fehlt": "Freigabe fehlt",
  "screen-gestartet": "gestartet",
  "screen-beendet": "beendet",
};

function ActivityRow({ entry, name }: { entry: MiraGatewayActivity; name?: string }) {
  const state = entry.status && (STATES[entry.status] ?? entry.status);
  return (
    <li>
      <span>
        <strong>{KINDS[entry.kind] ?? entry.kind}</strong>
        {state && ` · ${state}`}
      </span>
      <small>
        {new Date(entry.at).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })}
        {name && ` · ${name}`}
        {entry.toolId && ` · ${entry.toolId}`}
      </small>
      {entry.detail && <p>{entry.detail}</p>}
    </li>
  );
}
