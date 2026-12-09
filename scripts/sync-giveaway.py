"""Copy the giveaway page from race-control-stats (giveaway/site) into public/giveaway.

GreMi, 9 Dec 2026: the giveaway runs on GitHub Pages until gremigaming.com is set up.
The page here talks to the giveaway backend named in API below; when that backend is
down or switched off it shows sample numbers. Not linked from GridMi.

    python3 scripts/sync-giveaway.py ../race-control-stats
"""
import pathlib
import sys

API = "https://104-154-182-45.sslip.io"

src = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "../race-control-stats") / "giveaway" / "site"
out = pathlib.Path(__file__).resolve().parents[1] / "public" / "giveaway"


def swap(text, pairs):
    for a, b in pairs:
        if a not in text:
            raise SystemExit(f"not found in the page: {a[:60]}")
        text = text.replace(a, b)
    return text


page = swap((src / "index.html").read_text(encoding="utf-8"), [
    ('<meta charset="utf-8">', f'<meta charset="utf-8">\n<meta name="giveaway-api" content="{API}">'),
    ('href="/giveaway/terms"', 'href="terms/"'),
    ('href="/giveaway/privacy"', 'href="privacy/"'),
    ('href="/giveaway" style', 'href="./" style'),
    ('<link rel="icon" href="https://gremigaming.github.io/race-stats/favicon.png">', '<link rel="icon" href="../favicon.png">'),
    ("Preview with sample numbers. The giveaway goes live soon; logins already work.",
     "Preview with sample numbers: the giveaway server isn't reachable right now."),
])
(out / "terms").mkdir(parents=True, exist_ok=True)
(out / "privacy").mkdir(parents=True, exist_ok=True)
(out / "index.html").write_text(page, encoding="utf-8")
for name in ("terms", "privacy"):
    text = (src / f"{name}.html").read_text(encoding="utf-8")
    for a, b in (('href="/giveaway/privacy"', 'href="../privacy/"'), ('href="/giveaway/terms"', 'href="../terms/"'),
                 ('href="/giveaway#points"', 'href="../#points"'), ('href="/giveaway"', 'href="../"')):
        text = text.replace(a, b)
    (out / name / "index.html").write_text(text, encoding="utf-8")
print("public/giveaway updated from", src)
