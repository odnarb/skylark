export type Place = {
  id: string
  name: string
  region: string
  country: string // ISO 2
  lat: number
  lon: number
  timezone?: string
}

export type Condition = 'clear' | 'partly' | 'cloudy' | 'fog' | 'rain' | 'storm' | 'snow' | 'sleet'

// Temperatures in °F, wind in mph, humidity and precipitation chance in percent.
// 'date' is YYYY-MM-DD at the selected place. 'time' is ISO with offset or Z.
export type Hour = {
  time: string
  temp: number
  condition: Condition
  precip: number | null
  isDay: boolean
  wind?: number | null
}

export type Day = {
  date: string
  high: number
  low: number
  precip: number | null
  condition: Condition
  summary: string
  source: string
}

export type Comparison = {
  date: string
  predictedHigh: number
  observedHigh: number
  predictedLow: number
  observedLow: number
}

export type History = {
  rows: Comparison[]
  station: string
  source: string
}

export type Weather = {
  timezone: string
  updatedAt: string
  current: {
    temp: number
    feelsLike: number | null
    condition: Condition
    label: string
    isDay: boolean
    humidity: number | null
    wind: number | null
    // Optional for forecasts saved by earlier versions.
    windDegrees?: number | null
    dewPoint?: number | null
    visibilityMeters?: number | null
    pressureHpa?: number | null
    precip: number | null
    source: string
    time: string
  }
  hours: Hour[]
  days: Day[]
}

export type Settings = {
  alerts: boolean
  places: Place[]
  currentId: string
  defaultId: string
  unit: 'F' | 'C'
  theme: 'light' | 'dark' | 'system'
}
