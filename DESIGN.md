# Skylark design guide

The home screen should answer two questions at a glance. What is it like outside now? What will change over the next few hours?

## Forecast layout

Keep the place, local time, temperature and weather summary as live text over the landscape. The forecast sheet overlaps the foreground so the current reading and upcoming hours feel connected. Keep text out of the illustration so it can scale independently.

[Forecast.tsx](src/Forecast.tsx) uses a compact layout below 365 dp of measured width. Check the longest place and condition labels with large text before adjusting the header. At 650 dp of native window width, [App.tsx](App.tsx) switches from the bottom bar to a side rail.

## Color and meaning

Use the light and night palettes in [ui.tsx](src/ui.tsx). The appearance setting controls the landscape. Each forecast hour uses its own daylight information for the sun or moon glyph.

| Element | Visual treatment |
| --- | --- |
| Actions and observed readings | Accent color, solid lines and filled points for observations |
| Predictions | Amber, dashed lines and open points |
| Current selection | Tinted background and a visible selected state |
| Missing observation | Gap in the line and an unavailable value in the table |

Keep the selected table row and chart point in [History](src/HistoryScreen.tsx) synchronized. Show the observation source and comparison period. A missing reading must never become a zero.

## Review a change

- Try both themes on a narrow phone and a wide Android window. Check the status bar, navigation insets and text scaling.
- Keep shared controls at least 48 dp square. Verify spoken labels and focus order when opening and dismissing details.
- Check the radar timestamp, playback controls and intensity key while zoomed in. The first frame should stay paused until the user starts playback.
- Test a failed refresh with and without a saved forecast. Show the last successful update and an accessible retry action.
- Use sample places and synthetic observations in shared screenshots and tests. Leave device captures and saved locations out of Git.
