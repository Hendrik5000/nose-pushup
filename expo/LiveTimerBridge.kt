package app.lovable.nosypushup

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/** A user-requested, local-only countdown. No service, alarm, data, network or wake lock. */
class LiveTimerBridge(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    override fun getName() = "AloLiveTimer"
    private val channelId = "alo_live_rest"
    private val notificationId = 48127
    private var activeToken: String? = null
    private var activeDeadline: Long = 0
    private val tokens = Regex("^[A-Za-z0-9_-]{16,80}$")
    private val manager get() = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    private fun available(): Boolean =
        Build.VERSION.SDK_INT >= 26 && !context.packageName.endsWith(".emulator")
    private fun allowed(): Boolean =
        available() && manager.areNotificationsEnabled() &&
        (Build.VERSION.SDK_INT < 33 || context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED)

    /** Read actual device settings without creating a channel or posting anything. */
    @ReactMethod
    fun getNotificationReadiness(promise: Promise) {
        try {
            if (!available()) { promise.resolve("unsupported"); return }
            if (Build.VERSION.SDK_INT >= 33 &&
                context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                promise.resolve("permission"); return
            }
            if (!manager.areNotificationsEnabled()) { promise.resolve("disabled"); return }
            val channel = manager.getNotificationChannel(channelId)
            promise.resolve(when {
                channel == null -> "channel-new"
                channel.importance == NotificationManager.IMPORTANCE_NONE -> "channel-disabled"
                else -> "enabled"
            })
        } catch (_: Exception) { promise.resolve("failed") }
    }

    /** Only the actual Alo package and its two fixed existing channels can be opened.
     * JavaScript never supplies a channel ID, and no setting is changed by the app. */
    @ReactMethod
    fun openNotificationSettings(channel: Boolean, promise: Promise) {
        openOwnNotificationSettings(if (channel) channelId else null, promise)
    }

    @ReactMethod
    fun openDeviceReminderChannelSettings(promise: Promise) {
        openOwnNotificationSettings(DeviceReminder.CHANNEL, promise)
    }

    private fun openOwnNotificationSettings(targetChannel: String?, promise: Promise) {
        try {
            if (!available() || context.lifecycleState != com.facebook.react.common.LifecycleState.RESUMED) {
                promise.resolve(false); return
            }
            if (targetChannel != null && ((targetChannel != channelId && targetChannel != DeviceReminder.CHANNEL) ||
                manager.getNotificationChannel(targetChannel) == null)) {
                promise.resolve(false); return
            }
            val intent = Intent(if (targetChannel != null) Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS else Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
                putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                if (targetChannel != null) putExtra(Settings.EXTRA_CHANNEL_ID, targetChannel)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
            promise.resolve(true)
        } catch (_: Exception) { promise.resolve(false) }
    }

    /** Only this app's fixed running rest notification, never notification content. */
    private fun timerNotification() =
        manager.activeNotifications.firstOrNull {
            it.id == notificationId && it.tag == null && it.packageName == context.packageName
        }?.notification

    /** A real system result, not a guarantee of placement on an OEM surface. */
    @ReactMethod
    @Synchronized
    fun getLiveUpdateStatus(promise: Promise) {
        try {
            if (!available() || Build.VERSION.SDK_INT < 36) { promise.resolve("unsupported"); return }
            if (!allowed()) { promise.resolve("notifications-off"); return }
            if (!manager.canPostPromotedNotifications()) { promise.resolve("promotion-off"); return }
            val channel = manager.getNotificationChannel(channelId)
            if (channel != null && channel.importance <= NotificationManager.IMPORTANCE_MIN) {
                promise.resolve("channel-min"); return
            }
            if (activeToken == null || activeDeadline <= System.currentTimeMillis()) {
                promise.resolve("ready"); return
            }
            val notification = timerNotification()
            promise.resolve(when {
                notification == null -> "not-posted"
                (notification.flags and Notification.FLAG_PROMOTED_ONGOING) != 0 -> "promoted"
                !notification.hasPromotableCharacteristics() -> "ineligible"
                else -> "standard"
            })
        } catch (_: Exception) { promise.resolve("failed") }
    }

    /** Explicit settings tap only; the fixed own-package screen, if the device provides it. */
    @ReactMethod
    fun openLiveUpdateSettings(promise: Promise) {
        try {
            if (!available() || Build.VERSION.SDK_INT < 36 || !allowed() ||
                manager.canPostPromotedNotifications() ||
                context.lifecycleState != com.facebook.react.common.LifecycleState.RESUMED) {
                promise.resolve(false); return
            }
            val promotionIntent = Intent(Settings.ACTION_APP_NOTIFICATION_PROMOTION_SETTINGS).apply {
                putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(promotionIntent)
            promise.resolve(true)
        } catch (_: Exception) { promise.resolve(false) }
    }

    @ReactMethod
    fun getDeviceReminderStatus(promise: Promise) {
        promise.resolve(DeviceReminder.status(context))
    }

    @ReactMethod
    fun scheduleDeviceReminder(minutes: Double, promise: Promise) {
        if (!available() || context.lifecycleState != com.facebook.react.common.LifecycleState.RESUMED) {
            promise.resolve("unsupported"); return
        }
        promise.resolve(DeviceReminder.schedule(context, minutes))
    }

    @ReactMethod
    fun cancelDeviceReminder(promise: Promise) {
        if (!available() || context.lifecycleState != com.facebook.react.common.LifecycleState.RESUMED) {
            promise.resolve(false); return
        }
        promise.resolve(DeviceReminder.cancel(context))
    }

    @ReactMethod
    @Synchronized
    fun showCountdown(token: String, deadlineMs: Double, promise: Promise) {
        try {
            if (!available()) { promise.resolve("unsupported"); return }
            if (!tokens.matches(token) || !deadlineMs.isFinite()) { promise.resolve("invalid"); return }
            val deadline = deadlineMs.toLong()
            val remaining = deadline - System.currentTimeMillis()
            if (remaining <= 0 || remaining > 600_000L) { promise.resolve("expired"); return }
            if (activeToken != null && activeToken != token && activeDeadline > System.currentTimeMillis()) {
                promise.resolve("busy"); return
            }
            if (!allowed()) { promise.resolve("denied"); return }
            // An update must not re-post a notification removed by the user or system.
            if (activeToken == token && activeDeadline > System.currentTimeMillis() &&
                timerNotification() == null) {
                activeToken = null
                activeDeadline = 0
                promise.resolve("dismissed"); return
            }
            val channel = NotificationChannel(channelId, "Alo Live-Timer", NotificationManager.IMPORTANCE_LOW).apply {
                description = "Auf Wunsch sichtbare laufende Alo-Trainingspausen"
                setShowBadge(false)
            }
            manager.createNotificationChannel(channel)
            if (manager.getNotificationChannel(channelId)?.importance == NotificationManager.IMPORTANCE_NONE) {
                promise.resolve("denied"); return
            }
            val launch = context.packageManager.getLaunchIntentForPackage(context.packageName)
                ?: run { promise.resolve("unsupported"); return }
            if (launch.component?.packageName != context.packageName) { promise.resolve("unsupported"); return }
            val tap = PendingIntent.getActivity(context, notificationId, launch,
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            val builder = Notification.Builder(context, channelId)
                .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setContentTitle("Alo · Satzpause")
                .setContentText("Laufender Timer")
                .setContentIntent(tap)
                .setCategory(Notification.CATEGORY_ALARM)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setWhen(deadline)
                .setShowWhen(true)
                .setUsesChronometer(true)
                .setChronometerCountDown(true)
                .setTimeoutAfter(remaining)
            // Official Android extra for requesting promoted Live Updates.
            // Older versions/OEMs may ignore it. Never claim that it was promoted.
            if (Build.VERSION.SDK_INT >= 36) builder.addExtras(Bundle().apply {
                putBoolean("android.requestPromotedOngoing", true)
            })
            manager.notify(notificationId, builder.build())
            activeToken = token
            activeDeadline = deadline
            promise.resolve("posted")
        } catch (_: Exception) { promise.resolve("failed") }
    }

    @ReactMethod
    @Synchronized
    fun cancelCountdown(token: String, promise: Promise) {
        try {
            if (activeToken == token) {
                manager.cancel(notificationId)
                activeToken = null
                activeDeadline = 0
            }
            promise.resolve(true)
        } catch (_: Exception) { promise.resolve(false) }
    }
}
