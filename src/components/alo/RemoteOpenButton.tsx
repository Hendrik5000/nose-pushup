// Alo-Fernbedienung Phase 2 (Alo 1.268): „Auf Gerät öffnen" direkt aus den
// Dashboard-Widgets. Der Button erscheint nur, wenn es ehrlich etwas zu tun
// gibt: registrierte Geräte vorhanden (Server-Antwort, kein geratenes State)
// und die Tabelle device_commands existiert. Ohne Zielgerät oder bei fehlender
// Tabelle rendert der Button NICHTS — keine tote Klick-Affordanz.
//
// Ehrlicher Rahmen (wie Phase 1): Es wird kein Bildschirm ferngesteuert —
// das Zielgerät öffnet den Bereich, sobald Alo dort im Vordergrund läuft
// (Empfang über AloWorkspace, siehe docs/alo-fernbedienung.md).

import { useEffect, useState } from "react";
import { MonitorSmartphone } from "lucide-react";
import { toast } from "sonner";
import {
  aloRemoteRouteLabel,
  type AloRemoteRoute,
  type RemoteDeviceSummary,
} from "@/lib/alo-remote";
import { listRemoteDevices, sendRemoteCommand } from "@/lib/remote.functions";

type CheckPhase = "checking" | "ready";

export function RemoteOpenButton({ route }: { route: AloRemoteRoute }) {
  const [phase, setPhase] = useState<CheckPhase>("checking");
  const [device, setDevice] = useState<RemoteDeviceSummary | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const result = await listRemoteDevices();
        if (!active) return;
        // Ehrlich: kein Zielgerät registriert oder Tabelle fehlt → kein Button.
        setDevice(result.available ? (result.devices[0] ?? null) : null);
        setPhase("ready");
      } catch {
        if (active) {
          setDevice(null);
          setPhase("ready");
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (phase === "checking" || !device) {
    // checking: noch unklar, ob es ein Ziel gibt → bewusst nichts rendern.
    return null;
  }

  const routeLabel = aloRemoteRouteLabel(route);

  const send = async () => {
    if (!device || sending) return;
    setSending(true);
    try {
      const result = await sendRemoteCommand({ data: { deviceId: device.deviceId, route } });
      if (!result.available) {
        toast.error(
          "Fernbedienung gerade nicht verfügbar — die Tabelle device_commands fehlt noch (siehe docs/alo-fernbedienung.md).",
        );
        return;
      }
      if (!result.ok) {
        toast.error("Befehl konnte nicht gesendet werden.");
        return;
      }
      toast.success(
        result.pushed
          ? `Auf ${device.label} hinterlegt: ${routeLabel} öffnen (zusätzlich als Push gesendet)`
          : `Auf ${device.label} hinterlegt: ${routeLabel} öffnen — das Gerät führt ihn aus, sobald Alo dort geöffnet ist`,
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void send()}
      disabled={sending}
      aria-label={`Auf einem anderen Gerät öffnen: ${routeLabel}`}
      title={`Auf einem anderen Gerät öffnen: ${routeLabel} (zuletzt aktiv: ${device.label})`}
      aria-busy={sending}
      className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-border/70 text-muted-foreground transition hover:bg-accent hover:text-foreground active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50"
    >
      <MonitorSmartphone aria-hidden="true" className="size-4" />
    </button>
  );
}
