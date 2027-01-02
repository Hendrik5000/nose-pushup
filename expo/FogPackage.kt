package app.lovable.nosypushup

import android.animation.ValueAnimator
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.modules.core.DeviceEventManagerModule
import android.annotation.TargetApi
import android.graphics.*
import android.os.Build
import android.os.SystemClock
import android.view.View
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.NativeModule
import com.facebook.react.uimanager.*
import kotlin.math.pow

class FogPackage : ReactPackage {
    override fun createNativeModules(context: ReactApplicationContext) : List<NativeModule> =
        if (Build.VERSION.SDK_INT >= 34) listOf(TextPicker(context), HealthBridge(context), WorkoutHealthExport(context), WorkoutMotion(context), Metronome(context), LiveTimerBridge(context), DeviceCheck(context), CapsuleDatePicker(context), IncomingShareBridge(context), ImageWorkshop(context), PdfWorkshop(context), DeviceHaptics(context), SystemAlarm(context))
        else listOf(TextPicker(context), WorkoutMotion(context), Metronome(context), LiveTimerBridge(context), DeviceCheck(context), CapsuleDatePicker(context), IncomingShareBridge(context), ImageWorkshop(context), PdfWorkshop(context), DeviceHaptics(context), SystemAlarm(context))
    override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> =
        if (Build.VERSION.SDK_INT >= 33) listOf(FogManager(), BoardCanvasManager()) else listOf(BoardCanvasManager())
}

@TargetApi(33)
class FogManager : SimpleViewManager<View>() {
    @com.facebook.react.uimanager.annotations.ReactProp(name = "daylight", defaultBoolean = false)
    fun setDaylight(view: View, daylight: Boolean) {
        (view as FogView).daylight = daylight
        view.invalidate()
    }
    override fun getName() = "AloLiveFog"
    override fun createViewInstance(context: ThemedReactContext): View = FogView(context)
}

@TargetApi(33)
private class FogView(context: ThemedReactContext) : View(context) {
    var daylight = false
    private val start = SystemClock.uptimeMillis()
    private val fog = runCatching { RuntimeShader(SOURCE) }.getOrNull()
    private val brush = Paint().apply { shader = fog }
    override fun onDraw(canvas: Canvas) {
        val shader = fog ?: return
        if (!canvas.isHardwareAccelerated || width == 0 || height == 0 || !isShown) return
        val still = !ValueAnimator.areAnimatorsEnabled()
        val seconds = (SystemClock.uptimeMillis() - start) / 1000f
        val lift = if (still) 0f else (1f - seconds / 1.5f).coerceAtLeast(0f).pow(2.4f)
        shader.setFloatUniform("R",width.toFloat(),height.toFloat())
        shader.setFloatUniform("T",if (still) 12f else seconds)
        shader.setFloatUniform("S",lift)
        shader.setFloatUniform("K",if (daylight) 0f else 1f)
        canvas.drawRect(0f,0f,width.toFloat(),height.toFloat(),brush)
        if (!still) postInvalidateDelayed(if (lift > 0) 33L else 67L)
    }
    override fun onWindowVisibilityChanged(visibility: Int) {
        super.onWindowVisibilityChanged(visibility)
        if (visibility == VISIBLE) invalidate()
    }
}

// Night pass of AloFog.tsx. Android coordinates already start at the top.
private const val SOURCE = """
uniform float2 R;
uniform float T;
uniform float S;
uniform float K;
float h(float2 p){p=fract(p*float2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(float2 p){float2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+float2(1,0)),f.x),mix(h(i+float2(0,1)),h(i+float2(1,1)),f.x),f.y);}
float fbm(float2 p){float a=.5,s=0.;float2x2 m=float2x2(1.6,1.2,-1.2,1.6);p=float2x2(.8,.6,-.6,.8)*p+5.3;
  for(int i=0;i<4;i++){s+=a*n(p);p=m*p;a*=.5;}return s;}
half4 main(float2 pos){
  float2 uv=pos/R;
  float2 p=float2(uv.x*R.x/R.y,uv.y)*1.5;
  float t=T*.05;
  float2 w=float2(fbm(p*1.3+float2(t,-t*.6)),fbm(p*1.3+float2(-t*.8,t)+7.));
  float d=fbm(p*1.9+w*1.7+float2(t*1.6,-t*1.1+S*.5));
  float low=smoothstep(.62,1.04,uv.y+(d-.5)*.4)*.65;
  float wisps=smoothstep(.42,.72,d)*smoothstep(.42,.64,uv.y)*(1.-smoothstep(.72,.98,uv.y))*.5;
  float front=1.02-S*.62;
  float rise=smoothstep(front-.02,front+.26,uv.y+(d-.5)*.5);
  float a=clamp(max(low+wisps,rise*.95),0.,1.);
  float3 night=mix(float3(.05,.09,.17),float3(.34,.45,.60),d*1.1);
  float3 day=mix(float3(.80,.88,.96),float3(1.),d*1.2);
  return half4(mix(day,night,K)*a,a);
}
"""

// Only a completed down/up transition crosses the bridge. Never persist raw samples.
class WorkoutMotion(private val app: ReactApplicationContext) :
    ReactContextBaseJavaModule(app), LifecycleEventListener {
    override fun getName() = "AloWorkoutMotion"
    private val manager = app.getSystemService(SensorManager::class.java)
    private var listener: SensorEventListener? = null
    private var token: String? = null

    override fun initialize() {
        super.initialize()
        app.addLifecycleEventListener(this)
    }

    private fun release() {
        listener?.let { manager?.unregisterListener(it) }
        listener = null
        token = null
    }

    @ReactMethod
    fun start(key: String, threshold: Double, promise: Promise) {
        app.runOnUiQueueThread {
            release()
            val sensor = manager?.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)
            if (sensor == null || threshold !in 0.1..30.0 ||
                app.lifecycleState != com.facebook.react.common.LifecycleState.RESUMED) {
                promise.resolve(false)
                return@runOnUiQueueThread
            }
            val watcher = object : SensorEventListener {
                private var down = false
                override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}
                override fun onSensorChanged(event: SensorEvent) {
                    if (listener !== this || token != key) return
                    val y = event.values[1]
                    if (y < -threshold) down = true
                    if (down && y > threshold) {
                        down = false
                        app.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                            .emit("AloWorkoutCycle", key)
                    }
                }
            }
            val ok = try {
                manager?.registerListener(watcher, sensor, SensorManager.SENSOR_DELAY_GAME) == true
            } catch (_: RuntimeException) { false }
            if (ok) {
                listener = watcher
                token = key
            }
            promise.resolve(ok)
        }
    }

    @ReactMethod
    fun stop(key: String) {
        app.runOnUiQueueThread { if (key == token) release() }
    }

    override fun onHostResume() {}
    override fun onHostPause() = release()
    override fun onHostDestroy() = release()
    override fun invalidate() {
        app.removeLifecycleEventListener(this)
        app.runOnUiQueueThread { release() }
        super.invalidate()
    }
}
