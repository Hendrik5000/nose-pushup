import { useEffect, useRef, useState } from "react";
import { RadioTower } from "lucide-react";
import { SettingsFold } from "@/components/settings/SettingsFold";
import {
  checkIcePaths,
  type IceDiagnostic,
  type IceDiagnosticPeer,
} from "@/lib/calls/ice-diagnostic";
import { hasTurn, type IceEnv } from "@/lib/calls/ice";
import { getCallRelayAvailability } from "@/lib/calls/turn-credentials.functions";
import { NEXUS_CALLS_DISABLED_MESSAGE, NEXUS_CALLS_ENABLED } from "@/lib/calls/nexus-call-policy";
import "./call-network-check.css";

export function CallNetworkCheck() {
  if (!NEXUS_CALLS_ENABLED)
    return (
      <SettingsFold icon={RadioTower} turn={40} title="Nexus-Anrufe" state="Deaktiviert">
        <p className="alo-call-check-hint">{NEXUS_CALLS_DISABLED_MESSAGE}</p>
      </SettingsFold>
    );
  return <CallNetworkCheckActive />;
}

function CallNetworkCheckActive() {
  const [result, setResult] = useState<IceDiagnostic | null>(null);
  const [running, setRunning] = useState(false);
  const busy = useRef<AbortController | null>(null);
  const [supported, setSupported] = useState(false);
  const env = import.meta.env as IceEnv;
  const relayConfigured = hasTurn(env);
  const [serverRelay, setServerRelay] = useState<boolean | null>(null);

  useEffect(() => {
    setSupported(typeof RTCPeerConnection !== "undefined" && window.isSecureContext);
    let active = true;
    void getCallRelayAvailability()
      .then((value) => {
        if (active) setServerRelay(value);
      })
      .catch(() => undefined);
    return () => {
      active = false;
      busy.current?.abort();
      busy.current = null;
    };
  }, []);

  const run = async () => {
    if (busy.current || !supported) return;
    const controller = new AbortController();
    busy.current = controller;
    setRunning(true);
    setResult(null);
    const checked = await checkIcePaths(
      env,
      (iceServers) => new RTCPeerConnection({ iceServers }) as unknown as IceDiagnosticPeer,
      controller.signal,
    );
    if (busy.current !== controller) return;
    busy.current = null;
    setRunning(false);
    if (checked.status !== "cancelled") setResult(checked);
  };

  return (
    <SettingsFold
      icon={RadioTower}
      turn={40}
      title="Anrufverbindung prüfen"
      state="Ob Anrufe mit diesem Gerät klappen"
    >
      <dl className="alo-call-check-rows">
        <div className="alo-call-check-row">
          <dt className="text-muted-foreground">Anrufe in diesem Browser</dt>
          <dd>{supported ? "Möglich" : "Nicht möglich"}</dd>
        </div>
        <div className="alo-call-check-row">
          <dt className="text-muted-foreground">Umweg für strenge Netze</dt>
          <dd>
            {relayConfigured
              ? "Eingerichtet"
              : serverRelay === true
                ? "Eingerichtet"
                : serverRelay === false
                  ? "Nicht eingerichtet"
                  : "Noch nicht bestätigt"}
          </dd>
        </div>
      </dl>
      <p className="alo-call-check-hint">
        Der Test fragt die vorhandenen Verbindungsserver ab, ohne jemanden anzurufen oder Mikrofon
        und Kamera zu nutzen. Keine IP-Adressen werden angezeigt oder gespeichert.
      </p>
      <button
        type="button"
        disabled={!supported || running}
        className="alo-call-check-run"
        onClick={() => void run()}
      >
        {running ? "Prüft …" : "Netzwerk prüfen"}
      </button>
      {running && (
        <p role="status" className="mt-2 text-xs text-muted-foreground">
          Verbindungsmöglichkeiten werden gesucht …
        </p>
      )}
      {result && (
        <div role="status" className="alo-call-check-results">
          <p className="font-medium">
            {result.status === "failed"
              ? "Test nicht verfügbar"
              : result.status === "timeout"
                ? "Testzeit abgelaufen"
                : "Netzwerkprüfung abgeschlossen"}
          </p>
          <dl className="alo-call-check-rows">
            <div className="alo-call-check-row">
              <dt>Im selben WLAN</dt>
              <dd>{result.found.host ? "Gefunden" : "Nicht gefunden"}</dd>
            </div>
            <div className="alo-call-check-row">
              <dt>Direkt über das Internet</dt>
              <dd>{result.found.srflx ? "Gefunden" : "Nicht gefunden"}</dd>
            </div>
            <div className="alo-call-check-row">
              <dt>Über den Umweg</dt>
              <dd>{result.found.relay ? "Gefunden" : "Nicht gefunden"}</dd>
            </div>
          </dl>
          <p className="text-xs text-muted-foreground">
            {result.found.relay
              ? "Der Umweg ist da. Ob ein Anruf klappt, zeigt erst ein echter Anruf."
              : serverRelay === true && !result.turnConfigured
                ? "Den Umweg nutzt Alo erst bei einem angenommenen Anruf. Dieser Test prüft nur die direkten Wege."
                : !result.turnConfigured
                  ? "Der Umweg ist nicht eingerichtet. In manchen Netzen klappen Anrufe nur damit."
                  : "Der Umweg war nicht zu erreichen. Ein direkter Anruf kann trotzdem klappen."}
          </p>
        </div>
      )}
    </SettingsFold>
  );
}
