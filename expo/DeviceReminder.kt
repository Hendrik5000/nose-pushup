package app.lovable.nosypushup

import android.Manifest
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.SystemClock
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.WritableMap
import java.util.UUID

/** An explicitly requested, one-shot, device-local reminder. No account data, private text,
 * exact-alarm permission, repeating jobs, network, boot receiver or background service. */
internal object DeviceReminder {
    const val CHANNEL = "alo_device_reminders"
    private const val ALARM_ID = 48128
    private const val NOTIFICATION_ID = 48129
    private const val ACTION = "app.lovable.nosypushup.DEVICE_REMINDER"
    private const val EXPIRY_MS = 7_200_000L
    private val lock = Any()
    private fun available(context: Context) =
        Build.VERSION.SDK_INT >= 26 && !context.packageName.endsWith(".emulator")
    private fun settings(context: Context) = context.getSharedPreferences("alo_device_reminder", Context.MODE_PRIVATE)
    private fun alarms(context: Context) = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    private fun notifications(context: Context) = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    private fun intent(context: Context) = Intent(context, AloDeviceReminderReceiver::class.java).setAction(ACTION)
    private fun existing(context: Context): PendingIntent? =
        PendingIntent.getBroadcast(context, ALARM_ID, intent(context),
            PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_ONE_SHOT)

    private fun readiness(context: Context): String {
        if (!available(context)) return "unsupported"
        if (Build.VERSION.SDK_INT >= 33 &&
            context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            return "permission"
        val manager = notifications(context)
        if (!manager.areNotificationsEnabled()) return "disabled"
        if (manager.getNotificationChannel(CHANNEL)?.importance == NotificationManager.IMPORTANCE_NONE)
            return "channel-disabled"
        return "idle"
    }

    private fun channelStatus(context: Context): String {
        val channel = notifications(context).getNotificationChannel(CHANNEL)
        return when {
            channel == null -> "new"
            channel.importance == NotificationManager.IMPORTANCE_NONE -> "disabled"
            else -> "enabled"
        }
    }

    private fun response(status: String, remaining: Long = 0, blocked: Boolean = false, channel: String = "unknown"): WritableMap =
        Arguments.createMap().apply {
            putString("status", status)
            putDouble("remainingMs", remaining.toDouble())
            putBoolean("deliveryBlocked", blocked)
            putString("channel", channel)
        }

    private fun validDeadline(created: Long, due: Long, now: Long) =
        created > 0 && due > created && due - created in 900_000L..3_600_000L &&
        now >= created && now <= due + EXPIRY_MS

    fun status(context: Context): WritableMap = synchronized(lock) {
        try {
            val ready = readiness(context)
            if (ready == "unsupported") return@synchronized response(ready)
            val channel = channelStatus(context)
            val prefs = settings(context)
            val token = prefs.getString("token", null)
            val created = prefs.getLong("created", 0)
            val due = prefs.getLong("due", 0)
            val now = SystemClock.elapsedRealtime()
            val pending = existing(context)
            if (pending != null && token != null && validDeadline(created, due, now))
                return@synchronized response("pending", (due - now).coerceAtLeast(0), ready != "idle", channel)
            if (pending != null) {
                alarms(context).cancel(pending)
                pending.cancel()
            }
            // A one-shot PendingIntent is consumed before onReceive. Don't clear a valid
            // due token during that tiny dispatch window; the receiver consumes it.
            if (token != null && (!validDeadline(created, due, now) || now < due))
                prefs.edit().clear().commit()
            response(ready, channel = channel)
        } catch (_: Exception) { response("failed") }
    }

    fun schedule(context: Context, minutes: Double): String = synchronized(lock) {
        if (minutes !in listOf(15.0, 30.0, 60.0)) return@synchronized "invalid"
        try {
            val ready = readiness(context)
            if (ready != "idle") return@synchronized ready
            if (existing(context) != null) return@synchronized "pending"
            val manager = notifications(context)
            manager.createNotificationChannel(NotificationChannel(CHANNEL, "Alo Geräte-Erinnerungen",
                NotificationManager.IMPORTANCE_DEFAULT).apply {
                description = "Von dir auf diesem Gerät geplante einmalige Erinnerungen"
                setShowBadge(false)
            })
            if (readiness(context) != "idle") return@synchronized "channel-disabled"
            val now = SystemClock.elapsedRealtime()
            val due = now + minutes.toLong() * 60_000L
            val token = UUID.randomUUID().toString()
            val pending = PendingIntent.getBroadcast(context, ALARM_ID,
                intent(context).putExtra("token", token),
                PendingIntent.FLAG_CANCEL_CURRENT or PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_ONE_SHOT)
                ?: return@synchronized "failed"
            val prefs = settings(context)
            if (!prefs.edit().putString("token", token).putLong("created", now).putLong("due", due).commit()) {
                pending.cancel()
                return@synchronized "failed"
            }
            try {
                // Inexact, monotonic clock: no special permission, time can be delayed by Android.
                alarms(context).setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, due, pending)
            } catch (_: Exception) {
                pending.cancel()
                prefs.edit().clear().commit()
                return@synchronized "failed"
            }
            "scheduled"
        } catch (_: Exception) { "failed" }
    }

    fun cancel(context: Context): Boolean = synchronized(lock) {
        try {
            if (!available(context)) return@synchronized false
            // First invalidate the token, so a racing one-shot broadcast cannot post.
            val cleared = settings(context).edit().clear().commit()
            existing(context)?.let {
                alarms(context).cancel(it)
                it.cancel()
            }
            notifications(context).cancel(NOTIFICATION_ID)
            cleared
        } catch (_: Exception) { false }
    }

    fun receive(context: Context, message: Intent?) = synchronized(lock) {
        try {
            if (!available(context) || message == null || message.action != ACTION) return@synchronized
            val prefs = settings(context)
            val token = message.getStringExtra("token")
            if (token == null || token != prefs.getString("token", null)) return@synchronized
            val created = prefs.getLong("created", 0)
            val due = prefs.getLong("due", 0)
            val now = SystemClock.elapsedRealtime()
            // Consume exactly once before any visible effect.
            if (!prefs.edit().clear().commit()) return@synchronized
            if (!validDeadline(created, due, now) || now < due || readiness(context) != "idle")
                return@synchronized
            val manager = notifications(context)
            if (manager.getNotificationChannel(CHANNEL) == null) return@synchronized
            // No personal content or account identifiers; the generic alert cannot expose
            // a task, conversation, health detail or another user's information.
            val launch = context.packageManager.getLaunchIntentForPackage(context.packageName)
                ?: return@synchronized
            if (launch.component?.packageName != context.packageName) return@synchronized
            val tap = PendingIntent.getActivity(context, NOTIFICATION_ID, launch,
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            manager.notify(NOTIFICATION_ID, Notification.Builder(context, CHANNEL)
                .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setContentTitle("Alo")
                .setContentText("Deine Geräte-Erinnerung ist fällig.")
                .setContentIntent(tap)
                .setCategory(Notification.CATEGORY_REMINDER)
                .setVisibility(Notification.VISIBILITY_PRIVATE)
                .setAutoCancel(true)
                .setTimeoutAfter(600_000L)
                .build())
        } catch (_: Exception) { /* Fail closed; do not retry an expired or consumed reminder. */ }
    }
}

/** Explicit, non-exported manifest receiver. Never listens for boot or other broadcasts. */
class AloDeviceReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        DeviceReminder.receive(context, intent)
    }
}
