package app.alo.miraagent

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Bundle
import android.speech.RecognizerIntent
import android.text.InputFilter
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import java.io.ByteArrayOutputStream
import java.util.concurrent.Executors

/** Local preview only. This activity has no gateway or model access. */
class ScreenHelpActivity : Activity() {
    private val worker = Executors.newSingleThreadExecutor()
    private lateinit var question: EditText
    private lateinit var image: ImageView
    private lateinit var status: TextView
    private lateinit var clear: Button
    private var selection = 0

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val padding = dp(20)
        val content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(padding, padding, padding, padding)
        }
        fun copy(value: String, size: Float) = TextView(this).apply {
            text = value
            textSize = size
            setPadding(0, 0, 0, dp(12))
        }
        content.addView(copy("Mira Bildschirmhilfe", 26f))
        content.addView(copy(
            "Wähle einen Screenshot, den du selbst aufgenommen hast, und formuliere eine Frage. " +
                "Diese Vorschau sendet nichts an Mira. Frage und Bild werden nicht gespeichert.",
            16f,
        ))
        content.addView(Button(this).apply {
            text = "Screenshot auswählen"
            setOnClickListener { chooseImage() }
        })
        image = ImageView(this).apply {
            contentDescription = "Vorschau des ausgewählten Screenshots"
            adjustViewBounds = true
            scaleType = ImageView.ScaleType.FIT_CENTER
            visibility = View.GONE
        }
        content.addView(image, LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, dp(250),
        ))
        clear = Button(this).apply {
            text = "Screenshot entfernen"
            visibility = View.GONE
            setOnClickListener {
                selection++
                showPreview(null)
                status.text = "Screenshot entfernt."
            }
        }
        content.addView(clear)
        status = copy("Noch kein Screenshot ausgewählt.", 14f).apply {
            accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
        }
        content.addView(status)
        question = EditText(this).apply {
            hint = "Deine Frage an Mira"
            minLines = 2
            maxLines = 5
            textSize = 16f
            isSaveEnabled = false
            importantForAutofill = View.IMPORTANT_FOR_AUTOFILL_NO
            filters = arrayOf(InputFilter.LengthFilter(ScreenHelpPolicy.maxPromptChars))
        }
        content.addView(question)
        content.addView(Button(this).apply {
            text = "Frage diktieren"
            setOnClickListener {
                android.app.AlertDialog.Builder(this@ScreenHelpActivity)
                    .setTitle("Android-Spracherkennung verwenden?")
                    .setMessage(
                        "Der ausgewählte Android-Sprachdienst kann deine Stimme online verarbeiten. " +
                            "Mira erhält dabei weder den Screenshot noch den Text.",
                    )
                    .setNegativeButton("Abbrechen", null)
                    .setPositiveButton("Diktieren") { _, _ -> dictate() }
                    .show()
            }
        })
        val scroll = ScrollView(this).apply {
            isFillViewport = true
            addView(content)
        }
        ViewCompat.setOnApplyWindowInsetsListener(scroll) { view, windowInsets ->
            val bars = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout(),
            )
            val keyboard = windowInsets.getInsets(WindowInsetsCompat.Type.ime())
            view.setPadding(bars.left, bars.top, bars.right, maxOf(bars.bottom, keyboard.bottom))
            windowInsets
        }
        setContentView(scroll)
    }

    private fun chooseImage() {
        val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "image/*"
        }
        try {
            startActivityForResult(intent, PICK_SCREENSHOT)
        } catch (_: ActivityNotFoundException) {
            status.text = "Auf diesem Gerät ist keine Bildauswahl verfügbar."
        }
    }

    private fun dictate() {
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, "de-DE")
        }
        try {
            startActivityForResult(intent, DICTATE_QUESTION)
        } catch (_: ActivityNotFoundException) {
            status.text = "Keine Android-Spracherkennung verfügbar. Du kannst die Frage schreiben."
        }
    }

    @Deprecated("The companion uses platform Activity; results do not leave this preview.")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (resultCode != RESULT_OK) return
        when (requestCode) {
            PICK_SCREENSHOT -> data?.data?.let(::loadPreview)
            DICTATE_QUESTION -> {
                val draft = ScreenHelpPolicy.speechDraft(
                    data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS),
                )
                if (draft != null) {
                    question.setText(draft)
                    question.setSelection(draft.length)
                    status.text = "Diktat als ungesendeter Entwurf übernommen."
                }
            }
        }
    }

    private fun loadPreview(uri: Uri) {
        val request = ++selection
        showPreview(null)
        status.text = "Lokale Vorschau wird geladen …"
        worker.execute {
            val result = try {
                decodePreview(uri)
            } catch (_: Exception) {
                null
            }
            runOnUiThread {
                if (request != selection || isFinishing || isDestroyed) {
                    result?.recycle()
                    return@runOnUiThread
                }
                showPreview(result)
                status.text = if (result == null) {
                    "Vorschau nicht verfügbar. Wähle eine Bilddatei bis 8 MB."
                } else {
                    "Screenshot nur in dieser Vorschau geöffnet. Nichts wurde gesendet."
                }
            }
        }
    }

    private fun decodePreview(uri: Uri): Bitmap? {
        if (uri.scheme != "content") return null
        val stream = contentResolver.openInputStream(uri) ?: return null
        val bytes = stream.use { input ->
            val output = ByteArrayOutputStream()
            val buffer = ByteArray(16 * 1024)
            while (true) {
                val count = input.read(buffer)
                if (count < 0) break
                if (count == 0 || output.size() + count > ScreenHelpPolicy.maxImageBytes) return null
                output.write(buffer, 0, count)
            }
            output.toByteArray()
        }
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
        val sample = ScreenHelpPolicy.previewSample(bounds.outWidth, bounds.outHeight) ?: return null
        return BitmapFactory.decodeByteArray(
            bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = sample },
        )
    }

    private fun showPreview(bitmap: Bitmap?) {
        image.setImageBitmap(bitmap)
        image.visibility = if (bitmap == null) View.GONE else View.VISIBLE
        clear.visibility = image.visibility
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density + 0.5f).toInt()

    override fun onDestroy() {
        selection++
        worker.shutdownNow()
        showPreview(null)
        super.onDestroy()
    }

    private companion object {
        const val PICK_SCREENSHOT = 2001
        const val DICTATE_QUESTION = 2002
    }
}
