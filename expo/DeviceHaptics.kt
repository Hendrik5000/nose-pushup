package app.lovable.nosypushup

import android.os.SystemClock
import android.view.HapticFeedbackConstants
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.common.LifecycleState

/** One bounded, foreground UI feedback pulse; honors Android's system preference.
 * No vibration permission, custom waveform, scheduling, account data or network. */
class DeviceHaptics(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    override fun getName() = "AloDeviceHaptics"
    private var lastTap = 0L

    @ReactMethod
    fun tapHaptic(promise: Promise) {
        try {
            val activity = context.currentActivity
            if (activity == null || context.lifecycleState != LifecycleState.RESUMED ||
                context.packageName.endsWith(".emulator")) {
                promise.resolve(false)
                return
            }
            activity.runOnUiThread {
                try {
                    val view = activity.window.decorView
                    val now = SystemClock.elapsedRealtime()
                    if (context.currentActivity !== activity ||
                        context.lifecycleState != LifecycleState.RESUMED ||
                        !activity.hasWindowFocus() || !view.isShown || !view.isAttachedToWindow ||
                        !view.isHapticFeedbackEnabled || (lastTap != 0L && now - lastTap < 60L)) {
                        promise.resolve(false)
                        return@runOnUiThread
                    }
                    lastTap = now
                    // No override flags: Android may suppress the pulse, including
                    // when the user has disabled system touch feedback.
                    promise.resolve(view.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY))
                } catch (_: Exception) { promise.reject("ALO_NATIVE_HAPTIC_INPUT_V1", "Haptic feedback unavailable") }
            }
        } catch (_: Exception) { promise.reject("ALO_NATIVE_HAPTIC_INPUT_V1", "Haptic feedback unavailable") }
    }
}
