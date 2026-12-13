import assert from 'node:assert/strict'
import test from 'node:test'
import { skyEvents, lunarPhase } from './astronomy.ts'
import { dayKey } from './forecast.ts'

function closeTo(actual, expected) {
  assert.ok(Math.abs(actual - Date.parse(expected)) <= 60_000, 'Expected an event near ' + expected)
}

test('Chicago winter rise, set and lunar phase remain stable', () => {
  const events = skyEvents({ lat: 41.8781, lon: -87.6298 }, 'America/Chicago', '2026-12-12')
  closeTo(events.sunrise, '2026-12-12T13:09:00Z')
  closeTo(events.sunset, '2026-12-12T22:20:00Z')
  closeTo(events.moonrise, '2026-12-12T16:01:00Z')
  closeTo(events.moonset, '2026-12-13T01:34:00Z')
  assert.equal(events.daylightMinutes, 551)
  const phase = lunarPhase(events.midpoint)
  assert.equal(phase.name, 'Waxing crescent')
  assert.equal(Math.round(phase.fraction * 100), 12)
})

test('spring DST does not pull tomorrow’s moonrise into a 23-hour day', () => {
  const place = { lat: 40, lon: -105 }
  const zone = 'America/Denver'
  assert.equal(skyEvents(place, zone, '2026-03-08').moonrise, null)
  closeTo(skyEvents(place, zone, '2026-03-09').moonrise, '2026-03-09T00:49:00-06:00')
})

test('autumn DST includes moonrise in the final hour of a 25-hour day', () => {
  const place = { lat: 44, lon: -114 }
  const events = skyEvents(place, 'America/Denver', '2026-11-01')
  closeTo(events.moonrise, '2026-11-01T23:54:00-07:00')
})

test('midnight sun and polar night have no invented sunrise or sunset', () => {
  const place = { lat: 71.29, lon: -156.79 }
  for (const [date, minutes] of [
    ['2026-06-21', 1440],
    ['2026-12-21', 0],
  ]) {
    const events = skyEvents(place, 'America/Anchorage', date)
    assert.equal(events.sunrise, null)
    assert.equal(events.sunset, null)
    assert.equal(events.daylightMinutes, minutes)
  }
})

test('rise and set events stay on the requested date across the international date line', () => {
  const zone = 'Pacific/Kiritimati'
  const date = '2026-12-12'
  const events = skyEvents({ lat: 1.87, lon: -157.43 }, zone, date)
  for (const name of ['sunrise', 'sunset', 'moonrise', 'moonset']) {
    assert.equal(dayKey(zone)(events[name]), date)
  }
})
