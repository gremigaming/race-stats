# November re-judge runbook (GreMi, 30 Nov 2026)

Every November 2026 race is judged again by the AI steward, the same way as a new race. Nothing goes live
until ALL of November is done and GreMi has seen the SR/PR before and after. Work happens in one thread per
stream batch: 2-6 Nov, 11-15 Nov, 18-22 Nov, 25-29 Nov.

## GreMi's answers (30 Nov 2026), the rules for this job
1. Re-judge everything in November, including the AI calls already live for 15-29 Nov (the frozen-incidents
   rule does not apply to November for this job).
2. Judge from your own knowledge. GreMi's earlier grades are evidence, not answers: if everything learned
   since says otherwise, give your own call. Never write "GreMi graded" (or similar) in a reasoning text.
3. SR/PR: GreMi sees a before/after preview first. Publish only after his OK.
4. Races without a recording (Austria Reverse 2 Nov, Singapore and Texas 25 Nov): dropped, no incidents.
   Test and no-stream races stay out (races/test-sessions.json).
5. Publish nothing until every batch is finished.
6. Severity: option D ("normal crash = 5", STEWARD.md). FEWER racing incidents: a racing incident only when
   both drivers had a hard time avoiding it. If both did something wrong, or either could easily have
   avoided it, it is both at fault (or the one who could have avoided it).
7. At the end: the 20 incidents you are least sure about, each with exactly why.
8. Unclear concepts ("turned in too early", "not alongside enough", "moved under braking", ...): build your
   own metric for each from GreMi's many grades (/mnt/project-files/rulebook-v17/gradings/all-gradings.json,
   brief/gremi-gradings.json), check it against his calls, write it into `rejudge/metrics.md` and use the SAME
   metric in every batch.

## Every incident is found
- contacts: facts.py (every game-logged touch, grouped per incident, every touch listed);
- no contact: scan.py candidates (failed take-outs = full severity as if it hit, brake tests, lifts/weaving
  in front of a close car, unsafe rejoins, wrong way, corner cuts gaining > 1 s on purpose to get ahead,
  blocking by slow driving). Judge each one; most will be `none`.
- expected lines (v12 model) where a battle needs them (who left his line, who was alongside).

## Drivers are linked by car slot, never by name
`scripts/ai_steward/roster.py` builds one checked table per race (grading/ai-steward/roster/<race file>.json):
the recording's car and the race file's car must have the same race number and team; one driver on one car
only (25 Nov: two hidden Ferrari #2 cars both got "jayferr1269"; the Norwegian one is not him); a human who
left is not charged for what the game's AI did with his car afterwards (`ai_took_over` in the facts).
Fact-sheet labels end in `[S<slot>]`. Use the labels exactly in verdicts; to_live.py turns names into
`{S<slot>}` tokens and the site puts the driver's current name back at build time, so a later rename never
leaves a wrong name in an incident. A roster that is NOT OK (slot mismatch) = do not judge that race; report it.

## Steps per batch thread
```bash
cd race-stats      # race-stats-maps next to it
export STEWARD_WORK=/tmp/ai-steward/
python3 scripts/ai_steward/rejudge.py prepare 2026-11-04     # each day of the batch
python3 scripts/ai_steward/rejudge.py status
```
Then judge every race: write `grading/ai-steward/rejudge/<date>/<rec>.verdicts.json` in the STEWARD.md
format, one entry per facts incident (`n`) and per scan candidate (`id`), per touch the type, the at-fault
driver(s) and the severity, and a clear `why`. Commit the batch's verdicts and rosters to main (nothing in
them is read by the site). Do NOT run to_live.py and do NOT touch grading/frozen-calls.json.

## Final step (after the last batch, GreMi's OK needed to publish)
1. Turn every rejudge verdict (contacts and scan candidates) into the race's calls; GreMi's own staff-page
   grades are replaced by the new calls (answer 2), keep the old entries in engine-calls-before.json.
2. Set LINK_V2=1 for build-league-data.mjs in site.yml and the live server (one name, one car per race).
3. SR/PR before/after preview for GreMi; publish on his OK.
4. The 20 least-sure incidents, with why.

## Wrap-up (30 Nov 2026, branch claude/project-thread-7j86wt, NOT on main until GreMi's OK)
- `python3 scripts/ai_steward/rejudge_live.py` wrote every re-judge call into grading/frozen-calls.json (79 November
  race files: 76 judged, 1,312 incidents incl. no-contact calls; 3 without recording dropped = not judged). Entries
  carry "source": "ai-rejudge" and "rejudged": <UTC time>; the old entries are in engine-calls-before.json.
- freeze_calls.py: a re-judged race never gets an older staff grade merged back in. safety_rating.py: staff-page
  incident changes made before "rejudged" are ignored for that race; later ones (protests) still apply.
- LINK_V2=1 in site.yml (rcs live/league.py reads it from there): one name one car, plus the lobby-seat link
  (same network id + race number + team in one stream, Nov 2026 on; SEAT_LINK_FROM to widen). 11 Nov Bahrain
  slot 15 (hidden McLaren #3) = Xx_Y0U5_xX81 (same seat 19 at Silverstone 20 min later); 13 Nov hidden Williams #2
  = DaddyShandrick; 25 Nov Norwegian Ferrari #2 = Lilleludde2012 (jayferr1269 keeps only his South African car).
- Single-car corner cuts called fault (4 Nov Brazil, 29 Nov Brazil, 11 Nov Monaco) have no SR row (no victim).

## Round 2 (30 Nov 2026, after GreMi's 26 graded checks; still held on the branch)
- `grading/ai-steward/rejudge/round2/overrides.py`: GreMi's answers plus the sweep of every November race for the
  same mistakes (sev 6+ only for clear intent or a clear move with big damage; both at fault when two cars side by
  side both drift together; a car that loses control on its own gets 3, plus the car that hit it if avoidable;
  weaving needs a median direction change of 3 m+, from scan `swing_m`). Applied by
  `scripts/ai_steward/rejudge_round2.py` (first-round files kept in round2/orig/). 60 calls changed.
- Official turn numbers: `scripts/ai_steward/turns.py` (top-N bends by heading change, N = official count) used by
  facts.py from now on; `rejudge_turns.py` renumbered all November texts once (round2/turns.json = mapping).
- Then `rejudge_live.py` again -> frozen-calls.json (1,299 incidents).
