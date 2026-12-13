package app.skylark.alerts

import android.content.Context
import androidx.work.Worker
import androidx.work.WorkerParameters
import org.json.JSONException
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

class AlertWorker(context: Context, parameters: WorkerParameters) : Worker(context, parameters) {
  override fun doWork(): Result {
    val key = inputData.getString("key") ?: return Result.failure()
    val place = AlertStore.target(applicationContext, key) ?: return Result.success()
    if (isStopped || !WeatherNotification.enabled(applicationContext)) return Result.success()
    if (!AlertStore.claimRequest(applicationContext)) return Result.retry()

    val endpoint = "https://api.weather.gov/alerts/active?point=" + place.getString("point")
    val connection = URL(endpoint).openConnection() as HttpURLConnection
    return try {
      connection.connectTimeout = 10000
      connection.readTimeout = 12000
      connection.setRequestProperty("User-Agent", "SkylarkWeather-Android/1.0 (app.skylark.weather)")
      connection.setRequestProperty("Accept", "application/geo+json")
      when (connection.responseCode) {
        200 -> {
          val json = connection.inputStream.bufferedReader().use { it.readText() }
          val features = JSONObject(json).getJSONArray("features")
          val current = activeAlerts(features, System.currentTimeMillis())
          if (!isStopped) AlertStore.publish(applicationContext, key, current)
          Result.success()
        }
        429, in 500..599 -> retryLater()
        else -> Result.success() // Invalid or unsupported point. Wait for the next regular check.
      }
    } catch (_: IOException) {
      retryLater()
    } catch (_: JSONException) {
      retryLater()
    } catch (_: SecurityException) {
      Result.success() // The notification permission may be revoked while fetching.
    } finally {
      connection.disconnect()
    }
  }

  private fun retryLater() = if (runAttemptCount < 2) Result.retry() else Result.success()
}
