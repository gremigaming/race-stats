"""metrics.md no-contact policy: returns (flag, reason) where flag True = needs a steward look (possible fault)."""
def check(c):
    k=c['kind']; r=c.get('other_reaction') or {}
    react=(r.get('extra_brake') or 0)>=0.3 or (r.get('steer_away') or 0)>=0.5 or (r.get('wheels_off') or 0)>0
    if k=='near_miss':
        strong=(r.get('extra_brake') or 0)>=0.5 or (r.get('steer_away') or 0)>=0.5 or (r.get('wheels_off') or 0)>0
        ok=(c.get('moved_toward_m') or 0)>=1.5 and (c.get('overlap_m') or -9)>=1.0 and strong
        return ok, f"moved {c.get('moved_toward_m')} m toward, overlap {c.get('overlap_m')}, gap {c.get('min_gap_m')}, other brake {r.get('extra_brake')} steer {r.get('steer_away')} off {r.get('wheels_off')}"
    if k=='unsafe_rejoin':
        sp=(c.get('other_speed') or 0)/3.6
        ok=(c.get('other_behind_m') or 99)<sp*1.0 and ((c.get('min_gap_m') or 9)<3 or (r.get('wheels_off') or 0)>0 or (r.get('steer_away') or 0)>=0.5)
        return ok, f"rejoin {c.get('rejoin_speed')} km/h, other {c.get('other_speed')} km/h {c.get('other_behind_m')} m behind, gap {c.get('min_gap_m')}, other brake {r.get('extra_brake')} steer {r.get('steer_away')} off {r.get('wheels_off')}"
    if k in ('brakecheck','lift'):
        return True, json_short(c)
    if k=='weave':
        return (c.get('moves') or 0)>=3 and (c.get('gap_m') or 99)<10, f"{c.get('moves')} moves, gap {c.get('gap_m')} m"
    if k=='corner_cut':
        return True, json_short(c)
    if k=='wrong_way':
        return (c.get('max_speed') or 0)>60 and bool(c.get('cars_close')), f"{c.get('seconds')} s, max {c.get('max_speed')} km/h, close: {len(c.get('cars_close') or [])}"
    if k=='slow_block': return True, json_short(c)
    return False,''
def json_short(c):
    import json
    return json.dumps({k:v for k,v in c.items() if k not in ('id','kind','t','te','time','lap','cars','car_ids','host')})[:300]
