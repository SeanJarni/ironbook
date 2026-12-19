# Ironbook

Sean's personal workout logbook, installed on his iPhone home screen from GitHub Pages
(https://seanjarni.github.io/ironbook/). Built on claude.ai first; this repo is the standalone copy.

## Layout
- `index.html`: the built app (React + Tailwind bundled into one file). Don't hand-edit; rebuild it.
- `app/`: the source. `src/App.jsx` (screens), `src/Stats.jsx` (Progress dashboard), `src/exercises.js` (exercise library and routines).
- `img/`: one cutout per exercise, `img/<exercise id>.jpg`, cut from Sean's exercise charts.
- `icons/`, `logo.png`, `manifest.webmanifest`: home-screen app setup.
- `sw.js`: offline cache. `tools/build_sw.py` rewrites its file list and version.

## Changing the app
1. `cd app && npm install` (first time), edit `src/`.
2. `python3 app/build.py` to rebuild `index.html`.
3. `python3 tools/build_sw.py` so installed phones pick up the change.
4. Commit and push; Pages redeploys in a minute or two.

## Data
Everything stays on the phone: localStorage plus a mirror in IndexedDB (iOS clears localStorage more readily).
Nothing is sent anywhere. Backup and restore is a .json file (`app: 'workout-logger', format: 1`); keep that format
readable. The claude.ai artifact version syncs through Claude instead; its backup files restore here too.

## Rules
- Never use em dashes in UI text; plain hyphens.
- Keep inputs at 16px or larger so iPhone doesn't zoom on focus.
- Keep the footer with Sean's name.
