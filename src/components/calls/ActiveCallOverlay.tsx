import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, PhoneOff, Video, VideoOff } from "lucide-react";
import type { AudioPacketCheck, AudioPacketFlow } from "@/lib/calls/audio-packet-check";
import type { CallState } from "@/lib/calls/call-session";
import {
  createRemotePlaybackController,
  type RemotePlaybackState,
} from "@/lib/calls/remote-playback";
import type { ActiveCall } from "./CallProvider";

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function packetLabel(flow: AudioPacketFlow) {
  switch (flow) {
    case "moving":
      return "Neue Tonpakete";
    case "quiet":
      return "Keine neuen Pakete im Messfenster";
    case "unknown":
      return "Nicht messbar";
  }
}

function phaseLabel(state: CallState): string {
  switch (state.phase) {
    case "ringing":
      return "Klingelt…";
    case "connecting":
      return state.message ?? "Verbinde…";
    case "connected":
      return state.remoteStream ? "Verbunden" : "Verbunden · Warte auf Ton/Bild";
    case "failed":
    case "ended":
      return state.message ?? "Anruf beendet.";
  }
}

export function ActiveCallOverlay({ call, state }: { call: ActiveCall; state: CallState }) {
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);
  const localRef = useRef<HTMLVideoElement>(null);
  const [seconds, setSeconds] = useState(0);
  const [playbackState, setPlaybackState] = useState<RemotePlaybackState>("waiting");
  const [playback] = useState(() => createRemotePlaybackController(setPlaybackState));
  const video = call.kind === "video";
  const over = state.phase === "ended" || state.phase === "failed";
  const [audioCheck, setAudioCheck] = useState<AudioPacketCheck | null>(null);
  const [checkingAudio, setCheckingAudio] = useState(false);
  const checkTicket = useRef(0);

  useEffect(() => {
    checkTicket.current++;
    setAudioCheck(null);
    setCheckingAudio(false);
    return () => {
      checkTicket.current++;
    };
  }, [call.session, state.phase]);
  async function checkAudio() {
    if (checkingAudio || state.phase !== "connected") return;
    const ticket = ++checkTicket.current;
    setAudioCheck(null);
    setCheckingAudio(true);
    const result = await call.session.checkAudioPackets();
    if (ticket !== checkTicket.current || call.session.getState().phase !== "connected") return;
    setAudioCheck(result);
    setCheckingAudio(false);
  }

  useEffect(() => {
    playback.connect(
      video ? remoteVideoRef.current : remoteAudioRef.current,
      over ? null : ((state.remoteStream as MediaStream | null) ?? null),
    );
    return () => playback.disconnect();
  }, [playback, video, over, state.remoteStream]);
  useEffect(() => {
    if (localRef.current)
      localRef.current.srcObject = (state.localStream as MediaStream | null) ?? null;
  }, [state.localStream, state.cameraOff]);
  useEffect(() => {
    if (!state.startedAt) return;
    const tick = () =>
      setSeconds(Math.max(0, Math.floor((Date.now() - (state.startedAt ?? Date.now())) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [state.startedAt]);

  const initial = call.peer.name.slice(0, 1).toUpperCase() || "?";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Anruf mit ${call.peer.name}`}
      data-no-module-swipe
      className="social-call fixed inset-0 z-[110] flex flex-col bg-black text-white"
    >
      {/* Exactly one unmuted remote output: an audio element for voice calls, a video
          element for video calls. Playback is checked explicitly instead of assuming autoplay. */}
      {video ? (
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          className={state.remoteStream ? "absolute inset-0 h-full w-full object-cover" : "hidden"}
        />
      ) : (
        <audio ref={remoteAudioRef} autoPlay className="sr-only" aria-hidden="true" />
      )}
      {!(video && state.remoteStream) && (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-full border border-white/20 bg-white/10 text-4xl font-semibold">
            {call.peer.avatarUrl ? (
              <img
                decoding="async"
                src={call.peer.avatarUrl}
                alt=""
                className="h-full w-full object-cover"
              />
            ) : (
              initial
            )}
          </div>
          <h2 className="text-xl font-semibold">{call.peer.name}</h2>
        </div>
      )}
      <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/70 to-transparent p-5 text-center">
        {video && Boolean(state.remoteStream) && (
          <div className="text-base font-semibold">{call.peer.name}</div>
        )}
        <div className="social-channel">{video ? "Videoanruf" : "Sprachanruf"}</div>{" "}
        <div role="status" aria-live="polite" className="text-sm text-white/80">
          {phaseLabel(state)}
          {state.phase === "connected" && ` · ${formatDuration(seconds)}`}
        </div>
      </div>
      {video && state.localStream && !state.cameraOff && (
        <video
          ref={localRef}
          autoPlay
          playsInline
          muted
          className="absolute right-4 top-20 h-36 w-24 rounded-xl border border-white/30 bg-black object-cover [transform:scaleX(-1)]"
        />
      )}
      {video && Boolean(state.remoteStream) && (
        <div className="min-h-0 flex-1" aria-hidden="true" />
      )}
      {!over &&
        Boolean(state.remoteStream) &&
        (playbackState === "starting" ||
          playbackState === "blocked" ||
          playbackState === "failed") && (
          <div className="relative z-10 mx-auto w-[min(90%,24rem)] rounded-2xl bg-black/80 p-3 text-center outline outline-1 outline-white/20">
            <p role="status" className="text-sm text-white/85">
              {playbackState === "starting"
                ? "Wiedergabe wird gestartet …"
                : playbackState === "blocked"
                  ? "Der Browser hat die automatische Wiedergabe blockiert."
                  : "Ton oder Bild konnte nicht gestartet werden."}
            </p>
            <button
              type="button"
              onClick={() => playback.retry()}
              className="mt-2 min-h-11 rounded-full bg-white px-4 text-sm font-medium text-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
            >
              {video ? "Ton und Bild starten" : "Ton aktivieren"}
            </button>
          </div>
        )}
      {state.phase === "connected" && (
        <details className="relative z-10 mx-auto w-[min(90%,24rem)] max-h-[42dvh] shrink-0 overflow-y-auto rounded-2xl bg-black/80 px-3 py-1 text-center text-sm text-white/85">
          <summary className="flex min-h-11 cursor-pointer items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
            Kein Ton?
          </summary>
          <div className="space-y-2 pb-2">
            {state.muted && <p>Dein Mikrofon ist stummgeschaltet.</p>}
            <button
              type="button"
              disabled={checkingAudio}
              onClick={() => void checkAudio()}
              className="min-h-11 rounded-full bg-white px-4 font-medium text-black disabled:opacity-50"
            >
              {checkingAudio ? "Tonpakete werden geprüft …" : "Tonverbindung prüfen"}
            </button>
            {audioCheck && (
              <div role="status" className="space-y-1 text-left">
                <p>Empfang: {packetLabel(audioCheck.inbound)}</p>
                <p>Versand: {packetLabel(audioCheck.outbound)}</p>
                <p className="text-xs text-white/70">
                  Das prüft nur Datenverkehr. Stille ist möglich; hörbarer Ton wird dadurch nicht
                  bestätigt.
                </p>
              </div>
            )}
            {Boolean(state.remoteStream) && (
              <button
                type="button"
                className="min-h-11 rounded-full px-4 text-white/90 underline"
                onClick={() => playback.retry()}
              >
                Wiedergabe erneut starten
              </button>
            )}
          </div>
        </details>
      )}
      <div className="relative z-10 flex shrink-0 items-center justify-center gap-4 bg-gradient-to-t from-black/80 to-transparent p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          disabled={over}
          onClick={() => call.session.setMuted(!state.muted)}
          aria-pressed={state.muted}
          aria-label={state.muted ? "Mikrofon einschalten" : "Mikrofon stummschalten"}
          className="flex h-14 w-14 items-center justify-center rounded-full bg-white/15 disabled:opacity-40"
        >
          {state.muted ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
        </button>
        {video && (
          <button
            type="button"
            disabled={over}
            onClick={() => call.session.setCameraOff(!state.cameraOff)}
            aria-pressed={state.cameraOff}
            aria-label={state.cameraOff ? "Kamera einschalten" : "Kamera ausschalten"}
            className="flex h-14 w-14 items-center justify-center rounded-full bg-white/15 disabled:opacity-40"
          >
            {state.cameraOff ? <VideoOff className="h-6 w-6" /> : <Video className="h-6 w-6" />}
          </button>
        )}
        <button
          type="button"
          disabled={over}
          onClick={() => void call.session.hangup()}
          aria-label="Auflegen"
          className="flex h-16 w-16 items-center justify-center rounded-full bg-red-600 disabled:opacity-40"
        >
          <PhoneOff className="h-7 w-7" />
        </button>
      </div>
    </div>
  );
}
