package app.lovable.nosypushup

import android.app.Activity
import android.content.Intent
import android.content.ActivityNotFoundException
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ImageDecoder
import android.graphics.Rect
import android.net.Uri
import android.os.Build
import android.os.CancellationSignal
import android.os.ParcelFileDescriptor
import android.os.Handler
import android.os.Looper
import android.provider.MediaStore
import android.util.Base64
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import kotlin.math.min
import kotlin.math.roundToInt

/** Bounded Android photo picker and explicit document export. No broad storage
 * permission, persisted URI, network, account ID, or device file listing. */
class ImageWorkshop(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    override fun getName() = "AloImageWorkshop"
    private val lock = Any()
    private var lease: String? = null
    private var photo: Bitmap? = null
    private var photoUri: Uri? = null
    private data class Request(val token: String, val kind: Int, val promise: Promise,
        val target: Int = 0, val format: String = "", val bitmap: Bitmap? = null, val originalUri: Uri? = null, val crop: Rect? = null, var started: Boolean = false, var systemPicker: Boolean = false, val signal: CancellationSignal = CancellationSignal(), val qrSize: Int = 0, val qrMask: String? = null, val scanCode: Boolean = false)
    private var pending: Request? = null
    private val pickCode = 48320
    private val exportCode = 48321
    private val maxInput = 8 * 1024 * 1024
    private val maxDimension = 2048

    private fun validToken(value: String) = Regex("[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}").matches(value)
    private fun active(request: Request) = synchronized(lock) {
        lease == request.token && pending === request
    }
    private fun complete(request: Request, value: Any? = null, error: String? = null, nextPhoto: Bitmap? = null, nextUri: Uri? = null) {
        val valid = synchronized(lock) {
            if (pending !== request) {
                nextPhoto?.recycle()
                return
            }
            pending = null
            val accepted = lease == request.token
            if (accepted && nextPhoto != null) { photo = nextPhoto; photoUri = nextUri }
            accepted
        }
        if (!valid || error != null) request.signal.cancel()
        if (!valid) nextPhoto?.recycle()
        if (!valid) request.promise.resolve(null)
        else if (error != null) request.promise.reject("IMAGE_WORKSHOP", error)
        else request.promise.resolve(value)
    }
    private fun scaledSize(width: Int, height: Int, target: Int): Pair<Int, Int> {
        val longest = maxOf(width, height)
        val factor = min(1.0, target.toDouble() / longest)
        return Pair(maxOf(1, (width * factor).roundToInt()), maxOf(1, (height * factor).roundToInt()))
    }
    private fun decode(bytes: ByteArray): Bitmap {
        require(Build.VERSION.SDK_INT >= 28) { "ALO_IMAGE_WORKSHOP_NATIVE_PICKER_V1" }
        return ImageDecoder.decodeBitmap(ImageDecoder.createSource(ByteBuffer.wrap(bytes))) { decoder, info, _ ->
            val w = info.size.width; val h = info.size.height
            require(info.mimeType in setOf("image/jpeg", "image/png", "image/webp", "image/heif", "image/heic"))
            require(!info.isAnimated && w in 1..8192 && h in 1..8192 && w.toLong() * h <= 32000000L)
            val (outW, outH) = scaledSize(w, h, maxDimension)
            decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE)
            decoder.setTargetSize(outW, outH)
            decoder.setOnPartialImageListener { false }
        }
    }
    private fun bitmapFor(source: Bitmap, target: Int, flatten: Boolean): Bitmap {
        val (w, h) = scaledSize(source.width, source.height, target)
        val result = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(result)
        if (flatten) canvas.drawColor(Color.WHITE)
        val paint = android.graphics.Paint(android.graphics.Paint.FILTER_BITMAP_FLAG)
        canvas.drawBitmap(source, null, Rect(0, 0, w, h), paint)
        return result
    }
    private fun cropBitmap(source: Bitmap, crop: Rect, width: Int, flatten: Boolean): Bitmap {
        require(crop.left >= 0 && crop.top >= 0 && crop.right <= source.width &&
                crop.bottom <= source.height && crop.width() > 0 && crop.height() > 0 &&
                width in 1..crop.width())
        val height = maxOf(1, (width.toDouble() * crop.height() / crop.width()).roundToInt())
        require(width <= maxDimension && height <= maxDimension)
        val output = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(output)
        if (flatten) canvas.drawColor(Color.WHITE)
        canvas.drawBitmap(source, crop, Rect(0, 0, width, height),
            android.graphics.Paint(android.graphics.Paint.FILTER_BITMAP_FLAG))
        return output
    }
    private fun validQrMask(size: Int, mask: String): Boolean {
        if (size !in 29..185 || (size - 29) % 4 != 0 || mask.length != size * size ||
            mask.any { it != '0' && it != '1' } || !mask.contains('1')) return false
        for (y in 0 until size) for (x in 0 until size) {
            if ((x < 4 || y < 4 || x >= size - 4 || y >= size - 4) && mask[y * size + x] != '0') return false
        }
        return true
    }
    private fun qrBitmap(size: Int, mask: String): Bitmap {
        require(validQrMask(size, mask)) { "alo_qr_document_export_v1" }
        val scale = 512 / size
        val off = (512 - (size - 8) * scale) / 2 - 4 * scale
        val pixels = IntArray(512 * 512) { Color.WHITE }
        for (y in 0 until size) for (x in 0 until size) {
            if (mask[y * size + x] == '1') {
                for (dy in 0 until scale) for (dx in 0 until scale)
                    pixels[(off + y * scale + dy) * 512 + off + x * scale + dx] = Color.BLACK
            }
        }
        return Bitmap.createBitmap(pixels, 512, 512, Bitmap.Config.ARGB_8888)
    }
    /** Bounded grayscale buffer for the bundled local ZXing decoder. The
     * selected image/URI is not retained for a scan or passed over the bridge. */
    private fun codeLuminance(source: Bitmap): com.facebook.react.bridge.WritableMap {
        val raster = bitmapFor(source, 1024, true)
        try {
            val width = raster.width
            val height = raster.height
            require(width in 1..1024 && height in 1..1024) { "alo_code_image_read_v1" }
            val pixels = IntArray(width * height)
            raster.getPixels(pixels, 0, width, 0, 0, width, height)
            val luminance = ByteArray(pixels.size)
            for (i in pixels.indices) {
                val pixel = pixels[i]
                luminance[i] = ((Color.red(pixel) + 2 * Color.green(pixel) + Color.blue(pixel)) / 4).toByte()
            }
            return Arguments.createMap().apply {
                putInt("width", width)
                putInt("height", height)
                putString("luminance", Base64.encodeToString(luminance, Base64.NO_WRAP))
            }
        } finally { raster.recycle() }
    }

    private fun preview(source: Bitmap): String {
        val small = bitmapFor(source, 640, true)
        val buffer = ByteArrayOutputStream()
        try {
            require(small.compress(Bitmap.CompressFormat.JPEG, 82, buffer))
            val bytes = buffer.toByteArray()
            require(bytes.size in 1..524288)
            return Base64.encodeToString(bytes, Base64.NO_WRAP)
        } finally { small.recycle() }
    }

    private val listener = object : BaseActivityEventListener() {
        override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
            val request = synchronized(lock) { pending?.takeIf { it.kind == requestCode && !it.started }?.also { it.started = true } } ?: return
            val uri = data?.data
            if (resultCode != Activity.RESULT_OK || uri == null || uri.scheme != "content" || !active(request)) {
                complete(request)
                return
            }
            if (request.kind == exportCode && uri == request.originalUri) {
                complete(request, error = "Bitte eine neue Zieldatei wählen."); return
            }
            Handler(Looper.getMainLooper()).postDelayed({
                complete(request, error = if (request.kind == pickCode) "Foto konnte nicht rechtzeitig gelesen werden."
                    else "Export nicht bestätigt. Die Zieldatei ist möglicherweise unvollständig.")
            }, 30000L)
            Thread {
                try {
                    if (!active(request)) { complete(request); return@Thread }
                    if (request.kind == pickCode) {
                        val bytes = ByteArrayOutputStream()
                        val descriptor = if (Build.VERSION.SDK_INT >= 33 && request.systemPicker)
                            MediaStore.openFileDescriptor(context.contentResolver, uri, "r", request.signal)
                            else context.contentResolver.openFileDescriptor(uri, "r", request.signal)
                        ParcelFileDescriptor.AutoCloseInputStream(requireNotNull(descriptor)).use { input ->
                            val buffer = ByteArray(16384)
                            while (true) {
                                if (!active(request)) { complete(request); return@Thread }
                                val n = input.read(buffer)
                                if (n < 0) break
                                require(n > 0 && bytes.size() + n <= maxInput)
                                bytes.write(buffer, 0, n)
                            }
                        }
                        val bitmap = decode(bytes.toByteArray())
                        if (request.scanCode) {
                            try {
                                if (!active(request)) { complete(request); return@Thread }
                                val luminance = codeLuminance(bitmap)
                                complete(request, luminance)
                            } finally { bitmap.recycle() }
                        } else {
                            val jpeg = preview(bitmap)
                            val map = Arguments.createMap().apply {
                                putInt("width", bitmap.width); putInt("height", bitmap.height)
                                putString("preview", jpeg)
                            }
                            complete(request, map, nextPhoto = bitmap, nextUri = uri)
                        }
                    } else {
                        val output = if (request.qrMask != null) qrBitmap(request.qrSize, request.qrMask)
                            else {
                                val source = requireNotNull(request.bitmap)
                                if (request.crop != null) cropBitmap(source, request.crop, request.target, request.format == "jpeg")
                                else bitmapFor(source, request.target, request.format == "jpeg")
                            }
                        try {
                            if (!active(request)) { complete(request); return@Thread }
                            val descriptor = context.contentResolver.openFileDescriptor(uri, "wt", request.signal)
                            ParcelFileDescriptor.AutoCloseOutputStream(requireNotNull(descriptor)).use { stream ->
                                if (!active(request)) { complete(request); return@Thread }
                                val codec = when (request.format) {
                                    "jpeg" -> Bitmap.CompressFormat.JPEG
                                    "webp" -> if (Build.VERSION.SDK_INT >= 30) Bitmap.CompressFormat.WEBP_LOSSY else Bitmap.CompressFormat.WEBP
                                    else -> Bitmap.CompressFormat.PNG
                                }
                                require(output.compress(codec, 90, stream))
                            }
                            val map = Arguments.createMap().apply {
                                putInt("width", output.width); putInt("height", output.height); putString("format", request.format)
                            }
                            complete(request, map)
                        } finally { output.recycle() }
                    }
                } catch (_: Exception) {
                    complete(request, error = if (request.kind == pickCode)
                        "Bitte ein einzelnes lesbares Foto bis 8 MB wählen." else "Bild konnte nicht exportiert werden.")
                } catch (_: OutOfMemoryError) {
                    complete(request, error = "Bild konnte nicht sicher verarbeitet werden.")
                }
            }.start()
        }
    }
    init { context.addActivityEventListener(listener) }

    @ReactMethod
    fun armImage(token: String, result: Promise) {
        if (Build.VERSION.SDK_INT < 28 || !validToken(token)) { result.resolve(false); return }
        val revoked = synchronized(lock) {
            if (lease != token) { lease = token; photo = null; photoUri = null; pending?.signal } else null
        }
        revoked?.cancel()
        result.resolve(true)
    }
    @ReactMethod
    fun disarmImage(token: String, result: Promise) {
        val revoked = synchronized(lock) {
            if (lease == token) { lease = null; photo = null; photoUri = null; pending?.signal } else null
        }
        revoked?.cancel()
        result.resolve(true)
    }
    private fun documentPicker() = Intent(Intent.ACTION_OPEN_DOCUMENT).apply { addCategory(Intent.CATEGORY_OPENABLE); type = "image/*" }
    private fun launch(request: Request, intent: Intent) {
        context.runOnUiQueueThread {
            if (!active(request)) { complete(request); return@runOnUiQueueThread }
            try { requireNotNull(context.currentActivity).startActivityForResult(intent, request.kind) }
            catch (_: ActivityNotFoundException) {
                if (request.kind == pickCode && intent.action == MediaStore.ACTION_PICK_IMAGES && active(request)) {
                    try { request.systemPicker = false; requireNotNull(context.currentActivity).startActivityForResult(documentPicker(), request.kind) }
                    catch (_: Exception) { complete(request, error = "Android-Auswahl nicht verfügbar.") }
                } else complete(request, error = "Android-Auswahl nicht verfügbar.")
            }
            catch (_: Exception) { complete(request, error = "Android-Auswahl nicht verfügbar.") }
        }
    }
    @ReactMethod
    fun pickImage(token: String, result: Promise) = selectImage(token, false, result)

    @ReactMethod
    fun pickCodeImage(token: String, result: Promise) = selectImage(token, true, result)

    private fun selectImage(token: String, scanCode: Boolean, result: Promise) {
        val request = synchronized(lock) {
            if (Build.VERSION.SDK_INT < 28 || lease != token || !validToken(token) || pending != null) null
            else Request(token, pickCode, result, systemPicker = Build.VERSION.SDK_INT >= 33, scanCode = scanCode).also { pending = it }
        }
        if (request == null) { result.reject("IMAGE_WORKSHOP", "Auswahl nicht verfügbar oder bereits geöffnet."); return }
        val intent = if (Build.VERSION.SDK_INT >= 33) Intent(MediaStore.ACTION_PICK_IMAGES).apply { type = "image/*" }
        else documentPicker()
        launch(request, intent)
    }
    @ReactMethod
    fun exportImage(token: String, longest: Double, format: String, result: Promise) {
        val request = synchronized(lock) {
            val source = photo
            if (lease != token || pending != null || source == null || !longest.isFinite() ||
                longest != longest.toInt().toDouble() || longest.toInt() !in 1..maxOf(source.width, source.height) ||
                format !in setOf("jpeg", "png", "webp")) null
            else Request(token, exportCode, result, longest.toInt(), format, source, photoUri).also { pending = it }
        }
        if (request == null) { result.reject("IMAGE_WORKSHOP", "Bild oder Exportgröße nicht verfügbar."); return }
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE); type = when (format) { "jpeg" -> "image/jpeg"; "webp" -> "image/webp"; else -> "image/png" }
            putExtra(Intent.EXTRA_TITLE, when (format) { "jpeg" -> "Alo-Bild.jpg"; "webp" -> "Alo-Bild.webp"; else -> "Alo-Bild.png" })
        }
        launch(request, intent)
    }
    @ReactMethod
    fun exportCropImage(token: String, x: Double, y: Double, w: Double, h: Double, width: Double, format: String, result: Promise) {
        val request = synchronized(lock) {
            val source = photo
            val numbers = listOf(x, y, w, h, width)
            if (lease != token || pending != null || source == null ||
                numbers.any { !it.isFinite() || it != it.toInt().toDouble() || it < 0 || it > maxDimension } ||
                w <= 0 || h <= 0 || x + w > source.width || y + h > source.height ||
                width <= 0 || width > w || width * h / w > maxDimension ||
                format !in setOf("jpeg", "png", "webp")) null
            else Request(token, exportCode, result, width.toInt(), format, source, photoUri,
                Rect(x.toInt(), y.toInt(), (x+w).toInt(), (y+h).toInt())).also { pending = it }
        }
        if (request == null) { result.reject("IMAGE_WORKSHOP", "Ausschnitt oder Exportgröße nicht verfügbar."); return }
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE); type = when (format) { "jpeg" -> "image/jpeg"; "webp" -> "image/webp"; else -> "image/png" }
            putExtra(Intent.EXTRA_TITLE, when (format) { "jpeg" -> "Alo-Bild.jpg"; "webp" -> "Alo-Bild.webp"; else -> "Alo-Bild.png" })
        }
        launch(request, intent)
    }
    @ReactMethod
    fun exportQrImage(token: String, size: Double, mask: String, result: Promise) {
        val request = synchronized(lock) {
            if (Build.VERSION.SDK_INT < 28 || !validToken(token) || lease != token || pending != null ||
                !size.isFinite() || size != size.toInt().toDouble() || !validQrMask(size.toInt(), mask)) null
            else Request(token, exportCode, result, target = 512, format = "png",
                qrSize = size.toInt(), qrMask = mask).also { pending = it }
        }
        if (request == null) { result.reject("IMAGE_WORKSHOP", "QR-Code oder Export nicht verfügbar."); return }
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE); type = "image/png"
            putExtra(Intent.EXTRA_TITLE, "Alo-QR-Code.png")
        }
        launch(request, intent)
    }
    override fun invalidate() {
        context.removeActivityEventListener(listener)
        val request = synchronized(lock) { lease = null; photo = null; photoUri = null; pending.also { pending = null } }
        request?.signal?.cancel()
        request?.promise?.resolve(null)
        super.invalidate()
    }
}
