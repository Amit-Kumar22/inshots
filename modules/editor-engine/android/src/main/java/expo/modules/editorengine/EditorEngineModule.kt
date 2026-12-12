package expo.modules.editorengine

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.media.MediaCodecList
import android.media.MediaFormat
import android.net.Uri
import android.util.Log
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.media3.common.util.UnstableApi
import expo.modules.editorengine.audio.AudioAnalyzer
import expo.modules.editorengine.engine.CompositionFactory
import expo.modules.editorengine.export.ExportManager
import expo.modules.editorengine.export.ExportOptions
import expo.modules.editorengine.export.ExportRunner
import expo.modules.editorengine.media.MediaTools
import expo.modules.editorengine.preview.EditorPreviewView
import expo.modules.editorengine.preview.PreviewController
import expo.modules.editorengine.voice.VoiceRecorder
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

/**
 * The bridge between React Native and the Kotlin editing engine.
 * Every function here is small: it parses arguments and calls the real code in the
 * engine / preview / export / media packages. Errors are always sent back to JS
 * (promise reject or "onEngineError" event) so the UI can show a toast.
 */
@UnstableApi
class EditorEngineModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw IllegalStateException("React context not ready")

  private var pickPromise: Promise? = null
  private var recorder: VoiceRecorder? = null
  private var audioRunner: ExportRunner? = null

  override fun definition() = ModuleDefinition {
    Name("EditorEngine")

    Events(
      "onPreviewPosition", "onPreviewState", "onEngineError",
      "onExportProgress", "onExportDone", "onExportError", "onExportCancelled",
    )

    Constants("sfxDurations" to CompositionFactory.SFX_DURATIONS.mapValues { it.value.toDouble() })

    OnCreate {
      PreviewController.emit = { name, body -> sendEvent(name, body) }
      ExportManager.listener = { name, body -> sendEvent(name, body) }
    }

    OnDestroy {
      PreviewController.emit = null
      ExportManager.listener = null
      recorder?.stopQuietly()
    }

    // ---------- Media picking ----------

    AsyncFunction("pickMedia") { kind: String, multiple: Boolean, promise: Promise ->
      val activity = appContext.currentActivity ?: return@AsyncFunction promise.reject("E_NO_ACTIVITY", "No activity", null)
      pickPromise?.reject("E_CANCELLED", "Another picker was opened", null)
      pickPromise = promise
      val intent: Intent = when (kind) {
        "audio" -> Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
          addCategory(Intent.CATEGORY_OPENABLE)
          type = "audio/*"
          putExtra(Intent.EXTRA_ALLOW_MULTIPLE, multiple)
        }
        else -> {
          val type = if (kind == "image") ActivityResultContracts.PickVisualMedia.ImageOnly
          else ActivityResultContracts.PickVisualMedia.ImageAndVideo
          val req = PickVisualMediaRequest.Builder().setMediaType(type).build()
          if (multiple) ActivityResultContracts.PickMultipleVisualMedia(50).createIntent(activity, req)
          else ActivityResultContracts.PickVisualMedia().createIntent(activity, req)
        }
      }
      activity.startActivityForResult(intent, if (kind == "audio") REQ_AUDIO else REQ_VISUAL)
    }.runOnQueue(Queues.MAIN)

    OnActivityResult { _, payload ->
      if (payload.requestCode != REQ_VISUAL && payload.requestCode != REQ_AUDIO) return@OnActivityResult
      val promise = pickPromise ?: return@OnActivityResult
      pickPromise = null
      if (payload.resultCode != Activity.RESULT_OK) { promise.resolve(emptyList<Any>()); return@OnActivityResult }
      val uris = mutableListOf<Uri>()
      val data = payload.data
      if (payload.requestCode == REQ_VISUAL) {
        uris += ActivityResultContracts.PickMultipleVisualMedia(50).parseResult(payload.resultCode, data)
      } else {
        data?.clipData?.let { cd -> for (i in 0 until cd.itemCount) uris += cd.getItemAt(i).uri }
        if (uris.isEmpty()) data?.data?.let { uris += it }
      }
      Thread {
        try {
          val infos = uris.map { uri ->
            // Keep access after restart so drafts can reopen the same files.
            try { context.contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION) } catch (_: Exception) {}
            MediaTools.probe(context, uri.toString())
          }
          promise.resolve(infos)
        } catch (e: Exception) {
          promise.reject("E_PROBE", e.message ?: "Could not read the selected media", e)
        }
      }.start()
    }

    AsyncFunction("probe") { uri: String -> MediaTools.probe(context, uri) }

    AsyncFunction("getThumbnails") { uri: String, startMs: Double, endMs: Double, count: Int, height: Int ->
      MediaTools.thumbnails(context, uri, startMs.toLong(), endMs.toLong(), count.coerceIn(1, 60), height.coerceIn(24, 256))
    }

    AsyncFunction("analyzeAudio") { uri: String, windowMs: Int ->
      val src = CompositionFactory.resolveUri(context, uri).toString()
      val r = AudioAnalyzer.analyze(context, src, windowMs.coerceIn(10, 1000))
      mapOf("windowMs" to r.windowMs.toDouble(), "durationMs" to r.durationMs.toDouble(), "rms" to r.rms.map { it.toDouble() })
    }

    // ---------- Preview (main thread) ----------

    AsyncFunction("previewLoad") { json: String, positionMs: Double? ->
      PreviewController.load(context, json, positionMs)
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("previewPlay") { PreviewController.play() }.runOnQueue(Queues.MAIN)
    AsyncFunction("previewPause") { PreviewController.pause() }.runOnQueue(Queues.MAIN)
    AsyncFunction("previewSeek") { ms: Double, scrubbing: Boolean -> PreviewController.seek(ms, scrubbing) }.runOnQueue(Queues.MAIN)
    AsyncFunction("previewRelease") { PreviewController.release() }.runOnQueue(Queues.MAIN)

    // ---------- Export ----------

    AsyncFunction("startExport") { json: String, options: Map<String, Any?> ->
      PreviewController.pause()
      ExportManager.start(context, json, parseOptions(options))
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("cancelExport") { ExportManager.cancel(context) }.runOnQueue(Queues.MAIN)

    /** Mixed audio of the whole project as .m4a (for auto-captions). Resolves the file path. */
    AsyncFunction("extractAudio") { json: String, promise: Promise ->
      audioRunner?.cancel()
      val runner = ExportRunner(
        context,
        onProgress = {},
        onDone = { f -> audioRunner = null; promise.resolve(Uri.fromFile(f).toString()) },
        onError = { msg -> audioRunner = null; promise.reject("E_AUDIO", msg, null) },
      )
      audioRunner = runner
      try {
        runner.start(json, ExportOptions(720, 1280, 30, 2_000_000, "captions_audio", audioOnly = true))
      } catch (e: Exception) {
        audioRunner = null
        promise.reject("E_AUDIO", "Audio extraction failed: ${e.message ?: e.javaClass.simpleName}", e)
      }
    }.runOnQueue(Queues.MAIN)

    // ---------- Voice-over ----------

    AsyncFunction("startVoiceRecording") {
      val r = recorder ?: VoiceRecorder(context).also { recorder = it }
      r.start()
    }

    AsyncFunction("stopVoiceRecording") {
      val (uri, dur) = recorder?.stop() ?: throw IllegalStateException("Not recording")
      mapOf("uri" to uri, "durationMs" to dur.toDouble())
    }

    // ---------- Misc ----------

    AsyncFunction("openVideo") { uri: String ->
      val intent = Intent(Intent.ACTION_VIEW).apply {
        setDataAndType(Uri.parse(uri), "video/mp4")
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      context.startActivity(intent)
    }

    AsyncFunction("shareVideo") { uri: String ->
      val send = Intent(Intent.ACTION_SEND).apply {
        type = "video/mp4"
        putExtra(Intent.EXTRA_STREAM, Uri.parse(uri))
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }
      context.startActivity(Intent.createChooser(send, "Share video").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    AsyncFunction("getDeviceInfo") {
      mapOf("supports4k" to supports4k(), "sdk" to android.os.Build.VERSION.SDK_INT.toDouble(), "model" to android.os.Build.MODEL)
    }

    AsyncFunction("clearCache") {
      File(context.cacheDir, "thumbs").deleteRecursively()
      File(context.cacheDir, "exports").deleteRecursively()
      true
    }

    View(EditorPreviewView::class) {}
  }

  private fun parseOptions(o: Map<String, Any?>) = ExportOptions(
    width = (o["width"] as? Number)?.toInt() ?: 1080,
    height = (o["height"] as? Number)?.toInt() ?: 1920,
    fps = (o["fps"] as? Number)?.toInt() ?: 30,
    bitrate = (o["bitrate"] as? Number)?.toInt() ?: 12_000_000,
    name = (o["name"] as? String) ?: "MyEditor_${System.currentTimeMillis()}",
  )

  private fun supports4k(): Boolean = try {
    MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos.any { info ->
      info.isEncoder && info.supportedTypes.any { it.equals(MediaFormat.MIMETYPE_VIDEO_AVC, true) } &&
        info.getCapabilitiesForType(MediaFormat.MIMETYPE_VIDEO_AVC).videoCapabilities?.isSizeSupported(2160, 3840) == true
    }
  } catch (e: Exception) {
    Log.w("EditorEngine", "4K check failed", e)
    false
  }

  companion object {
    private const val REQ_VISUAL = 7311
    private const val REQ_AUDIO = 7312
  }
}
