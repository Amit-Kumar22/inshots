package expo.modules.editorengine.model

import org.json.JSONArray
import org.json.JSONObject

/*
 * Kotlin mirror of the TypeScript Project JSON (src/state/types.ts).
 * The JSON is the single source of truth: React Native edits it, and this engine reads it
 * for BOTH preview and export, so what you see in preview is what you get in export.
 * All times are in milliseconds. Positions (x, y) are 0..1 of the canvas, (0,0) = top-left.
 */

data class Background(val type: String, val amount: Float, val color: String)

data class Canvas(
  val ratio: String,
  val width: Int,
  val height: Int,
  val fps: Int,
  val background: Background,
)

data class Rect01(val x: Float, val y: Float, val w: Float, val h: Float)

data class Transition(val type: String, val duration: Long, val sfx: String?)

data class Keyframe(val t: Long, val scale: Float, val x: Float, val y: Float, val rotation: Float)

data class Adjust(
  val brightness: Float, // -1..1
  val contrast: Float, // -1..1
  val saturation: Float, // -1..1
  val warmth: Float, // -1..1
  val vignette: Float, // 0..1
  // "Enhance" (basic quality, done in the shader): all 0..1, 0 = off.
  val sharpen: Float = 0f,
  val denoise: Float = 0f,
  val hdr: Float = 0f,
)

data class Watermark(val rect: Rect01, val mode: String) // mode: blur | fill | crop

data class VideoClip(
  val id: String,
  val type: String, // video | image
  val src: String,
  val srcDuration: Long,
  val timelineStart: Long,
  val trimIn: Long,
  val trimOut: Long,
  val speed: Float,
  val volume: Float,
  val filter: String,
  val filterStrength: Float,
  val adjust: Adjust,
  val crop: Rect01?,
  val rotation: Int,
  val flipH: Boolean,
  val flipV: Boolean,
  val transitionOut: Transition?,
  /** Only used on the FIRST clip: an intro at the very start of the video. */
  val transitionIn: Transition?,
  val keyframes: List<Keyframe>,
  val watermark: Watermark?,
) {
  /** Length of this clip on the timeline (after speed). */
  val timelineDuration: Long get() = ((trimOut - trimIn) / speed).toLong().coerceAtLeast(1)
  val timelineEnd: Long get() = timelineStart + timelineDuration
}

data class TextStyle(
  val font: String,
  val size: Float,
  val color: String,
  val strokeColor: String?,
  val strokeWidth: Float,
  val shadow: Boolean,
  val box: String?,
  val boxRadius: Float,
  val boxPadding: Float,
  val align: String,
  val uppercase: Boolean,
)

data class TextClip(
  val id: String,
  val type: String, // text | sticker
  val text: String,
  val image: String?,
  val timelineStart: Long,
  val duration: Long,
  val x: Float,
  val y: Float,
  val scale: Float,
  val rotation: Float,
  val style: TextStyle,
  val animIn: String,
  val animOut: String,
) {
  val timelineEnd: Long get() = timelineStart + duration
}

data class AudioClip(
  val id: String,
  val kind: String, // music | voice | sfx
  val src: String,
  val srcDuration: Long,
  val timelineStart: Long,
  val trimIn: Long,
  val trimOut: Long,
  val volume: Float,
  val fadeIn: Long,
  val fadeOut: Long,
) {
  val duration: Long get() = trimOut - trimIn
  val timelineEnd: Long get() = timelineStart + duration
}

data class EffectClip(
  val id: String,
  val effect: String, // shake | edge_glow | flash | zoom_punch | glitch | rgb_split | blur_in
  val timelineStart: Long,
  val duration: Long,
  val intensity: Float,
  val color: String,
) {
  val timelineEnd: Long get() = timelineStart + duration
}

