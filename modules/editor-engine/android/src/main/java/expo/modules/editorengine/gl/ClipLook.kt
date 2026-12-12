package expo.modules.editorengine.gl

import android.graphics.Color
import expo.modules.editorengine.model.EffectClip
import expo.modules.editorengine.model.Project
import expo.modules.editorengine.model.Transition
import expo.modules.editorengine.model.VideoClip
import kotlin.math.PI
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin

/**
 * Everything the shader needs for ONE frame of ONE clip.
 * Pure maths, no GL: computed from the Project JSON and the frame time, so preview and export
 * (which both call this with the composition time) always produce the same picture.
 */
class FrameLook {
  var scale = 1f
  var offsetX = 0f // fraction of canvas width, +right
  var offsetY = 0f // fraction of canvas height, +up
  var rotationDeg = 0f
  var flash = 0f // 0..1 white
  var fade = 0f // 0..1 black
  var glow = 0f
  val glowColor = FloatArray(3) { 1f }
  var glitch = 0f
  var rgbSplit = 0f
  var timeSec = 0f

  fun reset() {
    scale = 1f; offsetX = 0f; offsetY = 0f; rotationDeg = 0f
    flash = 0f; fade = 0f; glow = 0f; glitch = 0f; rgbSplit = 0f
    glowColor[0] = 1f; glowColor[1] = 1f; glowColor[2] = 1f
  }
}

class ClipLook(project: Project, private val clipIndex: Int) {
  private val clip: VideoClip = project.videoClips[clipIndex]
  // Between two clips each side plays HALF of the transition. The first clip's intro and the
  // last clip's outro have no partner clip, so they play over their FULL duration.
  private val isFirst = clipIndex == 0
  private val isLast = clipIndex == project.videoClips.lastIndex
  private val transIn: Transition? =
    if (isFirst) clip.transitionIn else project.videoClips[clipIndex - 1].transitionOut
  private val transOut: Transition? = clip.transitionOut
  // Only effects that overlap this clip matter.
  private val effects: List<EffectClip> = project.effects.filter {
    it.timelineEnd > clip.timelineStart && it.timelineStart < clip.timelineEnd
  }

  fun compute(globalMs: Double, out: FrameLook) {
    out.reset()
    out.timeSec = (globalMs / 1000.0).toFloat()
    val local = (globalMs - clip.timelineStart).coerceIn(0.0, clip.timelineDuration.toDouble())
    applyKeyframes(local, out)
    transIn?.let { t ->
      val half = if (isFirst) t.duration.toDouble() else t.duration / 2.0
      if (local < half) applyTransition(t.type, 1.0 - local / half, entering = true, out)
    }
    transOut?.let { t ->
      val half = if (isLast) t.duration.toDouble() else t.duration / 2.0
      val startOut = clip.timelineDuration - half
      if (local > startOut) applyTransition(t.type, (local - startOut) / half, entering = false, out)
    }
    for (e in effects) {
      if (globalMs < e.timelineStart || globalMs > e.timelineEnd) continue
      val p = ((globalMs - e.timelineStart) / max(1L, e.duration)).toFloat()
      applyEffect(e, p, globalMs, out)
    }
    out.flash = out.flash.coerceIn(0f, 1f)
    out.fade = out.fade.coerceIn(0f, 1f)
  }

  private fun applyKeyframes(local: Double, out: FrameLook) {
    val k = clip.keyframes
    if (k.isEmpty()) return
    val t = local.toLong()
    if (t <= k.first().t) { setKf(k.first().scale, k.first().x, k.first().y, k.first().rotation, out); return }
    if (t >= k.last().t) { setKf(k.last().scale, k.last().x, k.last().y, k.last().rotation, out); return }
    for (i in 0 until k.size - 1) {
      val a = k[i]; val b = k[i + 1]
      if (t >= a.t && t <= b.t) {
        val raw = ((t - a.t).toFloat() / max(1L, b.t - a.t)).coerceIn(0f, 1f)
        val e = easeInOut(raw)
        setKf(lerp(a.scale, b.scale, e), lerp(a.x, b.x, e), lerp(a.y, b.y, e), lerp(a.rotation, b.rotation, e), out)
        return
      }
    }
  }

