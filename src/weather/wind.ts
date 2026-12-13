import type { Settings } from '../types.ts'

const directions = [
  'north',
  'north-northeast',
  'northeast',
  'east-northeast',
  'east',
  'east-southeast',
  'southeast',
  'south-southeast',
  'south',
  'south-southwest',
  'southwest',
  'west-southwest',
  'west',
  'west-northwest',
  'northwest',
  'north-northwest',
]

type Speed = number | null | undefined

export function wind(amount: Speed, unit: Settings['unit']) {
  if (amount == null || !Number.isFinite(amount) || amount < 0) return '—'
  const speed = Math.round(amount * (unit === 'F' ? 1 : 1.60934))
  return (amount > 0 && !speed ? '<1' : speed) + (unit === 'F' ? ' mph' : ' km/h')
}

export function windReading(
  speed: Speed,
  degrees: number | null | undefined,
  unit: Settings['unit'],
) {
  const value = speed === 0 ? 'Calm' : wind(speed, unit)
  if (
    speed == null ||
    !Number.isFinite(speed) ||
    speed <= 0 ||
    degrees == null ||
    !Number.isFinite(degrees) ||
    degrees < 0 ||
    degrees > 360
  ) {
    const label =
      value === '—'
        ? 'Wind unavailable'
        : speed === 0
          ? 'Calm wind'
          : 'Wind ' + value + ', direction unavailable'
    return { value, label, direction: null }
  }

  // Forecast bearings are clockwise from north and point to the source.
  // Turn the arrow 180° to follow the air. Round only the written directions.
  const index = Math.round(degrees / 22.5)
  const from = directions[index % 16]
  const to = directions[(index + 8) % 16]
  return {
    value,
    label: 'Wind ' + value + ' from ' + from + ' to ' + to,
    direction: { from, to, heading: (degrees + 180) % 360 },
  }
}
