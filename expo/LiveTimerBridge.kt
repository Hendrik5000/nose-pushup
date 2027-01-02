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

    // Separate Mira voice-session channel. No audio, account data, provider calls or call category.
    private val miraChannel = "alo_mira_live"
    private val miraId = 48128
    private var miraToken: String? = null
    private var miraDeadline = 0L
    private var miraHostPaused = false
    private var miraPhase = "ready"

    private val miraLifecycle = object : com.facebook.react.bridge.LifecycleEventListener {
        override fun onHostResume() { synchronized(this@LiveTimerBridge) { miraHostPaused = false } }
        override fun onHostPause() {
            synchronized(this@LiveTimerBridge) {
                miraHostPaused = true
                // Native lifecycle downgrades even if JS is suspended before its AppState handler runs.
                miraToken?.let {
                    try {
                        if (miraNotification() != null) postMiraStatus("paused")
                    } catch (_: Exception) { clearMira() }
                }
            }
        }
        override fun onHostDestroy() { synchronized(this@LiveTimerBridge) { runCatching { clearMira() } } }
    }
    init { context.addLifecycleEventListener(miraLifecycle) }
    override fun invalidate() {
        context.removeLifecycleEventListener(miraLifecycle)
        synchronized(this) { runCatching { clearMira() } }
        super.invalidate()
    }

    private fun miraNotification() = manager.activeNotifications.firstOrNull {
        it.id == miraId && it.tag == null && it.packageName == context.packageName
    }?.notification

    private fun clearMira() {
        if (miraToken != null) manager.cancel(miraId)
        miraToken = null
        miraDeadline = 0L
        miraPhase = "ready"
    }

    private fun postMiraStatus(phase: String): String {
        if (!allowed()) { clearMira(); return "denied" }
        val remaining = miraDeadline - System.currentTimeMillis()
        if (remaining <= 0L) { clearMira(); return "expired" }
        val channel = NotificationChannel(miraChannel, "Mira Live", NotificationManager.IMPORTANCE_LOW).apply {
            description = "Auf Wunsch sichtbarer Status des aktuellen Sprachdialogs"
            setShowBadge(false)
        }
        manager.createNotificationChannel(channel)
        if (manager.getNotificationChannel(miraChannel)?.importance == NotificationManager.IMPORTANCE_NONE) {
            clearMira(); return "denied"
        }
        val launch = context.packageManager.getLaunchIntentForPackage(context.packageName)
            ?: run { clearMira(); return "unsupported" }
        if (launch.component?.packageName != context.packageName) { clearMira(); return "unsupported" }
        val tap = PendingIntent.getActivity(context, miraId, launch,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val effective = if (miraHostPaused ||
            context.lifecycleState != com.facebook.react.common.LifecycleState.RESUMED) "paused" else phase
        val active = effective in setOf("listening", "thinking", "speaking")
        miraPhase = effective
        val status = when (effective) {
            "listening" -> "Sprachdialog · hört zu"
            "thinking" -> "Sprachdialog · antwortet gleich"
            "speaking" -> "Sprachdialog · spricht"
            "paused" -> "Pausiert · Mikrofon wird nicht im Hintergrund genutzt"
            else -> "Sprachdialog · bereit"
        }
        val builder = Notification.Builder(context, miraChannel)
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setContentTitle("Alo · Mira Live")
            .setContentText(status)
            .setContentIntent(tap)
            .setOnlyAlertOnce(true)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setShowWhen(false)
            .setOngoing(active)
            .setTimeoutAfter(if (active) remaining else minOf(remaining, 60_000L))
        // The paused/ready voice dialog is NOT an ongoing activity eligible for promotion.
        if (active && Build.VERSION.SDK_INT >= 36) {
            builder.addExtras(Bundle().apply { putBoolean("android.requestPromotedOngoing", true) })
            // Concise genuine live status for eligible Android chips, not a call/media notification.
            builder.setShortCriticalText("Mira")
        }
        manager.notify(miraId, builder.build())
        return "posted"
    }

    @ReactMethod
    @Synchronized
    fun showMiraLiveStatus(token: String, phase: String, start: Boolean, promise: Promise) {
        try {
            if (!available()) { promise.resolve("unsupported"); return }
            if (!tokens.matches(token) || phase !in setOf("listening", "thinking", "speaking", "ready", "paused")) {
                promise.resolve("invalid"); return
            }
            if (miraToken != null && miraDeadline <= System.currentTimeMillis()) {
                clearMira()
                if (!start) { promise.resolve("expired"); return }
            }
            if (miraToken != null && miraToken != token) { promise.resolve("busy"); return }
            if (miraToken == token && miraNotification() == null) {
                clearMira(); promise.resolve("dismissed"); return
            }
            if (miraToken == null) {
                if (!start) { promise.resolve("dismissed"); return }
                if (miraHostPaused || context.lifecycleState != com.facebook.react.common.LifecycleState.RESUMED) {
                    promise.resolve("inactive"); return
                }
                miraToken = token
                miraDeadline = System.currentTimeMillis() + 600_000L
            }
            promise.resolve(postMiraStatus(phase))
        } catch (_: Exception) { clearMira(); promise.resolve("failed") }
    }

    @ReactMethod
    @Synchronized
    fun cancelMiraLiveStatus(token: String, promise: Promise) {
        try {
            if (miraToken == token) clearMira()
            promise.resolve(true)
        } catch (_: Exception) { promise.resolve(false) }
    }

    /** Read actual settings, without changing settings, creating channels or posting. */
    private fun miraReadiness(): String {
        if (!available()) return "unsupported"
        if (Build.VERSION.SDK_INT >= 33 &&
            context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            return "permission"
        if (!manager.areNotificationsEnabled()) return "notifications-off"
        val channel = manager.getNotificationChannel(miraChannel)
        if (channel?.importance == NotificationManager.IMPORTANCE_NONE) return "channel-disabled"
        if (Build.VERSION.SDK_INT < 36) return "unsupported-version"
        if (channel != null && channel.importance <= NotificationManager.IMPORTANCE_MIN) return "channel-min"
        if (!manager.canPostPromotedNotifications()) return "promotion-off"
        return if (channel == null) "channel-new" else "ready"
    }

    @ReactMethod
    fun getMiraLiveReadiness(promise: Promise) {
        try { promise.resolve(miraReadiness()) }
        catch (_: Exception) { promise.resolve("failed") }
    }

    /** Explicit foreground tap, own-package/own-channel only, no arbitrary intent. */
    @ReactMethod
    fun openMiraLiveSettings(target: String, promise: Promise) {
        try {
            if (!available() || miraHostPaused ||
                context.lifecycleState != com.facebook.react.common.LifecycleState.RESUMED) {
                promise.resolve(false); return
            }
            val action = when (target) {
                "promotion" -> {
                    if (Build.VERSION.SDK_INT < 36) { promise.resolve(false); return }
                    Settings.ACTION_APP_NOTIFICATION_PROMOTION_SETTINGS
                }
                "channel" -> if (manager.getNotificationChannel(miraChannel) != null)
                    Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS else Settings.ACTION_APP_NOTIFICATION_SETTINGS
                "app" -> Settings.ACTION_APP_NOTIFICATION_SETTINGS
                else -> { promise.resolve(false); return }
            }
            val intent = Intent(action).apply {
                putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                if (action == Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS)
                    putExtra(Settings.EXTRA_CHANNEL_ID, miraChannel)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
            promise.resolve(true)
        } catch (_: Exception) { promise.resolve(false) }
    }

    @ReactMethod
    @Synchronized
    fun getMiraLiveStatus(token: String, promise: Promise) {
        try {
            if (!available()) { promise.resolve("unsupported"); return }
            val readiness = miraReadiness()
            if (readiness in setOf("permission", "notifications-off", "channel-disabled")) {
                if (miraToken == token) clearMira()
                promise.resolve(readiness); return
            }
            if (miraToken != token) { promise.resolve("not-posted"); return }
            if (miraDeadline <= System.currentTimeMillis()) {
                clearMira(); promise.resolve("expired"); return
            }
            val notification = miraNotification()
            if (notification == null) { promise.resolve("not-posted"); return }
            // Paused/ready are intentionally standard, even on a promotion-capable phone.
            // Never report a promotion from a previous notification update.
            if (miraHostPaused || miraPhase == "paused") { promise.resolve("paused"); return }
            if (miraPhase == "ready") { promise.resolve("idle"); return }
            promise.resolve(when {
                Build.VERSION.SDK_INT < 36 -> "unsupported-version"
                (notification.flags and Notification.FLAG_PROMOTED_ONGOING) != 0 -> "promoted"
                readiness == "channel-min" -> "channel-min"
                readiness == "promotion-off" -> "promotion-off"
                !notification.hasPromotableCharacteristics() -> "ineligible"
                else -> "standard"
            })
        } catch (_: Exception) { promise.resolve("failed") }
    }
}
