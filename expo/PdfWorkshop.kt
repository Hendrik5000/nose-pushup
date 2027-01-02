package app.lovable.nosypushup

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.provider.OpenableColumns
import android.util.Base64
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.ByteArrayOutputStream

/** Explicit PDF-only Storage Access Framework picker/export.
 * No general storage permission, path or URI supplied by JavaScript, persisted
 * URI grant, file listing, automatic share or direct network operation. */
class PdfWorkshop(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    override fun getName() = "AloPdfWorkshop"
    private val lock = Any()
    private val main = Handler(Looper.getMainLooper())
    private var lease: String? = null
    private var pending: Request? = null
    private val pickCode = 48324
    private val exportCode = 48325
    private val maxInput = 4 * 1024 * 1024
    private val maxOutput = 6 * 1024 * 1024
    private data class Request(val token: String, val code: Int, val promise: Promise, val bytes: ByteArray? = null)

    private fun tokenValid(token: String) = Regex("[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}").matches(token)
    private fun isPdf(bytes: ByteArray): Boolean {
        val header = byteArrayOf(37, 80, 68, 70, 45)
        return bytes.size >= header.size && header.indices.all { bytes[it] == header[it] }
    }
    private fun active(request: Request) = synchronized(lock) { pending === request && lease == request.token }
    private fun complete(request: Request, value: Any? = null, error: String? = null) {
        val accepted = synchronized(lock) {
            if (pending !== request) return
            pending = null
            lease == request.token
        }
        if (!accepted) request.promise.resolve(null)
        else if (error != null) request.promise.reject("PDF_WORKSHOP", error)
        else request.promise.resolve(value)
    }

    private fun displayName(uri: Uri): String {
        val raw = context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) cursor.getString(0) else null
        }
        return raw.orEmpty().filter { !it.isISOControl() && it != '/' && it != '\\' }.take(120).ifBlank { "Dokument.pdf" }
    }
    private fun pickResult(request: Request, uri: Uri) {
        try {
            require(uri.scheme == "content" && active(request))
            val output = ByteArrayOutputStream()
            val buffer = ByteArray(16384)
            context.contentResolver.openInputStream(uri)?.use { input ->
                while (true) {
                    if (!active(request)) { complete(request); return }
                    val n = input.read(buffer)
                    if (n < 0) break
                    if (n == 0) continue
                    require(output.size() + n <= maxInput)
                    output.write(buffer, 0, n)
                }
            } ?: error("No stream")
            val bytes = output.toByteArray()
            require(isPdf(bytes) && bytes.size <= maxInput)
            if (!active(request)) { complete(request); return }
            val result = Arguments.createMap()
            result.putString("name", displayName(uri))
            result.putString("base64", Base64.encodeToString(bytes, Base64.NO_WRAP))
            complete(request, result)
        } catch (_: Exception) {
            complete(request, error = "PDF kann nicht gelesen werden (maximal 4 MB).")
        }
    }
    private fun exportResult(request: Request, uri: Uri) {
        try {
            val bytes = requireNotNull(request.bytes)
            require(uri.scheme == "content" && isPdf(bytes) && bytes.size <= maxOutput)
            // The chosen document destination and bytes belong to this explicit
            // request. Revocation before opening prevents any write.
            if (!active(request)) { complete(request); return }
            context.contentResolver.openOutputStream(uri, "w")?.use { out ->
                var offset = 0
                while (offset < bytes.size) {
                    if (!active(request)) { complete(request); return }
                    val count = minOf(16384, bytes.size - offset)
                    out.write(bytes, offset, count)
                    offset += count
                }
                if (!active(request)) { complete(request); return }
                out.flush()
            } ?: error("No stream")
            complete(request, if (active(request)) true else null)
        } catch (_: Exception) {
            complete(request, error = "PDF konnte nicht vollständig gespeichert werden. Prüfe die ausgewählte Datei.")
        }
    }
    private val listener = object : BaseActivityEventListener() {
        override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
            if (requestCode != pickCode && requestCode != exportCode) return
            val request = synchronized(lock) { pending?.takeIf { it.code == requestCode } } ?: return
            val uri = data?.data
            if (resultCode != Activity.RESULT_OK || uri == null || !active(request)) { complete(request); return }
            Thread {
                if (request.code == pickCode) pickResult(request, uri)
                else exportResult(request, uri)
            }.start()
        }
    }
    init { context.addActivityEventListener(listener) }

    @ReactMethod fun armPdf(token: String, promise: Promise) {
        val accepted = synchronized(lock) {
            if (!tokenValid(token) || pending != null) false
            else { lease = token; true }
        }
        promise.resolve(accepted)
    }
    @ReactMethod fun disarmPdf(token: String, promise: Promise) {
        synchronized(lock) { if (lease == token) lease = null }
        promise.resolve(null)
    }
    private fun start(token: String, code: Int, bytes: ByteArray?, promise: Promise) {
        val request = synchronized(lock) {
            if (lease != token || !tokenValid(token) || pending != null) null
            else Request(token, code, promise, bytes).also { pending = it }
        }
        if (request == null) { promise.resolve(null); return }
        main.post {
            try {
                if (!active(request)) { complete(request); return@post }
                val intent = if (code == pickCode) Intent(Intent.ACTION_OPEN_DOCUMENT) else Intent(Intent.ACTION_CREATE_DOCUMENT)
                intent.addCategory(Intent.CATEGORY_OPENABLE)
                intent.type = "application/pdf"
                if (code == exportCode) intent.putExtra(Intent.EXTRA_TITLE, "Alo-Dokument.pdf")
                requireNotNull(context.currentActivity).startActivityForResult(intent, code)
            } catch (_: Exception) { complete(request, error = "Android-Dateiauswahl ist nicht verfügbar.") }
        }
    }
    @ReactMethod fun pickPdf(token: String, promise: Promise) {
        start(token, pickCode, null, promise)
    }
    @ReactMethod fun exportPdf(token: String, encoded: String, promise: Promise) {
        try {
            require(encoded.isNotEmpty() && encoded.length <= ((maxOutput + 2) / 3) * 4)
            val bytes = Base64.decode(encoded, Base64.NO_WRAP)
            require(bytes.size <= maxOutput && isPdf(bytes)) { "ALO_PDF_WORKSHOP_NATIVE_EXPORT_V1" }
            start(token, exportCode, bytes, promise)
        } catch (_: Exception) { promise.reject("PDF_WORKSHOP", "PDF ist ungültig oder zu groß.") }
    }
    override fun invalidate() {
        context.removeActivityEventListener(listener)
        synchronized(lock) { lease = null }
        super.invalidate()
    }
}
