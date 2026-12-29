import { useEffect, useState, type RefObject } from "react";
import { useServerFn } from "@tanstack/react-start";
import { loadNexusVideoPreview } from "@/lib/nexus-video-preview.functions";
import type { NexusVideoPreview } from "@/lib/nexus-video-preview.server";

const seen = new Map<string, Promise<NexusVideoPreview | null>>();
const KEPT = 40;

/** The cover of a shared video, asked for once it comes near the screen. */
export function useNexusVideoPreview(url: string, card: RefObject<HTMLElement | null>) {
  const ask = useServerFn(loadNexusVideoPreview);
  const [preview, setPreview] = useState<NexusVideoPreview | null>(null);

  useEffect(() => {
    let active = true;
    setPreview(null);
    const load = () => {
      let answer = seen.get(url);
      if (!answer) {
        answer = ask({ data: { url } }).catch(() => null);
        seen.set(url, answer);
        if (seen.size > KEPT) seen.delete(seen.keys().next().value!);
        void answer.then((value) => {
          if (!value?.poster) seen.delete(url);
        });
      }
      void answer.then((value) => active && setPreview(value));
    };
    const node = card.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      load();
      return () => {
        active = false;
      };
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        load();
      },
      { rootMargin: "300px" },
    );
    observer.observe(node);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [ask, card, url]);

  return preview;
}
