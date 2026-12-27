import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Bell, BellOff, Smartphone, Clock, RefreshCw } from "lucide-react";
import {
  DEFAULT_REMINDER_TIME,
  getReminderPreferences,
  isPushVapidKeyConfigured,
  notificationPermission,
  notificationsSupported,
  requestNotificationPermission,
  setNotifyEnabled,
  setReminderTime,
  subscribeToPush,
  validateConfiguredPushVapidKey,
  VAPID_KEY_CONFIGURATION_ERROR,
} from "@/lib/notifications";
import {
  notificationPermissionStatus,
  activeNotificationHint,
  type DeviceNotificationPermission,
} from "@/lib/notification-permission-status";
import { supabase } from "@/integrations/supabase/client";
import { CallNetworkCheck } from "./CallNetworkCheck";
import { taskNotificationsEnabled, setTaskNotificationsEnabled } from "@/lib/task-notifications";
import {
  canChangePush,
  PUSH_OWNER_KEY,
  resolvePushStatus,
  shouldReplaceExistingSubscription,
  type PushStatus,
} from "@/lib/push-settings-state";

async function inspectPush() {
  const supported = "serviceWorker" in navigator && "PushManager" in window;
  if (!supported) return { status: "unsupported" as PushStatus, userId: null, sub: null };
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) return { status: "unknown" as PushStatus, userId: null, sub: null };
  const user = sessionData.session?.user;
  if (!user || user.is_anonymous)
    return { status: "sign-in" as PushStatus, userId: null, sub: null };
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = (await reg?.pushManager.getSubscription()) ?? null;
  if (!reg?.active) return { status: "unknown" as PushStatus, userId: user.id, sub };
  if (!sub) return { status: "inactive" as PushStatus, userId: user.id, sub };
  // Read only the ID of this account's registration, never another account or the keys.
  const { data, error } = await supabase
    .from("push_subscriptions")
    .select("id")
    .eq("user_id", user.id)
    .eq("endpoint", sub.endpoint)
    .maybeSingle();
  let ownerMatches = false;
  try {
    ownerMatches = window.localStorage.getItem(PUSH_OWNER_KEY) === user.id;
  } catch {
    // Without a device binding we cannot claim the subscription belongs to this user.
  }
  const status = resolvePushStatus({
    supported,
    authenticated: true,
    subscribed: true,
    registrationVerified: error ? null : Boolean(data?.id),
    ownerMatches,
  });
  return { status, userId: user.id, sub };
}

const notificationRowClass =
  "flex min-h-14 w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-muted/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground disabled:cursor-not-allowed disabled:opacity-60";

function NotificationToggleState({
  active,
  busy,
  unavailable = false,
}: {
  active: boolean;
  busy: boolean;
  unavailable?: boolean;
}) {
  if (busy || unavailable) {
    return (
      <span className="shrink-0 text-xs text-muted-foreground">
        {busy ? "Prüft …" : "Nicht verfügbar"}
      </span>
    );
  }
  return (
    <span aria-hidden="true" className="flex shrink-0 items-center gap-2">
      <span className="text-xs text-muted-foreground">{active ? "Ein" : "Aus"}</span>
      <span
        className={`flex h-6 w-11 items-center rounded-full border p-0.5 ${
          active
            ? "justify-end border-foreground bg-foreground"
            : "justify-start border-muted-foreground bg-background"
        }`}
      >
        <span
          className={`size-4 rounded-full ${active ? "bg-background" : "bg-muted-foreground"}`}
        />
      </span>
    </span>
  );
}

