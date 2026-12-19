// Alo-Fernbedienung Phase 1 (Alo 1.260): Dieses Gerät benennen, andere
// Alo-Geräte sehen und ihnen einen echten Alo-Bereich zuweisen.
// Ehrliche Grenze: Das steuert Alo (Deep-Link), nicht das Betriebssystem.

import { useCallback, useEffect, useState } from "react";
import { MonitorSmartphone, Send } from "lucide-react";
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

const unavailableHint =
  "Die Tabelle device_commands existiert noch nicht. Lege sie einmal manuell in Lovable/Supabase an — die fertige SQL-Definition steht in docs/alo-fernbedienung.md im Repo.";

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

  useEffect(() => {
    const id = getRemoteDeviceId();
    setDeviceId(id);
    const name = remoteDeviceDisplayName();
    setDeviceName(name);
    setLabelDraft(name);
  }, []);

  const refresh = useCallback(async () => {
    if (!deviceId) return;
    setLoading(true);
    const result = await listRemoteDevices();
    setAvailable(result.available);
    const others = result.devices.filter((entry) => entry.deviceId !== deviceId);
    setDevices(others);
    setTargetId((current) => current || others[0]?.deviceId || "");
    setLoading(false);
  }, [deviceId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const announceDevice = useCallback(
    async (label: string) => {
      if (!deviceId || !label) return;
      const result = await registerRemoteDevice({ data: { deviceId, label } });
      if (!result.available) {
        setAvailable(false);
        return;
      }
      await refresh();
    },
    [deviceId, refresh],
  );

  const saveLabel = async () => {
    const saved = setRemoteDeviceLabel(labelDraft);
    const name = saved || remoteDeviceDisplayName();
    setLabelDraft(name);
    setDeviceName(name);
    await announceDevice(name);
    toast.success("Geräte-Name gespeichert");
  };

  const sendCommand = async () => {
    if (!targetId || !route || sending) return;
    setSending(true);
    try {
      const result = await sendRemoteCommand({ data: { deviceId: targetId, route } });
      if (!result.available) {
        setAvailable(false);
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
          ? `Befehl gesendet: ${label} öffnen (Push + Befehl hinterlegt)`
          : `Befehl hinterlegt: ${label} öffnen — das Zielgerät führt ihn aus, sobald Alo dort geöffnet ist`,
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div data-studio-detail="remote" className="flex flex-col gap-4 text-sm">
      <p className="text-muted-foreground">
        Steuere Alo geräteübergreifend: Sende einem anderen Gerät einen Befehl, einen Alo-Bereich zu
        öffnen. Das Zielgerät führt ihn aus, sobald Alo dort im Vordergrund läuft; zusätzlich kommt
        eine Push-Benachrichtigung mit dem Deep-Link. Das Betriebssystem selbst kann eine Web-App
        ehrlicherweise nicht fernsteuern.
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
            className="min-h-11 flex-1 rounded-lg border border-border/70 bg-card/70 px-3"
          />
          <button
            type="button"
            onClick={() => void saveLabel()}
            className="min-h-11 rounded-lg border border-border/70 bg-card/70 px-4 font-medium hover:bg-accent"
          >
            Namen speichern
          </button>
        </div>
      </div>

      {!available ? (
        <p
          role="status"
          className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs"
        >
          {unavailableHint}
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          <div>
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
              className="mt-1 min-h-11 w-full rounded-lg border border-border/70 bg-card/70 px-3"
            >
              {devices.length === 0 ? (
                <option value="">
                  {loading ? "Lade Geräte…" : "Noch keine anderen Geräte angemeldet"}
                </option>
              ) : (
                devices.map((entry) => (
                  <option key={entry.deviceId} value={entry.deviceId}>
                    {entry.label}
                  </option>
                ))
              )}
            </select>
            <p className="mt-1 text-xs text-muted-foreground">
              Andere Geräte melden sich automatisch, sobald Alo dort geöffnet wurde.
            </p>
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground" htmlFor="alo-remote-route">
              Bereich, der geöffnet werden soll
            </label>
            <select
              id="alo-remote-route"
              value={route}
              onChange={(event) => setRoute(event.target.value)}
              className="mt-1 min-h-11 w-full rounded-lg border border-border/70 bg-card/70 px-3"
            >
              {ALO_REMOTE_ROUTES.map((entry) => (
                <option key={entry.route} value={entry.route}>
                  {entry.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => void sendCommand()}
            disabled={!targetId || sending}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 font-medium text-primary-foreground disabled:opacity-50"
          >
            <Send aria-hidden="true" className="size-4" />
            Befehl senden
          </button>
        </div>
      )}
    </div>
  );
}
