package app.skylark.alerts

import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Locale

internal data class NwsAlert(
  val id: String,
  val event: String,
  val headline: String,
  val instruction: String,
  val expires: Long,
)

// The NWS supplies ISO 8601 times with UTC offsets. This parser also works on API 24.
private fun timestamp(value: String): Long? = runCatching {
  SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ssXXX", Locale.US).apply {
    isLenient = false
  }.parse(value.substringBeforeFraction())?.time
}.getOrNull()

private fun String.substringBeforeFraction() = replace(Regex("\\.[0-9]+(?=Z|[+-])"), "")

internal fun activeAlerts(features: JSONArray, now: Long): List<NwsAlert> {
  val alerts = mutableListOf<NwsAlert>()
  for (i in 0 until features.length()) {
    val p = features.optJSONObject(i)?.optJSONObject("properties") ?: continue
    if (p.optString("status") != "Actual") continue
    if (p.optString("messageType") !in listOf("Alert", "Update")) continue
    val event = p.text("event")
    val id = p.text("id")
    if (event.isEmpty() || id.isEmpty()) continue
    if (p.optString("severity") !in listOf("Severe", "Extreme") &&
      !event.endsWith(" Warning", true) && !event.endsWith(" Watch", true)) continue

    val effective = timestamp(p.text("effective")) ?: continue
    val expires = timestamp(p.text("expires")) ?: continue
    val until = minOf(expires, timestamp(p.text("ends")) ?: expires)
    if (effective > now || until <= now) continue

    alerts.add(NwsAlert(
      id, event, p.text("headline").ifBlank { event },
      p.text("instruction").ifBlank { p.text("description") }, until
    ))
  }
  return alerts.distinctBy { it.id }
}

private fun JSONObject.text(key: String) = if (isNull(key)) "" else optString(key).trim()
