import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ExternalLink, ImageOff, Image as ImageIcon, Play, RotateCw } from "lucide-react";
import { useNexusVideoPreview } from "@/hooks/useNexusVideoPreview";
import { tiktokEmbedSrc, type TikTokLink } from "@/lib/link-embeds";
import type { NexusImageLink } from "@/lib/nexus-image-links";
import {
  externalVideoPlayer,
  extractNexusEmbeds,
  type ExternalVideoLink,
} from "@/lib/nexus-video-embeds";
import { loadNexusVideoPreview } from "@/lib/nexus-video-preview.functions";
import {
  isTikTokPostId,
  readTikTokPlayerMessage,
  TIKTOK_PLAYER_TIMEOUT_MS,
  type TikTokPlayerPhase,
} from "@/lib/tiktok-player-state";

/** The picture over a video until it plays: cover, title and one large button. */
function VideoCover({
  provider,
  label,
  hint,
  title,
  author,
  poster,
  busy,
  failed,
  onPlay,
}: {
  provider: string;
  label: string;
  hint: string;
  title?: string;
  author?: string;
  poster?: string | null;
  busy: boolean;
  failed: boolean;
  onPlay: () => void;
}) {
  return (
    <button
      type="button"
      className="nx-video-cover"
      disabled={busy}
      onClick={onPlay}
      aria-label={label}
      aria-busy={busy}
    >
      {poster && <img src={poster} alt="" decoding="async" />}
      <span className="nx-video-brand">{provider}</span>
      <span className="nx-video-play" data-busy={busy || undefined}>
        {failed ? <RotateCw aria-hidden="true" /> : <Play aria-hidden="true" />}
      </span>
      <span className="nx-video-copy">
        {title && <strong>{title}</strong>}
        {author && <span>{author}</span>}
        <small role="status">{hint}</small>
      </span>
    </button>
  );
}

