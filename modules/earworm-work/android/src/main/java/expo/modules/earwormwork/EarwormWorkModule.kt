package expo.modules.earwormwork

import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.util.Log
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class EarwormWorkModule : Module() {
  private val context get() = requireNotNull(appContext.reactContext)

  override fun definition() = ModuleDefinition {
    Name("EarwormWork")

    /** Start (or update) the foreground service. progress: 0–100, or -1 for indeterminate. */
    Function("update") { title: String, text: String, progress: Int ->
      TranscriptionService.latest = Triple(title, text, progress)
      if (TranscriptionService.isForeground || TranscriptionService.starting) {
        // Already running (or about to): Android won't let a backgrounded app call
        // startForegroundService again, but it can always update its own notification.
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        manager.notify(TranscriptionService.NOTIFICATION_ID, TranscriptionService.build(context, title, text, progress))
        return@Function true
      }
      val intent = Intent(context, TranscriptionService::class.java)
        .putExtra(TranscriptionService.EXTRA_TITLE, title)
        .putExtra(TranscriptionService.EXTRA_TEXT, text)
        .putExtra(TranscriptionService.EXTRA_PROGRESS, progress)
      try {
        ContextCompat.startForegroundService(context, intent)
        TranscriptionService.starting = true
        true
      } catch (e: Exception) {
        Log.w(TranscriptionService.TAG, "startForegroundService refused", e)
        false
      }
    }

    Function("stop") {
      Log.i(TranscriptionService.TAG, "stop requested")
      try {
        context.startService(Intent(context, TranscriptionService::class.java).setAction(TranscriptionService.ACTION_STOP))
      } catch (_: Exception) {
        context.stopService(Intent(context, TranscriptionService::class.java))
      }
      Unit
    }
  }
}
