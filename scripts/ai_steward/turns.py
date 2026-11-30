"""Official turn numbers for the AI steward texts.

The scene finds corners from the field's braking (apex list), which skips flat-out bends, so its
count ("T7" = 7th braking corner) is not the official turn number. Here every bend of the field's
line is ranked by how much it turns (heading change over +-40 m around each curvature peak); the
top N, with N the official turn count of the layout, are the official turns, numbered from the
start line. A braking corner gets the number of the nearest official turn."""
import numpy as np

OFFICIAL = {'Melbourne': 14, 'Shanghai': 16, 'Suzuka': 18, 'Bahrain': 15, 'Sakhir': 15, 'Jeddah': 27, 'Miami': 19,
            'Imola': 19, 'Monaco': 19, 'Catalunya': 14, 'Montreal': 14, 'Austria': 10, 'Silverstone': 18,
            'Hungaroring': 14, 'Spa': 19, 'Zandvoort': 14, 'Monza': 11, 'Baku': 20, 'Singapore': 19, 'Texas': 20,
            'Mexico': 17, 'Brazil': 15, 'Las Vegas': 17, 'Losail': 16, 'Abu Dhabi': 16, 'Madrid': 22}


def _peaks(curv, bin_m):
    k = 3
    cv = np.convolve(np.concatenate([curv[-k:], curv, curv[:k]]), np.ones(2 * k + 1) / (2 * k + 1), 'same')[k:-k]
    nb = len(cv); a = np.abs(cv); out = []
    for j in range(nb):
        w = [(j + o) % nb for o in range(-8, 9)]
        if a[j] == a[w].max() and a[j] > 0.002:
            ww = [(j + o) % nb for o in range(-10, 11)]
            out.append((j, abs(float(np.sum(cv[ww]))) * bin_m * 57.3))
    return out


def official_bins(curv, bin_m, track):
    n = OFFICIAL.get((track or '').replace('_', ' ')) or OFFICIAL.get(track or '')
    if not n:
        return None
    top = sorted(_peaks(curv, bin_m), key=lambda r: -r[1])[:n]
    return sorted(j for j, _ in top)


def apex_to_turn(apex, curv, bin_m, track):
    """{braking-corner number (1-based): official turn number}; identity when the track is unknown."""
    sel = official_bins(curv, bin_m, track)
    if not sel:
        return {k + 1: k + 1 for k in range(len(apex))}
    nb = len(curv); out = {}
    for k, a in enumerate(apex):
        m = min(range(len(sel)), key=lambda i: min(abs(sel[i] - a), nb - abs(sel[i] - a)))
        out[k + 1] = m + 1
    return out
