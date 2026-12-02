# Pomodoro

A minimal, responsive, offline-first Pomodoro timer built with React, TypeScript and Vite.

## Features

- Focus, short break and long break cycles
- Timestamp-based timer engine (not interval-based timekeeping)
- Start, pause, resume, reset and skip
- Automatic session progression (optional auto-start)
- Light, dark and system themes
- Vietnamese and English interface
- Fullscreen focus mode
- Keyboard shortcuts
- Local session history and daily focus summary
- JSON backup and restore
- Browser notifications and completion sound
- PWA manifest and service worker
- No account, backend, analytics or third-party API

## Requirements

- Node.js 20+
- npm 10+

## Development

```bash
npm install
npm run dev
```

## Quality checks

```bash
npm run typecheck
npm test
npm run build
```

## Production preview

```bash
npm run preview
```

## Keyboard shortcuts

| Key | Action |
|---|---|
| Space | Start / Pause |
| R | Reset |
| S | Skip |
| F | Toggle browser fullscreen |
| 1 | Focus |
| 2 | Short break |
| 3 | Long break |
| T | Cycle theme |
| Esc | Exit in-app focus view |

Shortcuts are ignored while typing in form controls.

## Local data and privacy

Settings and the current timer snapshot are stored in `localStorage`. Session history and presets use IndexedDB. Data remains in the browser profile and is not uploaded to a server.

Use **Settings → Data → Export** to create a JSON backup. Clearing browser data or uninstalling a browser app can remove local data.

## Deployment

The repository includes GitHub Actions workflows for CI and GitHub Pages deployment.

1. Create a GitHub repository named `pomodoro`.
2. Push this project to the `main` branch.
3. In repository Settings → Pages, select **GitHub Actions** as the build and deployment source.
4. The deploy workflow publishes the `dist` directory after a successful build.

For a project-site URL, Vite uses a relative base (`./`) so assets work under a repository subpath.

## Technical notes

The timer calculates remaining time from an absolute `endTime` timestamp. Browser timers are used only to refresh the display. If the browser throttles or suspends a background tab, the app recalculates the remaining time when execution resumes.

Browser support for notifications, Wake Lock and installable PWA behavior varies by platform. A web app cannot guarantee background JavaScript execution or an exact notification while an operating system has suspended the browser.

## License

MIT. See `LICENSE`.
