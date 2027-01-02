package app.lovable.nosypushup

import android.view.MotionEvent
import android.view.ViewParent
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp
import com.facebook.react.views.view.ReactViewGroup
import com.facebook.react.views.view.ReactViewManager

/** Keep only the canvas's active touch stream out of the parent ScrollView.
 * React still handles the actual responder, coordinates and private drawing.
 */
class BoardCanvasManager : ReactViewManager() {
    override fun getName() = "AloBoardCanvas"

    override fun createViewInstance(context: ThemedReactContext): ReactViewGroup =
        BoardCanvasView(context)

    @ReactProp(name = "drawEnabled", defaultBoolean = false)
    fun setDrawEnabled(view: ReactViewGroup, enabled: Boolean) {
        (view as BoardCanvasView).setDrawingEnabled(enabled)
    }
}

private class BoardCanvasView(context: ThemedReactContext) : ReactViewGroup(context) {
    private var drawingEnabled = false
    private var lockedParent: ViewParent? = null

    fun setDrawingEnabled(enabled: Boolean) {
        drawingEnabled = enabled
        if (!enabled) releaseParent()
    }

    private fun releaseParent() {
        val owner = lockedParent
        lockedParent = null
        owner?.requestDisallowInterceptTouchEvent(false)
    }

    override fun dispatchTouchEvent(event: MotionEvent): Boolean {
        val action = event.actionMasked
        if (action == MotionEvent.ACTION_DOWN) {
            releaseParent()
            if (drawingEnabled) {
                // Claim on the native DOWN, before a JS state update or the
                // parent scroll gesture can intercept the following MOVE.
                lockedParent = parent
                lockedParent?.requestDisallowInterceptTouchEvent(true)
            }
        }
        try {
            val handled = super.dispatchTouchEvent(event)
            if (action == MotionEvent.ACTION_DOWN && !handled) releaseParent()
            return handled
        } finally {
            if (action == MotionEvent.ACTION_UP || action == MotionEvent.ACTION_CANCEL) {
                releaseParent()
            }
        }
    }

    override fun onDetachedFromWindow() {
        releaseParent()
        super.onDetachedFromWindow()
    }
}
