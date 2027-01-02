package app.lovable.nosypushup

import android.app.DatePickerDialog
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.UiThreadUtil
import java.util.Calendar
import java.util.GregorianCalendar
import java.util.Locale

/** Date selection only. No account data, storage, network, external intent, or clock change. */
class CapsuleDatePicker(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    override fun getName() = "AloCapsuleDate"

    // All dialog and promise state is confined to the Android UI thread.
    private var pending: Promise? = null

    private fun canonical(year: Int, month: Int, day: Int): String =
        String.format(Locale.ROOT, "%04d-%02d-%02d", year, month + 1, day)

    private fun tomorrow(): String {
        val cal = Calendar.getInstance()
        cal.add(Calendar.DAY_OF_MONTH, 1)
        return canonical(cal.get(Calendar.YEAR), cal.get(Calendar.MONTH), cal.get(Calendar.DAY_OF_MONTH))
    }

    private fun parse(value: String): GregorianCalendar? {
        if (!Regex("20\\d\\d-\\d\\d-\\d\\d").matches(value)) return null
        return try {
            val p = value.split("-").map { it.toInt() }
            GregorianCalendar().apply {
                clear()
                isLenient = false
                set(p[0], p[1] - 1, p[2], 12, 0, 0)
                timeInMillis // force strict calendar validation
            }
        } catch (_: IllegalArgumentException) { null }
    }

    private fun resolve(promise: Promise, value: String?) {
        if (pending !== promise) return
        pending = null
        promise.resolve(value)
    }

    @ReactMethod
    fun chooseDate(minimum: String, initial: String, promise: Promise) {
        UiThreadUtil.runOnUiThread {
            if (pending != null) {
                promise.reject("busy", "Date picker already open.")
                return@runOnUiThread
            }
            val min = parse(minimum)
            val date = parse(initial)
            val max = parse("2099-12-31")!!
            val activity = context.currentActivity
            // A stale local day cannot be used to select a date in the past.
            if (min == null || date == null || minimum != tomorrow() || initial < minimum ||
                activity == null || activity.isFinishing || activity.isDestroyed) {
                promise.reject("unavailable", "Date picker unavailable.")
                return@runOnUiThread
            }
            pending = promise
            try {
                val dialog = DatePickerDialog(activity, { _, y, m, d ->
                    val picked = canonical(y, m, d)
                    val value = if (parse(picked) != null && picked >= minimum && picked >= tomorrow()) picked else null
                    resolve(promise, value)
                }, date.get(Calendar.YEAR), date.get(Calendar.MONTH), date.get(Calendar.DAY_OF_MONTH))
                // DatePicker clamps against local calendar dates; use start/end of day
                // only for its range, never for a security-sensitive timestamp.
                min.set(Calendar.HOUR_OF_DAY, 0)
                max.set(Calendar.HOUR_OF_DAY, 23)
                max.set(Calendar.MINUTE, 59)
                dialog.datePicker.minDate = min.timeInMillis
                dialog.datePicker.maxDate = max.timeInMillis
                dialog.setOnDismissListener { resolve(promise, null) }
                dialog.show()
            } catch (_: Exception) {
                if (pending === promise) {
                    pending = null
                    promise.reject("unavailable", "Date picker unavailable.")
                }
            }
        }
    }
}
