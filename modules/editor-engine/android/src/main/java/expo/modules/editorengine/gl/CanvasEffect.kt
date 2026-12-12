package expo.modules.editorengine.gl

import android.content.Context
import android.opengl.GLES20
import androidx.media3.common.VideoFrameProcessingException
import androidx.media3.common.util.GlProgram
import androidx.media3.common.util.GlUtil
import androidx.media3.common.util.Size
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.BaseGlShaderProgram
import androidx.media3.effect.GlEffect
import androidx.media3.effect.GlShaderProgram
import expo.modules.editorengine.model.Project
import kotlin.math.max
import kotlin.math.min

/**
 * One GPU effect per clip that does ALL of the per-pixel work in a single pass:
 * canvas fit (9:16, 1:1...), blur/colour background, crop, rotate, flip, keyframes,
 * transitions, shake / zoom / flash / glitch / edge glow, colour filter + adjust,
 * vignette and watermark removal.
 *
 * Media3 hands every frame to [CanvasShaderProgram.drawFrame] with the COMPOSITION time
 * (both in CompositionPlayer preview and in Transformer export), so [ClipLook] can work out
 * exactly where we are on the timeline.
 */
@UnstableApi
class CanvasEffect(
  private val project: Project,
  private val clipIndex: Int,
  private val outWidth: Int,
  private val outHeight: Int,
) : GlEffect {
  override fun toGlShaderProgram(context: Context, useHdr: Boolean): GlShaderProgram =
    CanvasShaderProgram(project, clipIndex, outWidth, outHeight, useHdr)
}

