package app.lovable.nosypushup

import android.annotation.TargetApi
import android.content.pm.PackageManager
import android.health.connect.HealthConnectException
import android.health.connect.HealthConnectManager
import android.health.connect.InsertRecordsResponse
import android.health.connect.datatypes.ExerciseSessionRecord
import android.health.connect.datatypes.ExerciseSessionType
import android.health.connect.datatypes.Metadata
import android.os.OutcomeReceiver
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.common.LifecycleState
import java.time.Instant
import java.time.ZoneOffset

@TargetApi(34)
class WorkoutHealthExport(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    override fun getName() = "AloWorkoutHealthExport"
    private val idPattern = Regex("^[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}$")
    private val permission = "android.permission.health.WRITE_EXERCISE"
    private val marker = "alo.health.workout.export.v1"

    @ReactMethod
    fun exportWorkout(id: String, start: Double, end: Double, startOffset: Double, endOffset: Double, result: Promise) {
        try {
            if (context.packageName != "app.lovable.nosypushup" ||
                context.lifecycleState != LifecycleState.RESUMED ||
                context.checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED) return result.resolve(false)
            if (!idPattern.matches(id) || !start.isFinite() || !end.isFinite() ||
                start != start.toLong().toDouble() || end != end.toLong().toDouble() ||
                start < 946684800000.0 || end <= start || end > System.currentTimeMillis() ||
                end - start > 86400000.0 ||
                !startOffset.isFinite() || !endOffset.isFinite() ||
                startOffset !in -1080.0..1080.0 || endOffset !in -1080.0..1080.0 ||
                startOffset != startOffset.toInt().toDouble() || endOffset != endOffset.toInt().toDouble()) {
                return result.resolve(false)
            }
            val manager = context.getSystemService(HealthConnectManager::class.java)
                ?: return result.resolve(false)
            // Health Connect guarantees a single record for this client-supplied ID.
            // Retrying the same completed session is not an additional workout.
            val clientId = marker + "." + id.lowercase(java.util.Locale.ROOT)
            val metadata = Metadata.Builder()
                .setClientRecordId(clientId)
                .setClientRecordVersion(1L)
                .setRecordingMethod(Metadata.RECORDING_METHOD_MANUAL_ENTRY)
                .build()
            val record = ExerciseSessionRecord.Builder(
                metadata,
                Instant.ofEpochMilli(start.toLong()),
                Instant.ofEpochMilli(end.toLong()),
                ExerciseSessionType.EXERCISE_SESSION_TYPE_OTHER_WORKOUT
            )
                .setStartZoneOffset(ZoneOffset.ofTotalSeconds(startOffset.toInt() * 60))
                .setEndZoneOffset(ZoneOffset.ofTotalSeconds(endOffset.toInt() * 60))
                .build()
            if (context.lifecycleState != LifecycleState.RESUMED ||
                context.checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED) return result.resolve(false)
            manager.insertRecords(listOf(record), context.mainExecutor,
                object : OutcomeReceiver<InsertRecordsResponse, HealthConnectException> {
                    override fun onResult(response: InsertRecordsResponse) {
                        val stored = response.records.singleOrNull()
                        result.resolve(stored?.metadata?.id?.isNotEmpty() == true &&
                            stored?.metadata?.clientRecordId == clientId)
                    }
                    override fun onError(error: HealthConnectException) { result.resolve(false) }
                })
        } catch (_: Exception) { result.resolve(false) }
    }
}
