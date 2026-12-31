import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { NEXUS_CALLS_ENABLED } from "@/lib/calls/nexus-call-policy";
import { supabase } from "@/integrations/supabase/client";
import { CallSession, type CallState } from "@/lib/calls/call-session";
import type { CallKind, IncomingCall } from "@/lib/calls/calls-client";
import {
  callsClient,
  callsSupported,
  createBrowserPeer,
  createSupabaseCallTransport,
  prepareBrowserPeer,
  getCallMedia,
} from "@/lib/calls/supabase-calls";
import { BackendNotReadyError } from "@/lib/friends/rpc";
import { startCallWithPush } from "@/lib/call-start.functions";
import {
  closeIncomingCallNotification,
  parseCallNotificationAction,
  showIncomingCallNotification,
} from "@/lib/calls/call-notifications";
import { ActiveCallOverlay } from "./ActiveCallOverlay";
import {
  minimizedAudioCallSummary,
  type MinimizedAudioCall,
} from "@/lib/calls/minimized-audio-call";
import { IncomingCallDialog } from "./IncomingCallDialog";

export type CallPeer = { id: string; name: string; avatarUrl: string | null };

export type ActiveCall = {
  callId: string;
  role: "caller" | "callee";
  kind: CallKind;
  peer: CallPeer;
  session: CallSession;
};

type CallsContextValue = {
  supported: boolean;
  /** True while a call is ringing or running. */
  inCall: boolean;
  minimizedCall: MinimizedAudioCall | null;
  restoreActiveCall: () => void;
  startCall: (peer: CallPeer, kind: CallKind, conversationId?: string | null) => Promise<void>;
};

const DISABLED_CALLS: CallsContextValue = {
  supported: false,
  inCall: false,
  minimizedCall: null,
  restoreActiveCall: () => undefined,
  startCall: async () => undefined,
};

const CallsContext = createContext<CallsContextValue>(DISABLED_CALLS);

export function useCalls(): CallsContextValue {
  return useContext(CallsContext);
}

const INCOMING_POLL_MS = 6000;

export function CallProvider({
  userId,
  isGuest,
  hasIsland = false,
  children,
}: {
  userId: string;
  isGuest: boolean;
  hasIsland?: boolean;
  children: ReactNode;
}) {
  // Do not mount the call lifecycle while locked: no subscriptions, polling, media,
  // incoming dialog or active call restoration (even for admins).
  if (!NEXUS_CALLS_ENABLED)
    return <CallsContext.Provider value={DISABLED_CALLS}>{children}</CallsContext.Provider>;

  return (
    <AccountCallProvider
      key={`${userId}:${isGuest}`}
      userId={userId}
      isGuest={isGuest}
      hasIsland={hasIsland}
    >
      {children}
    </AccountCallProvider>
  );
}

