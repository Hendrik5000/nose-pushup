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

function TikTokEmbed({ link }: { link: TikTokLink }) {
  const resolve = useServerFn(resolveNexusTikTok);
  const [videoId, setVideoId] = useState(link.videoId);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const pending = useRef(false);
  const autoRequested = useRef(false);
  const container = useRef<HTMLElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (
        event.origin !== "https://www.tiktok.com" ||
        event.source !== frame.current?.contentWindow ||
        event.data?.["x-tiktok-player"] !== true
      )
        return;
      if (event.data.type === "onPlayerError" || event.data.type === "onError") setFailed(true);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const load = useCallback(async () => {
    if (pending.current) return;
    setFailed(false);
    if (videoId) {
      setAttempt((value) => value + 1);
      return;
    }
    pending.current = true;
    setBusy(true);
    try {
      const result = await resolve({ data: { url: link.url } });
      if (!result.videoId) setFailed(true);
      else setVideoId(result.videoId);
    } catch {
      setFailed(true);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }, [link.url, resolve, videoId]);

  // Resolve only the short shares that actually enter the viewport.
  useEffect(() => {
    if (
      videoId ||
      autoRequested.current ||
      !container.current ||
      !("IntersectionObserver" in window)
    )
      return;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting) || autoRequested.current) return;
      autoRequested.current = true;
      observer.disconnect();
      void load();
    });
    observer.observe(container.current);
    return () => observer.disconnect();
  }, [load, videoId]);

  return (
    <figure
      ref={container}
      className="m-0 w-full max-w-[300px] min-w-0 border-0 bg-transparent p-0 shadow-none"
    >
      {videoId && !failed ? (
        <iframe
          key={attempt}
          ref={frame}
          src={tiktokEmbedSrc(videoId)}
          title="TikTok-Video"
          loading="lazy"
          allow="encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="block aspect-[9/16] w-full rounded-xl border-0 bg-black p-0 shadow-none"
        />
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => void load()}
          className="flex min-h-[78px] w-full items-center gap-3 rounded-xl border-0 bg-black px-3 py-3 text-left text-white"
          aria-label={failed ? "TikTok erneut laden" : "TikTok-Video laden"}
        >
          {failed ? <RotateCw size={22} /> : <Play size={22} fill="currentColor" />}
          <span className="min-w-0">
            <strong className="block text-sm">TikTok</strong>
            <span className="block text-xs text-white/70" role="status">
              {busy
                ? "Video wird geladen …"
                : failed
                  ? "Nicht verfügbar · erneut versuchen"
                  : "Video hier abspielen"}
            </span>
          </span>
        </button>
      )}
      <figcaption className="mt-1 flex justify-end">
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
