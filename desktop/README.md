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
