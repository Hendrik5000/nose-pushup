import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Bell,
  BellOff,
  BellRing,
  ChevronDown,
  Clock,
  Dumbbell,
  ListTodo,
  RefreshCw,
  Smartphone,
} from "lucide-react";
import {
  DEFAULT_REMINDER_TIME,
  getReminderPreferences,
  isPushVapidKeyConfigured,
  notificationPermission,
  notificationsSupported,
  requestNotificationPermission,
  setNotifyEnabled,
  setReminderTime,
  showNotification,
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
import { TimeWheel } from "./alarm/TimeWheel";
import { CallNetworkCheck } from "./CallNetworkCheck";
import { SettingsIcon, settingsTone } from "./settings/SettingsPieces";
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

const notificationRowClass = "settings-place min-h-14";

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
          toast.error("Dein Browser erlaubt noch keine Benachrichtigungen");
          return;
        }
      }
      const { data, error } = await supabase.auth.getSession();
      if (!valid() || error || data.session?.user.id !== owner) return;
      setNotifyEnabled(owner, next);
      setEnabled(next);
      setLegacySetting(false);
      if (next) {
        toast.success("Tägliche Erinnerung eingeschaltet");
      } else {
        toast.info("Tägliche Erinnerung ausgeschaltet");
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
          toast.error("Dein Browser erlaubt noch keine Benachrichtigungen");
          return;
        }
      }
      const { data, error } = await supabase.auth.getSession();
      if (!valid() || error || data.session?.user.id !== owner || data.session.user.is_anonymous)
        return;
      setTaskNotificationsEnabled(window.localStorage, owner, next);
      setTaskEnabled(next);
      toast.info(
        next ? "Aufgaben-Erinnerungen eingeschaltet" : "Aufgaben-Erinnerungen ausgeschaltet",
      );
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
        toast.info("Hier hat sich gerade etwas geändert. Tippe bitte noch einmal.");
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
        toast.info("Push-Nachrichten ausgeschaltet");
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
        toast.success("Push-Nachrichten eingeschaltet");
      }
    } catch (error) {
      if (!valid()) return;
      if (error instanceof Error && error.message === VAPID_KEY_CONFIGURATION_ERROR) {
        toast.error("Push-Nachrichten sind bei Alo noch nicht eingerichtet");
      } else if (error instanceof Error && error.message === "Permission not granted") {
        toast.error("Dein Browser erlaubt noch keine Benachrichtigungen");
      } else {
        toast.error("Das hat nicht geklappt. Versuche es noch einmal.");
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
      ? "Wird geprüft …"
      : pushStatus === "unsupported"
        ? "Dieser Browser kann das nicht"
        : pushStatus === "sign-in"
          ? "Dafür brauchst du ein Alo-Konto"
          : pushStatus === "unknown"
            ? "Gerade nicht erreichbar. Prüfe es später noch einmal."
            : pushStatus === "unregistered"
              ? "Für dieses Konto neu einschalten"
              : pushEnabled || isPushVapidKeyConfigured()
                ? "Nexus, Anrufe und Battles, auch wenn Alo zu ist"
                : "Bei Alo noch nicht eingerichtet";

  const devicePermission = notificationPermissionStatus(permission);
  const localHint = activeNotificationHint(permission, Boolean(localOwner && enabled), "local");
  const taskHint = activeNotificationHint(permission, Boolean(taskOwner && taskEnabled), "local");
  const pushDeliveryHint = activeNotificationHint(permission, pushEnabled, "push");
  const [hour, minute] = time.split(":").map(Number);
  const changeTime = (hours: number, minutes: number) => {
    if (localOwnerRef.current !== localOwner || !localOwner) return;
    const next = [hours, minutes].map((part) => String(part).padStart(2, "0")).join(":");
    try {
      setReminderTime(localOwner, next);
      setTime(next);
    } catch {
      toast.error("Erinnerungszeit konnte nicht gespeichert werden");
    }
  };
  const preview = async () => {
    const shown = await showNotification(
      "So meldet sich Alo",
      "Tippst du darauf, bist du wieder hier.",
      "alo-preview",
      "/settings/notifications",
    );
    if (!shown) toast.error("Dein Browser hat die Probe nicht angezeigt");
  };
  return (
    <div>
      <div className="settings-cover" {...settingsTone(-125)}>
        <span className="settings-cover-icon" aria-hidden="true">
          {permission === "granted" ? (
            <BellRing />
          ) : permission === "denied" ? (
            <BellOff />
          ) : (
            <Bell />
          )}
        </span>
        <div role="status">
          <span>Browser-Berechtigung</span>
          <strong>{devicePermission.label}</strong>
          <span>{devicePermission.hint}</span>
        </div>
        <div className="settings-cover-actions">
          {permission === "granted" && (
            <button type="button" onClick={() => void preview()}>
              Probe zeigen
            </button>
          )}
          <button
            type="button"
            data-round=""
            aria-label="Status erneut prüfen"
            disabled={loading || pushStatus === "checking"}
            onClick={() => refreshStatus.current?.()}
          >
            <RefreshCw aria-hidden="true" />
          </button>
        </div>
      </div>
      <button
        type="button"
        onClick={() => void toggleLocal()}
        aria-pressed={enabled}
        disabled={!localOwner || !supported || localLoading}
        className={notificationRowClass}
      >
        <SettingsIcon icon={Dumbbell} turn={-160} />
        <span className="settings-words">
          <strong>Tägliche Erinnerung</strong>
          <span>
            {localOwner ? "Einmal am Tag, wenn dein Tagesziel noch fehlt" : "Melde dich zuerst an"}
          </span>
          {localHint && <span>{localHint}</span>}
        </span>
        <NotificationToggleState
          active={enabled}
          busy={localLoading}
          unavailable={!localOwner || !supported}
        />
      </button>
      {enabled && localOwner && (
        <details className="settings-time">
          <summary className="settings-place">
            <SettingsIcon icon={Clock} turn={-160} />
            <span className="settings-words">
              <strong>Um {time} Uhr</strong>
              <span>Zum Ändern antippen</span>
            </span>
            <ChevronDown className="settings-place-way" aria-hidden="true" />
          </summary>
          <div role="group" aria-label="Erinnerungszeit">
            <TimeWheel
              label="Stunde"
              unit="Uhr"
              count={24}
              value={hour}
              onChange={(next) => changeTime(next, minute)}
            />
            <span aria-hidden="true">:</span>
            <TimeWheel
              label="Minute"
              unit={minute === 1 ? "Minute" : "Minuten"}
              count={60}
              value={minute}
              onChange={(next) => changeTime(hour, next)}
            />
          </div>
        </details>
      )}
      {legacySetting && (
        <p className="pb-2 text-xs text-muted-foreground">
          Früher galt die Erinnerung für alle Konten auf diesem Gerät. Schalte sie für dieses Konto
          neu ein.
        </p>
      )}
      <button
        type="button"
        onClick={() => void togglePush()}
        aria-pressed={pushEnabled}
        disabled={loading || !canChangePush(pushStatus)}
        className={notificationRowClass}
      >
        <SettingsIcon icon={Smartphone} turn={0} />
        <span className="settings-words">
          <strong>Push-Nachrichten</strong>
          <span>{pushHint}</span>
          {pushDeliveryHint && <span>{pushDeliveryHint}</span>}
        </span>
        <NotificationToggleState
          active={pushEnabled}
          busy={loading || pushStatus === "checking"}
          unavailable={!canChangePush(pushStatus)}
        />
      </button>
      {pushStatus === "unregistered" && (
        <p className="pb-2 text-xs text-muted-foreground">
          Auf diesem Gerät bekam zuletzt ein anderes Konto die Nachrichten. Schaltest du sie ein,
          bekommst du sie.
        </p>
      )}
      <button
        type="button"
        onClick={() => void toggleTasks()}
        aria-pressed={taskEnabled}
        disabled={!taskOwner || !supported || taskLoading}
        className={notificationRowClass}
      >
        <SettingsIcon icon={ListTodo} turn={115} />
        <span className="settings-words">
          <strong>Aufgaben-Erinnerungen</strong>
          <span>
            {taskOwner ? "Wenn eine Aufgabe fällig ist" : "Dafür brauchst du ein Alo-Konto"}
          </span>
          {taskHint && <span>{taskHint}</span>}
        </span>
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