function AccountCallProvider({
  userId,
  isGuest,
  hasIsland,
  children,
}: {
  userId: string;
  isGuest: boolean;
  hasIsland: boolean;
  children: ReactNode;
}) {
  const supported = callsSupported() && !isGuest;
  const [active, setActive] = useState<ActiveCall | null>(null);
  const [minimized, setMinimized] = useState(false);
  const restoreActiveCall = useCallback(() => setMinimized(false), []);

  const [state, setState] = useState<CallState | null>(null);
  const [incoming, setIncoming] = useState<IncomingCall[]>([]);
  const activeRef = useRef<ActiveCall | null>(null);
  const minimizeActiveCall = useCallback(() => {
    const current = activeRef.current;
    if (current?.kind === "audio" && current.session.getState().phase === "connected")
      setMinimized(true);
  }, []);
  const mounted = useRef(false);
  const transitionPending = useRef(false);
  const [pending, setPending] = useState(false);
  const incomingRequest = useRef(0);
  const removeSessionListener = useRef<(() => void) | null>(null);
  const endTimer = useRef<number | null>(null);
  const dismissed = useRef<Set<string>>(new Set());
  const notified = useRef<Set<string>>(new Set());

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      incomingRequest.current++;
      removeSessionListener.current?.();
      removeSessionListener.current = null;
      if (endTimer.current !== null) window.clearTimeout(endTimer.current);
      activeRef.current?.session.dispose();
      activeRef.current = null;
      for (const id of notified.current) void closeIncomingCallNotification(id);
      notified.current.clear();
    };
  }, []);

  const begin = useCallback(
    async (call: Omit<ActiveCall, "session">) => {
      if (!mounted.current || activeRef.current) return;
      const session = new CallSession({
        callId: call.callId,
        role: call.role,
        kind: call.kind,
        myUserId: userId,
        transport: createSupabaseCallTransport(userId),
        createPeer: () => createBrowserPeer() as never,
        preparePeer: (peer) =>
          prepareBrowserPeer(peer as unknown as RTCPeerConnection, call.callId),
        getMedia: (kind) => getCallMedia(kind) as never,
        createRemoteStream: (tracks) => new MediaStream([...tracks] as MediaStreamTrack[]),
      });
      const next: ActiveCall = { ...call, session };
      activeRef.current = next;
      setMinimized(false);
      setActive(next);
      setState(session.getState());
      removeSessionListener.current = session.onChange((s) => {
        if (!mounted.current || activeRef.current?.session !== session) return;
        setState(s);
        if (s.phase === "ended" || s.phase === "failed") {
          if (s.message) toast(s.message);
          endTimer.current = window.setTimeout(() => {
            if (!mounted.current || activeRef.current?.session !== session) return;
            removeSessionListener.current?.();
            removeSessionListener.current = null;
            activeRef.current = null;
            setActive(null);
            setMinimized(false);
            endTimer.current = null;
          }, 1200);
        }
      });
      void session.start().catch(() => session.dispose());
    },
    [userId],
  );

  const startCall = useCallback(
    async (peer: CallPeer, kind: CallKind, conversationId?: string | null) => {
      if (!supported) {
        toast("Anrufe werden von diesem Gerät oder Browser nicht unterstützt.");
        return;
      }
      if (activeRef.current || transitionPending.current || !mounted.current) {
        toast("Du bist bereits in einem Anruf oder stellst eine Verbindung her.");
        return;
      }
      transitionPending.current = true;
      setPending(true);
      try {
        const result = await startCallWithPush({
          data: { calleeId: peer.id, kind, conversationId: conversationId ?? null },
        });
        if (!mounted.current) return;
        if (!result.ok) {
          toast(result.message);
          return;
        }
        await begin({ callId: result.callId, role: "caller", kind, peer });
      } catch (error) {
        if (mounted.current)
          toast(
            error instanceof BackendNotReadyError
              ? "Anrufe sind auf dem Server noch nicht eingerichtet."
              : "Der Anruf konnte nicht gestartet werden.",
          );
      } finally {
        transitionPending.current = false;
        if (mounted.current) setPending(false);
      }
    },
    [begin, supported],
  );

  const refreshIncoming = useCallback(async () => {
    if (!supported || !mounted.current) return;
    const token = ++incomingRequest.current;
    try {
      const list = await callsClient.listIncoming();
      if (!mounted.current || token !== incomingRequest.current) return;
      const current = list.filter((call) => !dismissed.current.has(call.callId));
      setIncoming(current);
      for (const id of notified.current) {
        if (!current.some((entry) => entry.callId === id)) {
          notified.current.delete(id);
          void closeIncomingCallNotification(id);
        }
      }
      if (
        !activeRef.current &&
        !transitionPending.current &&
        document.visibilityState === "hidden"
      ) {
        for (const call of current) {
          if (notified.current.has(call.callId)) continue;
          notified.current.add(call.callId);
          void showIncomingCallNotification(call, userId).then((shown) => {
            if (!shown) notified.current.delete(call.callId);
            if (
              !mounted.current ||
              dismissed.current.has(call.callId) ||
              !notified.current.has(call.callId)
            ) {
              void closeIncomingCallNotification(call.callId);
            }
          });
        }
      }
    } catch {
      // Calls are optional; keep quiet when the backend is unavailable.
    }
  }, [supported, userId]);

  useEffect(() => {
    if (!supported) return;
    void refreshIncoming();
    const channel = supabase
      .channel(`incoming-calls-${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "calls", filter: `callee_id=eq.${userId}` },
        () => void refreshIncoming(),
      )
      .subscribe();
    const interval = setInterval(() => void refreshIncoming(), INCOMING_POLL_MS);
    const onFocus = () => void refreshIncoming();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
      void supabase.removeChannel(channel);
    };
  }, [refreshIncoming, supported, userId]);

  const answer = useCallback(
    async (call: IncomingCall, accept: boolean) => {
      if (!mounted.current || transitionPending.current || activeRef.current) return;
      transitionPending.current = true;
      setPending(true);
      dismissed.current.add(call.callId);
      notified.current.delete(call.callId);
      void closeIncomingCallNotification(call.callId);
      setIncoming((list) => list.filter((entry) => entry.callId !== call.callId));
      try {
        const result = await callsClient.respond(call.callId, accept);
        if (!mounted.current || !accept) return;
        if (result !== "accepted") {
          toast("Der Anruf wurde bereits beendet.");
          return;
        }
        await begin({
          callId: call.callId,
          role: "callee",
          kind: call.kind,
          peer: { id: call.callerId, name: call.callerName, avatarUrl: call.callerAvatarUrl },
        });
      } catch {
        if (mounted.current) {
          dismissed.current.delete(call.callId);
          toast("Die Antwort auf den Anruf konnte nicht gesendet werden.");
          void refreshIncoming();
        }
      } finally {
        transitionPending.current = false;
        if (mounted.current) setPending(false);
      }
    },
    [begin, refreshIncoming],
  );

  useEffect(() => {
    if (!supported || !("serviceWorker" in navigator)) return;
    const onNotificationAction = (event: MessageEvent) => {
      if (event.source !== navigator.serviceWorker.controller || !event.source) return;
      const action = parseCallNotificationAction(event.data);
      if (
        !action ||
        action.ownerId !== userId ||
        !mounted.current ||
        activeRef.current ||
        transitionPending.current
      )
        return;
      void callsClient
        .listIncoming()
        .then((fresh) => {
          if (!mounted.current || activeRef.current || transitionPending.current) return;
          const call = fresh.find((entry) => entry.callId === action.callId);
          if (call) void answer(call, action.action === "accept");
        })
        .catch(() => undefined);
    };
    const announceReady = () =>
      navigator.serviceWorker.controller?.postMessage({
        type: "alo-call-action-ready",
        ownerId: userId,
      });
    navigator.serviceWorker.addEventListener("message", onNotificationAction);
    navigator.serviceWorker.addEventListener("controllerchange", announceReady);
    announceReady();
    const retryReady = window.setTimeout(announceReady, 750);
    const lastReady = window.setTimeout(announceReady, 1800);
    return () => {
      window.clearTimeout(retryReady);
      window.clearTimeout(lastReady);
      navigator.serviceWorker.removeEventListener("message", onNotificationAction);
      navigator.serviceWorker.removeEventListener("controllerchange", announceReady);
    };
  }, [answer, supported, userId]);

  const minimizedCall = useMemo(
    () => (active ? minimizedAudioCallSummary(minimized, active.kind, state) : null),
    [active, minimized, state],
  );
  const minimizedVisible = minimizedCall !== null;
  useEffect(() => {
    if (!minimizedVisible) return;
    const frame = window.requestAnimationFrame(() => {
      document.querySelector<HTMLButtonElement>("[data-alo-call-restore]")?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [minimizedVisible, hasIsland]);
  const value = useMemo<CallsContextValue>(
    () => ({
      supported,
      inCall: active !== null || pending,
      startCall,
      minimizedCall,
      restoreActiveCall,
    }),
    [active, pending, startCall, supported, minimizedCall, restoreActiveCall],
  );

  const ringing = active || pending ? null : (incoming[0] ?? null);

  return (
    <CallsContext.Provider value={value}>
      {children}
      <IncomingCallDialog
        call={ringing}
        onAnswer={(accept) => ringing && void answer(ringing, accept)}
      />
      {minimizedCall && !hasIsland && (
        <button
          type="button"
          data-alo-call-restore
          className="fixed left-1/2 top-[max(0.5rem,env(safe-area-inset-top))] z-[105] flex min-h-11 max-w-[90vw] -translate-x-1/2 items-center gap-2 rounded-full bg-black px-4 text-sm text-white shadow-lg"
          onClick={restoreActiveCall}
          aria-label={`Nexus-Sprachanruf öffnen, Mikrofon ${minimizedCall.microphoneActive ? "aktiv" : "stumm"}`}
        >
          <span>Nexus-Anruf</span>
          <span className="text-xs">
            {minimizedCall.microphoneActive ? "Mikrofon an" : "Stumm"}
          </span>
        </button>
      )}
      {active && state && (
        <ActiveCallOverlay
          call={active}
          state={state}
          minimized={minimized}
          onMinimize={minimizeActiveCall}
          onRestore={restoreActiveCall}
        />
      )}
    </CallsContext.Provider>
  );
}
