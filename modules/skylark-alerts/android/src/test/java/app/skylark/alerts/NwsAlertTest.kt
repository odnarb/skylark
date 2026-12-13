package app.skylark.alerts

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.Instant

class NwsAlertTest {
  private val now = Instant.parse("2026-12-12T17:30:00Z").toEpochMilli()

  private fun alert() = JSONObject()
    .put("id", "test-event-1")
    .put("messageType", "Alert")
    .put("status", "Actual")
    .put("severity", "Moderate")
    .put("event", "Flood Watch")
    .put("effective", "2026-12-12T10:00:00-07:00")
    .put("expires", "2026-12-12T11:30:00-07:00")
    .put("ends", "2026-12-12T11:00:00-07:00")
    .put("instruction", JSONObject.NULL)
    .put("description", "NWS description")

  private fun read(vararg properties: JSONObject) = activeAlerts(
    JSONArray(properties.map { JSONObject().put("properties", it) }), now
  )

  @Test fun identifiesCurrentWatchAndDropsDuplicates() {
    val result = read(alert(), alert()).single()
    assertEquals(now + 30 * 60 * 1000, result.expires)
    assertEquals("NWS description", result.instruction)
  }

  @Test fun includesWarningsAndSevereUpdates() {
    val warning = alert().put("event", "Winter Storm Warning")
    val update = alert().put("id", "update").put("messageType", "Update")
      .put("event", "Special Weather Statement").put("severity", "Extreme")
    assertEquals(listOf("test-event-1", "update"), read(warning, update).map { it.id })
  }

  @Test fun avoidsDrillsRoutineReportsAndExpiredOrMalformedMessages() {
    val invalid = read(
      alert().put("status", "Test"),
      alert().put("messageType", "Cancel"),
      alert().put("event", "Wind Advisory"),
      alert().put("expires", "2026-12-12T17:29:59Z"),
      alert().put("ends", "2026-12-12T17:30:00.000Z"),
      alert().put("effective", "2026-12-12T17:30:01Z"),
      alert().put("expires", "invalid")
    )
    assertEquals(0, invalid.size)
  }
}
