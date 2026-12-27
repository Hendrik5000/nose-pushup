// Alo-Fernbedienung Phase 1 (Alo 1.260): Dieses Gerät benennen, andere
// Alo-Geräte sehen und ihnen einen echten Alo-Bereich zuweisen.
// Ehrliche Grenze: Das steuert Alo (Deep-Link), nicht das Betriebssystem.

import { useCallback, useEffect, useRef, useState } from "react";
import { MonitorSmartphone, RefreshCw, Send } from "lucide-react";
import { toast } from "sonner";
import {
  ALO_REMOTE_ROUTES,
  getRemoteDeviceId,
  remoteDeviceDisplayName,
  setRemoteDeviceLabel,
  shortRemoteDeviceId,
  type RemoteDeviceSummary,
} from "@/lib/alo-remote";
import { listRemoteDevices, registerRemoteDevice, sendRemoteCommand } from "@/lib/remote.functions";
import { canSendRemoteCommand, retainRemoteTarget } from "@/lib/remote-device-selection";

const unavailableHint =
  "Die Alo-Fernbedienung ist gerade nicht verfügbar. Aktualisiere die Geräteliste später erneut.";

export function RemoteControlPanel() {
  const [deviceId, setDeviceId] = useState("");
  const [deviceName, setDeviceName] = useState("");
  const [labelDraft, setLabelDraft] = useState("");
  const [devices, setDevices] = useState<RemoteDeviceSummary[]>([]);
  const [available, setAvailable] = useState(true);
  const [loading, setLoading] = useState(true);
  const [targetId, setTargetId] = useState("");
  const [route, setRoute] = useState<string>(ALO_REMOTE_ROUTES[0]?.route ?? "/training");
  const [sending, setSending] = useState(false);
  const refreshEpoch = useRef(0);
  const canSend = canSendRemoteCommand(targetId, devices, { available, loading, sending });

  useEffect(() => {
    const id = getRemoteDeviceId();
    setDeviceId(id);
    const name = remoteDeviceDisplayName();
    setDeviceName(name);
    setLabelDraft(name);
  }, []);

  const refresh = useCallback(async () => {
    if (!deviceId) return;
    const epoch = ++refreshEpoch.current;
    setLoading(true);
    try {
      const result = await listRemoteDevices();
      if (epoch !== refreshEpoch.current) return;
      const others = result.available
        ? result.devices.filter((entry) => entry.deviceId !== deviceId)
        : [];
      setAvailable(result.available);
      setDevices(others);
      setTargetId((current) => retainRemoteTarget(current, others));
    } catch {
      if (epoch !== refreshEpoch.current) return;
      setAvailable(false);
      setDevices([]);
      setTargetId("");
    } finally {
      if (epoch === refreshEpoch.current) setLoading(false);
    }
  }, [deviceId]);

  useEffect(() => {
    void refresh();
    return () => {
      refreshEpoch.current += 1;
    };
  }, [refresh]);

  const announceDevice = useCallback(
    async (label: string) => {
      if (!deviceId || !label) return;
      try {
        const result = await registerRemoteDevice({ data: { deviceId, label } });
        if (!result.available || !result.ok) {
          if (!result.available) {
            setAvailable(false);
            setTargetId("");
          }
          return false;
        }
        await refresh();
        return true;
      } catch {
        return false;
      }
    },
    [deviceId, refresh],
  );

  const saveLabel = async () => {
    const saved = setRemoteDeviceLabel(labelDraft);
    const name = saved || remoteDeviceDisplayName();
    setLabelDraft(name);
    setDeviceName(name);
    const registered = await announceDevice(name);
    if (registered) toast.success("Geräte-Name lokal gespeichert und bei Alo angemeldet.");
    else toast.info("Name lokal gespeichert. Die Alo-Anmeldung konnte nicht bestätigt werden.");
  };

  const sendCommand = async () => {
    if (!canSend || !route) return;
    setSending(true);
    try {
      const result = await sendRemoteCommand({ data: { deviceId: targetId, route } });
      if (!result.available) {
        setAvailable(false);
        setTargetId("");
        toast.error(unavailableHint);
        return;
      }
      if (!result.ok) {
        toast.error("Befehl konnte nicht gespeichert werden.");
        return;
      }
      const label = ALO_REMOTE_ROUTES.find((entry) => entry.route === route)?.label ?? route;
      toast.success(
        result.pushed
          ? `Befehl hinterlegt: ${label} öffnen. Push angestoßen; Ausführung noch nicht bestätigt.`
          : `Befehl hinterlegt: ${label} öffnen. Ausführung noch nicht bestätigt.`,
      );
    } catch {
      toast.error(
        "Übertragung konnte nicht bestätigt werden. Bitte prüfe den Zustand vor einer Wiederholung.",
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div data-studio-detail="remote" className="flex flex-col gap-4 text-sm">
      <p className="text-muted-foreground">
        Öffne einen Alo-Bereich auf einem anderen angemeldeten Gerät. Alo muss dort im Vordergrund
        laufen. Eine Push-Mitteilung kann zusätzlich auf weiteren Geräten deines Kontos erscheinen.
        Das Betriebssystem selbst wird nicht gesteuert.
      </p>

      <div className="rounded-xl border border-border/70 bg-background/50 p-3">
        <div className="flex items-center gap-2 font-medium">
          <MonitorSmartphone aria-hidden="true" className="size-4" />
          Dieses Gerät: {deviceName || "…"}
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Kennung: {deviceId ? shortRemoteDeviceId(deviceId) : "…"}
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <label className="sr-only" htmlFor="alo-remote-label">
            Geräte-Name
          </label>
          <input
            id="alo-remote-label"
            value={labelDraft}
            onChange={(event) => setLabelDraft(event.target.value)}
            maxLength={40}
            placeholder="z. B. Handels-Handy"
            className="min-h-11 min-w-0 flex-1 rounded-2xl border border-border/70 bg-card/70 px-3"
          />
          <button
            type="button"
            onClick={() => void saveLabel()}
            className="min-h-11 rounded-full border border-border/70 bg-card/70 px-4 font-medium hover:bg-accent"
          >
            Namen speichern
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium">Andere Geräte</span>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={loading || sending || !deviceId}
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border/70 px-3 text-xs font-medium disabled:opacity-50"
          >
            <RefreshCw className="size-4" aria-hidden="true" /> Aktualisieren
          </button>
        </div>
        {loading ? (
          <p role="status" className="text-xs text-muted-foreground">
            Geräte werden geprüft…
          </p>
        ) : !available ? (
          <p role="status" className="text-xs text-muted-foreground">
            {unavailableHint}
          </p>
        ) : devices.length === 0 ? (
          <p role="status" className="text-xs leading-relaxed text-muted-foreground">
            Keine weiteren Geräte gefunden. Öffne Alo auf einem anderen Gerät mit demselben Konto
            und aktualisiere diese Liste.
          </p>
        ) : (
          <>
            <label
              className="text-xs font-medium text-muted-foreground"
              htmlFor="alo-remote-target"
            >
              Zielgerät
            </label>
            <select
              id="alo-remote-target"
              value={targetId}
              onChange={(event) => setTargetId(event.target.value)}
              disabled={sending}
              className="min-h-11 w-full rounded-2xl border border-border/70 bg-background px-3"
            >
              <option value="">Gerät auswählen</option>
              {devices.map((entry) => (
                <option key={entry.deviceId} value={entry.deviceId}>
                  {entry.label} · {shortRemoteDeviceId(entry.deviceId)}
                </option>
              ))}
            </select>
            <p className="text-xs text-muted-foreground">
              Angemeldete Geräte, nicht zwingend online.
            </p>
            {retainRemoteTarget(targetId, devices) && (
              <>
                <label
                  className="text-xs font-medium text-muted-foreground"
                  htmlFor="alo-remote-route"
                >
                  Bereich, der geöffnet werden soll
                </label>
                <select
                  id="alo-remote-route"
                  value={route}
                  onChange={(event) => setRoute(event.target.value)}
                  disabled={sending}
                  className="min-h-11 w-full rounded-2xl border border-border/70 bg-background px-3"
                >
                  {ALO_REMOTE_ROUTES.map((entry) => (
                    <option key={entry.route} value={entry.route}>
                      {entry.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void sendCommand()}
                  disabled={!canSend}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-4 font-medium text-primary-foreground disabled:opacity-50"
                >
                  <Send aria-hidden="true" className="size-4" />{" "}
                  {sending ? "Befehl wird hinterlegt…" : "Befehl hinterlegen"}
                </button>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
