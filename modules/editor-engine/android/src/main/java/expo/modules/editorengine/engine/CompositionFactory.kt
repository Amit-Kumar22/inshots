package expo.modules.editorengine.engine

import android.content.Context
import android.net.Uri
import androidx.media3.common.C
import androidx.media3.common.Effect
import androidx.media3.common.MediaItem
import androidx.media3.common.SpeedParameters
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.audio.SpeedProvider
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.RawResourceDataSource
import androidx.media3.effect.OverlayEffect
import androidx.media3.effect.TextureOverlay
import androidx.media3.transformer.Composition
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects
import expo.modules.editorengine.audio.GainAudioProcessor
import expo.modules.editorengine.gl.CanvasEffect
import expo.modules.editorengine.model.AudioClip
import expo.modules.editorengine.model.Project
import expo.modules.editorengine.overlay.AnimatedTextOverlay
import expo.modules.editorengine.overlay.TextBitmapRenderer

/**
 * Project JSON -> Media3 [Composition]. Used by BOTH the preview player and the exporter,
 * which is what guarantees "preview == export".
 *
 * Layout:
 *  - Sequence 0 (video + audio): the main clips, each with a [CanvasEffect] (picture) and an
 *    [OverlayEffect] (texts / stickers visible during that clip).
 *  - Sequence 1..n (audio only): music, voice-over and sound effects. Overlapping audio items
 *    go into separate "lanes" because a sequence can only play one item at a time.
 */
@UnstableApi
object CompositionFactory {

  /** Built-in sound effects (res/raw/sfx_*.wav) with their lengths in ms. */
  val SFX_DURATIONS = mapOf("whoosh" to 700L, "swish" to 420L, "pop" to 180L, "ding" to 1200L, "boom" to 1100L, "click" to 60L)

  fun build(context: Context, project: Project, outWidth: Int, outHeight: Int, audioOnly: Boolean = false): Composition {
    require(project.videoClips.isNotEmpty()) { "Add at least one clip first" }
    val renderer = TextBitmapRenderer(context, outWidth)
    val fps = project.canvas.fps.coerceIn(24, 60)

    val mainItems = project.videoClips.mapIndexed { index, clip ->
      val isImage = clip.type == "image"
      val clipLen = clip.trimOut - clip.trimIn
      val mediaItem = if (isImage) {
        MediaItem.Builder().setUri(clip.src).setImageDurationMs(clipLen).build()
      } else {
        MediaItem.Builder()
          .setUri(clip.src)
          .setClippingConfiguration(
            MediaItem.ClippingConfiguration.Builder()
              .setStartPositionMs(clip.trimIn)
              .setEndPositionMs(clip.trimOut)
              .build(),
          )
          .build()
      }
      val videoEffects = mutableListOf<Effect>(CanvasEffect(project, index, outWidth, outHeight))
      val overlays: List<TextureOverlay> = project.texts
        .filter { it.timelineEnd > clip.timelineStart && it.timelineStart < clip.timelineEnd }
        .map { AnimatedTextOverlay(it, renderer) }
      if (overlays.isNotEmpty()) videoEffects += OverlayEffect(overlays)
      val audioProcessors = listOf<AudioProcessor>(GainAudioProcessor(clip.volume, 0, 0, clip.timelineDuration))

      EditedMediaItem.Builder(mediaItem)
        .setDurationUs((if (isImage) clipLen else clip.srcDuration) * 1000L)
        .setFrameRate(fps)
        .setRemoveVideo(audioOnly)
        .setEffects(Effects(audioProcessors, if (audioOnly) emptyList() else videoEffects))
        .apply {
          if (!isImage && clip.speed != 1f) setSpeed(SpeedParameters(ConstantSpeed(clip.speed), /* shouldMaintainPitch= */ true))
        }
        .build()
    }

    val trackTypes = if (audioOnly) setOf(C.TRACK_TYPE_AUDIO) else setOf(C.TRACK_TYPE_AUDIO, C.TRACK_TYPE_VIDEO)
    val mainBuilder = EditedMediaItemSequence.Builder(trackTypes)
    mainItems.forEachIndexed { i, item ->
      val clip = project.videoClips[i]
      // Audio-only export (captions): photos have no audio at all, so use silence instead.
      if (audioOnly && clip.type == "image") mainBuilder.addGap(clip.timelineDuration * 1000L)
      else mainBuilder.addItem(item)
    }
    // TRACK_TYPE_AUDIO in trackTypes already makes Media3 output silence for photos and
    // clips without sound. Do NOT call experimentalSetForceAudioTrack(): with this Builder it
    // throws an IllegalStateException (no message) in Media3 1.11.
    val main = mainBuilder.build()

    val sequences = mutableListOf(main)
    sequences += buildAudioLanes(context, project)
    return Composition.Builder(sequences).build()
  }

