package app.lovable.nosypushup

import android.app.Activity
import android.content.Intent
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.os.Build
import android.os.PersistableBundle
import com.facebook.react.bridge.*
import java.nio.ByteBuffer
import java.util.concurrent.atomic.AtomicReference

class TextPicker(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    override fun getName() = "AloTextPicker"
    private val pending = AtomicReference<Promise?>()
    private val listener = object : BaseActivityEventListener() {
        override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
            if (requestCode != 48312) return
            val result = pending.getAndSet(null) ?: return
            val uri = data?.data
            if (resultCode != Activity.RESULT_OK || uri == null) {
                result.resolve(null)
                return
            }
            Thread {
                try {
                    require(uri.scheme == "content")
                    val bytes = ByteArray(131073)
                    var size = 0
                    requireNotNull(context.contentResolver.openInputStream(uri)).use { input ->
                        while (size < bytes.size) {
                            val count = input.read(bytes, size, bytes.size - size)
                            if (count < 0) break
                            require(count > 0)
                            size += count
                        }
                    }
                    require(size in 1..131072)
                    val text = Charsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(bytes,0,size)).toString().removePrefix("\uFEFF")
                    require(text.isNotBlank() && !text.contains('\u0000'))
                    result.resolve(text)
                } catch (_: Exception) {
                    result.reject("FILE", "Bitte eine lesbare UTF-8-Textdatei bis 128 KB wählen.")
                }
            }.start()
        }
    }
    init { context.addActivityEventListener(listener) }

    @ReactMethod
    fun pick(result: Promise) {
        if (!pending.compareAndSet(null,result)) {
            result.reject("BUSY","Auswahl bereits geöffnet.")
            return
        }
        context.runOnUiQueueThread {
            try {
                val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "*/*"
                    putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("text/plain","text/markdown","text/csv","text/tab-separated-values","application/json"))
                }
                requireNotNull(context.currentActivity).startActivityForResult(intent,48312)
            } catch (_: Exception) {
                pending.getAndSet(null)?.reject("PICK","Dateiauswahl nicht verfügbar.")
            }
        }
    }

    // Only an explicit Spotlight result-copy action reaches this local clipboard.
    @ReactMethod
    fun copyResult(text: String, result: Promise) {
        if (text.isBlank() || text.length > 120 || text.contains('\u0000')) {
            result.reject("COPY", "Kein gültiges Ergebnis.")
            return
        }
        context.runOnUiQueueThread {
            try {
                val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                clipboard.setPrimaryClip(ClipData.newPlainText("Alo Spotlight", text))
                result.resolve(true)
            } catch (_: Exception) {
                result.reject("COPY", "Kopieren nicht verfügbar.")
            }
        }
    }

    // Explicit Mira answer-copy only. Keep the Spotlight limit independent and
    // suppress Android's sensitive clipboard content preview on supported devices.
    @ReactMethod
    fun copyMiraAnswer(text: String, result: Promise) {
        if (text.isBlank() || text.length > 32000 || text.contains('\u0000')) {
            result.reject("COPY", "Kein gültiger Antworttext.")
            return
        }
        context.runOnUiQueueThread {
            try {
                val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                val clip = ClipData.newPlainText("Alo Mira", text)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                    clip.description.extras = PersistableBundle().apply {
                        putBoolean("android.content.extra.IS_SENSITIVE", true)
                    }
                }
                clipboard.setPrimaryClip(clip)
                result.resolve(true)
            } catch (_: Exception) {
                result.reject("COPY", "Kopieren nicht verfügbar.")
            }
        }
    }

    override fun invalidate() {
        context.removeActivityEventListener(listener)
        pending.getAndSet(null)?.resolve(null)
        super.invalidate()
    }
}