@UnstableApi
private class CanvasShaderProgram(
  project: Project,
  clipIndex: Int,
  private val outW: Int,
  private val outH: Int,
  useHdr: Boolean,
) : BaseGlShaderProgram(useHdr, /* texturePoolCapacity= */ 1) {

  private val clip = project.videoClips[clipIndex]
  private val canvas = project.canvas
  private val look = ClipLook(project, clipIndex)
  private val frame = FrameLook()
  private val filterMatrix = ColorFilters.matrix(clip.filter, clip.filterStrength)
  private val bgColor = ClipLook.parseColor(canvas.background.color)
  private val view = viewportForWatermarkCrop()

  private val program: GlProgram = try {
    GlProgram(VERTEX, FRAGMENT).apply {
      setBufferAttribute("aFramePosition", GlUtil.getNormalizedCoordinateBounds(), GlUtil.HOMOGENEOUS_COORDINATE_VECTOR_SIZE)
    }
  } catch (e: GlUtil.GlException) {
    throw VideoFrameProcessingException(e)
  }

  private val loc = HashMap<String, Int>()
  private fun u(name: String): Int = loc.getOrPut(name) { GLES20.glGetUniformLocation(programId(), name) }
  private var cachedProgramId = -1
  private fun programId(): Int {
    if (cachedProgramId == -1) {
      val ids = IntArray(1)
      GLES20.glGetIntegerv(GLES20.GL_CURRENT_PROGRAM, ids, 0)
      cachedProgramId = ids[0]
    }
    return cachedProgramId
  }

  private var contentW = 1f
  private var contentH = 1f
  private var coverW = 1f
  private var coverH = 1f

  override fun configure(inputWidth: Int, inputHeight: Int): Size {
    // Size of the picture after crop + rotation, then "contain"-fit into the canvas.
    val crop = clip.crop
    var srcW = inputWidth * (crop?.w ?: 1f)
    var srcH = inputHeight * (crop?.h ?: 1f)
    if (clip.rotation == 90 || clip.rotation == 270) { val t = srcW; srcW = srcH; srcH = t }
    val contentAspect = srcW / max(1f, srcH)
    val outAspect = outW.toFloat() / outH
    if (contentAspect > outAspect) { contentW = outW.toFloat(); contentH = outW / contentAspect }
    else { contentH = outH.toFloat(); contentW = outH * contentAspect }
    // "Cover" fit, used for the blurred background behind the picture.
    if (contentAspect > outAspect) { coverH = outH.toFloat(); coverW = outH * contentAspect }
    else { coverW = outW.toFloat(); coverH = outW / contentAspect }
    return Size(outW, outH)
  }

  override fun drawFrame(inputTexId: Int, presentationTimeUs: Long) {
    try {
      look.compute(presentationTimeUs / 1000.0, frame)
      program.use()
      program.setSamplerTexIdUniform("uTex", inputTexId, 0)
      program.bindAttributesAndUniforms()

      val crop = clip.crop
      // UI crop rect is top-left based; GL textures are bottom-left based.
      val cx = crop?.x ?: 0f; val cw = crop?.w ?: 1f; val ch = crop?.h ?: 1f
      val cyUp = 1f - (crop?.y ?: 0f) - ch
      GLES20.glUniform2f(u("uOutSize"), outW.toFloat(), outH.toFloat())
      GLES20.glUniform2f(u("uContentSize"), contentW, contentH)
      GLES20.glUniform2f(u("uCoverSize"), coverW, coverH)
      GLES20.glUniform4f(u("uCrop"), cx, cyUp, cw, ch)
      GLES20.glUniform1f(u("uRotK"), (clip.rotation / 90).toFloat())
      GLES20.glUniform2f(u("uFlip"), if (clip.flipH) 1f else 0f, if (clip.flipV) 1f else 0f)
      GLES20.glUniform2f(u("uOffset"), frame.offsetX, frame.offsetY)
      GLES20.glUniform1f(u("uScale"), max(0.05f, frame.scale))
      GLES20.glUniform1f(u("uRot"), Math.toRadians(frame.rotationDeg.toDouble()).toFloat())
      GLES20.glUniform1f(u("uBgMode"), if (canvas.background.type == "blur") 1f else 0f)
      GLES20.glUniform3f(u("uBgColor"), bgColor[0], bgColor[1], bgColor[2])
      GLES20.glUniform1f(u("uBgBlur"), canvas.background.amount.coerceIn(0f, 100f) * outW / 1080f * 2.2f)
      GLES20.glUniformMatrix4fv(u("uFilter"), 1, false, filterMatrix, 0)
      val a = clip.adjust
      GLES20.glUniform4f(u("uAdjust"), a.brightness, a.contrast, a.saturation, a.warmth)
      GLES20.glUniform1f(u("uVignette"), a.vignette)
      GLES20.glUniform3f(u("uEnhance"), a.sharpen, a.denoise, a.hdr)
      GLES20.glUniform1f(u("uFlash"), frame.flash)
      GLES20.glUniform1f(u("uFade"), frame.fade)
      GLES20.glUniform1f(u("uGlow"), frame.glow)
      GLES20.glUniform3f(u("uGlowColor"), frame.glowColor[0], frame.glowColor[1], frame.glowColor[2])
      GLES20.glUniform1f(u("uGlitch"), frame.glitch)
      GLES20.glUniform1f(u("uSplit"), frame.rgbSplit)
      GLES20.glUniform1f(u("uTime"), frame.timeSec)
      GLES20.glUniform4f(u("uView"), view[0], view[1], view[2], view[3])
      val wm = clip.watermark
      if (wm != null && wm.mode != "crop") {
        GLES20.glUniform4f(u("uWm"), wm.rect.x, 1f - wm.rect.y - wm.rect.h, wm.rect.w, wm.rect.h)
        GLES20.glUniform1f(u("uWmMode"), if (wm.mode == "fill") 2f else 1f)
      } else {
        GLES20.glUniform1f(u("uWmMode"), 0f)
      }
      GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
      GlUtil.checkGlError()
    } catch (e: GlUtil.GlException) {
      throw VideoFrameProcessingException(e, presentationTimeUs)
    }
  }

  /**
   * Watermark "crop" mode: zoom into the canvas just enough to push the logo box out of the
   * frame, keeping the aspect ratio. Returns the visible window (x, y, w, h) in GL (y-up) units.
   */
  private fun viewportForWatermarkCrop(): FloatArray {
    val wm = clip.watermark ?: return floatArrayOf(0f, 0f, 1f, 1f)
    if (wm.mode != "crop") return floatArrayOf(0f, 0f, 1f, 1f)
    val r = wm.rect
    // Candidate windows (top-left coords) and the fraction k of the frame they keep.
    val keepAbove = r.y // cut the bottom part
    val keepBelow = 1f - (r.y + r.h) // cut the top part
    val keepLeft = r.x // cut the right part
    val keepRight = 1f - (r.x + r.w) // cut the left part
    val best = maxOf(keepAbove, keepBelow, keepLeft, keepRight)
    val k = best.coerceIn(0.5f, 1f)
    val (x, yTop) = when (best) {
      keepAbove -> (1f - k) / 2f to 0f
      keepBelow -> (1f - k) / 2f to (1f - k)
      keepLeft -> 0f to (1f - k) / 2f
      else -> (1f - k) to (1f - k) / 2f
    }
    return floatArrayOf(x, 1f - yTop - k, k, k)
  }

  override fun release() {
    super.release()
    try { program.delete() } catch (_: GlUtil.GlException) {}
  }

  companion object {
    private const val VERTEX = """
      attribute vec4 aFramePosition;
      varying vec2 vUv;
      void main() {
        gl_Position = aFramePosition;
        vUv = aFramePosition.xy * 0.5 + 0.5;
      }
    """

    // GLSL ES 2.0 so it runs on every Android 8+ GPU. Coordinates are y-up, 0..1.
    private const val FRAGMENT = """
      precision highp float;
      varying vec2 vUv;
      uniform sampler2D uTex;
      uniform vec2 uOutSize;
      uniform vec2 uContentSize;
      uniform vec2 uCoverSize;
      uniform vec4 uCrop;
      uniform float uRotK;
      uniform vec2 uFlip;
      uniform vec2 uOffset;
      uniform float uScale;
      uniform float uRot;
      uniform float uBgMode;
      uniform vec3 uBgColor;
      uniform float uBgBlur;
      uniform mat4 uFilter;
      uniform vec4 uAdjust;
      uniform float uVignette;
      uniform vec3 uEnhance; // x = sharpen, y = denoise, z = HDR look (all 0..1)
      uniform float uFlash;
      uniform float uFade;
      uniform float uGlow;
      uniform vec3 uGlowColor;
      uniform float uGlitch;
      uniform float uSplit;
      uniform float uTime;
      uniform vec4 uView;
      uniform vec4 uWm;
      uniform float uWmMode;

      float hash(float n) { return fract(sin(n) * 43758.5453); }

      // Content uv (0..1 of the visible picture) -> source texture uv (flip, rotate, crop).
      vec2 srcUv(vec2 c) {
        if (uFlip.x > 0.5) c.x = 1.0 - c.x;
        if (uFlip.y > 0.5) c.y = 1.0 - c.y;
        vec2 s = c;
        if (uRotK > 0.5 && uRotK < 1.5) s = vec2(1.0 - c.y, c.x);
        else if (uRotK > 1.5 && uRotK < 2.5) s = vec2(1.0 - c.x, 1.0 - c.y);
        else if (uRotK > 2.5) s = vec2(c.y, 1.0 - c.x);
        return uCrop.xy + s * uCrop.zw;
      }

      vec3 grade(vec3 col) {
        col += uAdjust.x * 0.25;
        col = (col - 0.5) * (1.0 + uAdjust.y) + 0.5;
        float l = dot(col, vec3(0.299, 0.587, 0.114));
        col = mix(vec3(l), col, 1.0 + uAdjust.z);
        col.r += uAdjust.w * 0.08;
        col.b -= uAdjust.w * 0.08;
        col = (uFilter * vec4(col, 1.0)).rgb;
        return clamp(col, 0.0, 1.0);
      }

      float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

      // Basic quality enhance on the source picture (before colour grading).
      // 1) Denoise: light bilateral filter = average of the 8 neighbours, but neighbours with a
      //    very different brightness (real edges) get a small weight, so edges stay sharp.
      // 2) Sharpen: unsharp mask = push the pixel away from its blurred version.
      // 3) HDR look: compare with a wider neighbourhood (local contrast), lift shadows,
      //    pull back highlights and add vibrance (boosts dull colours more than vivid ones).
      vec3 enhanced(vec2 c) {
        vec3 center = texture2D(uTex, srcUv(c)).rgb;
        vec2 px = 1.0 / max(uContentSize * uScale, vec2(1.0));
        float lc = luma(center);
        vec3 sum = center;
        float wsum = 1.0;
        vec3 plain = center;
        for (int i = 0; i < 8; i++) {
          float a = float(i) * 0.785398;
          vec2 o = vec2(cos(a), sin(a)) * px * 1.5;
          vec3 s = texture2D(uTex, srcUv(clamp(c + o, 0.0, 1.0))).rgb;
          plain += s;
          float dl = luma(s) - lc;
          float w = exp(-dl * dl * 180.0);
          sum += s * w;
          wsum += w;
        }
        plain /= 9.0;
        vec3 col = mix(center, sum / wsum, uEnhance.y);
        col += (col - plain) * uEnhance.x * 1.6;
        if (uEnhance.z > 0.001) {
          float wide = 0.0;
          for (int i = 0; i < 8; i++) {
            float a = float(i) * 0.785398 + 0.39;
            wide += luma(texture2D(uTex, srcUv(clamp(c + vec2(cos(a), sin(a)) * px * 14.0, 0.0, 1.0))).rgb);
          }
          wide /= 8.0;
          float l = clamp(luma(col), 0.0, 1.0); // pow() needs a value >= 0
          col += (l - wide) * uEnhance.z * 0.9;                        // local contrast
          col += uEnhance.z * 0.22 * pow(1.0 - l, 3.0);               // lift shadows
          col -= uEnhance.z * 0.18 * pow(l, 4.0);                     // recover highlights
          float sat = max(col.r, max(col.g, col.b)) - min(col.r, min(col.g, col.b));
          col = mix(vec3(luma(col)), col, 1.0 + uEnhance.z * 0.45 * (1.0 - sat)); // vibrance
        }
        return clamp(col, 0.0, 1.0);
      }

      vec3 contentAt(vec2 c) {
        if (uSplit > 0.001) {
          vec2 d = vec2(uSplit * 0.012, 0.0);
          float r = texture2D(uTex, srcUv(clamp(c + d, 0.0, 1.0))).r;
          float g = texture2D(uTex, srcUv(c)).g;
          float b = texture2D(uTex, srcUv(clamp(c - d, 0.0, 1.0))).b;
          return vec3(r, g, b);
        }
        if (uEnhance.x + uEnhance.y + uEnhance.z > 0.001) return enhanced(c);
        return texture2D(uTex, srcUv(c)).rgb;
      }

      vec3 background(vec2 uv) {
        if (uBgMode < 0.5) return uBgColor;
        vec2 base = (uv - 0.5) * uOutSize / uCoverSize + 0.5;
        vec3 acc = vec3(0.0);
        for (int i = 0; i < 12; i++) {
          float fi = float(i);
          float a = fi * 2.39996;
          float r = sqrt((fi + 0.5) / 12.0) * uBgBlur;
          vec2 o = vec2(cos(a), sin(a)) * r / uCoverSize;
          acc += texture2D(uTex, srcUv(clamp(base + o, 0.0, 1.0))).rgb;
        }
        return acc / 12.0 * 0.78;
      }

      // The whole composed picture (content over background) at canvas uv.
      vec3 scene(vec2 uv) {
        vec2 p = (uv - 0.5) * uOutSize - uOffset * uOutSize;
        float cs = cos(-uRot);
        float sn = sin(-uRot);
        p = vec2(cs * p.x - sn * p.y, sn * p.x + cs * p.y) / uScale;
        vec2 c = p / uContentSize + 0.5;
        if (c.x >= 0.0 && c.x <= 1.0 && c.y >= 0.0 && c.y <= 1.0) return grade(contentAt(c));
        return grade(background(uv));
      }

      vec3 sceneView(vec2 screenUv) { return scene(uView.xy + screenUv * uView.zw); }

      void main() {
        vec2 suv = vUv;
        if (uGlitch > 0.001) {
          float band = floor(suv.y * 28.0);
          float tick = floor(uTime * 24.0);
          if (hash(band + tick) > 0.55) suv.x += (hash(band * 1.7 + tick) - 0.5) * 0.12 * uGlitch;
        }
        vec3 col;
        bool inWm = uWmMode > 0.5 && vUv.x >= uWm.x && vUv.x <= uWm.x + uWm.z && vUv.y >= uWm.y && vUv.y <= uWm.y + uWm.w;
        if (inWm && uWmMode < 1.5) {
          // Heavy blur over the logo box.
          vec3 acc = vec3(0.0);
          float rad = max(uWm.z, uWm.w) * 0.45;
          for (int i = 0; i < 16; i++) {
            float fi = float(i);
            float a = fi * 2.39996;
            float r = sqrt((fi + 0.5) / 16.0) * rad;
            acc += sceneView(suv + vec2(cos(a), sin(a) * uOutSize.x / uOutSize.y) * r);
          }
          col = acc / 16.0;
        } else if (inWm) {
          // Simple inpaint: blend the pixels just outside the box edges.
          vec2 q = (vUv - uWm.xy) / uWm.zw;
          float e = 0.004;
          vec3 l = sceneView(vec2(uWm.x - e, suv.y));
          vec3 r = sceneView(vec2(uWm.x + uWm.z + e, suv.y));
          vec3 b = sceneView(vec2(suv.x, uWm.y - e));
          vec3 t = sceneView(vec2(suv.x, uWm.y + uWm.w + e));
          float wl = 1.0 / (q.x + 0.02);
          float wr = 1.0 / (1.0 - q.x + 0.02);
          float wb = 1.0 / (q.y + 0.02);
          float wt = 1.0 / (1.0 - q.y + 0.02);
          col = (l * wl + r * wr + b * wb + t * wt) / (wl + wr + wb + wt);
        } else {
          col = sceneView(suv);
        }
        float d = distance(vUv, vec2(0.5));
        col *= mix(1.0, smoothstep(0.85, 0.3, d), uVignette);
        if (uGlow > 0.001) {
          float ex = min(vUv.x, 1.0 - vUv.x) * uOutSize.x;
          float ey = min(vUv.y, 1.0 - vUv.y) * uOutSize.y;
          float g = exp(-min(ex, ey) / (uOutSize.x * 0.045));
          col = 1.0 - (1.0 - col) * (1.0 - clamp(uGlowColor * g * uGlow * 1.3, 0.0, 1.0));
        }
        col = mix(col, vec3(1.0), uFlash);
        col = mix(col, vec3(0.0), uFade);
        gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
      }
    """
  }
}
