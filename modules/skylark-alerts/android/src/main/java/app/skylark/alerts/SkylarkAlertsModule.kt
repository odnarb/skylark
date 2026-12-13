package app.skylark.alerts

import android.content.Context
import android.content.SharedPreferences
import androidx.core.app.NotificationManagerCompat
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequest
import androidx.work.WorkManager
import androidx.work.workDataOf
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale
import java.util.UUID
import java.util.concurrent.TimeUnit

class SkylarkAlertsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("SkylarkAlerts")

    AsyncFunction("testNotification") {
      val context = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()
      WeatherNotification.test(context)
    }

    AsyncFunction<Boolean>("notificationsAllowed") {
      val context = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()
      WeatherNotification.enabled(context)
    }

    AsyncFunction("configure") { json: String ->
      val context = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()
      AlertStore.configure(context, JSONArray(json))
    }
  }
}

internal object AlertStore {
  private const val TARGETS = "targets"
  private const val LAST_REQUEST = "last-request"
  private const val SPACING = 30L

  private fun preferences(context: Context) =
    context.getSharedPreferences("skylark-alerts", Context.MODE_PRIVATE)

  private fun targets(prefs: SharedPreferences) = JSONObject(prefs.getString(TARGETS, "{}")!!)
  private fun job(key: String) = "skylark-alerts-$key"

  // Only opaque keys enter WorkManager's persistent database. Opting out
  // removes names and coordinates even if an HTTP request is still running.
  @Synchronized
  fun configure(context: Context, places: JSONArray) {
    val prefs = preferences(context)
    val before = targets(prefs)
    val after = JSONObject()
    for (i in 0 until places.length()) {
      val place = places.getJSONObject(i)
      val lat = place.getDouble("lat")
      val lon = place.getDouble("lon")
      require(lat in -90.0..90.0 && lon in -180.0..180.0)
      val point = String.format(Locale.US, "%.4f,%.4f", lat, lon)
      val key = UUID.nameUUIDFromBytes((place.getString("id") + point).toByteArray()).toString()
      after.put(key, JSONObject().put("name", place.getString("name")).put("point", point))
    }
    if (before.length() == 0 && after.length() == 0) return
    if (after.length() != 0) {
      WeatherNotification.createChannel(context)
      check(WeatherNotification.enabled(context)) { "Allow Skylark weather notifications in Android settings" }
    }
    val manager = WorkManager.getInstance(context)
    val edit = prefs.edit()
    for (key in before.keys()) {
      if (after.has(key)) continue
      manager.cancelUniqueWork(job(key))
      val notifications = NotificationManagerCompat.from(context)
      for (id in prefs.getStringSet(key, emptySet()).orEmpty()) notifications.cancel(key + id, 1)
      edit.remove(key)
    }
    if (after.length() == 0) {
      NotificationManagerCompat.from(context).cancel(2)
      check(edit.clear().commit()) { "Could not clear alert locations" }
      return
    }
    check(edit.putString(TARGETS, after.toString()).commit()) { "Could not save alert locations" }

    // WorkManager runs the initial check as soon as connectivity permits.
    // KEEP preserves each existing schedule across launches and list edits.
    val online = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()
    var added = 0
    for (key in after.keys()) {
      val delay = if (before.has(key)) 0L else SPACING * added++
      val request = PeriodicWorkRequest.Builder(AlertWorker::class.java, 15, TimeUnit.MINUTES)
        .setConstraints(online)
        .setInitialDelay(delay, TimeUnit.SECONDS)
        .setBackoffCriteria(BackoffPolicy.LINEAR, SPACING, TimeUnit.SECONDS)
        .setInputData(workDataOf("key" to key))
        .build()
      manager.enqueueUniquePeriodicWork(job(key), ExistingPeriodicWorkPolicy.KEEP, request).result.get()
    }
  }

  fun target(context: Context, key: String) = targets(preferences(context)).optJSONObject(key)

  // A reconnect may wake several jobs simultaneously. Respect the NWS
  // recommendation of at most one alerts API request every 30 seconds.
  @Synchronized
  fun claimRequest(context: Context): Boolean {
    val prefs = preferences(context)
    val now = System.currentTimeMillis()
    if (now - prefs.getLong(LAST_REQUEST, 0) in 0L until SPACING * 1000) return false
    prefs.edit().putLong(LAST_REQUEST, now).apply()
    return true
  }

  @Synchronized
  fun publish(context: Context, key: String, current: List<NwsAlert>) {
    val place = target(context, key) ?: return // Removed while in flight.
    if (!WeatherNotification.enabled(context)) return
    val prefs = preferences(context)
    val previous = prefs.getStringSet(key, emptySet()).orEmpty()
    val active = current.map { it.id }.toSet()
    val manager = NotificationManagerCompat.from(context)
    for (id in previous - active) manager.cancel(key + id, 1)
    for (alert in current) {
      if (alert.id !in previous) WeatherNotification.show(context, key, place, alert)
    }
    prefs.edit().putStringSet(key, active).commit()
  }
}
