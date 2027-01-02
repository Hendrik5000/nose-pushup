package app.lovable.nosypushup

import android.Manifest
import android.content.pm.PackageManager
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/** Read coarse Android status only. No microphone recording, network request, or device identifier. */
class DeviceCheck(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    override fun getName() = "AloDeviceCheck"

    private fun network(): String = try {
        if (context.checkSelfPermission(Manifest.permission.ACCESS_NETWORK_STATE) != PackageManager.PERMISSION_GRANTED) {
            "unknown"
        } else {
            val manager = context.getSystemService(ConnectivityManager::class.java)
            val active = manager?.activeNetwork
            val caps = active?.let { manager?.getNetworkCapabilities(it) }
            when {
                manager == null -> "unknown"
                active == null -> "offline"
                caps == null -> "unknown"
                caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) -> "validated"
                caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) -> "unvalidated"
                else -> "offline"
            }
        }
    } catch (_: Exception) { "unknown" }

    private fun microphone(): String = try {
        when {
            !context.packageManager.hasSystemFeature(PackageManager.FEATURE_MICROPHONE) -> "absent"
            context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED -> "permission"
            else -> "denied"
        }
    } catch (_: Exception) { "unknown" }

    private fun audio(): Pair<String, List<String>?> {
        val manager = try { context.getSystemService(AudioManager::class.java) } catch (_: Exception) { null }
            ?: return Pair("unknown", null)
        val volume = try {
            if (manager.getStreamMaxVolume(AudioManager.STREAM_MUSIC) <= 0) "unknown"
            else if (manager.isStreamMute(AudioManager.STREAM_MUSIC) ||
                manager.getStreamVolume(AudioManager.STREAM_MUSIC) == 0) "muted"
            else "configured"
        } catch (_: Exception) { "unknown" }
        val outputs = try {
            manager.getDevices(AudioManager.GET_DEVICES_OUTPUTS).map { device ->
                when (device.type) {
                    AudioDeviceInfo.TYPE_BUILTIN_SPEAKER, AudioDeviceInfo.TYPE_BUILTIN_EARPIECE -> "device"
                    AudioDeviceInfo.TYPE_WIRED_HEADPHONES, AudioDeviceInfo.TYPE_WIRED_HEADSET -> "wired"
                    AudioDeviceInfo.TYPE_BLUETOOTH_A2DP, AudioDeviceInfo.TYPE_BLUETOOTH_SCO,
                    AudioDeviceInfo.TYPE_BLE_HEADSET, AudioDeviceInfo.TYPE_BLE_SPEAKER -> "bluetooth"
                    AudioDeviceInfo.TYPE_USB_DEVICE, AudioDeviceInfo.TYPE_USB_ACCESSORY,
                    AudioDeviceInfo.TYPE_USB_HEADSET -> "usb"
                    else -> "other"
                }
            }.distinct().sorted()
        } catch (_: Exception) { null }
        return Pair(volume, outputs)
    }

    @ReactMethod
    fun getDeviceStatus(promise: Promise) {
        try {
            if (context.lifecycleState != com.facebook.react.common.LifecycleState.RESUMED) {
                promise.resolve(null)
                return
            }
            val (volume, outputs) = audio()
            val value = Arguments.createMap()
            value.putString("network", network())
            value.putString("microphone", microphone())
            value.putString("volume", volume)
            if (outputs == null) value.putNull("outputs")
            else {
                val list = Arguments.createArray()
                for (output in outputs) list.pushString(output)
                value.putArray("outputs", list)
            }
            promise.resolve(value)
        } catch (_: Exception) { promise.resolve(null) }
    }
}
