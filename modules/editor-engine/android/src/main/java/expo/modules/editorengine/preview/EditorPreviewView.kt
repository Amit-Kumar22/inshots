package expo.modules.editorengine.preview

import android.content.Context
import android.view.SurfaceView
import android.view.ViewGroup
import androidx.media3.common.util.UnstableApi
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView

/**
 * The native view React Native puts where the preview should appear.
 * It only hosts a SurfaceView; the [PreviewController] player draws into it.
 * JS gives this view the canvas aspect ratio, so the picture fills it exactly.
 */
@UnstableApi
class EditorPreviewView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  // Our SurfaceView child is not a React view, so let Android measure/layout it.
  override val shouldUseAndroidLayout = true

  private val surfaceView = SurfaceView(context).apply {
    layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
  }

  init {
    addView(surfaceView)
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    PreviewController.attachSurface(surfaceView)
  }

  override fun onDetachedFromWindow() {
    PreviewController.detachSurface(surfaceView)
    super.onDetachedFromWindow()
  }
}
