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
import com.facebook.react.common.LifecycleState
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

Auf deinen Wunsch liest Alo nur die von dir ausgewählten heutigen Summen für Schritte, aktive Energie und Schlaf aus Health Connect. Die Abfrage läuft nur beim ausdrücklichen Laden der Auswahl. Nur wenn du nach einem abgeschlossenen Training ausdrücklich den Export bestätigst und das Android-Schreibrecht für Training erteilst, schreibt Alo dessen echtes Start-/Endzeitfenster als Training in Health Connect. Dies ist unabhängig vom Alo-Kontospeichern.

Zusätzlich kannst du einzeln den heutigen durchschnittlichen Puls, die Distanz, die Trainingsdauer und das durchschnittliche Gewicht abfragen. Diese zusätzliche Vorschau bleibt ausschließlich auf diesem Gerät.

Die bisherige Vorschau bleibt auf diesem Gerät. Nur wenn du „Im Alo-Konto speichern“ wählst, werden die ausgewählten Tageswerte in deinem bestehenden Alo-Konto bei Supabase gespeichert. Sie ersetzen die entsprechenden Werte für diesen Tag und sind auch auf der Website sichtbar.

Du kannst die Lese- und Schreibrechte in den Android-Einstellungen unter Health Connect jederzeit entziehen. Das entfernt keine bereits in deinem Alo-Konto gespeicherten Werte."""
        }
        setContentView(ScrollView(this).apply { addView(message) })
    }
}

@TargetApi(34)
class HealthBridge(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    override fun getName() = "AloHealth"
    @ReactMethod
    fun readToday(promise: Promise) = readAggregates(setOf("STEPS", "ACTIVE_CALORIES_BURNED", "SLEEP"), false, false, promise)

    @ReactMethod
    fun readSelectedToday(requested: ReadableArray, promise: Promise) {
        val allowed = setOf("STEPS", "ACTIVE_CALORIES_BURNED", "SLEEP")
        val values = requested.toArrayList()
        if (values.isEmpty() || values.size > allowed.size || values.any { it !is String || it !in allowed } ||
            values.toSet().size != values.size) {
            promise.reject("invalid", "Ungültige Auswahl.")
            return
        }
        readAggregates(values.filterIsInstance<String>().toSet(), false, true, promise)
    }

    @ReactMethod
    fun readExtendedToday(requested: ReadableArray, promise: Promise) {
        val allowed = setOf("HEART_RATE", "DISTANCE", "EXERCISE", "WEIGHT")
        val values = requested.toArrayList()
        if (values.isEmpty() || values.size > allowed.size || values.any { it !is String || it !in allowed } ||
            values.toSet().size != values.size) {
            promise.reject("invalid", "Ungültige Auswahl.")
            return
        }
        readAggregates(values.filterIsInstance<String>().toSet(), true, true, promise)
    }

    private fun readAggregates(requested: Set<String>, extended: Boolean, scoped: Boolean, promise: Promise) {
        try {
            if (context.packageName.endsWith(".emulator")) return promise.reject("missing", "Health Connect ist im isolierten Test deaktiviert.")
            if (scoped && context.lifecycleState != LifecycleState.RESUMED) return promise.reject("read", "Bitte öffne Alo erneut.")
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
            var successes = 0
            val returned = mutableSetOf<String>()
            fun stillGranted(permission: String) =
                context.checkSelfPermission("android.permission.health.READ_" + permission) == PackageManager.PERMISSION_GRANTED
            fun next() {
                if (scoped && context.lifecycleState != LifecycleState.RESUMED) {
                    promise.reject("read", "Bitte öffne Alo erneut.")
                    return
                }
                if (jobs.isNotEmpty()) jobs.removeAt(0).invoke()
                else if (failures > 0 && (!scoped || successes == 0)) promise.reject("read", "Health Connect konnte nicht gelesen werden.")
                else {
                    // A grant can be revoked while a later aggregate is pending.
                    // Do not return an earlier value under a now-revoked grant.
                    if (returned.any { !stillGranted(it) }) {
                        promise.reject("denied", "Leserechte wurden entzogen.")
                        return
                    }
                    if (scoped) result.putBoolean("partial", failures > 0)
                    promise.resolve(result)
                }
            }
            fun <T:Any> add(permission:String, metric:AggregationType<T>, key:String, convert:(T)->Double) {
                if (permission !in requested || !stillGranted(permission)) return
                jobs.add {
                    // Permissions may have changed while an earlier aggregate was running.
                    if (!stillGranted(permission)) {
                        failures++; next()
                    } else try {
                        val query = AggregateRecordsRequest.Builder<T>(filter).addAggregationType(metric).build()
                        service.aggregate(query,context.mainExecutor,object:OutcomeReceiver<AggregateRecordsResponse<T>,HealthConnectException>{
                            override fun onResult(response:AggregateRecordsResponse<T>){
                                if (!stillGranted(permission)) {
                                    failures++
                                    next()
                                    return
                                }
                                successes++
                                val value = response.get(metric)?.let(convert)
                                if (value != null && value.isFinite() && value >= 0 && value <= Int.MAX_VALUE.toDouble()) {
                                    result.putInt(key,value.roundToInt())
                                    returned.add(permission)
                                }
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
            if (extended) {
                add("HEART_RATE", HeartRateRecord.BPM_AVG,"heart_bpm"){it.toDouble()}
                add("DISTANCE", DistanceRecord.DISTANCE_TOTAL,"distance_m"){it.inMeters}
                add("EXERCISE", ExerciseSessionRecord.EXERCISE_DURATION_TOTAL,"exercise_min"){it / 60000.0}
                add("WEIGHT", WeightRecord.WEIGHT_AVG,"weight_g"){it.inGrams}
            }
            if (jobs.isEmpty()) promise.reject("denied","Keine Leserechte erteilt.") else next()
        } catch (_:Exception){ promise.reject("missing","Health Connect ist nicht verfügbar.") }
    }
}
