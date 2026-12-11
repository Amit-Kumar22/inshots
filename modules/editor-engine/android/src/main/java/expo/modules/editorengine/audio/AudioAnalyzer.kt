package expo.modules.editorengine.audio

import android.content.Context
import android.media.AudioFormat
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import java.io.File
import java.nio.ByteOrder
import kotlin.math.sqrt

/**
 * Decodes the audio track of a file and returns its loudness (RMS) every [windowMs].
 * JS uses this one array for: the waveform drawing, silence cut and beat detection.
 * Runs on a background thread (MediaCodec decode loop). Results are cached on disk.
 */
object AudioAnalyzer {

  data class Result(val windowMs: Int, val rms: FloatArray, val durationMs: Long)

  fun analyze(context: Context, uriStr: String, windowMs: Int): Result {
    val cacheDir = File(context.cacheDir, "analysis").apply { mkdirs() }
    val key = (uriStr.hashCode().toLong() and 0xffffffffL).toString(16)
    val cache = File(cacheDir, "${key}_$windowMs.txt")
    if (cache.exists()) {
      val lines = cache.readText().split("\n")
      val dur = lines[0].toLong()
      val rms = if (lines.size > 1 && lines[1].isNotEmpty()) lines[1].split(",").map { it.toFloat() }.toFloatArray() else FloatArray(0)
      return Result(windowMs, rms, dur)
    }
    val result = decode(context, Uri.parse(uriStr), windowMs)
    cache.writeText("${result.durationMs}\n" + result.rms.joinToString(",") { "%.4f".format(java.util.Locale.US, it) })
    return result
  }

  private fun decode(context: Context, uri: Uri, windowMs: Int): Result {
    val ex = MediaExtractor()
    ex.setDataSource(context, uri, null)
    var track = -1
    for (i in 0 until ex.trackCount) {
      if (ex.getTrackFormat(i).getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true) { track = i; break }
    }
    if (track < 0) { ex.release(); return Result(windowMs, FloatArray(0), 0) }
    ex.selectTrack(track)
    val fmt = ex.getTrackFormat(track)
    val durationMs = if (fmt.containsKey(MediaFormat.KEY_DURATION)) fmt.getLong(MediaFormat.KEY_DURATION) / 1000 else 0L
    val codec = MediaCodec.createDecoderByType(fmt.getString(MediaFormat.KEY_MIME)!!)
    codec.configure(fmt, null, null, 0)
    codec.start()

    var sampleRate = fmt.getInteger(MediaFormat.KEY_SAMPLE_RATE)
    var channels = fmt.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
    var isFloat = false
    val values = ArrayList<Float>()
    var acc = 0.0
    var accN = 0
    var framesPerWindow = sampleRate * windowMs / 1000
    var framesInWindow = 0
    val info = MediaCodec.BufferInfo()
    var inputDone = false
    var outputDone = false
    val maxMs = 20 * 60 * 1000L // safety: analyse at most 20 minutes

    while (!outputDone) {
      if (!inputDone) {
        val inIdx = codec.dequeueInputBuffer(10_000)
        if (inIdx >= 0) {
          val buf = codec.getInputBuffer(inIdx)!!
          val n = ex.readSampleData(buf, 0)
          if (n < 0 || ex.sampleTime / 1000 > maxMs) {
            codec.queueInputBuffer(inIdx, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
            inputDone = true
          } else {
            codec.queueInputBuffer(inIdx, 0, n, ex.sampleTime, 0)
            ex.advance()
          }
        }
      }
      val outIdx = codec.dequeueOutputBuffer(info, 10_000)
      if (outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
        val of = codec.outputFormat
        sampleRate = of.getInteger(MediaFormat.KEY_SAMPLE_RATE)
        channels = of.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
        isFloat = of.containsKey(MediaFormat.KEY_PCM_ENCODING) && of.getInteger(MediaFormat.KEY_PCM_ENCODING) == AudioFormat.ENCODING_PCM_FLOAT
        framesPerWindow = sampleRate * windowMs / 1000
      } else if (outIdx >= 0) {
        val out = codec.getOutputBuffer(outIdx)!!.order(ByteOrder.nativeOrder())
        out.position(info.offset)
        out.limit(info.offset + info.size)
        val bytesPerSample = if (isFloat) 4 else 2
        val frames = info.size / (bytesPerSample * channels)
        for (f in 0 until frames) {
          var s = 0.0
          for (c in 0 until channels) {
            s += if (isFloat) out.float.toDouble() else out.short / 32768.0
          }
          s /= channels
          acc += s * s
          accN++
          framesInWindow++
          if (framesInWindow >= framesPerWindow) {
            values += sqrt(acc / accN.coerceAtLeast(1)).toFloat()
            acc = 0.0; accN = 0; framesInWindow = 0
          }
        }
        codec.releaseOutputBuffer(outIdx, false)
        if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) outputDone = true
      }
    }
    if (accN > 0) values += sqrt(acc / accN).toFloat()
    codec.stop(); codec.release(); ex.release()
    return Result(windowMs, values.toFloatArray(), if (durationMs > 0) durationMs else values.size.toLong() * windowMs)
  }
}
