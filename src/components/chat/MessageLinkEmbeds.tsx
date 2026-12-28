import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ExternalLink, Play, RotateCw } from "lucide-react";
import { tiktokEmbedSrc, type TikTokLink } from "@/lib/link-embeds";
import {
  externalVideoPlayer,
  extractNexusEmbeds,
  type ExternalVideoLink,
} from "@/lib/nexus-video-embeds";
import { resolveNexusTikTok } from "@/lib/tiktok-preview.functions";
import {
  isTikTokPostId,
  readTikTokPlayerMessage,
  TIKTOK_PLAYER_TIMEOUT_MS,
  type TikTokPlayerPhase,
} from "@/lib/tiktok-player-state";

function TikTokEmbed({ link }: { link: TikTokLink }) {
  const resolve = useServerFn(resolveNexusTikTok);
  const [videoId, setVideoId] = useState(link.videoId);
  const [phase, setPhase] = useState<TikTokPlayerPhase>("idle");
  const [attempt, setAttempt] = useState(0);
  const generation = useRef(0);
  const phaseRef = useRef<TikTokPlayerPhase>("idle");
  const frame = useRef<HTMLIFrameElement>(null);

  const transition = useCallback((next: TikTokPlayerPhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const result = readTikTokPlayerMessage(event, frame.current?.contentWindow);
      if (result === "ready" && phaseRef.current === "loading") transition("ready");
      if (result === "error" && (phaseRef.current === "loading" || phaseRef.current === "ready"))
        transition("error");
    };
    window.addEventListener("message", onMessage);
    return () => {
      generation.current++;
      window.removeEventListener("message", onMessage);
    };
  }, [transition]);

  // A cross-origin browser error page can fire iframe load, not error, and never
  // send a ready message. Only reveal the player after its verified handshake.
  useEffect(() => {
    if (phase !== "resolving" && phase !== "loading") return;
    const timeout = window.setTimeout(() => {
      if (generation.current !== attempt || phaseRef.current !== phase) return;
      generation.current++;
      transition("error");
    }, TIKTOK_PLAYER_TIMEOUT_MS);
    return () => window.clearTimeout(timeout);
  }, [attempt, phase, transition]);

  const load = useCallback(async () => {
    if (phaseRef.current !== "idle" && phaseRef.current !== "error") return;
    const current = ++generation.current;
    setAttempt(current);
    if (videoId) {
      transition("loading");
      return;
    }
    transition("resolving");
    try {
      const result = await resolve({ data: { url: link.url } });
      if (generation.current !== current) return;
      if (!isTikTokPostId(result.videoId)) transition("error");
      else {
        setVideoId(result.videoId);
        transition("loading");
      }
    } catch {
      if (generation.current === current) transition("error");
    }
  }, [link.url, resolve, transition, videoId]);

  const close = () => {
    generation.current++;
    transition("idle");
  };
  const busy = phase === "loading" || phase === "resolving";
  const failed = phase === "error";
  const ready = phase === "ready";

  return (
    <figure className="m-0 w-full max-w-[300px] min-w-0 border-0 bg-transparent p-0 shadow-none">
      {!ready && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void load()}
          className="flex min-h-[78px] w-full items-center gap-3 rounded-xl border-0 bg-black px-3 py-3 text-left text-white"
          aria-label={failed ? "TikTok erneut laden" : "TikTok-Video laden"}
          aria-busy={busy}
        >
          {failed ? <RotateCw size={22} /> : <Play size={22} fill="currentColor" />}
          <span className="min-w-0">
            <strong className="block text-sm">TikTok</strong>
            <span className="block text-xs text-white/70" role="status">
              {busy
                ? "Video wird geladen …"
                : failed
                  ? "Wiedergabe nicht verfügbar · erneut versuchen"
                  : "Video hier abspielen"}
            </span>
          </span>
        </button>
      )}
      {videoId && (phase === "loading" || ready) && (
        <div className={ready ? "relative" : "relative h-0 overflow-hidden"}>
          <iframe
            key={attempt}
            ref={frame}
            src={tiktokEmbedSrc(videoId)}
            title="TikTok-Video"
            allow="encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="no-referrer"
            tabIndex={ready ? 0 : -1}
            aria-hidden={!ready}
            onError={() => {
              if (generation.current === attempt) transition("error");
            }}
            className={`block aspect-[9/16] w-full rounded-xl border-0 bg-black p-0 shadow-none ${ready ? "" : "invisible pointer-events-none"}`}
          />
        </div>
      )}
      <figcaption className="mt-1 flex flex-wrap items-center justify-end gap-2">
        {(busy || ready) && (
          <button
            type="button"
            onClick={close}
            className="px-1 py-1 text-[11px] text-muted-foreground"
          >
            {busy ? "Abbrechen" : "Player schließen"}
          </button>
        )}
        <a
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 px-1 py-1 text-[11px] text-muted-foreground"
        >
          Auf TikTok öffnen <ExternalLink size={12} aria-hidden="true" />
        </a>
      </figcaption>
    </figure>
  );
}

function ExternalVideoEmbed({ link }: { link: ExternalVideoLink }) {
  const [enabled, setEnabled] = useState(false);
  const [failed, setFailed] = useState(false);
  const provider = link.provider === "youtube" ? "YouTube" : "Vimeo";
  const label = link.portrait ? "YouTube Shorts" : provider;

  return (
    <figure className="m-0 w-full min-w-0 border-0 bg-transparent p-0 shadow-none">
      {enabled && !failed ? (
        <iframe
          src={externalVideoPlayer(link)}
          title={label + "-Video"}
          allow="encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
          onError={() => setFailed(true)}
          className={`block min-h-[200px] w-full rounded-xl border-0 bg-black p-0 shadow-none ${link.portrait ? "aspect-[9/16]" : "aspect-video"}`}
        />
      ) : (
        <button
          type="button"
          className="flex min-h-[64px] w-full items-center gap-3 rounded-xl border-0 bg-black px-3 py-3 text-left text-white"
          onClick={() => {
            setFailed(false);
            setEnabled(true);
          }}
          aria-label={failed ? label + " erneut laden" : label + "-Player laden"}
        >
          {failed ? <RotateCw size={22} /> : <Play size={22} fill="currentColor" />}
          <span className="min-w-0">
            <strong className="block text-sm">{label}</strong>
            <span className="block text-xs text-white/70">
              {failed ? "Nicht verfügbar · erneut versuchen" : "Externen Player laden"}
            </span>
          </span>
        </button>
      )}
      <figcaption className="mt-1 flex flex-wrap items-center justify-end gap-2">
        {enabled && !failed && (
          <button
            type="button"
            onClick={() => setEnabled(false)}
            className="px-1 py-1 text-[11px] text-muted-foreground"
          >
            Player schließen
          </button>
        )}
        <a
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 px-1 py-1 text-[11px] text-muted-foreground"
        >
          Auf {provider} öffnen <ExternalLink size={12} aria-hidden="true" />
        </a>
      </figcaption>
    </figure>
  );
}

export function MessageLinkEmbeds({ content }: { content: string }) {
  const links = useMemo(() => extractNexusEmbeds(content), [content]);
  if (links.length === 0) return null;
  return (
    <div data-studio-detail="embeds" className="flex w-full max-w-[360px] min-w-0 flex-col gap-2">
      {links.map((link) =>
        link.provider === "tiktok" ? (
          <TikTokEmbed key={link.link.url} link={link.link} />
        ) : (
          <ExternalVideoEmbed
            key={link.provider + ":" + link.id + ":" + (link.startSeconds ?? 0)}
            link={link}
          />
        ),
      )}
    </div>
  );
}