function TikTokEmbed({ link }: { link: TikTokLink }) {
  const card = useRef<HTMLElement>(null);
  const preview = useNexusVideoPreview(link.url, card);
  const resolve = useServerFn(loadNexusVideoPreview);
  const [resolvedId, setResolvedId] = useState(link.videoId);
  const [phase, setPhase] = useState<TikTokPlayerPhase>("idle");
  const [attempt, setAttempt] = useState(0);
  const generation = useRef(0);
  const phaseRef = useRef<TikTokPlayerPhase>("idle");
  const loaded = useRef(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const previewId = preview?.videoId;
  const videoId = resolvedId ?? (isTikTokPostId(previewId) ? previewId : null);

  const transition = useCallback((next: TikTokPlayerPhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const result = readTikTokPlayerMessage(event, frame.current?.contentWindow);
      const now = phaseRef.current;
      if (result === "ready" && (now === "loading" || now === "unconfirmed")) {
        transition("ready");
        // The tap on the cover already asked for playback.
        frame.current?.contentWindow?.postMessage?.(
          { type: "play", "x-tiktok-player": true },
          "https://www.tiktok.com",
        );
      }
      if (result === "error" && now !== "idle" && now !== "resolving") transition("error");
    };
    window.addEventListener("message", onMessage);
    return () => {
      generation.current++;
      window.removeEventListener("message", onMessage);
    };
  }, [transition]);

  // The player normally reports that it is ready. If a loaded player never does, the cover
  // must not hide a working video: it steps aside and the way to TikTok stays below.
  useEffect(() => {
    if (phase !== "resolving" && phase !== "loading") return;
    const timeout = window.setTimeout(() => {
      if (generation.current !== attempt || phaseRef.current !== phase) return;
      if (phase === "loading" && loaded.current) {
        transition("unconfirmed");
        return;
      }
      generation.current++;
      transition("error");
    }, TIKTOK_PLAYER_TIMEOUT_MS);
    return () => window.clearTimeout(timeout);
  }, [attempt, phase, transition]);

  const load = useCallback(async () => {
    if (phaseRef.current !== "idle" && phaseRef.current !== "error") return;
    const current = ++generation.current;
    loaded.current = false;
    setAttempt(current);
    if (videoId) {
      transition("loading");
      return;
    }
    transition("resolving");
    try {
      const result = await resolve({ data: { url: link.url } });
      if (generation.current !== current) return;
      if (!isTikTokPostId(result?.videoId)) transition("error");
      else {
        setResolvedId(result.videoId);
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
  const shown = phase === "ready" || phase === "unconfirmed";

  return (
    <figure ref={card} className="nx-video" data-shape="portrait">
      <div className="nx-video-stage">
        {/* At full size from the start: browsers slow down players they consider invisible. */}
        {videoId && (phase === "loading" || shown) && (
          <iframe
            key={attempt}
            ref={frame}
            src={tiktokEmbedSrc(videoId)}
            title="TikTok-Video"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            tabIndex={shown ? 0 : -1}
            aria-hidden={!shown}
            onLoad={() => {
              if (generation.current === attempt) loaded.current = true;
            }}
            onError={() => {
              if (generation.current === attempt) transition("error");
            }}
          />
        )}
        {!shown && (
          <VideoCover
            provider="TikTok"
            label={failed ? "TikTok erneut laden" : "TikTok-Video laden"}
            hint={
              busy
                ? "Video wird geladen …"
                : failed
                  ? "Hier nicht abspielbar · erneut versuchen"
                  : "Hier abspielen"
            }
            title={preview?.title}
            author={preview?.author}
            poster={preview?.poster}
            busy={busy}
            failed={failed}
            onPlay={() => void load()}
          />
        )}
      </div>
      <figcaption>
        {(busy || shown) && (
          <button type="button" onClick={close}>
            {busy ? "Abbrechen" : "Player schließen"}
          </button>
        )}
        <a href={link.url} target="_blank" rel="noopener noreferrer">
          {phase === "unconfirmed" ? "Startet nicht? Auf TikTok öffnen" : "Auf TikTok öffnen"}
          <ExternalLink aria-hidden="true" />
        </a>
      </figcaption>
    </figure>
  );
}

function ExternalVideoEmbed({ link }: { link: ExternalVideoLink }) {
  const card = useRef<HTMLElement>(null);
  const preview = useNexusVideoPreview(link.url, card);
  const [enabled, setEnabled] = useState(false);
  const [failed, setFailed] = useState(false);
  const provider = link.provider === "youtube" ? "YouTube" : "Vimeo";
  const label = link.portrait ? "YouTube Shorts" : provider;

  return (
    <figure ref={card} className="nx-video" data-shape={link.portrait ? "portrait" : "wide"}>
      <div className="nx-video-stage">
        {enabled && !failed ? (
          <iframe
            src={externalVideoPlayer(link, true)}
            title={label + "-Video"}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            onError={() => setFailed(true)}
          />
        ) : (
          <VideoCover
            provider={label}
            label={failed ? label + " erneut laden" : label + "-Player laden"}
            hint={failed ? "Hier nicht abspielbar · erneut versuchen" : "Hier abspielen"}
            title={preview?.title}
            author={preview?.author}
            poster={preview?.poster}
            busy={false}
            failed={failed}
            onPlay={() => {
              setFailed(false);
              setEnabled(true);
            }}
          />
        )}
      </div>
      <figcaption>
        {enabled && !failed && (
          <button type="button" onClick={() => setEnabled(false)}>
            Player schließen
          </button>
        )}
        <a href={link.url} target="_blank" rel="noopener noreferrer">
          Auf {provider} öffnen <ExternalLink aria-hidden="true" />
        </a>
      </figcaption>
    </figure>
  );
}

function ImageLinkEmbed({
  link,
  onOpen,
}: {
  link: NexusImageLink;
  onOpen: (url: string, name: string, origin: HTMLButtonElement) => void;
}) {
  const [wanted, setWanted] = useState(link.known);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const name = `Bild von ${link.host}`;

  return (
    <figure className="nx-picture" data-state={wanted ? state : "waiting"}>
      {wanted && state !== "failed" ? (
        <button
          type="button"
          aria-label={`${name} vergrößern`}
          onClick={(event) => onOpen(link.src, name, event.currentTarget)}
        >
          <img
            src={link.src}
            alt={name}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={() => setState("ready")}
            onError={() => setState("failed")}
          />
        </button>
      ) : (
        <button
          type="button"
          className="nx-picture-ask"
          onClick={() => {
            setState("loading");
            setWanted(true);
          }}
        >
          {wanted ? <ImageOff aria-hidden="true" /> : <ImageIcon aria-hidden="true" />}
          <span>
            <strong>{wanted ? "Bild nicht verfügbar" : "Bild anzeigen"}</strong>
            <small>{wanted ? "Erneut versuchen" : `Lädt direkt von ${link.host}`}</small>
          </span>
        </button>
      )}
      <figcaption>
        <a href={link.url} target="_blank" rel="noopener noreferrer nofollow">
          {link.host} <ExternalLink aria-hidden="true" />
        </a>
      </figcaption>
    </figure>
  );
}

export function MessageLinkEmbeds({
  content,
  onOpenImage,
}: {
  content: string;
  onOpenImage: (url: string, name: string, origin: HTMLButtonElement) => void;
}) {
  const links = useMemo(() => extractNexusEmbeds(content), [content]);
  if (links.length === 0) return null;
  return (
    <div className="nx-embeds">
      {links.map((link) => {
        if (link.provider === "tiktok") return <TikTokEmbed key={link.link.url} link={link.link} />;
        if (link.provider === "image")
          return <ImageLinkEmbed key={link.src} link={link} onOpen={onOpenImage} />;
        return (
          <ExternalVideoEmbed
            key={link.provider + ":" + link.id + ":" + (link.startSeconds ?? 0)}
            link={link}
          />
        );
      })}
    </div>
  );
}
