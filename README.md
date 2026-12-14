<img src="assets/logo.png" alt="Skylark bird mark" width="88">

# Skylark

An ad-free weather app for Android. Follow a storm on radar, check the next ten days and see how closely yesterday’s forecast matched nearby observations.

[Apache 2.0 for original source code](#license) · Original artwork and branding reserved.

Skylark uses React Native, TypeScript and Expo SDK 55. It saves places and recent reports locally with SQLite. There’s no account, advertising SDK, background GPS polling or separate Skylark server.

[Try the web preview](#try-the-web-preview) · [Build for Android](#build-for-android) · [Weather sources](#weather-sources-and-limitations) · [Roadmap](TODO.md) · [Design guide](DESIGN.md)

## Try the web preview

Use Node.js 24 and npm. The browser preview shares the app’s screens and data services and uses browser storage. It requires no Android SDK.

```bash
git clone https://github.com/odnarb/skylark.git
cd skylark
npm ci
npm run web
```

Open the local address printed by Expo. Chicago is the sample city. Try these three views before adding a location of your own.

| View | Try it |
| --- | --- |
| **Today** | Open a day to check when rain is likely and how much daylight remains. |
| **Radar** | Play the last hour of scans, then pan to a second location and inspect the wind there. |
| **History** | Pick a date and compare the forecast high and low with station readings. A positive difference means it was warmer than predicted. |

History uses archived model predictions and station samples. Days with too few observations are left out. The [source notes](#weather-sources-and-limitations) explain the comparison.

For a static local preview, run `npm run export:web`, then `python -m http.server 8185 --bind 127.0.0.1 --directory dist`. Open [localhost:8185](http://127.0.0.1:8185).

## Location and alerts

You can search manually or request a one-time location fix. Forecast and map providers receive coordinates or the map area needed to answer a request. Optional Android alerts check your saved points without following your movements.

**Weather alerts can arrive late or be missed.** Keep [Wireless Emergency Alerts](https://www.weather.gov/wrn/wea) enabled. The in-app test checks local notification delivery only.

<details>
<summary>Screen controls, radar modes and background notifications</summary>

- **Today** shows the selected place. Tap the name to switch places. Swipe through hours, open the full day, or tap a daily row for precipitation and sun and moon times. Scroll below the ten days to see current wind, humidity, precipitation chance, dew point, visibility, pressure and the lunar phase. Pull down to refresh.
- **Radar** overlays NOAA scans on USGS Topo. Drag or pinch, play the sequence, scrub its timeline or tap the scan time to refresh. After panning, a pin marks where the readings are sampled. **Recenter** returns to the blue dot at the current zoom. Tap air quality, wind or pollen for details. These readings use their own timestamps, independent of radar playback.
- **Local** turns on at the two closest zoom levels when a nearby radar is available. Its detailed echoes can include ground returns. Switch to **Regional** to see the filtered multi-radar view at the same scale. The timestamp follows the actual scan for the selected source. Single-station and regional scans may be a few minutes apart.
- **Wind** on Today and Radar shows a north-up compass. The circle marks where wind comes from. The arrowhead points where it blows. Calm or unknown winds have no arrow.
- **History** compares highs and lows. Tap a date or table row to highlight it. The error is the average absolute difference. A signed difference is observed minus predicted.
- **Settings** supports light, dark and system themes and Fahrenheit or Celsius. Choose Add for U.S. names, ZIPs, landmarks, decimal latitude and longitude, or a one-time GPS fix. A house marks the place to open on startup. The minus button asks before removing a place, including the last one.
- **Significant weather alerts** are optional in Android Settings inside Skylark. Enable them, allow notifications, then tap **Send test notification** to check the Android notification channel. A test confirms local delivery only. Tap a real notification to open the NWS point forecast.

### How alerts work

When you enable alerts, Android schedules a network-connected check for each saved point on a 15-minute interval. The app checks [NWS active alerts](https://www.weather.gov/documentation/services-web-alerts), staggers requests and posts watches, warnings and severe or extreme events. It skips expired, test and duplicate bulletins. Removing a place cancels its checks. Disabling alerts removes the background copy of the saved coordinates.

These are local notifications. No Firebase project or always-on Skylark server is configured. [Android may delay scheduled work](https://developer.android.com/develop/background-work/background-tasks/persistent/getting-started/define-work), especially with battery restrictions or no network. Brief warnings may be missed. Keep [Wireless Emergency Alerts](https://www.weather.gov/wrn/wea) on.

The bird mark and valley artwork are original illustrations. The two skies follow the chosen theme. The written conditions and hourly icons describe the actual weather.

</details>

## Build for Android

This repository contains source code. It includes neither a prebuilt APK nor personal weather history. After installing dependencies as above, use JDK 17 and an Android SDK with API 36, build tools 36, CMake and the NDK.

```sh
npm run typecheck
npm test
npm run android
```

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

## Report a problem

[Open an issue](https://github.com/odnarb/skylark/issues/new) with the screen, platform, local time and expected result. For a radar problem, include the scan time and whether you selected Local or Regional. Use a nearby city or public landmark in place of your home address or exact coordinates.

## License

Skylark’s original source code, including the app, native alerts module, tests and build tools, is licensed under the [Apache License, Version 2.0](LICENSE) (`Apache-2.0`).

**Creative assets.** All rights reserved in the project’s original artwork, day and night scenes, bird mark, icons, logos and branding. These materials are outside the Apache license, including when embedded in source files. If you redistribute a fork, replace them with your own assets or obtain separate permission unless another right or license already permits your use.

**Third-party materials.** Third-party code, fonts, data and other assets retain their respective licenses and attribution requirements. See the [third-party notices](src/notices.json) and [weather data sources and terms](#weather-sources-and-limitations).
