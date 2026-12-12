package expo.modules.editorengine.preview

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.SurfaceView
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.transformer.CompositionPlayer
import expo.modules.editorengine.engine.CompositionFactory
import expo.modules.editorengine.model.Project
import kotlin.math.roundToInt

/**
 * Owns the single live-preview player. Everything here runs on the MAIN thread
 * (CompositionPlayer must always be used from the thread that created it).
 * JS calls load() whenever the Project JSON changes; we rebuild the Composition and keep
 * the current position so editing feels continuous.
 */
@UnstableApi
object PreviewController {
  private const val TAG = "EditorPreview"
  private val main = Handler(Looper.getMainLooper())
  private var player: CompositionPlayer? = null
  private var surface: SurfaceView? = null
  private var durationMs = 0L
  var emit: ((String, Map<String, Any?>) -> Unit)? = null

  private val ticker = object : Runnable {
    override fun run() {
      val p = player ?: return
      emit?.invoke("onPreviewPosition", mapOf("positionMs" to p.currentPosition.toDouble(), "playing" to p.isPlaying))
      if (p.isPlaying) main.postDelayed(this, 40)
    }
  }

  private fun ensurePlayer(context: Context): CompositionPlayer {
    player?.let { return it }
    val p = CompositionPlayer.Builder(context.applicationContext).build()
    p.addListener(object : Player.Listener {
      override fun onIsPlayingChanged(isPlaying: Boolean) {
        emit?.invoke("onPreviewState", mapOf("playing" to isPlaying))
        main.removeCallbacks(ticker)
        main.post(ticker)
      }

      override fun onPlaybackStateChanged(state: Int) {
        if (state == Player.STATE_ENDED) {
          emit?.invoke("onPreviewState", mapOf("playing" to false, "ended" to true))
        }
      }

      override fun onPlayerError(error: PlaybackException) {
        Log.e(TAG, "Preview error", error)
        emit?.invoke("onEngineError", mapOf("where" to "preview", "message" to (error.cause?.message ?: error.message ?: "Preview failed")))
      }
    })
    surface?.let { p.setVideoSurfaceView(it) }
    player = p
    return p
  }

  fun attachSurface(view: SurfaceView) {
    surface = view
    player?.setVideoSurfaceView(view)
  }

  fun detachSurface(view: SurfaceView) {
    if (surface === view) {
      player?.clearVideoSurfaceView(view)
      surface = null
    }
  }

  /** Preview renders at a lower resolution than export to stay smooth; looks the same. */
  fun previewSize(project: Project): Pair<Int, Int> {
    val c = project.canvas
    val w = 720
    val h = (w * c.height.toFloat() / c.width).roundToInt() / 2 * 2
    return w to h
  }

  fun load(context: Context, json: String, positionMs: Double?) {
    try {
      val project = Project.parse(json)
      val p = ensurePlayer(context)
      if (project.videoClips.isEmpty()) {
        p.stop()
        return
      }
      val (w, h) = previewSize(project)
      val wasPlaying = p.isPlaying
      val pos = (positionMs?.toLong() ?: p.currentPosition).coerceIn(0, (project.durationMs - 1).coerceAtLeast(0))
      durationMs = project.durationMs
      p.setComposition(CompositionFactory.build(context, project, w, h), pos)
      p.prepare()
      if (wasPlaying) p.play()
      emit?.invoke("onPreviewPosition", mapOf("positionMs" to pos.toDouble(), "playing" to wasPlaying))
    } catch (e: Exception) {
      Log.e(TAG, "load failed", e)
      emit?.invoke("onEngineError", mapOf("where" to "preview", "message" to "Could not build preview: ${e.message ?: e.javaClass.simpleName}"))
    }
  }

  fun play() {
    val p = player ?: return
    if (p.playbackState == Player.STATE_ENDED || p.currentPosition >= durationMs - 50) p.seekTo(0)
    p.play()
  }

  fun pause() { player?.pause() }

  fun seek(ms: Double, scrubbing: Boolean) {
    val p = player ?: return
    p.setScrubbingModeEnabled(scrubbing)
    p.seekTo(ms.toLong().coerceAtLeast(0))
  }

  fun release() {
    main.removeCallbacks(ticker)
    player?.release()
    player = null
  }
}
