# Pomodoro 1.3.0 — Test report

## Feature changes

- Only two themes remain: Light and Dark. Light is the default and legacy `system` settings migrate to Light.
- Dark theme uses a pure-black `#000` page background with near-black surfaces for AMOLED displays.
- Typography uses Google Sans when installed, then Roboto (loaded from Google Fonts when online), followed by Noto Sans/Arial/system fallbacks. Core application logic does not depend on the font service.
- Ten locally synthesized Web Audio presets are available independently for Focus session start and Break session start. The Break sound is shared by Short Break and Long Break. Both selectors have preview buttons.
- A new sound plays when a new session begins, including automatically started sessions. Resuming a paused session does not replay it.
- Added an opt-in Screen Wake Lock setting. It keeps the display awake while the app is visible, including while idle or paused. As in the prior release, a running timer also requests a Wake Lock. The lock is released when the document is hidden or unloaded and re-requested when the page becomes visible.
- Imported backups and saved preferences normalize old settings; a saved keep-screen-awake preference is reapplied at app startup.

## Automated project checks

| Check | Result |
|---|---:|
| `npm ci` | Passed; 0 packages with vulnerabilities |
| `npm run check` | Passed |
| `npm test` | 11/11 passed |
| `npm run build` | Passed |

## Chromium interaction tests

40/40 tests passed. These exercised:

- Fresh install Light default, Light/Dark switch, and pure-black AMOLED background.
- Exactly two theme choices in settings.
- Ten sound options in both Focus and Break selectors.
- Preview playback for all ten presets in both selectors (20 preset-preview checks).
- Independent persistence of Focus and Break sound selections.
- Start sound playback for Focus, Short Break, and Long Break; no duplicate sound on resume.
- Wake Lock request, release, and restoration of a saved keep-screen-awake preference on startup.
- Mobile settings layout without horizontal overflow.
- No uncaught JavaScript errors during the interaction tests.

The application's own in-browser smoke suite also passed 27/27 checks with no uncaught runtime exceptions.

## Browser/API limitations

- Roboto is fetched from Google Fonts when a network connection is available. When offline, the page uses locally installed font fallbacks; all timer and settings features remain self-contained.
- Screen Wake Lock requires browser support and an eligible secure context (normally HTTPS or localhost; modern browsers may also treat local files as trustworthy). The browser can release the lock when the page is backgrounded, and the app requests it again when the page returns to the foreground. Operating-system power policies may still override it.
- Chromium integration tests used a deterministic Web Audio and Wake Lock test double to verify application calls and lifecycle behavior; actual sound output and OS display behavior depend on the user's device/browser.
