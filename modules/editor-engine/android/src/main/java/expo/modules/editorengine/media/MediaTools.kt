package expo.modules.editorengine.media

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import android.provider.OpenableColumns
import java.io.File
import java.io.FileOutputStream
import kotlin.math.max
import kotlin.math.roundToInt

/** Reads basic info (type, duration, size) and makes timeline thumbnails. */
object MediaTools {

  fun probe(context: Context, uriStr: String): Map<String, Any?> {
    val uri = Uri.parse(uriStr)
    val mime = context.contentResolver.getType(uri) ?: guessMime(uriStr)
    val name = displayName(context, uri)
    if (mime.startsWith("image")) {
      val opts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, opts) }
      return mapOf("uri" to uriStr, "type" to "image", "durationMs" to 3000.0,
        "width" to opts.outWidth.toDouble(), "height" to opts.outHeight.toDouble(), "name" to name)
    }
    val r = MediaMetadataRetriever()
    try {
      r.setDataSource(context, uri)
      val dur = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toDoubleOrNull() ?: 0.0
      val hasVideo = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_HAS_VIDEO) == "yes"
      var w = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)?.toDoubleOrNull() ?: 0.0
      var h = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)?.toDoubleOrNull() ?: 0.0
      val rot = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION)?.toIntOrNull() ?: 0
      if (rot == 90 || rot == 270) { val t = w; w = h; h = t }
      return mapOf("uri" to uriStr, "type" to if (hasVideo) "video" else "audio", "durationMs" to dur,
        "width" to w, "height" to h, "name" to name)
    } finally {
      r.release()
    }
  }

  /** Extracts [count] frames between start and end, saves small JPEGs in the cache, returns file URIs. */
  fun thumbnails(context: Context, uriStr: String, startMs: Long, endMs: Long, count: Int, height: Int): List<String> {
    val dir = File(context.cacheDir, "thumbs").apply { mkdirs() }
    val key = (uriStr.hashCode().toLong() and 0xffffffffL).toString(16)
    val uri = Uri.parse(uriStr)
    val mime = context.contentResolver.getType(uri) ?: guessMime(uriStr)
    if (mime.startsWith("image")) {
      val f = File(dir, "${key}_img_$height.jpg")
      if (!f.exists()) {
        val bmp = context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = 4 }) }
        bmp?.let { save(scaleToHeight(it, height), f) }
      }
      return List(count) { Uri.fromFile(f).toString() }
    }
    val r = MediaMetadataRetriever()
    val out = ArrayList<String>(count)
    try {
      r.setDataSource(context, uri)
      for (i in 0 until count) {
        val t = startMs + (endMs - startMs) * (i + 0.5) / count
        val step = 250L
        val tq = (t / step).roundToInt() * step // quantise so caches are reused across trims
        val f = File(dir, "${key}_${tq}_$height.jpg")
        if (!f.exists()) {
          val frame: Bitmap? = if (Build.VERSION.SDK_INT >= 27) {
            r.getScaledFrameAtTime(tq * 1000, MediaMetadataRetriever.OPTION_CLOSEST_SYNC, height * 2, height)
          } else {
            r.getFrameAtTime(tq * 1000, MediaMetadataRetriever.OPTION_CLOSEST_SYNC)
          }
          frame?.let { save(scaleToHeight(it, height), f) }
        }
        out += if (f.exists()) Uri.fromFile(f).toString() else ""
      }
    } finally {
      r.release()
    }
    return out
  }

  private fun scaleToHeight(b: Bitmap, h: Int): Bitmap {
    if (b.height <= h) return b
    val w = max(1, (b.width * h.toFloat() / b.height).roundToInt())
    return Bitmap.createScaledBitmap(b, w, h, true)
  }

  private fun save(b: Bitmap, f: File) {
    FileOutputStream(f).use { b.compress(Bitmap.CompressFormat.JPEG, 78, it) }
  }

  fun displayName(context: Context, uri: Uri): String {
    try {
      context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use {
        if (it.moveToFirst()) return it.getString(0) ?: ""
      }
    } catch (_: Exception) {}
    return uri.lastPathSegment ?: "media"
  }

  private fun guessMime(s: String): String {
    val l = s.lowercase()
    return when {
      l.endsWith(".jpg") || l.endsWith(".jpeg") || l.endsWith(".png") || l.endsWith(".webp") -> "image/*"
      l.endsWith(".mp3") || l.endsWith(".m4a") || l.endsWith(".wav") || l.endsWith(".aac") -> "audio/*"
      else -> "video/*"
    }
  }
}
