package expo.modules.editorengine.audio

import androidx.media3.common.C
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.audio.AudioProcessor.AudioFormat
import androidx.media3.common.audio.BaseAudioProcessor
import androidx.media3.common.util.UnstableApi
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * Volume + fade in / fade out for one audio or video item.
 * Works on raw PCM (16-bit or float). We count samples to know the current time inside the
 * item; after a seek Media3 calls onFlush with the new position so fades stay correct.
 */
@UnstableApi
class GainAudioProcessor(
  private val volume: Float,
  private val fadeInMs: Long,
  private val fadeOutMs: Long,
  private val durationMs: Long,
) : BaseAudioProcessor() {

  private var framesDone = 0L

  override fun onConfigure(inputAudioFormat: AudioFormat): AudioFormat {
    if (inputAudioFormat.encoding != C.ENCODING_PCM_16BIT && inputAudioFormat.encoding != C.ENCODING_PCM_FLOAT) {
      throw AudioProcessor.UnhandledAudioFormatException(inputAudioFormat)
    }
    return inputAudioFormat
  }

  override fun isActive(): Boolean =
    super.isActive() && (volume != 1f || fadeInMs > 0 || fadeOutMs > 0)

  private fun gainAt(ms: Double): Float {
    var g = volume
    if (fadeInMs > 0 && ms < fadeInMs) g *= (ms / fadeInMs).toFloat().coerceIn(0f, 1f)
    if (fadeOutMs > 0 && ms > durationMs - fadeOutMs) g *= ((durationMs - ms) / fadeOutMs).toFloat().coerceIn(0f, 1f)
    return g
  }

  override fun queueInput(inputBuffer: ByteBuffer) {
    val fmt = inputAudioFormat
    val remaining = inputBuffer.remaining()
    if (remaining == 0) return
    val out = replaceOutputBuffer(remaining)
    inputBuffer.order(ByteOrder.nativeOrder())
    val frames = remaining / fmt.bytesPerFrame
    val channels = fmt.channelCount
    for (f in 0 until frames) {
      val ms = (framesDone + f) * 1000.0 / fmt.sampleRate
      val g = gainAt(ms)
      for (ch in 0 until channels) {
        if (fmt.encoding == C.ENCODING_PCM_16BIT) {
          val v = (inputBuffer.short * g).toInt().coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt())
          out.putShort(v.toShort())
        } else {
          out.putFloat(inputBuffer.float * g)
        }
      }
    }
    framesDone += frames
    out.flip()
  }

  override fun onFlush(streamMetadata: AudioProcessor.StreamMetadata) {
    val sr = inputAudioFormat.sampleRate
    framesDone = if (sr > 0) streamMetadata.positionOffsetUs * sr / 1_000_000L else 0L
  }

  override fun onReset() {
    framesDone = 0
  }
}