data class Project(
  val id: String,
  val version: Int,
  val canvas: Canvas,
  val videoClips: List<VideoClip>,
  val texts: List<TextClip>,
  val audios: List<AudioClip>,
  val effects: List<EffectClip>,
) {
  /** Total length = end of the main video track. */
  val durationMs: Long get() = videoClips.lastOrNull()?.timelineEnd ?: 0L

  companion object {
    fun parse(json: String): Project = ProjectParser.parse(JSONObject(json))
  }
}

/** Reads the JSON with safe defaults so older drafts (lower "version") still open. */
private object ProjectParser {
  fun parse(o: JSONObject): Project {
    val c = o.getJSONObject("canvas")
    val bg = c.optJSONObject("background") ?: JSONObject()
    val canvas = Canvas(
      ratio = c.optString("ratio", "9:16"),
      width = c.optInt("width", 1080),
      height = c.optInt("height", 1920),
      fps = c.optInt("fps", 30),
      background = Background(
        type = bg.optString("type", "blur"),
        amount = bg.optDouble("amount", 20.0).toFloat(),
        color = bg.optString("color", "#000000"),
      ),
    )
    val videos = mutableListOf<VideoClip>()
    val texts = mutableListOf<TextClip>()
    val audios = mutableListOf<AudioClip>()
    val effects = mutableListOf<EffectClip>()
    val tracks = o.optJSONArray("tracks") ?: JSONArray()
    for (i in 0 until tracks.length()) {
      val t = tracks.getJSONObject(i)
      val items = t.optJSONArray("items") ?: continue
      for (j in 0 until items.length()) {
        val it = items.getJSONObject(j)
        when (t.optString("type")) {
          "video" -> videos += video(it)
          "text", "sticker" -> texts += text(it)
          "audio" -> audios += audio(it)
          "effect" -> effects += effect(it)
        }
      }
    }
    // Main track is contiguous: recompute starts so preview and export agree.
    var cursor = 0L
    val laidOut = videos.map { v -> v.copy(timelineStart = cursor).also { cursor += it.timelineDuration } }
    return Project(
      id = o.optString("id"),
      version = o.optInt("version", 1),
      canvas = canvas,
      videoClips = laidOut,
      texts = texts.sortedBy { it.timelineStart },
      audios = audios.sortedBy { it.timelineStart },
      effects = effects,
    )
  }

  private fun rect(o: JSONObject?): Rect01? = o?.let {
    Rect01(
      it.optDouble("x", 0.0).toFloat(), it.optDouble("y", 0.0).toFloat(),
      it.optDouble("w", 1.0).toFloat(), it.optDouble("h", 1.0).toFloat(),
    )
  }

  private fun str(o: JSONObject, key: String): String? =
    if (o.isNull(key) || !o.has(key)) null else o.optString(key).ifEmpty { null }

  private fun transition(t: JSONObject?): Transition? {
    val type = t?.optString("type", "none") ?: return null
    return if (type == "none") null else Transition(type, t.optLong("duration", 400), str(t, "sfx"))
  }

