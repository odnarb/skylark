# Skylark

Ad-free Android weather for saved locations. React Native and TypeScript, Expo SDK 55, local SQLite. No account, advertising SDK, background location polling, or separate application server.

See the [project TODOs](TODO.md) for planned changes.

## Try it

Chicago is the sample city on first launch. Choose a place in Settings or remove the sample. No APK or saved weather history is included.

- **Today** shows the selected place. Tap the name to switch places. Swipe through hours, open the full day, or tap a daily row for precipitation and sun and moon times. Scroll below the ten days to see current wind, humidity, precipitation chance, dew point, visibility, pressure and the lunar phase. Pull down to refresh.
- **Radar** overlays NOAA scans on USGS Topo. Drag or pinch, play the sequence, scrub its timeline or tap the scan time to refresh. After panning, a pin marks where the readings are sampled. **Recenter** returns to the blue dot at the current zoom. Tap air quality, wind or pollen for details. These readings use their own timestamps, independent of radar playback.
- **Local** turns on at the two closest zoom levels when a nearby radar is available. Its detailed echoes can include ground returns. Switch to **Regional** to see the filtered multi-radar view at the same scale. The timestamp follows the actual scan for the selected source. Single-station and regional scans may be a few minutes apart.
- **Wind** on Today and Radar shows a north-up compass. The circle marks where wind comes from. The arrowhead points where it blows. Calm or unknown winds have no arrow.
- **History** compares highs and lows. Tap a date or table row to highlight it. The error is the average absolute difference. A signed difference is observed minus predicted.
- **Settings** supports light, dark and system themes and Fahrenheit or Celsius. Choose Add for U.S. names, ZIPs, landmarks, decimal latitude and longitude, or a one-time GPS fix. A house marks the place to open on startup. The minus button asks before removing a place, including the last one.
- **Significant weather alerts** are optional in Android Settings inside Skylark. Enable them, allow notifications, then tap **Send test notification** to check the Android notification channel. A test confirms local delivery only. Tap a real notification to open the NWS point forecast.

### Background notifications

When enabled, Android schedules a network-connected check for each saved point on a 15-minute interval. The app checks [NWS active alerts](https://www.weather.gov/documentation/services-web-alerts), staggers requests and posts watches, warnings and severe or extreme events. It skips expired, test and duplicate bulletins. Removing a place cancels its checks. Disabling alerts removes the background copy of the saved coordinates.

These are local notifications. No Firebase project or always-on Skylark server is configured. [Android may delay scheduled work](https://developer.android.com/develop/background-work/background-tasks/persistent/getting-started/define-work), especially with battery restrictions or no network. Brief warnings may be missed. Keep [Wireless Emergency Alerts](https://www.weather.gov/wrn/wea) on.

The bird mark and valley artwork are original illustrations. The two skies follow the chosen theme. The written conditions and hourly icons describe the actual weather.

## Local development

Use Node 24 with npm, JDK 17 and an Android SDK with API 36, build tools 36, CMake and the NDK. Run from this directory.

```powershell
npm ci
npm run typecheck
npm test
npm run android
```

For a local browser preview, run `npm run web`. This shares the screens and data services but uses browser storage. A static preview is available with `npm run export:web` and `python -m http.server 8185 --bind 127.0.0.1 --directory dist`.

To reproduce the standalone test build on Windows, generate the Android project from app.json and use the Gradle wrapper.

```powershell
npx expo prebuild --platform android --no-install
$env:NODE_ENV = 'production'
.\android\gradlew.bat -p android --no-daemon :skylark-alerts:testDebugUnitTest
.\android\gradlew.bat -p android --no-daemon :app:assembleRelease '-PreactNativeArchitectures=arm64-v8a,x86_64'
```

The APK lands under `android/app/build/outputs/apk/release/`. For distribution, use a private production signing key and check the provider plan and attribution requirements. The default build uses [Open-Meteo’s free, noncommercial endpoint](https://open-meteo.com/en/pricing). Keep any future commercial key on a server.

To update the bundled station coordinates, run `node scripts/update-radars.mjs` and rebuild. The script matches the [NWS station list](https://api.weather.gov/radar/stations?stationType=WSR-88D) to the NOAA OpenGeo directory. The app checks live scan times separately.

## Weather sources and limitations

| Feature | How it works |
| --- | --- |
| Current and hourly | [NWS](https://www.weather.gov/documentation/services-web-api) station reports and hourly periods. The latest valid temperature must be less than two hours old. GFS supplies missing data. |
| Ten days | [NOAA GFS via Open-Meteo](https://open-meteo.com/en/docs/gfs-api) for consistent local daily highs and lows. NWS hourly data can supply a shorter fallback during a GFS outage. The first fallback row only includes remaining hours. |
| Earlier predictions | [Open-Meteo Previous Runs](https://open-meteo.com/en/docs/previous-runs-api) returns each GFS hourly temperature predicted 24 hours beforehand at the station coordinates. History takes the local daily extremes of those predictions and of NWS station samples. These are neither certified climate records nor a copy of a particular daily forecast. |
| Coverage | Up to six prior complete local dates fit the rolling observation window. Each series must have samples in 18 distinct hours spanning at least 20 hours. Missing days are excluded. |
| Radar | [NOAA OpenGeo](https://opengeo.ncep.noaa.gov/geoserver/www/index.html) MRMS and WSR-88D super-resolution base reflectivity over [USGS Topo](https://apps.nationalmap.gov/services/). Selects scans at roughly six-minute intervals for an hour. Local mode requires a site within 100 km with at least two recent frames and a latest frame no more than 15 minutes old. Returns to the regional view if local data fails. Close-ups use resampling and light edge smoothing. Coverage and detail depend on the radar and distance. |
| Map readings | [CAMS via Open-Meteo](https://open-meteo.com/en/docs/air-quality-api) for modeled US AQI and PM2.5, [NOAA GFS](https://open-meteo.com/en/docs/gfs-api) for wind. These can differ from the station observations on Today. Readings update after panning and every 15 minutes while active. |
| Pollen | [Ambee via Pollen Monitor](https://www.pollenmonitor.dev/docs/api) for modeled hourly tree, grass and weed counts and risk levels. Uses the nearest supported city within 30 miles. Missing coverage is shown as unavailable. |
| Sun and moon | [SunCalc](https://github.com/mourner/suncalc) calculates local rise and set times, daylight, phase and illumination on the device. Times are estimates for an unobstructed horizon. Some dates have no rise or set. |
| Location | [Open-Meteo and GeoNames](https://open-meteo.com/en/docs/geocoding-api) for U.S. search. GPS is optional and saved to three decimal places. Manual coordinates are parsed locally. Outside U.S. coverage, station history, radar and forecasts may be unavailable. |

Forecasts and previous runs use [Open-Meteo data under CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The app rounds temperatures, converts units, groups by date, and calculates differences. Search terms go to the geocoding provider. Weather and map providers receive coordinates or a map area. Android stores saved locations, preferences and the most recent successful weather and history responses per place via expo-sqlite. Removing a place removes its stored reports. Cached forecasts refresh on demand, after 15 minutes or at an hour boundary. History refreshes on a local day change or after six hours.
