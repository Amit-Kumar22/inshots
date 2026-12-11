package expo.modules.editorengine.voice

import android.content.Context
import android.media.MediaRecorder
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import java.io.File

/** Records a voice-over from the mic into an .m4a file inside the app's private storage. */
class VoiceRecorder(private val context: Context) {
  private var recorder: MediaRecorder? = null
  private var file: File? = null
  private var startedAt = 0L

  fun start(): String {
    stopQuietly()
    val dir = File(context.filesDir, "voice").apply { mkdirs() }
    val f = File(dir, "voice_${System.currentTimeMillis()}.m4a")
    val r = if (Build.VERSION.SDK_INT >= 31) MediaRecorder(context) else @Suppress("DEPRECATION") MediaRecorder()
    r.setAudioSource(MediaRecorder.AudioSource.MIC)
    r.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
    r.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
    r.setAudioEncodingBitRate(128_000)
    r.setAudioSamplingRate(44_100)
    r.setOutputFile(f.absolutePath)
    r.prepare()
    r.start()
    recorder = r
    file = f
    startedAt = SystemClock.elapsedRealtime()
    return Uri.fromFile(f).toString()
  }

  /** Returns (uri, durationMs). */
  fun stop(): Pair<String, Long> {
    val r = recorder ?: throw IllegalStateException("Not recording")
    val f = file!!
    val dur = SystemClock.elapsedRealtime() - startedAt
    try { r.stop() } finally { r.release(); recorder = null }
    return Uri.fromFile(f).toString() to dur
  }

  fun stopQuietly() {
    try { recorder?.stop() } catch (_: Exception) {}
    recorder?.release()
    recorder = null
  }
}
