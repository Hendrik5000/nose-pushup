package app.lovable.nosypushup

import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.provider.AlarmClock
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.ReadableType
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.common.LifecycleState

/** Only the official user-facing Android clock actions.
 * No AlarmManager, background scheduler, existing alarm read or account data.
 */
class SystemAlarm(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    override fun getName() = "AloSystemAlarm"
    private val setPermission = "com.android.alarm.permission.SET_ALARM"

    private fun allowed(): Boolean =
        Build.VERSION.SDK_INT >= 26 &&
        context.packageName == "app.lovable.nosypushup" &&
        context.lifecycleState == LifecycleState.RESUMED &&
        context.checkSelfPermission(setPermission) == PackageManager.PERMISSION_GRANTED

    private fun launch(intent: Intent, result: Promise) {
        UiThreadUtil.runOnUiThread {
            try {
                val activity = context.currentActivity
                if (!allowed() || activity == null || activity.isFinishing || activity.isDestroyed) {
                    result.resolve(false)
                } else {
                    activity.startActivity(intent)
                    // Dispatch succeeded, not proof the chosen clock saved/activated the alarm.
                    result.resolve(true)
                }
            } catch (_: Exception) { result.resolve(false) }
        }
    }

    @ReactMethod
    fun openAlarmDraft(hour: Double, minute: Double, rawDays: ReadableArray, result: Promise) {
        try {
            if (!allowed() || !hour.isFinite() || !minute.isFinite() ||
                hour != hour.toInt().toDouble() || minute != minute.toInt().toDouble() ||
                hour !in 0.0..23.0 || minute !in 0.0..59.0 || rawDays.size() !in 1..7) {
                result.resolve(false)
                return
            }
            val days = ArrayList<Int>()
            for (index in 0 until rawDays.size()) {
                if (rawDays.getType(index) != ReadableType.Number) {
                    result.resolve(false)
                    return
                }
                val value = rawDays.getDouble(index)
                if (!value.isFinite() || value !in 1.0..7.0 || value != value.toInt().toDouble() ||
                    days.contains(value.toInt())) {
                    result.resolve(false)
                    return
                }
                days.add(value.toInt())
            }
            launch(Intent(AlarmClock.ACTION_SET_ALARM).apply {
                putExtra(AlarmClock.EXTRA_HOUR, hour.toInt())
                putExtra(AlarmClock.EXTRA_MINUTES, minute.toInt())
                putIntegerArrayListExtra(AlarmClock.EXTRA_DAYS, days)
                putExtra(AlarmClock.EXTRA_SKIP_UI, false)
            }, result)
        } catch (_: Exception) { result.resolve(false) }
    }

    @ReactMethod
    fun openAlarmList(result: Promise) {
        if (!allowed()) { result.resolve(false); return }
        launch(Intent(AlarmClock.ACTION_SHOW_ALARMS), result)
    }
}
