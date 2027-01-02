package app.lovable.nosypushup

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.os.Bundle
import android.os.SystemClock
import android.os.Handler
import android.os.Looper
import android.text.Spanned
import android.widget.Toast
import android.view.WindowManager
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.util.UUID

/** A short-lived, process-memory handoff; no preferences, files, account IDs or network. */
private object IncomingShareQueue {
    private const val TTL = 60_000L
    private data class Pending(val id: String, val text: String, val expires: Long)
    private var lease: String? = null
    private var pending: Pending? = null

    fun validToken(token: String): Boolean =
        Regex("[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}").matches(token)

    fun validText(text: String): Boolean =
        text.length in 1..2000 && text.isNotBlank() &&
            text.none { c -> (c.code < 32 && c != '\t' && c != '\n' && c != '\r') ||
                c.code == 127 || c.code in 0x202A..0x202E || c.code in 0x2066..0x2069 }

    @Synchronized fun arm(token: String): Boolean {
        if (!validToken(token)) return false
        if (lease != token) { lease = token; pending = null }
        return true
    }

    @Synchronized fun disarm(token: String) {
        if (lease == token) { lease = null; pending = null }
    }

    @Synchronized fun token(): String? = lease

    @Synchronized fun offer(token: String, text: String): String? {
        if (lease != token || !validText(text)) return null
        val now = SystemClock.elapsedRealtime()
        if (pending?.expires?.let { it > now } == true) return null
        val id = UUID.randomUUID().toString()
        pending = Pending(id, text, now + TTL)
        // Clear expired text even if no subsequent share or consume occurs.
        Handler(Looper.getMainLooper()).postDelayed({ discard(token, id) }, TTL)
        return id
    }

    @Synchronized fun discard(token: String, id: String) {
        if (lease == token && pending?.id == id) pending = null
    }

    @Synchronized fun take(token: String): String? {
        if (lease != token) return null
        val value = pending
        pending = null
        return value?.takeIf { it.expires > SystemClock.elapsedRealtime() }?.text
    }
}

/** External text/plain only. Never resolves a URI, invokes a URL, or reads a file. */
class AloShareTextActivity : Activity() {
    private fun plainText(intent: Intent?): String? {
        if (intent == null || intent.action != Intent.ACTION_SEND || intent.type != "text/plain") return null
        return try {
            if (intent.data != null || intent.hasExtra(Intent.EXTRA_STREAM)) return null
            val clip = intent.clipData
            if (clip != null) {
                if (clip.itemCount != 1) return null
                val item = clip.getItemAt(0)
                if (item.uri != null || item.intent != null) return null
            }
            val raw = intent.getCharSequenceExtra(Intent.EXTRA_TEXT) ?: return null
            if ((raw !is String && raw !is Spanned) || raw.length !in 1..2000) return null
            raw.toString().takeIf(IncomingShareQueue::validText)
        } catch (_: RuntimeException) { null }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        val text = plainText(intent)
        // Release the incoming Intent payload; do not save it in instance state.
        try { intent?.removeExtra(Intent.EXTRA_TEXT); intent?.clipData = null } catch (_: RuntimeException) { finish(); return }
        val token = IncomingShareQueue.token()
        if (text == null || token == null) {
            AlertDialog.Builder(this).setTitle("Alo Sharebox")
                .setMessage(if (text == null) "Nur Klartext und Links bis 2000 Zeichen werden unterstützt."
                    else "Öffne Alo und dein angemeldetes Konto. Teile den Text danach erneut.")
                .setPositiveButton("OK", null)
                .setOnDismissListener { finish() }.show()
            return
        }
        // Explicit user action is required in this native preview and again in Alo.
        val dialog = AlertDialog.Builder(this).setTitle("Text mit Alo teilen?")
            .setMessage("Der Text wird erst nach Bestätigung in deinem aktuell angemeldeten Alo-Konto gespeichert.\n\n" + text)
            .setNegativeButton("Abbrechen", null)
            .setPositiveButton("In Alo prüfen") { _, _ ->
                val id = IncomingShareQueue.offer(token, text)
                if (id == null) {
                    Toast.makeText(this, "Ein anderer Text wartet oder das Konto hat gewechselt.", Toast.LENGTH_LONG).show()
                    return@setPositiveButton
                }
                try {
                    // Same app, fixed internal destination, no payload in the Intent.
                    val open = Intent(this, MainActivity::class.java).apply {
                        addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                    }
                    startActivity(open)
                } catch (_: RuntimeException) {
                    IncomingShareQueue.discard(token, id)
                    Toast.makeText(this, "Alo konnte nicht geöffnet werden.", Toast.LENGTH_SHORT).show()
                }
            }.setOnDismissListener { finish() }.create()
        dialog.window?.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        dialog.show()
        dialog.window?.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
    }
}

class IncomingShareBridge(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    override fun getName() = "AloIncomingShare"
    private var owned: String? = null
    private var closed = false

    @ReactMethod @Synchronized fun armShare(token: String, promise: Promise) {
        if (closed || !IncomingShareQueue.validToken(token)) { promise.resolve(false); return }
        if (owned != token) owned?.let { IncomingShareQueue.disarm(it) }
        val ok = IncomingShareQueue.arm(token)
        owned = if (ok) token else null
        promise.resolve(ok)
    }

    @ReactMethod @Synchronized fun disarmShare(token: String, promise: Promise) {
        if (owned == token) { IncomingShareQueue.disarm(token); owned = null }
        promise.resolve(null)
    }

    @ReactMethod @Synchronized fun takeShare(token: String, promise: Promise) {
        promise.resolve(if (!closed && owned == token) IncomingShareQueue.take(token) else null)
    }

    @Synchronized override fun invalidate() {
        closed = true
        owned?.let { IncomingShareQueue.disarm(it) }
        owned = null
        super.invalidate()
    }
}
