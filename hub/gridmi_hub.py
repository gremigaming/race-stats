"""GridMi Hub: the live race server, on the racing PC itself (GreMi, 16 Dec 2026).

The same code as live.gremigaming.com (hub/live/, copied from race-control-stats live/), run on
127.0.0.1:8765 next to the game. The race uploader sends a second copy of its live uplink here, so:

  - the OBS overlay on this PC reads the race without a trip over the internet (~0.3 s behind
    the game instead of 1.2 s), and
  - the GridMi app sees every session the moment it starts.

Only the live part runs here. Bundling, R2, the league publisher, map sync and the AI steward stay
on the cloud server, which still gets its own uplink exactly as before. If this hub is not running,
the overlay and the app fall back to live.gremigaming.com by themselves.

Started by the GridMi app (desktop/claude/pc.js) with the embeddable Python it keeps in
%USERPROFILE%\\GridMi\\python. Needs only the `websockets` package (pure Python, vendored in
hub/vendor by the app on first start).

    python gridmi_hub.py --data <dir> --token <ingest token> [--port 8765]
"""

import argparse
import asyncio
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "vendor")]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True)
    ap.add_argument("--token", required=True)
    ap.add_argument("--port", type=int, default=8765)
    a = ap.parse_args()
    os.environ["DATA_DIR"] = a.data
    os.environ["PORT"] = str(a.port)
    os.environ["INGEST_TOKEN"] = a.token
    os.environ.pop("STEWARD_LIVE", None)  # the cloud server runs the steward

    from live import league, maps, publish, server

    # closer to the game than the cloud server: push every 50 ms (the uplink sends every 50 ms)
    server.PUSH_EVERY = 0.05
    server.IDLE_FINISH = 60

    async def publish_race(s):  # the cloud server bundles and publishes; here it only ends
        s.meta["published"] = True

    async def nothing(*_a, **_k):
        while True:
            await asyncio.sleep(3600)

    async def no_maps():
        return None

    server.publish_race = publish_race
    server.sync_maps = no_maps
    server.warm = lambda: None
    server.export_recordings = lambda: None
    league.publish_worker = nothing
    publish.allow_site = lambda *_a, **_k: None
    publish.client = lambda: None  # no R2 here
    maps.sync = lambda *_a, **_k: []

    # the hub keeps practice and qualifying one day only; races stay (they're small)
    server.KEEP_OTHER_DAYS = 1
    asyncio.run(server.main())


if __name__ == "__main__":
    main()
