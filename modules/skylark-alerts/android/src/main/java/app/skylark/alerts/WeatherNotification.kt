package app.skylark.alerts

import android.Manifest
import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import org.json.JSONObject

internal object WeatherNotification {
  private const val CHANNEL = "skylark-significant-weather"

  fun createChannel(context: Context) {
    if (Build.VERSION.SDK_INT >= 26) {
      val channel = NotificationChannel(CHANNEL, "Significant weather", NotificationManager.IMPORTANCE_HIGH)
      channel.description = "National Weather Service warnings, watches and severe alerts for saved places"
      NotificationManagerCompat.from(context).createNotificationChannel(channel)
    }
  }

  fun enabled(context: Context): Boolean {
    if (Build.VERSION.SDK_INT >= 33 &&
      context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
    ) return false
    val manager = NotificationManagerCompat.from(context)
    return manager.areNotificationsEnabled() && (Build.VERSION.SDK_INT < 26 ||
      manager.getNotificationChannel(CHANNEL)?.importance != NotificationManager.IMPORTANCE_NONE)
  }

  @SuppressLint("MissingPermission")
  fun test(context: Context) {
    check(enabled(context)) { "Android notifications are disabled" }
    val notification = NotificationCompat.Builder(context, CHANNEL)
      .setSmallIcon(R.drawable.skylark_weather_alert)
      .setColor(0xFF2756CA.toInt())
      .setContentTitle("Skylark notification test")
      .setContentText("Weather notifications are enabled on this phone.")
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setTimeoutAfter(60000)
      .build()
    NotificationManagerCompat.from(context).notify(2, notification)
  }

  @SuppressLint("MissingPermission") // Checked here and again before every fetch.
  fun show(context: Context, key: String, place: JSONObject, alert: NwsAlert) {
    val remaining = alert.expires - System.currentTimeMillis()
    if (remaining <= 0 || !enabled(context)) return
    val (lat, lon) = place.getString("point").split(',')
    val page = Uri.parse("https://forecast.weather.gov/MapClick.php?lat=$lat&lon=$lon")
    val tap = PendingIntent.getActivity(context, 0, Intent(Intent.ACTION_VIEW, page),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    val details = listOf(alert.headline, alert.instruction).filter { it.isNotBlank() }.joinToString("\n\n")
    val notification = NotificationCompat.Builder(context, CHANNEL)
      .setSmallIcon(R.drawable.skylark_weather_alert)
      .setColor(0xFF2756CA.toInt())
      .setContentTitle(alert.event + " · " + place.getString("name"))
      .setContentText(alert.headline)
      .setStyle(NotificationCompat.BigTextStyle().bigText(details))
      .setSubText("National Weather Service")
      .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setContentIntent(tap)
      .setTimeoutAfter(remaining)
      .setAutoCancel(true)
      .setOnlyAlertOnce(true)
      .build()
    NotificationManagerCompat.from(context).notify(key + alert.id, 1, notification)
  }
}
