package app.lovable.nosypushup

import android.media.AudioManager
import android.media.ToneGenerator
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import com.facebook.react.bridge.*
import com.facebook.react.common.LifecycleState
import com.facebook.react.modules.core.DeviceEventManagerModule

class Metronome(private val app: ReactApplicationContext) :
    ReactContextBaseJavaModule(app), LifecycleEventListener, Runnable {
    private val handler = Handler(Looper.getMainLooper())
    private var tone: ToneGenerator? = null
    private var owner = ""
    private var next = 0.0
    private var interval = 0.0
    private var meter = 4
    private var beat = 0

    init { app.addLifecycleEventListener(this) }
    override fun getName() = "AloMetronome"

    private fun release() {
        handler.removeCallbacks(this)
        tone?.release()
        tone = null
        owner = ""
    }

    private fun tempo(bpm: Double, beats: Double) {
        interval = 60000.0 / bpm.toInt().coerceIn(30, 240)
        meter = beats.toInt().coerceIn(1, 6)
        beat %= meter
    }

    @ReactMethod
    fun start(key: String, bpm: Double, beats: Double, promise: Promise) {
        handler.post {
            try {
                check(app.lifecycleState == LifecycleState.RESUMED)
                release()
                tempo(bpm, beats)
                tone = ToneGenerator(AudioManager.STREAM_MUSIC, 55)
                owner = key
                beat = 0
                next = SystemClock.uptimeMillis().toDouble()
                run()
                check(tone != null)
                promise.resolve(true)
            } catch (e: Exception) {
                release()
                promise.reject("METRONOME", e)
            }
        }
    }

    override fun run() {
        val audio = tone ?: return
        val accent = meter > 1 && beat == 0
        val played = audio.startTone(if (accent) ToneGenerator.TONE_PROP_ACK else ToneGenerator.TONE_PROP_BEEP, 65)
        app.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit("AloMetronomeBeat", Arguments.createMap().apply {
                putString("key", owner)
                putInt("beat", if (played) beat else -1)
            })
        if (!played) return release()
        // Stay on the original timeline without replaying missed clicks.
        val now = SystemClock.uptimeMillis()
        do {
            next += interval
            beat = (beat + 1) % meter
        } while (next <= now)
        handler.postAtTime(this, next.toLong())
    }

    @ReactMethod
    fun configure(key: String, bpm: Double, beats: Double) {
        handler.post { if (owner == key) tempo(bpm, beats) }
    }

    @ReactMethod
    fun stop(key: String) {
        handler.post { if (owner == key) release() }
    }

    override fun onHostResume() {}
    override fun onHostPause() = release()
    override fun onHostDestroy() = release()
    override fun invalidate() {
        app.removeLifecycleEventListener(this)
        handler.post { release() }
        super.invalidate()
    }
}
