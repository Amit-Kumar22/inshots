package expo.modules.editorengine.export

import android.content.ContentValues
import android.content.Context
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import java.io.File

/** Copies a finished export into the phone gallery: Movies/MyEditor. Returns its URI. */
object GallerySaver {
  fun saveVideo(context: Context, file: File, displayName: String): Uri {
    // "/" and similar characters are not allowed in file names (a project called
    // "Reel 12/12/2026" made the gallery copy fail), so keep only safe characters.
    val safe = displayName.replace(Regex("[^A-Za-z0-9_\\- ]"), "_").trim().ifEmpty { "MyEditor" }.take(80)
    val name = "$safe.mp4"
    return if (Build.VERSION.SDK_INT >= 29) {
      val values = ContentValues().apply {
        put(MediaStore.Video.Media.DISPLAY_NAME, name)
        put(MediaStore.Video.Media.MIME_TYPE, "video/mp4")
        put(MediaStore.Video.Media.RELATIVE_PATH, Environment.DIRECTORY_MOVIES + "/MyEditor")
        put(MediaStore.Video.Media.IS_PENDING, 1)
      }
      val resolver = context.contentResolver
      val uri = resolver.insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, values)
        ?: throw IllegalStateException("Could not create gallery entry")
      try {
        val stream = resolver.openOutputStream(uri) ?: throw IllegalStateException("Could not open gallery file")
        stream.use { out -> file.inputStream().use { it.copyTo(out) } }
      } catch (e: Exception) {
        resolver.delete(uri, null, null) // don't leave a broken, invisible entry behind
        throw e
      }
      values.clear()
      values.put(MediaStore.Video.Media.IS_PENDING, 0)
      resolver.update(uri, values, null, null)
      file.delete()
      uri
    } else {
      @Suppress("DEPRECATION")
      val dir = File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MOVIES), "MyEditor").apply { mkdirs() }
      val dest = File(dir, name)
      file.copyTo(dest, overwrite = true)
      file.delete()
      MediaScannerConnection.scanFile(context, arrayOf(dest.absolutePath), arrayOf("video/mp4"), null)
      Uri.fromFile(dest)
    }
  }
}