  /** Music / voice / sfx + the whoosh sounds that belong to transitions. */
  private fun buildAudioLanes(context: Context, project: Project): List<EditedMediaItemSequence> {
    val total = project.durationMs
    val all = project.audios.toMutableList()
    fun addSfx(id: String, sfx: String?, at: Long) {
      val len = SFX_DURATIONS[sfx ?: return] ?: return
      all += AudioClip(id, "sfx", "sfx:$sfx", len, at.coerceIn(0, (total - 1).coerceAtLeast(0)), 0, len, 0.9f, 0, 0)
    }
    val clips = project.videoClips
    clips.forEachIndexed { i, clip ->
      val out = clip.transitionOut
      // Between clips: just before the cut. Outro of the last clip: when it starts.
      if (out != null) addSfx("tsfx_$i", out.sfx, if (i < clips.lastIndex) clip.timelineEnd - 150 else clip.timelineEnd - out.duration)
    }
    clips.firstOrNull()?.transitionIn?.let { addSfx("tsfx_intro", it.sfx, 0) }
    // Greedy lane packing: put each item in the first lane where it doesn't overlap.
    val lanes = mutableListOf<MutableList<AudioClip>>()
    for (a in all.filter { it.timelineStart < total && it.duration > 0 }.sortedBy { it.timelineStart }) {
      val lane = lanes.firstOrNull { (it.lastOrNull()?.timelineEnd ?: 0L) <= a.timelineStart }
      if (lane != null) lane += a else lanes += mutableListOf(a)
    }
    return lanes.map { lane ->
      val b = EditedMediaItemSequence.Builder(setOf(C.TRACK_TYPE_AUDIO))
      var cursor = 0L
      for (a in lane) {
        if (a.timelineStart > cursor) b.addGap((a.timelineStart - cursor) * 1000L)
        val end = minOf(a.trimOut, a.trimIn + (total - a.timelineStart))
        val item = MediaItem.Builder()
          .setUri(resolveUri(context, a.src))
          .setClippingConfiguration(
            MediaItem.ClippingConfiguration.Builder().setStartPositionMs(a.trimIn).setEndPositionMs(end).build(),
          )
          .build()
        val len = end - a.trimIn
        b.addItem(
          EditedMediaItem.Builder(item)
            .setDurationUs(a.srcDuration * 1000L)
            .setRemoveVideo(true)
            .setEffects(Effects(listOf(GainAudioProcessor(a.volume, a.fadeIn, a.fadeOut, len)), emptyList()))
            .build(),
        )
        cursor = a.timelineStart + len
      }
      b.build()
    }
  }

  fun resolveUri(context: Context, src: String): Uri {
    if (src.startsWith("sfx:")) {
      val id = context.resources.getIdentifier("sfx_" + src.removePrefix("sfx:"), "raw", context.packageName)
      return RawResourceDataSource.buildRawResourceUri(id)
    }
    return Uri.parse(src)
  }

  private class ConstantSpeed(private val speed: Float) : SpeedProvider {
    override fun getSpeed(timeUs: Long): Float = speed
    override fun getNextSpeedChangeTimeUs(timeUs: Long): Long = C.TIME_UNSET
  }
}