export function NotificationSettings() {
  const [supported, setSupported] = useState(true);
  const [enabled, setEnabled] = useState(false);
  const [localOwner, setLocalOwner] = useState<string | null>(null);
  const localOwnerRef = useRef<string | null | undefined>(undefined);
  const localChange = useRef(0);
  const localPending = useRef(false);
  const [localLoading, setLocalLoading] = useState(false);
  const [legacySetting, setLegacySetting] = useState(false);
  const [pushStatus, setPushStatus] = useState<PushStatus>("checking");
  const pushEnabled = pushStatus === "active";
  const generation = useRef(0);
  const mounted = useRef(false);
  const pending = useRef(false);
  const refreshStatus = useRef<(() => void) | null>(null);
  const observedOwner = useRef<string | null | undefined>(undefined);
  const [time, setTime] = useState(DEFAULT_REMINDER_TIME);
  const [permission, setPermission] = useState<DeviceNotificationPermission>("checking");
  const [loading, setLoading] = useState(false);
  const [taskOwner, setTaskOwner] = useState<string | null>(null);
  const [taskEnabled, setTaskEnabled] = useState(false);
  const [taskLoading, setTaskLoading] = useState(false);
  const taskChange = useRef(0);

  useEffect(() => {
    mounted.current = true;
    setSupported(notificationsSupported());
    setPermission(notificationPermission());
    let timer: number | undefined;
    const refresh = () => {
      const current = ++generation.current;
      setPushStatus("checking");
      void inspectPush()
        .then(({ status }) => {
          if (mounted.current && generation.current === current) setPushStatus(status);
        })
        .catch(() => {
          if (mounted.current && generation.current === current) setPushStatus("unknown");
        });
    };
    refresh();
    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.ready
        .then(() => {
          if (mounted.current && !pending.current) refresh();
        })
        .catch(() => undefined);
    }
    const { data: auth } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextLocal = session?.user?.id ?? null;
      if (nextLocal !== localOwnerRef.current) {
        localOwnerRef.current = nextLocal;
        localChange.current++;
        localPending.current = false;
        setLocalLoading(false);
        setLocalOwner(nextLocal);
        const prefs = getReminderPreferences(nextLocal ?? "");
        setEnabled(prefs.enabled);
        setTime(prefs.time);
        setLegacySetting(prefs.hasLegacySetting);
      }
      const nextOwner = session?.user && !session.user.is_anonymous ? session.user.id : null;
      if (nextOwner === observedOwner.current) return;
      observedOwner.current = nextOwner;
      taskChange.current++;
      setTaskLoading(false);
      setTaskOwner(nextOwner);
      try {
        setTaskEnabled(
          Boolean(nextOwner && taskNotificationsEnabled(window.localStorage, nextOwner)),
        );
      } catch {
        setTaskEnabled(false);
      }
      generation.current++;
      pending.current = false;
      setLoading(false);
      setPushStatus(nextOwner ? "checking" : "sign-in");
      window.clearTimeout(timer);
      // Avoid async Supabase work inside its auth callback.
      timer = window.setTimeout(refresh, 0);
    });
    const onFocus = () => {
      setSupported(notificationsSupported());
      setPermission(notificationPermission());
      if (!pending.current) refresh();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") onFocus();
    };
    refreshStatus.current = onFocus;
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      mounted.current = false;
      refreshStatus.current = null;
      localChange.current++;
      localPending.current = false;
      localOwnerRef.current = undefined;
      taskChange.current++;
      generation.current++;
      pending.current = false;
      window.clearTimeout(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      auth.subscription.unsubscribe();
    };
  }, []);

  const toggleLocal = async () => {
    if (!localOwner || localPending.current || !supported) return;
    const owner = localOwner;
    const next = !enabled;
    const token = ++localChange.current;
    const valid = () =>
      mounted.current && token === localChange.current && localOwnerRef.current === owner;
    localPending.current = true;
    setLocalLoading(true);
    try {
      if (next) {
        const perm = await requestNotificationPermission();
        if (!valid()) return;
        setPermission(perm);
        if (perm !== "granted") {
          toast.error("Berechtigung fehlt");
          return;
        }
      }
      const { data, error } = await supabase.auth.getSession();
      if (!valid() || error || data.session?.user.id !== owner) return;
      setNotifyEnabled(owner, next);
      setEnabled(next);
      setLegacySetting(false);
      if (next) {
        toast.success("Erinnerungen für dieses Konto aktiv!");
      } else {
        toast.info("Erinnerungen deaktiviert");
      }
    } catch {
      if (valid()) toast.error("Einstellung konnte nicht gespeichert werden");
    } finally {
      if (valid()) {
        localPending.current = false;
        setLocalLoading(false);
      }
    }
  };

  const toggleTasks = async () => {
    if (!taskOwner || taskLoading || !supported) return;
    const owner = taskOwner;
    const next = !taskEnabled;
    const token = ++taskChange.current;
    const valid = () => mounted.current && token === taskChange.current;
    setTaskLoading(true);
    try {
      if (next) {
        const perm = await requestNotificationPermission();
        if (!valid()) return;
        setPermission(perm);
        if (perm !== "granted") {
          toast.error("Berechtigung fehlt");
          return;
        }
      }
      const { data, error } = await supabase.auth.getSession();
      if (!valid() || error || data.session?.user.id !== owner || data.session.user.is_anonymous)
        return;
      setTaskNotificationsEnabled(window.localStorage, owner, next);
      setTaskEnabled(next);
      toast.info(next ? "Aufgaben-Erinnerungen aktiviert" : "Aufgaben-Erinnerungen deaktiviert");
      // The notification hook will check due items during its next interval.
    } catch {
      if (valid()) toast.error("Einstellung konnte nicht gespeichert werden");
    } finally {
      if (valid()) setTaskLoading(false);
    }
  };

  const togglePush = async () => {
    if (pending.current || !canChangePush(pushStatus)) return;
    pending.current = true;
    setLoading(true);
    const token = ++generation.current;
    const valid = () => mounted.current && token === generation.current;
    try {
      const actual = await inspectPush();
      if (!valid()) return;
      if (!actual.userId || !canChangePush(actual.status)) {
        setPushStatus(actual.status);
        return;
      }
      const userId = actual.userId;
      if (actual.status !== pushStatus) {
        setPushStatus(actual.status);
        toast.info("Push-Status hat sich geändert. Bitte erneut auswählen.");
        return;
      }
      const sameOwner = async () => {
        if (!valid()) return false;
        const { data, error } = await supabase.auth.getSession();
        const currentUser = data.session?.user;
        return valid() && !error && currentUser?.id === userId && !currentUser?.is_anonymous;
      };
      if (actual.status === "active" && actual.sub) {
        if (!(await sameOwner())) return;
        // Remove the server registration before unsubscribing, so this account no longer receives push.
        const { error } = await supabase
          .from("push_subscriptions")
          .delete()
          .eq("user_id", userId)
          .eq("endpoint", actual.sub.endpoint);
        if (error) throw error;
        if (!(await sameOwner())) return;
        const unsubscribed = await actual.sub.unsubscribe();
        if (!valid()) return;
        if (!unsubscribed) throw new Error("Push subscription removal failed");
        if (window.localStorage.getItem(PUSH_OWNER_KEY) === userId)
          window.localStorage.removeItem(PUSH_OWNER_KEY);
        setPushStatus("inactive");
        toast.info("Push-Benachrichtigungen deaktiviert");
      } else {
        await validateConfiguredPushVapidKey();
        const perm = await requestNotificationPermission();
        if (!valid()) return;
        setPermission(perm);
        if (perm !== "granted") {
          throw new Error("Permission not granted");
        }
        if (!(await sameOwner())) return;
        // A browser subscription without this user's matching row may belong to another account.
        // Rotate it only after the current user's explicit activation click.
        if (shouldReplaceExistingSubscription(actual.status) && actual.sub) {
          const unsubscribed = await actual.sub.unsubscribe();
          if (!unsubscribed) throw new Error("Subscription replacement failed");
        }
        if (!(await sameOwner())) return;
        const sub = await subscribeToPush();
        // A new account might already be inspecting this browser subscription.
        // Do not write it or remove it from an old async operation.
        if (!(await sameOwner())) return;
        const subJSON = sub.toJSON();
        if (!subJSON.endpoint || !subJSON.keys?.p256dh || !subJSON.keys?.auth) {
          if (await sameOwner()) await sub.unsubscribe().catch(() => undefined);
          throw new Error("Push subscription incomplete");
        }
        const { error } = await supabase.from("push_subscriptions").upsert(
          {
            user_id: userId,
            endpoint: subJSON.endpoint,
            p256dh: subJSON.keys.p256dh,
            auth: subJSON.keys.auth,
          },
          { onConflict: "user_id,endpoint" },
        );
        if (error) {
          if (await sameOwner()) await sub.unsubscribe().catch(() => undefined);
          throw error;
        }
        if (!(await sameOwner())) return;
        window.localStorage.setItem(PUSH_OWNER_KEY, userId);
        setPushStatus("active");
        toast.success("Push-Benachrichtigungen aktiviert!");
      }
    } catch (error) {
      if (!valid()) return;
      if (error instanceof Error && error.message === VAPID_KEY_CONFIGURATION_ERROR) {
        toast.error(error.message);
      } else if (error instanceof Error && error.message === "Permission not granted") {
        toast.error("Push-Berechtigung fehlt");
      } else {
        toast.error("Fehler bei Push-Aktivierung");
      }
      // Never show a successful registration on a partially failed operation.
      try {
        const updated = await inspectPush();
        if (valid()) setPushStatus(updated.status);
      } catch {
        if (valid()) setPushStatus("unknown");
      }
    } finally {
      if (valid()) {
        pending.current = false;
        setLoading(false);
      }
    }
  };

  const pushHint =
    pushStatus === "checking"
      ? "Registrierung wird geprüft …"
      : pushStatus === "unsupported"
        ? "Auf diesem Gerät nicht unterstützt"
        : pushStatus === "sign-in"
          ? "Nur mit einem registrierten Alo-Konto"
          : pushStatus === "unknown"
            ? "Registrierung nicht bestätigt"
            : pushStatus === "unregistered"
              ? "Für dieses Konto neu aktivieren"
              : pushEnabled || isPushVapidKeyConfigured()
                ? "Nexus, Anrufe & Battle-Hinweise"
                : "VAPID-Schlüssel fehlt oder ist ungültig";

  const devicePermission = notificationPermissionStatus(permission);
  const localHint = activeNotificationHint(permission, Boolean(localOwner && enabled), "local");
  const taskHint = activeNotificationHint(permission, Boolean(taskOwner && taskEnabled), "local");
  const pushDeliveryHint = activeNotificationHint(permission, pushEnabled, "push");
  return (
    <div className="space-y-3">
      <div className="space-y-2 rounded-2xl bg-muted/40 px-3 py-3">
        <div role="status" className="space-y-1">
          <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm font-medium">
            <span>Browser-Berechtigung</span>
            <span>{devicePermission.label}</span>
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">{devicePermission.hint}</p>
        </div>
        <button
          type="button"
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border px-3 text-xs font-medium text-foreground hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-foreground disabled:opacity-50"
          disabled={loading || pushStatus === "checking"}
          onClick={() => refreshStatus.current?.()}
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Status erneut prüfen
        </button>
      </div>
      <button
        type="button"
        onClick={() => void toggleLocal()}
        aria-pressed={enabled}
        disabled={!localOwner || !supported || localLoading}
        className={notificationRowClass}
      >
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="shrink-0 rounded-full bg-muted p-2 text-foreground">
            {enabled ? <Bell className="h-5 w-5" /> : <BellOff className="h-5 w-5" />}
          </div>
          <div className="min-w-0 break-words">
            <p className="text-sm font-medium text-foreground">Tägliche Erinnerung</p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {localOwner ? "Nur für dieses Alo-Konto auf diesem Gerät" : "Melde dich zuerst an"}
            </p>
            {localHint && (
              <p className="text-xs leading-relaxed text-muted-foreground">{localHint}</p>
            )}
            {!supported && (
              <p className="text-xs leading-relaxed text-muted-foreground">Nicht unterstützt</p>
            )}
          </div>
        </div>
        <NotificationToggleState
          active={enabled}
          busy={localLoading}
          unavailable={!localOwner || !supported}
        />
      </button>
      {enabled && localOwner && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted/40 px-3 py-2">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Clock className="h-5 w-5 text-muted-foreground" />
            <p className="text-sm text-foreground">Zeit</p>
          </div>
          <input
            aria-label="Erinnerungszeit"
            type="time"
            value={time}
            onChange={(e) => {
              if (localOwnerRef.current !== localOwner) return;
              try {
                setReminderTime(localOwner, e.target.value);
                setTime(e.target.value);
              } catch {
                toast.error("Erinnerungszeit konnte nicht gespeichert werden");
              }
            }}
            className="min-h-11 rounded-lg bg-transparent px-2 text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-foreground"
          />
        </div>
      )}
      {legacySetting && (
        <p className="text-xs text-muted-foreground">
          Die bisherige geräteweite Erinnerung wird aus Datenschutzgründen nicht automatisch
          übernommen. Aktiviere sie für dieses Konto erneut.
        </p>
      )}
      <button
        type="button"
        onClick={() => void togglePush()}
        aria-pressed={pushEnabled}
        disabled={loading || !canChangePush(pushStatus)}
        className={notificationRowClass}
      >
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="shrink-0 rounded-full bg-muted p-2 text-foreground">
            <Smartphone className="h-5 w-5" />
          </div>
          <div className="min-w-0 break-words">
            <p className="text-sm font-medium text-foreground">Cloud Push</p>
            <p className="text-xs leading-relaxed text-muted-foreground">{pushHint}</p>
            {pushDeliveryHint && (
              <p className="text-xs leading-relaxed text-muted-foreground">{pushDeliveryHint}</p>
            )}
          </div>
        </div>
        <NotificationToggleState
          active={pushEnabled}
          busy={loading || pushStatus === "checking"}
          unavailable={!canChangePush(pushStatus)}
        />
      </button>
      {pushStatus === "unregistered" && (
        <p className="text-xs text-muted-foreground">
          Die vorhandene Browserregistrierung ist diesem Alo-Konto nicht zugeordnet. Beim Aktivieren
          wird sie auf diesem Gerät ersetzt.
        </p>
      )}
      <button
        type="button"
        onClick={() => void toggleTasks()}
        aria-pressed={taskEnabled}
        disabled={!taskOwner || !supported || taskLoading}
        className={notificationRowClass}
      >
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="shrink-0 rounded-full bg-muted p-2 text-foreground">
            <Bell className="h-5 w-5" />
          </div>
          <div className="min-w-0 break-words">
            <p className="text-sm font-medium text-foreground">Aufgaben-Erinnerungen</p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {taskOwner
                ? "Fällige Aufgaben, solange Alo läuft"
                : "Nur mit einem registrierten Alo-Konto"}
            </p>
            {taskHint && (
              <p className="text-xs leading-relaxed text-muted-foreground">{taskHint}</p>
            )}
          </div>
        </div>
        <NotificationToggleState
          active={taskEnabled}
          busy={taskLoading}
          unavailable={!taskOwner || !supported}
        />
      </button>
      <CallNetworkCheck />
    </div>
  );
}
