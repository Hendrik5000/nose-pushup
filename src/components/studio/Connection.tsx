import { useEffect, useRef, useState } from "react";
import type { Panel } from "./Studio";
import { checkScope } from "@/lib/studio";
export function Connection(p: Panel) {
  const [online, setOnline] = useState(navigator.onLine),
    [mic, setMic] = useState("Nicht getestet"),
    [tone, setTone] = useState("Nicht getestet");
  const [listening, listen] = useState(false);
  const release = useRef(() => {}),
    ticket = useRef(0),
    meter = useRef<HTMLMeterElement>(null),
    output = useRef<AudioContext | null>(null);
  function stop() {
    ticket.current++;
    release.current();
    release.current = () => {};
    listen(false);
  }
  useEffect(() => {
    let live = true;
    let permission: PermissionStatus | undefined;
    const update = () => setOnline(navigator.onLine);
    const hide = () => {
      if (document.hidden) {
        stop();
        void output.current?.close().catch(() => {});
        output.current = null;
        setTone("Beendet");
      }
    };
    void navigator.permissions
      ?.query({ name: "microphone" as PermissionName })
      .then((value) => {
        if (!live) return;
        permission = value;
        const refresh = () => {
          setMic(
            value.state === "granted"
              ? "Erlaubt"
              : value.state === "denied"
                ? "Blockiert"
                : "Freigabe auf Anfrage",
          );
          if (value.state === "denied") stop();
        };
        refresh();
        value.onchange = refresh;
      })
      .catch(() => {});
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    document.addEventListener("visibilitychange", hide);
    return () => {
      live = false;
      ticket.current++;
      release.current();
      void output.current?.close().catch(() => {});
      if (permission) permission.onchange = null;
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      document.removeEventListener("visibilitychange", hide);
    };
  }, []);
  async function test() {
    stop();
    const current = ticket.current;
    listen(true);
    setMic("Freigabe wird geprüft …");
    let stream: MediaStream | undefined, context: AudioContext | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      if (current !== ticket.current || document.hidden) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      checkScope(p);
      context = new AudioContext();
      const analyzer = context.createAnalyser();
      context.createMediaStreamSource(stream).connect(analyzer);
      const data = new Float32Array(512);
      const tick = window.setInterval(() => {
        analyzer.getFloatTimeDomainData(data);
        if (meter.current)
          meter.current.value = Math.min(
            1,
            Math.sqrt(data.reduce((s, n) => s + n * n, 0) / data.length) * 4,
          );
      }, 100);
      const end = window.setTimeout(stop, 10000);
      release.current = () => {
        window.clearInterval(tick);
        window.clearTimeout(end);
        stream?.getTracks().forEach((t) => t.stop());
        void context?.close().catch(() => {});
      };
      setMic("Erlaubt · Pegeltest höchstens 10 Sekunden");
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      void context?.close().catch(() => {});
      if (ticket.current === current) {
        listen(false);
        setMic("Mikrofon nicht verfügbar oder blockiert.");
      }
    }
  }
  function beep() {
    if (output.current) return;
    try {
      const ctx = new AudioContext();
      output.current = ctx;
      const oscillator = ctx.createOscillator(),
        gain = ctx.createGain();
      gain.gain.value = 0.04;
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.onended = () => {
        if (output.current !== ctx) return;
        output.current = null;
        void ctx.close();
        setTone("Testton beendet. War er hörbar?");
      };
      oscillator.start();
      oscillator.stop(ctx.currentTime + 0.35);
      setTone("Testton läuft");
    } catch {
      void output.current?.close();
      output.current = null;
      setTone("Keine Tonausgabe möglich.");
    }
  }
  const nav = performance.getEntriesByType("navigation")[0] as
    PerformanceNavigationTiming | undefined;
  return (
    <>
      <p>Nur auf diesem Gerät. Kein Anruf, keine Aufnahme und keine Übertragung.</p>
      <article>
        <h2>Netzwerk</h2>
        <output>{online ? "Browser meldet online" : "Offline"} · Server nicht geprüft</output>
        {nav && nav.domContentLoadedEventEnd > 0 && (
          <p>Letzter Seitenstart bis DOM bereit: {Math.round(nav.domContentLoadedEventEnd)} ms</p>
        )}
      </article>
      <article>
        <h2>Mikrofon</h2>
        <output>{mic}</output>
        {listening && (
          <meter aria-label="Eingangspegel" ref={meter} min="0" max="1" className="w-full" />
        )}
        <button onClick={() => (listening ? stop() : void test())}>
          {listening ? "Pegeltest stoppen" : "Mikrofon testen"}
        </button>
      </article>
      <article>
        <h2>Ton</h2>
        <output>{tone}</output>
        <button onClick={beep}>Leisen Testton abspielen</button>
        <div className="actions">
          <button onClick={() => setTone("Als hörbar bestätigt")}>Gehört</button>
          <button onClick={() => setTone("Lautstärke und gewählten Audioausgang prüfen.")}>
            Nicht gehört
          </button>
        </div>
      </article>
    </>
  );
}
