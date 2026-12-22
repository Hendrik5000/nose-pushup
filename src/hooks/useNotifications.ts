import { useEffect } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  isNotifyEnabled,
  markReminderSent,
  reminderSentToday,
  reminderTimeReached,
  showNotification,
  todayKey,
} from "@/lib/notifications";
import { cachedRead, HOME_DATA_CACHE_TTL_MS } from "@/lib/cached-read";
import { ALO_EVENT, ALO_REMOTE_EVENT, getAloOwner, listAlo } from "@/lib/alo-store";
import {
  dueTaskNotifications,
  readDeliveredTaskNotifications,
  rememberDeliveredTaskNotifications,
  taskNotificationsEnabled,
  TASK_NOTIFICATION_URL,
} from "@/lib/task-notifications";

const CHECK_INTERVAL_MS = 60_000;

/**
 * Erinnert ans Training, wenn das Tagesziel noch offen ist, und meldet
 * den Start eigener Battles. Einladungen und Anrufe laufen über das Postfach.
 */
export function useNotifications(userId: string) {
  useEffect(() => {
    if (!userId) return;

    let cancelled = false;
    let trainingPending = false;
    let tasksPending = false;
    const currentAccount = () => !cancelled && getAloOwner() === userId;
    const checkReminder = async () => {
      if (!currentAccount() || trainingPending || !isNotifyEnabled()) return;
      if (reminderSentToday(userId) || !reminderTimeReached()) return;
      trainingPending = true;
      try {
        const today = todayKey();
        const [profileRead, statsRead] = await Promise.all([
          cachedRead(`alo-home-profile:${userId}`, HOME_DATA_CACHE_TTL_MS, async () => {
            const { data, error } = await supabase
              .from("profiles")
              .select("current_streak, daily_goal")
              .eq("id", userId)
              .maybeSingle();
            return { data, error };
          }),
          cachedRead(`alo-home-daily:${userId}:${today}`, HOME_DATA_CACHE_TTL_MS, async () => {
            const { data, error } = await supabase
              .from("daily_stats")
              .select("total_reps")
              .eq("user_id", userId)
              .eq("day", today)
              .maybeSingle();
            return { data, error };
          }),
        ]);
        if (!currentAccount() || profileRead.error || statsRead.error) return;

        const goal = (profileRead.data as { daily_goal: number | null } | null)?.daily_goal ?? 50;
        const done = (statsRead.data as { total_reps: number | null } | null)?.total_reps ?? 0;
        if (done >= goal) return;

        const streak =
          (profileRead.data as { current_streak: number | null } | null)?.current_streak ?? 0;
        const missing = Math.max(1, goal - done);
        const shown = await showNotification(
          streak > 0 ? `Streak retten: ${streak} Tage 🔥` : "Zeit für Push-Ups 💪",
          `Noch ${missing} Wiederholungen bis zu deinem Tagesziel.`,
          "np-daily-reminder",
        );
        if (shown && currentAccount()) markReminderSent(userId);
      } catch {
        // The reminder is best-effort; retry on the next interval/foreground event.
      } finally {
        trainingPending = false;
      }
    };

    const checkTasks = async () => {
      if (!currentAccount() || tasksPending) return;
      tasksPending = true;
      try {
        if (!taskNotificationsEnabled(window.localStorage, userId)) return;
        const now = Date.now();
        const delivered = readDeliveredTaskNotifications(window.localStorage, userId, now);
        const due = dueTaskNotifications(listAlo("task", userId), now, delivered);
        if (!due.length || !currentAccount()) return;
        const shown = await showNotification(
          "Alo-Aufgaben",
          due.length === 1 ? "Eine Aufgabe ist fällig." : `${due.length} Aufgaben sind fällig.`,
          "alo-task-due",
          TASK_NOTIFICATION_URL,
        );
        if (shown && currentAccount())
          rememberDeliveredTaskNotifications(window.localStorage, userId, now, due);
      } catch {
        // No real notification was confirmed; the next check can retry.
      } finally {
        tasksPending = false;
      }
    };
    void checkReminder();
    void checkTasks();
    const timer = setInterval(() => {
      void checkReminder();
      void checkTasks();
    }, CHECK_INTERVAL_MS);
    const onTasksChanged = () => {
      void checkTasks();
    };
    window.addEventListener(ALO_EVENT, onTasksChanged);
    window.addEventListener(ALO_REMOTE_EVENT, onTasksChanged);

    const channel = supabase
      .channel("np-notifications")
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "battles",
          filter: `host_id=eq.${userId}`,
        },
        (payload) => {
          const row = payload.new as {
            status?: string;
            guest_id?: string | null;
          };
          if (currentAccount() && row.status === "active" && row.guest_id) {
            toast("Dein Battle startet", {
              description: "Ein Gegner ist beigetreten.",
            });
            void showNotification(
              "Battle startet",
              "Ein Gegner ist deinem Battle beigetreten.",
              "np-battle",
            );
          }
        },
      )
      .subscribe();

    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void checkReminder();
        void checkTasks();
      }
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener(ALO_EVENT, onTasksChanged);
      window.removeEventListener(ALO_REMOTE_EVENT, onTasksChanged);
      document.removeEventListener("visibilitychange", onVisible);
      void supabase.removeChannel(channel);
    };
  }, [userId]);
}
