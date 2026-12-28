import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { loadInBackground } from "@/lib/dynamic-import-recovery";
import { LazyPartNotice } from "./LazyPartNotice";

type Loader<P extends object> = () => Promise<ComponentType<P>>;

type PartOptions<P extends object> = {
  /** Load only once this is true, e.g. `(props) => props.open` for a dialog. */
  when?: (props: P) => boolean;
  /** Shown until the part is there, instead of the loading and failure notice. */
  fallback?: (props: P) => ReactNode;
};

export type LazyPart<P extends object> = ComponentType<P> & {
  /** Fetch the part ahead of its first use. Rejects when it cannot be loaded. */
  preload: () => Promise<void>;
};

function useLoadedPart<P extends object>(
  loaded: () => ComponentType<P> | null,
  preload: () => Promise<void>,
  wanted: boolean,
  /** Another value asks again, like a tap on "Erneut versuchen". */
  request = 0,
) {
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [, show] = useState(0);
  const ready = loaded() !== null;
  useEffect(() => {
    if (!wanted || ready) return;
    let current = true;
    setFailed(false);
    preload().then(
      () => current && show((count) => count + 1),
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [wanted, ready, preload, attempt, request]);
  return {
    failed: failed && !ready,
    retried: attempt > 0,
    retry: () => setAttempt((count) => count + 1),
  };
}

/** Remembers a part once it is there. A failed download is tried again on the next request. */
function rememberPart<P extends object>(load: Loader<P>) {
  let part: ComponentType<P> | null = null;
  let pending: Promise<void> | null = null;
  const preload = () => {
    pending ??= load().then(
      (component) => {
        part = component;
      },
      (failure: unknown) => {
        pending = null;
        throw failure;
      },
    );
    return pending;
  };
  return { loaded: () => part, preload };
}

/**
 * A part of a page that most visits never open – settings, a dialog, a tool panel. Its code
 * is fetched when it is first shown, so the page itself starts sooner. If that fails, the
 * person sees it and can try again; nothing around the part is affected.
 */
export function lazyPart<P extends object>(
  load: Loader<P>,
  { when, fallback }: PartOptions<P> = {},
): LazyPart<P> {
  const { loaded, preload } = rememberPart(load);
  function Part(props: P) {
    const wanted = when ? when(props) : true;
    const { failed, ...again } = useLoadedPart(loaded, preload, wanted);
    const Loaded = loaded();
    if (Loaded) return <Loaded {...props} />;
    if (fallback) return fallback(props);
    if (!wanted) return null;
    return <LazyPartNotice failed={failed} {...again} floating={when !== undefined} />;
  }
  return Object.assign(Part, { preload });
}

/** Runs once the browser has nothing more urgent to do, at the latest after `latest` ms. */
export function whenQuiet(run: () => void, latest = 2500): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const handle = window.requestIdleCallback(run, { timeout: latest });
    return () => window.cancelIdleCallback(handle);
  }
  const handle = window.setTimeout(run, 400);
  return () => window.clearTimeout(handle);
}

/**
 * Fetches parts one after another while the visible page is idle, so opening them later is
 * instant. Not in the browser's data saver mode; there they load when they are opened.
 */
export function useWarmParts(parts: readonly { preload: () => Promise<void> }[]) {
  const list = useRef(parts);
  useEffect(() => {
    const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
    if (connection?.saveData) return;
    let cancel = () => {};
    let active = true;
    const next = (index: number) => {
      const part = list.current[index];
      if (!active || !part) return;
      cancel = whenQuiet(() => {
        loadInBackground(part.preload).then(() => next(index + 1), ignoreFailure);
      });
    };
    next(0);
    return () => {
      active = false;
      cancel();
    };
  }, []);
}

// Opening the part tries again and reports the failure there.
const ignoreFailure = () => {};

type EarlyEvents = Record<string, (event: Event) => Event | null>;

/** The same event once more, for a listener that was not there yet. Marks the first as handled. */
export function repeatEvent(event: Event): Event {
  event.preventDefault();
  return new CustomEvent(event.type, {
    detail: (event as CustomEvent).detail as unknown,
    cancelable: true,
  });
}

/**
 * A part that works in the background of every page, such as the plus menu. It starts after
 * the page is visible. Window events it listens to load it at once and are repeated when it
 * is ready, so an early tap is not lost.
 */
export function backgroundPart<P extends object>(load: Loader<P>, early: EarlyEvents) {
  const { loaded, preload } = rememberPart(load);
  const preloadQuietly = () => loadInBackground(preload);
  return function BackgroundPart(props: P) {
    const [soon, setSoon] = useState(false);
    /** How often someone has already asked for the part. Then a failure must not stay silent. */
    const [asked, setAsked] = useState(0);
    const missed = useRef<Event | null>(null);
    const { failed, ...again } = useLoadedPart(
      loaded,
      asked ? preload : preloadQuietly,
      soon,
      asked,
    );
    const Loaded = soon ? loaded() : null;
    const ready = Loaded !== null;
    useEffect(() => whenQuiet(() => setSoon(true)), []);
    useEffect(() => {
      if (ready) {
        // The part's own listeners are attached before this effect of its parent runs.
        const event = missed.current;
        missed.current = null;
        if (event) window.dispatchEvent(event);
        return;
      }
      const listeners = Object.entries(early).map(([name, repeat]) => {
        const listener = (event: Event) => {
          const again = repeat(event);
          if (!again) return;
          missed.current = again;
          setSoon(true);
          setAsked((count) => count + 1);
        };
        window.addEventListener(name, listener);
        return () => window.removeEventListener(name, listener);
      });
      return () => listeners.forEach((remove) => remove());
    }, [ready]);
    if (Loaded) return <Loaded {...props} />;
    return asked && failed ? <LazyPartNotice key={asked} failed {...again} floating /> : null;
  };
}
