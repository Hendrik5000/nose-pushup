package app.lovable.nosypushup

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews

/** Static quick-access widget: never reads a session, account, health, or private content. */
class AloQuickAccessWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, appWidgetIds: IntArray) {
        for (id in appWidgetIds) {
            val views = RemoteViews(context.packageName, R.layout.alo_quick_access_widget)
            views.setOnClickPendingIntent(R.id.alo_widget_mira, shortcut(context, "mira", 8801))
            views.setOnClickPendingIntent(R.id.alo_widget_nexus, shortcut(context, "nexus", 8802))
            views.setOnClickPendingIntent(R.id.alo_widget_training, shortcut(context, "training", 8803))
            views.setOnClickPendingIntent(R.id.alo_widget_tools, shortcut(context, "tools", 8804))
            manager.updateAppWidget(id, views)
        }
    }

    private fun shortcut(context: Context, route: String, requestCode: Int): PendingIntent {
        // Only the four constant internal navigation routes above are ever supplied.
        // The existing native session/route lease handles login and draft protection.
        val intent = Intent(context, MainActivity::class.java).apply {
            action = Intent.ACTION_VIEW
            data = Uri.parse("app.lovable.nosypushup://shortcut/$route")
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
        }
        return PendingIntent.getActivity(context, requestCode, intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }
}
