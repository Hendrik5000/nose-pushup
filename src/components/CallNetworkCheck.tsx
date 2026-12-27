import { useEffect, useRef, useState } from "react";
import { ChevronDown, RadioTower } from "lucide-react";
import {
  checkIcePaths,
  type IceDiagnostic,
  type IceDiagnosticPeer,
} from "@/lib/calls/ice-diagnostic";
import { hasTurn, type IceEnv } from "@/lib/calls/ice";
import { getCallRelayAvailability } from "@/lib/calls/turn-credentials.functions";
import "./call-network-check.css";

export function CallNetworkCheck() {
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
    <details className="alo-call-check">
      <summary className="alo-call-check-summary">
        <RadioTower size={20} aria-hidden="true" />
        <span className="alo-call-check-title">Anrufverbindung prüfen</span>
        <ChevronDown size={16} aria-hidden="true" className="alo-call-check-chevron" />
      </summary>
      <dl className="alo-call-check-rows">
        <div className="alo-call-check-row">
          <dt className="text-muted-foreground">WebRTC</dt>
          <dd>{supported ? "Verfügbar" : "Nicht verfügbar"}</dd>
        </div>
        <div className="alo-call-check-row">
          <dt className="text-muted-foreground">TURN-Relay</dt>
          <dd>
            {relayConfigured
              ? "Konfiguriert"
              : serverRelay === true
                ? "Serverzugang konfiguriert"
                : serverRelay === false
                  ? "Nicht konfiguriert"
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
              <dt>Lokaler Weg</dt>
              <dd>{result.found.host ? "Gefunden" : "Nicht gefunden"}</dd>
            </div>
            <div className="alo-call-check-row">
              <dt>Öffentlicher Weg (STUN)</dt>
              <dd>{result.found.srflx ? "Gefunden" : "Nicht gefunden"}</dd>
            </div>
            <div className="alo-call-check-row">
              <dt>Relay (TURN)</dt>
              <dd>{result.found.relay ? "Gefunden" : "Nicht gefunden"}</dd>
            </div>
          </dl>
          <p className="text-xs text-muted-foreground">
            {result.found.relay
              ? "Ein Relay-Kandidat wurde ermittelt. Ein echter Anruf muss dennoch separat geprüft werden."
              : serverRelay === true && !result.turnConfigured
                ? "Server-Relay wird erst bei einem angenommenen Anruf geprüft; dieser Test prüft nur direkte Verbindungswege."
                : !result.turnConfigured
                  ? "Ein TURN-Relay ist nicht konfiguriert. In manchen Netzen ist es für Anrufe erforderlich."
                  : "Kein Relay-Kandidat ermittelt. Verbindung oder TURN-Konfiguration prüfen. Ein direkter Weg kann trotzdem funktionieren."}
          </p>
        </div>
      )}
    </details>
  );
}
