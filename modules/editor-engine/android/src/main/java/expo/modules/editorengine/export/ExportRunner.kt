package expo.modules.editorengine.export

import android.content.Context
import android.os.Handler
import android.os.Looper
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
import androidx.media3.transformer.Composition
import androidx.media3.transformer.DefaultEncoderFactory
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.ProgressHolder
import androidx.media3.transformer.Transformer
import androidx.media3.transformer.VideoEncoderSettings
import expo.modules.editorengine.engine.CompositionFactory
import expo.modules.editorengine.model.Project
import java.io.File

/** What the export screen asked for. */
data class ExportOptions(
  val width: Int,
  val height: Int,
  val fps: Int,
  val bitrate: Int,
  val name: String,
  val audioOnly: Boolean = false,
)

/**
 * Runs one Media3 Transformer export. Must be created and used on the MAIN thread
 * (Transformer needs a Looper thread). Reports progress 0..100 roughly 4 times a second.
 */
@UnstableApi
class ExportRunner(
  private val context: Context,
  private val onProgress: (Int) -> Unit,
  private val onDone: (File) -> Unit,
  private val onError: (String) -> Unit,
) {
  private val main = Handler(Looper.getMainLooper())
  private var transformer: Transformer? = null
  private val holder = ProgressHolder()
  private var outFile: File? = null

  private val poll = object : Runnable {
    override fun run() {
      val t = transformer ?: return
      if (t.getProgress(holder) == Transformer.PROGRESS_STATE_AVAILABLE) onProgress(holder.progress)
      main.postDelayed(this, 250)
    }
  }

  fun start(projectJson: String, opts: ExportOptions) {
    val parsed = Project.parse(projectJson)
    val project = parsed.copy(canvas = parsed.canvas.copy(fps = opts.fps))
    val composition: Composition = CompositionFactory.build(context, project, opts.width, opts.height, opts.audioOnly)
    val dir = File(context.cacheDir, "exports").apply { mkdirs() }
    val file = File(dir, safeName(opts.name) + if (opts.audioOnly) ".m4a" else ".mp4")
    if (file.exists()) file.delete()
    outFile = file

    val encoders = DefaultEncoderFactory.Builder(context.applicationContext)
      .setRequestedVideoEncoderSettings(VideoEncoderSettings.Builder().setBitrate(opts.bitrate).build())
      .setEnableFallback(true)
      .build()
    val t = Transformer.Builder(context.applicationContext)
      .setVideoMimeType(MimeTypes.VIDEO_H264)
      .setAudioMimeType(MimeTypes.AUDIO_AAC)
      .setEncoderFactory(encoders)
      .addListener(object : Transformer.Listener {
        override fun onCompleted(composition: Composition, exportResult: ExportResult) {
          main.removeCallbacks(poll)
          transformer = null
          onProgress(100)
          onDone(file)
        }

        override fun onError(composition: Composition, exportResult: ExportResult, exportException: ExportException) {
          main.removeCallbacks(poll)
          transformer = null
          file.delete()
          onError("${exportException.errorCodeName}: ${exportException.cause?.message ?: exportException.message}")
        }
      })
      .build()
    transformer = t
    t.start(composition, file.absolutePath)
    main.post(poll)
  }

  fun cancel() {
    main.removeCallbacks(poll)
    transformer?.cancel()
    transformer = null
    outFile?.delete()
  }

  private fun safeName(n: String) = n.replace(Regex("[^A-Za-z0-9_\\- ]"), "").trim().ifEmpty { "MyEditor" }.take(60)
}
