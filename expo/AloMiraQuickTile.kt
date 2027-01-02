package app.lovable.nosypushup

import android.app.PendingIntent
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService

/** User-added action tile. It never reads private content or starts a provider. */
class AloMiraQuickTile : TileService() {
    override fun onStartListening() {
        super.onStartListening()
        qsTile?.apply {
            // This is a one-shot action, not an enabled/disabled mode.
            state = Tile.STATE_INACTIVE
            updateTile()
        }
    }

    override fun onClick() {
        super.onClick()
        if (isLocked) {
            unlockAndRun { if (!isLocked) openMira() }
        } else {
            openMira()
        }
    }

    @Suppress("DEPRECATION")
    private fun openMira() {
        if (isLocked) return
        val intent = Intent(this, MainActivity::class.java).apply {
            action = Intent.ACTION_VIEW
            data = Uri.parse("app.lovable.nosypushup://shortcut/mira")
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
        }
        // Android 14+ requires the PendingIntent overload. The fallback is
        // only for older Android; both use the same fixed internal URI.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startActivityAndCollapse(PendingIntent.getActivity(this, 8805, intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
        } else {
            startActivityAndCollapse(intent)
        }
    }
}