  private fun video(o: JSONObject): VideoClip {
    val a = o.optJSONObject("adjust") ?: JSONObject()
    val wm = o.optJSONObject("watermark")
    val kfs = o.optJSONArray("keyframes") ?: JSONArray()
    return VideoClip(
      id = o.optString("id"),
      type = o.optString("type", "video"),
      src = o.optString("src"),
      srcDuration = o.optLong("srcDuration", o.optLong("trimOut", 3000)),
      timelineStart = o.optLong("timelineStart", 0),
      trimIn = o.optLong("trimIn", 0),
      trimOut = o.optLong("trimOut", 3000),
      speed = o.optDouble("speed", 1.0).toFloat().coerceIn(0.1f, 8f),
      volume = o.optDouble("volume", 1.0).toFloat(),
      filter = o.optString("filter", "none"),
      filterStrength = o.optDouble("filterStrength", 1.0).toFloat(),
      adjust = Adjust(
        a.optDouble("brightness", 0.0).toFloat(),
        a.optDouble("contrast", 0.0).toFloat(),
        a.optDouble("saturation", 0.0).toFloat(),
        a.optDouble("warmth", 0.0).toFloat(),
        a.optDouble("vignette", 0.0).toFloat(),
        a.optDouble("sharpen", 0.0).toFloat().coerceIn(0f, 1f),
        a.optDouble("denoise", 0.0).toFloat().coerceIn(0f, 1f),
        a.optDouble("hdr", 0.0).toFloat().coerceIn(0f, 1f),
      ),
      crop = rect(o.optJSONObject("crop")),
      rotation = ((o.optInt("rotation", 0) % 360) + 360) % 360,
      flipH = o.optBoolean("flipH", false),
      flipV = o.optBoolean("flipV", false),
      transitionOut = transition(o.optJSONObject("transitionOut")),
      transitionIn = transition(o.optJSONObject("transitionIn")),
      keyframes = (0 until kfs.length()).map { k ->
        val kf = kfs.getJSONObject(k)
        Keyframe(
          kf.optLong("t"), kf.optDouble("scale", 1.0).toFloat(),
          kf.optDouble("x", 0.0).toFloat(), kf.optDouble("y", 0.0).toFloat(),
          kf.optDouble("rotation", 0.0).toFloat(),
        )
      }.sortedBy { it.t },
      watermark = wm?.let { w -> rect(w.optJSONObject("rect"))?.let { Watermark(it, w.optString("mode", "blur")) } },
    )
  }

  private fun text(o: JSONObject): TextClip {
    val s = o.optJSONObject("style") ?: JSONObject()
    return TextClip(
      id = o.optString("id"),
      type = o.optString("type", "text"),
      text = o.optString("text"),
      image = str(o, "image"),
      timelineStart = o.optLong("timelineStart", 0),
      duration = o.optLong("duration", 2000),
      x = o.optDouble("x", 0.5).toFloat(),
      y = o.optDouble("y", 0.5).toFloat(),
      scale = o.optDouble("scale", 1.0).toFloat(),
      rotation = o.optDouble("rotation", 0.0).toFloat(),
      style = TextStyle(
        font = s.optString("font", "Poppins-Bold"),
        size = s.optDouble("size", 64.0).toFloat(),
        color = s.optString("color", "#FFFFFF"),
        strokeColor = str(s, "strokeColor"),
        strokeWidth = s.optDouble("strokeWidth", 0.0).toFloat(),
        shadow = s.optBoolean("shadow", false),
        box = str(s, "box"),
        boxRadius = s.optDouble("boxRadius", 24.0).toFloat(),
        boxPadding = s.optDouble("boxPadding", 24.0).toFloat(),
        align = s.optString("align", "center"),
        uppercase = s.optBoolean("uppercase", false),
      ),
      animIn = o.optString("animIn", "none"),
      animOut = o.optString("animOut", "none"),
    )
  }

  private fun audio(o: JSONObject) = AudioClip(
    id = o.optString("id"),
    kind = o.optString("kind", "music"),
    src = o.optString("src"),
    srcDuration = o.optLong("srcDuration", o.optLong("trimOut", 1000)),
    timelineStart = o.optLong("timelineStart", 0),
    trimIn = o.optLong("trimIn", 0),
    trimOut = o.optLong("trimOut", 1000),
    volume = o.optDouble("volume", 1.0).toFloat(),
    fadeIn = o.optLong("fadeIn", 0),
    fadeOut = o.optLong("fadeOut", 0),
  )

  private fun effect(o: JSONObject) = EffectClip(
    id = o.optString("id"),
    effect = o.optString("effect"),
    timelineStart = o.optLong("timelineStart", 0),
    duration = o.optLong("duration", 500),
    intensity = o.optDouble("intensity", 0.6).toFloat(),
    color = o.optString("color", "#FFFFFF"),
  )
}
