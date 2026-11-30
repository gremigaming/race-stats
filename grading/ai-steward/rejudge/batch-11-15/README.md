# November re-judge, batch 11-15 Nov (staged, NOT live)

22 races: 11 Nov (7), 13 Nov (6), 15 Nov (9). No races on 12 and 14 Nov. Every race had a recording and a roster
that links each car by slot (race number + team). Nothing here is read by the site; to_live.py was not run and
grading/frozen-calls.json was not touched.

Output per race: `grading/ai-steward/rejudge/<date>/<rec>.verdicts.json` = one entry per facts incident (`n`, every
touch with its own at-fault driver(s), type and severity) and one per no-contact candidate (`no_contact`, by scan id).

## How it was judged
1. `judge.py draft <date>`: the shared metrics (scripts/ai_steward/rejudge_metrics.py, M0-M9) per touch, plus the
   STEWARD.md rules the metrics leave out: hold-line check when no metric fires; a "rear-end" where the car ahead
   moved >= 1 m beyond its own line into the car behind (and its own line would have missed) is a late move by the
   car ahead (ABU-20); per-touch harm gate (a touch nobody in it felt gives no fault); rear-end at >= 25 km/h
   closing at least sev 4 (ABU-15); car already sliding / spinning = aftermath; game AI driving = never charged;
   wet race one step lower; no-contact candidates by the metrics.md table (car bodies overlapping with no game
   contact = ghosted, not a take-out).
2. `judge.py review <date>`: every felt or flagged incident and every non-`none` candidate read by hand;
   `ov/<rec>.json` holds the steward's own call where it differs (call, at-fault per touch, type, severity, why).
3. `judge.py write <date>`: draft + overrides -> verdicts.json.

Calls used across the batch, all from GreMi's rules: "only the mover / attacker / rejoiner lost time" = `none`
(nobody else lost anything); lap-1 chains blame the first hitter, cars pushed on are not at fault; both did
something wrong (dive + turn-in, late brake + early brake / move) = `both`.

## Totals (contacts + no-contact)
fault 228, both 34, racing incident 50, none 784 (most no-contact candidates are `none`).

## Least sure (candidates for the 20-list at the wrap-up)
| race | item | call | why unsure |
|---|---|---|---|
| 11 Nov Silverstone | #3 0:07.5 | OMZHicko_16 6, QDR_SHW1KS 7 | Slow car at the start drifting 2-3 m with cars closing at 62/78 km/h; expected lines are not usable on a start straight, so "who moved" can't be measured. Blamed the cars behind (they must avoid a slow starter). |
| 15 Nov Mexico | #1 0:05.1 | trex-Leclerc 5, niet_Lars123 5 | Start-straight squeeze of lars.mudde from both sides; same start-line limitation, judged on raw movement (2.3 / 2.5 m vs 0.8 m). |
| 11 Nov Bahrain | #2 0:09.6 | TTV/GreMi_Gaming 4, braaf-olifant 4, NEX 4 | Lap-1 T2 pack with six touches; three separate moves charged. Stepino81 had already put 2 wheels off just before GreMi's move. |
| 11 Nov Brazil | #7 0:45.5 | both 3 (GreMi, vanderdeured) | Outside move with only 0.7-1.0 m overlap vs a car that braked 30% early on lap 1 (early braking in a lap-1 pack is often normal). |
| 15 Nov Zandvoort | #14 2:32.7 | Tygo0811 5, Ayrton_Senna109 4 | Tygo braked 19% early and moved 1.6 m; Senna braked 30% late and retired. Split of blame and severity is a judgement. |
| 15 Nov Zandvoort | #3 0:07.9 | both 4 (Senna, Jackpot273076) | 54 km/h faster lunge from 2.5 m back vs a 2.4 m move under braking. |
| 11 Nov Monza | #20 5:53.4 | ONWEER-BT 6, MV_Dylano 3 | Move across into a car coming back from 1 s off track; possibly a reply to the contact 20 s earlier. |
| 15 Nov Brazil | #17 1:42.2 | Jackpot273076 4, [ET8] Hamish 3 | Two late moves by the defender vs a car that kept running into him (they had touched at 1:01 too). |
| 15 Nov Bahrain | #35 7:01.2 | Ayrton_Senna109 5 | Hold-line check blames Senna (his line misses by 2 m) but both cars moved only 0.3 m beyond their lines. |
| 13 Nov Texas | #13 1:54.1 | racing incident | Stepino81 moved 1.4 m onto a car rejoining behind him and spun (8.8 s); rule 7 (rejoiner) vs the mover. |
| 11 Nov Silverstone | #31 1:28.4 | racing incident | QDR_SHW1KS lost 16.2 s hitting Jakubm18_F1, who was sliding on his own; no one left his line. |
| 13 Nov Shanghai | #6 0:28.9 | racing incident | Stepino81 lost 28.9 s touching a sliding QDR_SHW1KS while not alongside. |

## Things to know at the wrap-up
- 11 Nov Bahrain: slot 15 is a hidden-name McLaren #3 (nationality Unspecified) that the recording has no participant
  rows for; it is linked by slot only and labelled `car 15` in the facts/verdicts (7.5 penalty points there). to_live
  needs a label for it, or its points stay unassigned (a hidden-name player gets no own SR entry anyway).
- scripts/ai_steward/scan.py: corner-cut index guard added (15 Nov Brazil crashed the scan at the end of the race).
- No-contact candidates were judged stricter than the raw scan: a take-out needs a real reaction (brake >= 0.3,
  steer >= 0.5 or wheels off) and a gap under 0.6 m; rejoins that are the aftermath of an incident already judged
  are `none`.