  private fun setKf(s: Float, x: Float, y: Float, r: Float, out: FrameLook) {
    out.scale *= s
    out.offsetX += x
    out.offsetY -= y // keyframe y is "down" like the UI; shader y is up
    out.rotationDeg += r
  }

  /**
   * Transitions without overlap: the outgoing clip does the first half, the incoming clip the
   * second half. [amount] is 0 (far from the cut) .. 1 (exactly at the cut).
   */
  private fun applyTransition(type: String, amountD: Double, entering: Boolean, out: FrameLook) {
    val a = amountD.toFloat().coerceIn(0f, 1f)
    val dir = if (entering) 1f else -1f
    when (type) {
      "fade" -> out.fade += a
      "flash" -> out.flash += a.pow(1.5f)
      "zoom" -> out.scale *= 1f + 0.4f * a * a
      "flash_zoom" -> { out.flash += a.pow(2f) * 0.95f; out.scale *= 1f + 0.35f * a * a }
      "soft" -> { out.flash += a.pow(2f) * 0.45f; out.scale *= 1f + 0.12f * a * a }
      "slide" -> { out.offsetX += dir * a * a; out.rgbSplit += a * 0.6f }
      "spin" -> { out.rotationDeg += dir * 180f * a * a; out.scale *= 1f - 0.5f * a; out.flash += a.pow(3f) * 0.5f }
      "glitch" -> { out.glitch += a; out.rgbSplit += a }
    }
  }

  private fun applyEffect(e: EffectClip, p: Float, globalMs: Double, out: FrameLook) {
    val i = e.intensity.coerceIn(0f, 1.5f)
    val t = globalMs / 1000.0
    when (e.effect) {
      "shake" -> {
        // Fast decaying camera shake: sum of sines gives a natural, non-repeating wobble.
        val env = (1f - p).pow(0.6f)
        out.offsetX += (0.035f * i * env * (sin(t * 47.0) * 0.6 + sin(t * 89.0) * 0.4)).toFloat()
        out.offsetY += (0.03f * i * env * (sin(t * 53.0) * 0.5 + sin(t * 97.0) * 0.5)).toFloat()
        out.rotationDeg += (2.2f * i * env * sin(t * 37.0)).toFloat()
        out.scale *= 1f + 0.06f * i
      }
      "zoom_punch" -> {
        val env = if (p < 0.25f) easeOut(p / 0.25f) else 1f - easeInOut((p - 0.25f) / 0.75f)
        out.scale *= 1f + 0.22f * i * env
      }
      "zoom_in" -> out.scale *= 1f + 0.25f * i * easeInOut(p)
      "flash" -> out.flash += i * (1f - p).pow(2f)
      "edge_glow" -> {
        val pulse = 0.78f + 0.22f * sin(t * 2 * PI * 1.2).toFloat()
        val fadeEdges = min(1f, min(p * 6f, (1f - p) * 6f))
        out.glow = max(out.glow, i * pulse * fadeEdges)
        val c = parseColor(e.color)
        out.glowColor[0] = c[0]; out.glowColor[1] = c[1]; out.glowColor[2] = c[2]
      }
      "glitch" -> out.glitch += i * (0.5f + 0.5f * sin(t * 30.0).toFloat().coerceAtLeast(0f))
      "rgb_split" -> out.rgbSplit += i
    }
  }

  companion object {
    fun lerp(a: Float, b: Float, t: Float) = a + (b - a) * t
    fun easeInOut(t: Float) = if (t < 0.5f) 2 * t * t else 1 - (-2 * t + 2).pow(2) / 2
    fun easeOut(t: Float) = 1 - (1 - t).pow(3)
    fun parseColor(hex: String): FloatArray = try {
      val c = Color.parseColor(hex)
      floatArrayOf(Color.red(c) / 255f, Color.green(c) / 255f, Color.blue(c) / 255f)
    } catch (_: Exception) {
      floatArrayOf(1f, 1f, 1f)
    }
  }
}
