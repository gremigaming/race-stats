# November re-judge: GreMi's words as numbers

GreMi (30 Nov): "you always struggle with when I say *turned in too early*, what metric fits that; I have graded
so much by now, set up your own metric for each thing you are not sure about." This file is that yardstick.
**Every batch (2-6, 11-15, 18-22, 25-29 Nov) uses the same metrics**, from `scripts/ai_steward/rejudge_metrics.py`:

```bash
python3 scripts/ai_steward/rejudge_metrics.py calibrate            # agreement with GreMi's graded touches
python3 scripts/ai_steward/rejudge_metrics.py apply <facts.json>   # metric flags + a DRAFT call per incident
```

The metrics make a draft. The steward reads every felt incident (all touches, consequences, scan context) and
decides; when the call differs from the metric draft, the `why` says which fact overruled it.

All numbers come from the facts sheet (`facts.py`): `overlap_m` (5.1 = level, 2.5 = front wheels at the other's
rear wheels, < 1 = behind), `overlap_history_m`, `moved_vs_expected_line_toward_other_1s_m` (sideways move
towards the other car beyond where drivers normally go from that spot), `inside_car`, `closing_kmh`,
`room_left_on_far_side_m`, brake points vs own laps, `off_track_before_s`, consequences per car.

## The metrics

| id | GreMi's words | measured as | at fault |
|---|---|---|---|
| M0 | "light touch, no effect" | nobody else lost >= 0.5 s (lap 1: 1 s), spun, went off > 0.5 s, retired or lost a place | `none`; a clear fault metric may still give sev 1-2 (0 / -0.5 pts) |
| M1 | "braked too late / ran into the car ahead" | car behind never got 1 m of overlap (best of touch, 0.5 s and 1 s before) and closed >= 3 km/h | car behind. 20 %+ later brake point than own laps = "braked too late" |
| M2 | "not alongside enough / dive into a closing gap" | inside attacker had < 2.5 m overlap at turn-in (best of 0.5 s / 1 s before), corner entry or apex | attacker (also when the other car did something wrong: then `both`) |
| M3 | "turned in too early / closed the door" | the OUTSIDE car moves >= 0.5 m beyond its own expected line towards a car that has >= 2.5 m overlap, before the exit | outside car |
| M4 | "left no room on the exit" / "moved across" | on the exit the INSIDE car runs >= 0.5 m wide beyond its line into a car alongside; before the apex the inside car moves >= 1 m across (more than the other) | inside car |
| M5 | "brake check" | front car brakes >= 25 % earlier than on its own laps and harder than normal, car < 1.5 m overlap behind | front car (releasing then braking again into the car ahead = car behind) |
| M6 | "moved across on a straight" | on a straight with >= 1 m overlap, one car moves >= 1 m beyond its line into the other | the mover |
| M6b | "late move / defending" | straight, front moves >= 1 m while the car behind closes >= 10 km/h and is not alongside yet | flag only: check the timing (GreMi LAS-24: moving back to the racing line while the attacker closes = `ri`; a late chop = defender) |
| M7 | "rejoin" | > 0.3 s off track before the touch and moving towards the other car | rejoiner (fast rejoin onto the racing line in front of a car = rejoiner sev 5, BRA-06) |
| M8 | "both drifted together" | straight, side by side, both moved >= 0.5 m towards each other | both, same severity (BRA-08) |
| M9 | severity (option D) | from what it cost the OTHER car(s): not felt 1 (2 if closing >= 10 km/h); felt but < 1.5 s lost, no spin, <= 1 place: 3; felt: 4; spun / off / >= 3 s / >= 3 places / retired: 5; >= 8 s or closing >= 45 km/h: 6; >= 20 s, closing >= 80 km/h, or retired at >= 45 km/h: 7 | +1 for revenge / on purpose (up to 9-10), -1 wet race |

Both at fault (GreMi's answer 6, 30 Nov): when two metrics fire on the two cars (e.g. M2 on the attacker and M3
on the defender, or M1 on the car behind and M3 / M5 on the car ahead), the call is `both`, not a racing
incident. `ri` only when NO metric fires on either car and both had a hard time avoiding it (pack on lap 1, a car
already sliding, a car bounced off another).

