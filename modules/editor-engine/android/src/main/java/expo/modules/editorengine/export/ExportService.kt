package expo.modules.editorengine.export

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import androidx.media3.common.util.UnstableApi
import java.io.File

/**
 * Foreground service so the export keeps running when the app is minimised or the screen
 * turns off. JS -> [ExportManager.start] -> this service -> [ExportRunner].
 * Results go back to JS through [ExportManager.listener].
 */
@UnstableApi
class ExportService : Service() {
  private var runner: ExportRunner? = null
  private var lastNotified = -1

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_CANCEL) {
      runner?.cancel()
      runner = null
      ExportManager.listener?.invoke("onExportCancelled", emptyMap())
      stopSelfCompat()
      return START_NOT_STICKY
    }
    val job = ExportManager.pending ?: run { stopSelfCompat(); return START_NOT_STICKY }
    ExportManager.pending = null
    createChannel()
    val type = if (Build.VERSION.SDK_INT >= 35) ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROCESSING
    else if (Build.VERSION.SDK_INT >= 29) ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC else 0
    ServiceCompat.startForeground(this, NOTIF_ID, notification(0), type)

    runner = ExportRunner(
      this,
      onProgress = { p ->
        ExportManager.listener?.invoke("onExportProgress", mapOf("progress" to p.toDouble()))
        if (p != lastNotified) {
          lastNotified = p
          getSystemService(NotificationManager::class.java).notify(NOTIF_ID, notification(p))
        }
      },
      onDone = { file -> finish(file, job.options) },
      onError = { msg ->
        Log.e(TAG, "Export failed: $msg")
        ExportManager.listener?.invoke("onExportError", mapOf("message" to msg))
        stopSelfCompat()
      },
    )
    try {
      runner!!.start(job.projectJson, job.options)
    } catch (e: Exception) {
      Log.e(TAG, "Export could not start", e)
      ExportManager.listener?.invoke("onExportError", mapOf("message" to "Export failed to start: ${e.message ?: e.javaClass.simpleName}"))
      stopSelfCompat()
    }
    return START_NOT_STICKY
  }

  private fun finish(file: File, opts: ExportOptions) {
    try {
      val size = file.length()
      val uri = GallerySaver.saveVideo(this, file, opts.name)
      ExportManager.listener?.invoke("onExportDone", mapOf("uri" to uri.toString(), "sizeBytes" to size.toDouble()))
    } catch (e: Exception) {
      Log.e(TAG, "Saving to gallery failed", e)
      ExportManager.listener?.invoke("onExportError", mapOf("message" to "Video was made but saving to gallery failed: ${e.message ?: e.javaClass.simpleName}"))
    }
    stopSelfCompat()
  }

  private fun stopSelfCompat() {
    ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  override fun onDestroy() {
    runner?.cancel()
    super.onDestroy()
  }

  private fun createChannel() {
    if (Build.VERSION.SDK_INT >= 26) {
      val ch = NotificationChannel(CHANNEL, "Video export", NotificationManager.IMPORTANCE_LOW)
      getSystemService(NotificationManager::class.java).createNotificationChannel(ch)
    }
  }

  private fun notification(progress: Int): Notification =
    NotificationCompat.Builder(this, CHANNEL)
      .setSmallIcon(android.R.drawable.stat_sys_upload)
      .setContentTitle("Exporting video")
      .setContentText("$progress%")
      .setProgress(100, progress, progress == 0)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .build()

  companion object {
    private const val TAG = "ExportService"
    private const val CHANNEL = "export"
    private const val NOTIF_ID = 4201
    const val ACTION_CANCEL = "cancel"
  }
}

/** Hand-off point between the JS module and the service (same process, so a singleton is fine). */
@UnstableApi
object ExportManager {
  data class Job(val projectJson: String, val options: ExportOptions)

  @Volatile var pending: Job? = null
  var listener: ((String, Map<String, Any?>) -> Unit)? = null

  fun start(context: Context, json: String, options: ExportOptions) {
    pending = Job(json, options)
    ContextCompat.startForegroundService(context, Intent(context, ExportService::class.java))
  }

  fun cancel(context: Context) {
    context.startService(Intent(context, ExportService::class.java).setAction(ExportService.ACTION_CANCEL))
  }
}
