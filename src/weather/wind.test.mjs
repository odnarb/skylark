import assert from 'node:assert/strict'
import test from 'node:test'
import { windReading, wind } from './wind.ts'

test('arrows point downwind, with north at the top and east on the right', () => {
  for (const [degrees, heading, from, to] of [
    [0, 180, 'north', 'south'],
    [90, 270, 'east', 'west'],
    [180, 0, 'south', 'north'],
    [270, 90, 'west', 'east'],
    [360, 180, 'north', 'south'],
  ]) {
    const { direction } = windReading(8, degrees, 'F')
    assert.deepEqual(direction, { from, to, heading })
  }
})

test('labels spell out the nearest compass points and preserve the true arrow angle', () => {
  const reading = windReading(8, 240, 'F')
  assert.equal(reading.label, 'Wind 8 mph from west-southwest to east-northeast')
  assert.equal(reading.direction.heading, 60)
  assert.equal(windReading(5, 348.9, 'F').direction.from, 'north')
  assert.equal(windReading(5, 348.6, 'F').direction.from, 'north-northwest')
  assert.equal(windReading(5, 306.5, 'F').direction.heading, 126.5)
})

test('calm, missing and invalid measurements never produce a heading', () => {
  for (const speed of [0, null, undefined, NaN, Infinity, -0.1]) {
    assert.equal(windReading(speed, 240, 'F').direction, null)
  }
  for (const degrees of [null, undefined, NaN, Infinity, -1, 361]) {
    assert.equal(windReading(8, degrees, 'C').direction, null)
  }
  assert.equal(windReading(0, 240, 'C').value, 'Calm')
  assert.equal(windReading(null, 240, 'C').label, 'Wind unavailable')
  assert.equal(windReading(8, null, 'C').label, 'Wind 13 km/h, direction unavailable')
})

test('switching speed units preserves direction and distinguishes a light breeze from calm', () => {
  assert.deepEqual(windReading(8, 240, 'F').direction, windReading(8, 240, 'C').direction)
  assert.equal(windReading(0.1, 240, 'C').value, '<1 km/h')
  assert.equal(wind(0.3, 'F'), '<1 mph')
  assert.equal(wind(0, 'F'), '0 mph')
})