## No-contact candidates (scan.py)

| kind | at fault when | otherwise |
|---|---|---|
| near_miss (failed take-out) | flagged when the mover moved >= 1.5 m towards a car with >= 1 m overlap AND the other car had to react hard (extra brake >= 0.5, steer away >= 0.5 or wheels off). Fault only when the other car was really alongside (>= 2.5 m overlap, else the line is the mover's) and it is not part of a contact incident already judged. Same severity as if it hit (usually 3-4) | `none` |
| unsafe_rejoin | flagged when the other car is < 1 s behind AND (min gap < 3 m, steer away >= 0.5 or wheels off). Fault when the other car really had to swerve / go off (sev 3-4); not when the rejoiner was put off by someone else | `none` |
| brakecheck / lift | M5 numbers with a car < 1 s behind that had to brake | `none` |
| weave | 3+ direction changes in front of a car < 10 m behind, not side by side | sev 3 (3 moves) / 4 (4+ moves) |
| corner_cut | gained > 1 s AND passed a car with it (GreMi 30 Nov: game handles the small ones) | `none` |
| wrong_way | > 60 km/h against the track with a car close that had to react | `none` (a spin / turn-around with nobody near) |

## Calibration (30 Nov, `calibrate`, 139 of GreMi's graded touches with a facts sheet, 15-22 Nov)

- Who is at fault, where GreMi blamed someone: **42 / 68 agree (62 %)**. M1 rear-ends and M2 dives are the
  strong ones; M3 turn-in early agrees 3 / 8 and M4 5 / 19 (the 2.5 m alongside line is right, the 0.5 m move
  threshold also catches normal line drift: always check the expected-line replay story for these).
- Harm gate: of 33 graded touches nobody felt, GreMi gave no fault to 18 and a fault to 15, all sev 1-2
  (0 / -0.5 pts). So "not felt" = `none`, unless a metric fires clearly (then sev 1-2).
- Severity M9 vs GreMi (old grades moved to option D): mean difference +0.14, within one step 39 / 66.
- Most of the "metric blames, GreMi said racing incident" cases (35) are graded BEFORE his 30 Nov answer 6
  (fewer racing incidents). Under answer 6 most of them would be fault / both, so the metrics are not loosened
  for them.
- Weak spots (judge by hand, extra care, candidates for the 20 least-sure list): M3/M4 squeezes where both moved,
  late moves on straights (M6b), rejoins after a spin, lap-1 packs.

## Turned in too early (GreMi's example), in detail
GreMi R7-5 ("this is on Senna because he turns in too early"): Senna was the front/outside car, the attacker had
0.9 m overlap 1 s before and 3.8 m at the touch, Senna moved 1.1 m beyond his own line. R3-1 (Prijo "swerves into
Toad"): outside car 5.8 m beyond its line with 3.8 m overlap. R7-16 (Lenny "turns in way too early, even alone"):
the move is in his normal line (-0.1 m), so the expected line hides it; there the tell is that his line is
1.1 m inside the field's line before turn-in. So: **turned in too early = the outside car closes >= 0.5 m
towards the inside car beyond its expected line while the inside car has >= 2.5 m overlap (front wheels level
with its rear wheels), OR its whole line is >= 1 m inside the field's line at turn-in with a car alongside.**
If the inside car never got 2.5 m alongside, it is the attacker's dive (M2), and if both happen it is `both`
(BAK-07, BAK-21).

## How a batch is built (`rejudge_build.py`)
`grading/ai-steward/rejudge/decisions/<rec>.txt` holds one line per judged item
(`n|call|Driver:sev,...|type|confidence|why|lines_note`, scan items by id). `rejudge_build.py <facts> <decisions> [lines dir]`
writes `<rec>.verdicts.json`; it refuses to finish while a felt incident or a flagged scan candidate has no line.
Not-felt contacts follow M0 automatically (none, or sev 1-2 when M1 at >= 10 km/h / M3-M8 fires and the car was not AI-driven).
Felt for this step = the M0 gate counting any lost place; a place lost in an overtake with no time lost is judged `none` by hand.
v12 expected lines run on every incident where a car lost >= 1 s, spun, went off or retired; when the call differs from them the
verdict has a `lines_note`.
