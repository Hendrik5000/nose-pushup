package app.lovable.nosypushup

import android.annotation.TargetApi
import android.app.Activity
import android.content.pm.PackageManager
import android.health.connect.AggregateRecordsRequest
import android.health.connect.AggregateRecordsResponse
import android.health.connect.HealthConnectException
import android.health.connect.HealthConnectManager
import android.health.connect.TimeInstantRangeFilter
import android.health.connect.datatypes.*
import android.os.Bundle
import android.os.OutcomeReceiver
import android.widget.ScrollView
import android.widget.TextView
import com.facebook.react.bridge.*
import java.time.LocalDate
import java.time.ZoneId
import kotlin.math.roundToInt

// The OS exposes this explanation from its permission settings.
class HealthUsageActivity : Activity() {
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        title = "Alo · Health Connect"
        val pad = (24 * resources.displayMetrics.density).toInt()
        val message = TextView(this).apply {
            setPadding(pad, pad, pad, pad)
            textSize = 17f
            text = """Gesundheitsdaten in Alo

Auf deinen Wunsch liest Alo die heutigen Summen für Schritte, aktive Energie und Schlaf aus Health Connect. Die Abfrage läuft nur, wenn du den Import öffnest. Alo schreibt keine Werte in Health Connect.

Die Vorschau bleibt auf diesem Gerät. Nur wenn du „Im Alo-Konto speichern“ wählst, werden die ausgewählten Tageswerte in deinem bestehenden Alo-Konto bei Supabase gespeichert. Sie ersetzen die entsprechenden Werte für diesen Tag und sind auch auf der Website sichtbar.

Du kannst die Leserechte in den Android-Einstellungen unter Health Connect jederzeit entziehen. Das entfernt keine bereits in deinem Alo-Konto gespeicherten Werte."""
        }
        setContentView(ScrollView(this).apply { addView(message) })
    }
}

@TargetApi(34)
class HealthBridge(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    override fun getName() = "AloHealth"
    @ReactMethod
    fun readToday(promise: Promise) {
        try {
            val service = context.getSystemService(HealthConnectManager::class.java)
                ?: return promise.reject("missing", "Health Connect ist nicht verfügbar.")
            val zone = ZoneId.systemDefault()
            val day = LocalDate.now(zone)
            val filter = TimeInstantRangeFilter.Builder()
                .setStartTime(day.atStartOfDay(zone).toInstant())
                .setEndTime(day.plusDays(1).atStartOfDay(zone).toInstant()).build()
            val result = Arguments.createMap()
            result.putString("day",day.toString())
            // One aggregate per permission so partial permission grants also work.
            val jobs = mutableListOf<() -> Unit>()
            var failures = 0
            fun next() {
                if (jobs.isNotEmpty()) jobs.removeAt(0).invoke()
                else if (failures > 0) promise.reject("read", "Health Connect konnte nicht gelesen werden.")
                else promise.resolve(result)
            }
            fun <T:Any> add(permission:String, metric:AggregationType<T>, key:String, convert:(T)->Double) {
                if (context.checkSelfPermission("android.permission.health.READ_"+permission) != PackageManager.PERMISSION_GRANTED) return
                jobs.add {
                    try {
                        val query = AggregateRecordsRequest.Builder<T>(filter).addAggregationType(metric).build()
                        service.aggregate(query,context.mainExecutor,object:OutcomeReceiver<AggregateRecordsResponse<T>,HealthConnectException>{
                            override fun onResult(response:AggregateRecordsResponse<T>){
                                val value = response.get(metric)?.let(convert)
                                if (value != null && value.isFinite() && value >= 0) result.putInt(key,value.roundToInt())
                                next()
                            }
                            override fun onError(error:HealthConnectException){ failures++; next() }
                        })
                    } catch (_:Exception){ failures++; next() }
                }
            }
            add("STEPS", StepsRecord.STEPS_COUNT_TOTAL,"steps"){it.toDouble()}
            add("ACTIVE_CALORIES_BURNED", ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL,"active_kcal"){it.inCalories / 1000.0}
            add("SLEEP", SleepSessionRecord.SLEEP_DURATION_TOTAL,"sleep_min"){it / 60000.0}
            if (jobs.isEmpty()) promise.reject("denied","Keine Leserechte erteilt.") else next()
        } catch (_:Exception){ promise.reject("missing","Health Connect ist nicht verfügbar.") }
    }
}
