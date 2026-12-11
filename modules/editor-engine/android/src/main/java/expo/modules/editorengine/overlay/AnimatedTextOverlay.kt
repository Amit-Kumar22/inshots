package expo.modules.editorengine.overlay

import android.graphics.Bitmap
import androidx.media3.common.OverlaySettings
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.BitmapOverlay
import androidx.media3.effect.StaticOverlaySettings
import expo.modules.editorengine.gl.ClipLook
import expo.modules.editorengine.model.TextClip
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.pow
import kotlin.math.sin

/**
 * A text / sticker on top of the video with in/out animations.
 * Media3 calls getBitmap / getOverlaySettings for every frame with the composition time,
 * we return the right bitmap (typewriter = partial text) and position/scale/alpha.
 * Bitmaps are rendered lazily on the GL thread and cached.
 */
@UnstableApi
class AnimatedTextOverlay(
  private val item: TextClip,
  private val renderer: TextBitmapRenderer,
) : BitmapOverlay() {

  private var full: Bitmap? = null
  private val partial = HashMap<Int, Bitmap>()
  private val textLength = item.text.length

  private fun fullBitmap(): Bitmap = full ?: renderer.render(item).also { full = it }

  override fun getBitmap(presentationTimeUs: Long): Bitmap {
    if (item.animIn != "typewriter" || item.image != null) return fullBitmap()
    val local = presentationTimeUs / 1000 - item.timelineStart
    val typeMs = minOf(item.duration * 0.6, textLength * 45.0).coerceAtLeast(1.0)
    val n = if (local >= typeMs) textLength else ((local / typeMs) * textLength).toInt().coerceIn(0, textLength)
    if (n >= textLength) return fullBitmap()
    return partial.getOrPut(n) { renderer.render(item, n) }
  }

  override fun getOverlaySettings(presentationTimeUs: Long): OverlaySettings {
    val tMs = presentationTimeUs / 1000.0
    val local = tMs - item.timelineStart
    val visible = local >= 0 && tMs <= item.timelineEnd
    var alpha = 1f
    var scale = 1f
    var dy = 0f // in canvas fractions, +down
    if (!visible) {
      alpha = 0f
      scale = 0.001f
    } else {
      val inMs = 320.0
      if (local < inMs) {
        val p = (local / inMs).toFloat()
        when (item.animIn) {
          "pop" -> { scale = backOut(p); alpha = minOf(1f, p * 3f) }
          "zoom" -> { scale = 0.4f + 0.6f * ClipLook.easeOut(p); alpha = p }
          "fade" -> alpha = p
          "slide_up" -> { dy = 0.06f * (1f - ClipLook.easeOut(p)); alpha = p }
          "bounce" -> { dy = -0.05f * bounce(p); alpha = minOf(1f, p * 2f) }
        }
      }
      if (item.animIn == "bounce" && local >= inMs) {
        // Gentle idle bounce so the caption feels alive.
        dy = -0.006f * sin(local / 1000.0 * 2 * PI * 1.6).toFloat()
      }
      val outMs = 220.0
      val left = item.timelineEnd - tMs
      if (left < outMs) {
        val q = (1.0 - left / outMs).toFloat().coerceIn(0f, 1f)
        when (item.animOut) {
          "fade" -> alpha *= 1f - q
          "pop" -> { scale *= 1f - 0.6f * q; alpha *= 1f - q }
          "slide_down" -> { dy += 0.06f * q; alpha *= 1f - q }
        }
      }
    }
    return StaticOverlaySettings.Builder()
      .setAlphaScale(alpha.coerceIn(0f, 1f))
      // NDC: x -1..1 left->right, y -1..1 bottom->top.
      .setBackgroundFrameAnchor(item.x * 2f - 1f, 1f - (item.y + dy) * 2f)
      .setOverlayFrameAnchor(0f, 0f)
      .setScale(max(0.001f, item.scale * scale), max(0.001f, item.scale * scale))
      .setRotationDegrees(-item.rotation)
      .build()
  }

  private fun backOut(t: Float): Float {
    val c1 = 1.9f
    val c3 = c1 + 1f
    return 1f + c3 * (t - 1f).pow(3) + c1 * (t - 1f).pow(2)
  }

  private fun bounce(t: Float): Float = (exp(-4.0 * t) * sin(t * PI * 3)).toFloat()
}
