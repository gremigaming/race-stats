# GreMi stream overlay v2: OBS setup

Two presets, same layout: **Normal** and **Christmas** (palette, snow, lights, snow caps, holly).
Design: Claude Design canvas "GreMi stream style v2". Overlay page: `../scene.html` (options in `../stream.js`).

## Install (once)
1. PowerShell on the stream PC, downloads everything to `C:\GreMi-OBS` (OBS reads the corner masks from there):
   ```powershell
   $d="C:\GreMi-OBS"; mkdir "$d\masks" -Force | Out-Null; $b="https://gremigaming.github.io/race-stats/overlay/stream/obs"
   "GreMi-Normal.json","GreMi-Christmas.json","GreMi-Normal-TikTok.json","GreMi-Christmas-TikTok.json","masks/cam-square.png","masks/game-results.png" | % { iwr "$b/$_" -OutFile "$d\$_" }
   ```
2. OBS > Scene Collection > Import > add `GreMi-Normal.json` and `GreMi-Christmas.json` > Import. Switch to the collection.
3. In each collection open **Webcam** and pick the camera once (and **Game** if it does not catch F1 on its own).

TikTok (1080 x 1920 canvas: a second OBS profile/instance at 1080 x 1920): import `GreMi-Normal-TikTok.json` / `GreMi-Christmas-TikTok.json` the same way.
On a vertical-canvas plugin instead, add one browser source `scene.html?v=tiktok` (or `&theme=xmas`) at 1080 x 1920 over the cam (0-560), game (564-1172) and Live Race Viewer (`/obs?tower=0`, 1176-1920), with page access "Read access to user information".

## Scenes
Starting soon, Full webcam, Lobby, Racing, Results (squeeze-back), Between races, BRB, Ending. Keep the scene names: the overlay
switches its layout by the OBS scene name (one browser source in every scene keeps chat, counters and the alert queue).
`· Cam square (keep)` and `· Game results (keep)` are helper scenes (zoom 1.15 + cut corner, squeezed game): do not delete them.

## Data
Chat + alerts: Streamer.bot (Twitch, YouTube, tips via StreamElements / Streamlabs / Ko-fi) and TikFinity. Strip, giveaway, viewers:
Race Control (`socials.json`, `giveaway/state.json`). "Asked to join": Race Control `dock.json` (bot/lobby_queue.py) + TikTok asks from the lobby dock.
Results, SR and stream standings: the league data. Next track: the live race server, or `&track=Spain` on the source URL.
Test any scene in a browser: `scene.html?demo&s=racing&alert=all` (`&theme=xmas`, `&v=tiktok`).
Rebuild these files: `node scripts/obs-collections.mjs` (assumes a 1920 x 1080 webcam).

## Challenge and races left

Typed in Twitch chat by GreMi or a mod (these lines never show on screen):

- `!challenge 1 gear only`: shown in the lobby and during the race, gone when that race's result is in. `!challenge off` removes it.
- `!left 3`: races still to go, the next one included. Counts down by itself. `!left off` removes it.

With "Christmas races" on in GridMi, or a challenge set, the Between races panels stay away so the wheel is free.
