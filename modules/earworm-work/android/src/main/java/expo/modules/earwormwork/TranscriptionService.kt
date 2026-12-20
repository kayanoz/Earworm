package expo.modules.earwormwork

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat

/**
 * Foreground service that exists only while a transcription is running. Android freezes background
 * apps that have no foreground work, which would stall the model mid-song; this keeps the process
 * running and shows the user an honest progress notification.
 */
class TranscriptionService : Service() {
  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_STOP) {
      shutdown()
      return START_NOT_STICKY
    }
    // Updates may have arrived while the service was starting: show the newest one.
    val (title, text, progress) = latest ?: Triple(
      intent?.getStringExtra(EXTRA_TITLE) ?: "Transcribing",
      intent?.getStringExtra(EXTRA_TEXT) ?: "",
      intent?.getIntExtra(EXTRA_PROGRESS, -1) ?: -1,
    )
    val notification = build(this, title, text, progress)
    try {
      goForeground(notification)
      isForeground = true
      starting = false
    } catch (e: Exception) {
      Log.w(TAG, "startForeground refused", e)
      // Starting from the background can be refused; transcription still runs while the app is open.
      shutdown()
    }
    return START_NOT_STICKY
  }

  /**
   * Call the platform API directly: ServiceCompat silently drops service types it doesn't
   * recognise (mediaProcessing on API 35+), and Android 14+ refuses a typeless foreground service.
   */
  private fun goForeground(notification: Notification) {
    when {
      Build.VERSION.SDK_INT >= 35 -> try {
        startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROCESSING)
      } catch (e: Exception) {
        startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
      }
      Build.VERSION.SDK_INT >= 29 ->
        startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
      else -> startForeground(NOTIFICATION_ID, notification)
    }
  }

  private fun shutdown() {
    isForeground = false
    starting = false
    latest = null
    ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
    // An update may have posted the notification before the service reached the foreground.
    (getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).cancel(NOTIFICATION_ID)
    stopSelf()
  }

  override fun onDestroy() {
    isForeground = false
    starting = false
    super.onDestroy()
  }

  // The user swiped Earworm away: the JS job is gone, so the service must go too.
  override fun onTaskRemoved(rootIntent: Intent?) = shutdown()

  // Android 15+ caps mediaProcessing/dataSync time; stop cleanly instead of crashing.
  override fun onTimeout(startId: Int, fgsType: Int) = shutdown()

  companion object {
    const val ACTION_STOP = "expo.modules.earwormwork.STOP"
    const val EXTRA_TITLE = "title"
    const val EXTRA_TEXT = "text"
    const val EXTRA_PROGRESS = "progress"
    private const val CHANNEL_ID = "transcription-progress"
    const val NOTIFICATION_ID = 4711
    const val TAG = "EarwormWork"

    /** True while the service is in the foreground; later updates just repost the notification. */
    @Volatile
    var isForeground = false

    /** True from a successful startForegroundService until the service runs (or gives up). */
    @Volatile
    var starting = false

    /** The newest update, so the service starts with current text rather than the first request's. */
    @Volatile
    var latest: Triple<String, String, Int>? = null

    fun build(context: Context, title: String, text: String, progress: Int): Notification {
      val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      if (Build.VERSION.SDK_INT >= 26 && manager.getNotificationChannel(CHANNEL_ID) == null) {
        val channel = NotificationChannel(CHANNEL_ID, "Transcription progress", NotificationManager.IMPORTANCE_LOW)
        channel.description = "Shown while Earworm is writing out a song"
        channel.setShowBadge(false)
        manager.createNotificationChannel(channel)
      }
      val launch = context.packageManager.getLaunchIntentForPackage(context.packageName)
      val content = launch?.let {
        PendingIntent.getActivity(context, 0, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
      }
      val icon = context.resources.getIdentifier("notification_icon", "drawable", context.packageName)
        .takeIf { it != 0 } ?: context.applicationInfo.icon
      return NotificationCompat.Builder(context, CHANNEL_ID)
        .setSmallIcon(icon)
        .setContentTitle(title)
        .setContentText(text)
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setSilent(true)
        .setCategory(NotificationCompat.CATEGORY_PROGRESS)
        .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
        .setContentIntent(content)
        .apply { if (progress >= 0) setProgress(100, progress, false) else setProgress(0, 0, true) }
        .build()
    }
  }
}
