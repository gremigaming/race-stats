# GridMi desktop app

GridMi as a Windows app. It looks and works exactly like the website: the app
carries its own copy of the site and gets the race data from the same places.

Download: https://github.com/gremigaming/race-stats/releases/tag/desktop
(`GridMi-Setup-x.y.z.exe` installs it with a desktop shortcut,
`GridMi-Portable-x.y.z.exe` runs without installing).

- `server.cjs`: local web server for the site (at `/race-stats/`, like Pages).
  Files the app doesn't have come from the website. A `local-site` folder in
  the app's data folder is served first: that is where races processed on this
  PC will go.
- `main.cjs`: the Electron window. Lets live and replay data through for the app.
- `.github/workflows/desktop.yml` builds it on every change in `desktop/`.

## Claude app version (`desktop/claude/`)

GridMi as a Claude app (artifact "GridMi", installed from the Claude desktop
app). `build.sh` builds the same site with relative paths and an in-memory
router (`VITE_CLAUDE_APP=true`), adds `bridge.js` and writes `out/`.
`bridge.js` loads everything from other addresses through curl.exe on the PC
(Claude app pages may not reach the internet themselves), keeps race files in
`%USERPROFILE%\GridMi\cache`, and gets site files the app doesn't carry
(league data, track images) from the website. Publish `out/` (minus
`trackmaps/`) to the artifact; `app-files.json` must list exactly the
uploaded files.
