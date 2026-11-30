# November re-judge, batch 25-29 Nov

Held for the wrap-up preview: nothing here is read by the site. 19 races judged (25 Nov: Catalunya, Monza, Mexico, Jeddah; 28 Nov: ten races; 29 Nov: five races). 26 and 27 Nov had no races. 25 Nov Singapore and Texas have no recording and are dropped; the 25 Nov Monaco no-rules race stays excluded.

Method: every contact incident in the fact sheet and every scan candidate gets a call. Felt incidents were judged by hand from the fact sheet numbers, the metric draft (rejudge_metrics.py) and the old v12 expected lines matched by car slot; GreMi's earlier grades were used as evidence (scale-D shift for grades made before option D). Light touches nobody felt get sev 1-2 when a metric fires clearly, otherwise none. Racing incident only when both drivers had a hard time avoiding it. The hand calls per race are in `decisions/<rec>.py`.

Severity points (scale D): 1:0, 2:-0.5, 3:-1, 4:-3, 5:-5, 6:-8, 7:-12, 8:-18, 9:-25, 10:-35.

## 2026-11-25_19-18-09_Catalunya
3 contact incidents, 2 no-contact candidates: 1 fault, 0 both, 0 racing incident, 4 none.

| Driver | Points |
|---|---|
| #9 zynwav | -1 |

- n1 0:15.3 (#9 zynwav sev 3, medium confidence): Moved across on the exit into a car alongside. On the exit of T1 Hidde was alongside on the inside (2.5 m overlap, ahead a second earlier) and zynwav came 1.2 m off his expected line towards him with Hidde's line clear (holding line = 0.1 m gap). Light touch, Hidde lost 0.25 s and P4.

## 2026-11-25_20-01-53_Monza
51 contact incidents, 49 no-contact candidates: 25 fault, 6 both, 1 racing incident, 68 none.

| Driver | Points |
|---|---|
| #9 zynwav | -19 |
| #21 EthanMoonski | -16.5 |
| #8 Stepino81 | -15.5 |
| #8 ItzH1ddegam1ng | -10 |
| #2 jayferr1269 | -9 |
| #25 alfredebbers | -8 |
| #3 TTV/GreMi_Gaming | -5.5 |
| Car #2 (Ferrari '26, Norwegian) | -4 |
| #58 NEX | -3.5 |
| #95 Fentzy | -3 |
| #13 Jakubm18_F1 | -1 |
| #8 niet_Lars123 | -0.5 |

- n1 0:11.4 (racing incident, medium confidence): Lap 1 side by side into T2. Lap 1 into T2 alfredebbers was well alongside Outdoorflame (3.3 m overlap) and braked 20% later than on his own laps; the cars brushed twice. Only alfredebbers lost anything (0.3 s, places in the lap 1 shuffle).
- n2 0:11.9 (#9 zynwav sev 3, #8 niet_Lars123 sev 2, medium confidence): Not alongside into T2 + not braking enough. Into T2 zynwav went for the inside without being alongside (-3.8 m overlap at turn-in, needs 2.5) and tapped Lars; Lars then did not slow enough, slid 13 deg at the apex and ran wide across zynwav (2.6 m off his line), dropping P3->P6. Both could easily have avoided it.
- n3 0:12.5 (#3 TTV/GreMi_Gaming sev 2, medium confidence): Squeezed a car alongside on lap 1. Lap 1 T2 pack: GreMi moved 2.8 m towards Chushi, who had been alongside, leaving him 0.3 m; light contact and nobody lost time (Chushi even gained), so a small severity. The other brushes in the pack cost nothing.
- n8 0:26.7 (#21 EthanMoonski sev 6, high confidence): Late block on the straight. On the straight Ethan moved 1.4 m beyond his line across Lars just as Lars pulled out to pass (overlap -2.7 -> 0.45 m, closing 13 km/h): a late block. Lars was pushed onto the grass for 5 s and fell P6->P15. The later touches (Ethan rejoining, the hidden Ferrari into Devil) are the aftermath.
- n10 0:32.3 (#95 Fentzy sev 4, #58 NEX sev 4, medium confidence): Moved across under braking / no room at the apex. Into T3 Fentzy braked 31% earlier than on his own laps and moved 2.7 m beyond his line across Jakub, who was coming alongside at 35 km/h more; Jakub was pushed off for 3.5 s. At the apex NEX moved 1.9 m beyond his line and left ItzH no room (ItzH lost 1.2 s). Jakub's touch on alfredebbers is the aftermath.
- n16 1:16.2 (#3 TTV/GreMi_Gaming sev 5, #2 jayferr1269 sev 4, low confidence): Braked too early + not alongside enough. Into T7 jayferr came from 2.9 m behind (not alongside at turn-in) and moved 2.2 m beyond his line to the inside while GreMi braked earlier than needed; jayferr spun, lost 2.9 s and P2->P13. GreMi's early braking caused it, but jayferr's dive into a gap that was not there was also avoidable.
- n19 1:36.7 (#8 Stepino81 sev 4, high confidence): Around the outside without being alongside. Into T2 Stepino tried the outside of alfredebbers without ever being alongside (-0.1 m, closing 24 km/h) and with no road left (-0.9 m); he ran off for 6.5 s. The later NEX/alfredebbers touch was a brush.
- n20 1:38.2 (#50 DevilDriver2396 sev 1, medium confidence): Moved into a car alongside, no effect. At the T2 apex Outdoorflame left room (7 m spare) and Devil moved 2.9 m towards him; slight touch, nobody lost time.
- n22 1:57.5 (#25 alfredebbers sev 1, medium confidence): Turned in a little early, slight touch. At the T3 apex alfredebbers, with Jakub alongside (4 m overlap), came 0.5 m off his line towards him: slight touch, Jakub lost 0.7 s. Jakub's earlier tap on NEX cost nothing.
- n23 1:59.6 (#8 Stepino81 sev 4, high confidence): Lost the car at the apex into a car alongside. Stepino, not quite alongside (1.8 m at turn-in) and with no road left (-0.07 m), slid 13 deg at the T3 apex into ItzH; ItzH lost 3.6 s and P11->P14.
- n24 2:08.7 (#8 Stepino81 sev 2, medium confidence): Moved into a car, small touch. At the T4 apex Stepino, barely alongside (0.6 m), came 1.45 m off his line towards alfredebbers; small touch, only Stepino lost time.
- n25 2:14.1 (#2 jayferr1269 sev 4, medium confidence): Ran out of road into a car alongside. Into T5 jayferr braked much harder than normal (0.94 vs 0.45, 29% earlier), ran out of road (-2.35 m) and came 1.3 m off his line into Lars, who spun and lost 5 s. Lars's brush with Fentzy is part of the same moment.
- n26 2:26.3 (#83 Outdoorflame83 sev 1, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.3 m, closing 3 km/h). Small severity only.
- n27 2:52.5 (Car #2 (Ferrari '26, Norwegian) sev 3, medium confidence): Moved across on the straight. On the straight the hidden Ferrari #2 moved 1.8 m beyond his line into GreMi, who was fully alongside (4.3 m overlap); GreMi lost 0.4 s and a place.
- n28 2:53.3 (#25 alfredebbers sev 4, high confidence): Moved across on the straight. On the straight alfredebbers moved 4.0 m beyond his line into Stepino, who was fully alongside (4.3 m) with 1.3 m left; with Stepino's line the touch would not have happened.
- n30 3:01.4 (Car #2 (Ferrari '26, Norwegian) sev 1, medium confidence): Light touch: not alongside enough. Light contact that nobody really felt (Car #2 (Ferrari '26, Norwegian) lost 0.4 s), but the numbers show a wrong move: M2 not alongside enough (-2.2 m overlap at turn-in, needs 2.5). Small severity only.
- n31 3:02.6 (#21 EthanMoonski sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.5 m, closing 13 km/h). Small severity only.
- n32 3:08.7 (#8 ItzH1ddegam1ng sev 5, high confidence): Cut across a car still alongside. jayferr made a small mistake but was still well alongside (3.7 m) and ItzH took the shortest line to the next apex, 0.7-0.9 m off his line towards him; jayferr spun and lost 1.7 s.
- n33 3:12.2 (#9 zynwav sev 4, medium confidence): Late block on the straight. On the straight zynwav moved 1.5 m (1.1 m beyond his line) across the hidden Ferrari #2, who was closing at 21 km/h and pulling level: a late block with contact, though nobody lost much time.
- n36 4:20.6 (Car #2 (Ferrari '26, Norwegian) sev 4, medium confidence): No room under braking for a car alongside. Into T2 Outdoorflame was alongside on his line (3.0 m overlap) and the hidden Ferrari #2 left him only 0.7 m while braking; Outdoorflame lost 0.4 s and a place.
- n37 4:24.1 (#58 NEX sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt (#58 NEX lost 0.4 s), but the numbers show a wrong move: M1 ran into the car ahead (best overlap -1.0 m, closing 11 km/h). Small severity only.
- n38 4:28.0 (#83 Outdoorflame83 sev 1, medium confidence): Light touch: ran wide on the exit into the car alongside. Light contact that nobody really felt, but the numbers show a wrong move: M4 ran wide on the exit into the car alongside (0.9 m). Small severity only.
- n39 4:44.6 (#21 EthanMoonski sev 6, high confidence): Not alongside enough at the apex. Ethan only had his front wing at zynwav's rear wheels at the T3 apex (0.45 m overlap, closing 10 km/h); zynwav spun, lost 2.1 s and P7->P11.
- n40 5:26.1 (#8 Stepino81 sev 5, #9 zynwav sev 6, medium confidence): Drove into each other side by side. zynwav slowed before the straight to sit in Stepino's slipstream and the two drove into each other three times (alongside on the straight at 5:26, then into T7 at 44 km/h closing); both could easily have left room.
- n42 5:51.4 (#9 zynwav sev 4, high confidence): Braked too late into the car ahead. zynwav came from behind into T2 (-4.1 -> 0.2 m, closing 35 km/h) braking 16% later than his own laps; Stepino lost 1.2 s and a place.
- n47 6:36.5 (#13 Jakubm18_F1 sev 1, medium confidence): Light touch: inside car moved across into the car alongside. Light contact that nobody really felt, but the numbers show a wrong move: M4 inside car moved across into the car alongside (1.1 m). Small severity only.
- n48 6:38.3 (#8 Stepino81 sev 4, #9 zynwav sev 4, medium confidence): Both drifted together on the straight. Side by side on the straight (1.2-1.7 m overlap) Stepino moved 2.4 m beyond his line into zynwav while he still had room, and zynwav barely left any space; Stepino lost 0.8 s.
- n49 6:51.3 (#2 jayferr1269 sev 4, #8 ItzH1ddegam1ng sev 5, low confidence): Tap from behind + brake-release hit. On the run to T6 jayferr tapped ItzH from behind (11 km/h, 0.4 m overlap); seconds later ItzH braked early, released and hit the back of jayferr. Both lost 1.4-1.8 s.
- unsafe_rejoin-7-0-35 0:35.2 (#13 Jakubm18_F1 sev 3, low confidence): Unsafe rejoin. Jakub came back on track after being pushed off into T3 (3 s off) at 131 km/h with Stepino 12 m behind at 155 km/h; the cars came within centimetres. Rejoining safely is the rejoiner's job, even after being pushed off. Nobody lost time, so a small severity.
- unsafe_rejoin-0-9-99 1:39.5 (#8 Stepino81 sev 3, medium confidence): Unsafe rejoin. Stepino rejoined after his 6 s off at 151 km/h with ItzH only 5 m behind at 209 km/h; they passed 0.3 m apart. No contact and no time lost, so a small severity.
- near_miss-5-7-147 2:27.7 (#25 alfredebbers sev 5, medium confidence): Failed take-out: moved into a car alongside. alfredebbers moved 3.2 m towards Jakub, who was alongside (2.1 m overlap); Jakub braked fully and put four wheels off, 47 km/h slower than normal. Judged as if it had hit: a car pushed off the track.
- unsafe_rejoin-6-3-263 4:23.3 (#9 zynwav sev 3, medium confidence): Unsafe rejoin. zynwav rejoined at 84 km/h after 6 s off with NEX arriving at 176 km/h; NEX passed 0.5 m away. No contact and no time lost, so a small severity.

## 2026-11-25_20-17-45_Mexico
44 contact incidents, 70 no-contact candidates: 30 fault, 4 both, 1 racing incident, 79 none.

| Driver | Points |
|---|---|
| #85 thomas_opjo | -19.0 |
| #21 JrNeymar2009 | -9 |
| #21 EthanMoonski | -8 |
| #13 Jakubm18_F1 | -6 |
| #13 khr138183 | -5.5 |
| Car #2 (Ferrari '26, Norwegian) | -5 |
| #8 Stepino81 | -3.5 |
| #2 jayferr1269 | -3 |
| #58 NEX | -3 |
| #21 Chushi | -3 |
| #19 Danie119 | -3 |
| #19 toni2608 | -1.0 |
| #95 Fentzy | -1.0 |
| #8 ItzH1ddegam1ng | -1.0 |
| #83 Outdoorflame83 | -0.5 |

- n1 0:15.4 (#2 jayferr1269 sev 4, #58 NEX sev 4, #21 Chushi sev 4, medium confidence): Three wide on the run to T2, nobody gave room. Lap 1, three wide on the run to T2: NEX was alongside both jayferr's Ferrari and Chushi (1.2-2.2 m overlap) and none of the three gave the others a car's width; jayferr spun, went off 5.5 s and lost 14 s and P3->P21.
- n2 0:18.6 (#21 EthanMoonski sev 6, medium confidence): Rejoined into a car alongside. Lap 1 T2-T3: ItzH's early brushes cost nobody time. On the T3 exit Ethan came back from 1.75 s off track and moved 3.2 m beyond his line into ItzH, who was alongside (4.4 m overlap); ItzH lost 11.8 s. Rejoining safely is the rejoiner's job.
- n3 0:20.4 (#13 khr138183 sev 2, #19 toni2608 sev 2, medium confidence): Light touch: inside car moved across into the car alongside. Light contact that nobody really felt, but the numbers show a wrong move: M4 inside car moved across into the car alongside (2.7 m); M1 ran into the car ahead (best overlap -0.2 m, closing 26 km/h). Small severity only.
- n4 0:22.7 (Car #2 (Ferrari '26, Norwegian) sev 1, medium confidence): Light touch: inside car moved across into the car alongside. Light contact that nobody really felt (Car #2 (Ferrari '26, Norwegian) lost 0.7 s), but the numbers show a wrong move: M4 inside car moved across into the car alongside (1.4 m). Small severity only.
- n5 0:24.3 (#8 Stepino81 sev 2, medium confidence): Rejoined into a car alongside. Lap 1 T3 exit: Stepino came back from 1.5 s off track into Fentzy, who was alongside (4.8 m). Only Stepino lost time (1.5 s), so a small severity.
- n8 0:34.1 (#21 JrNeymar2009 sev 6, high confidence): Braked too late into the cars ahead. Lap 1 into T4 JrNeymar came from 8 m back at 320 km/h (closing 24 km/h), brushed Stepino and then, braking hard and 1.4 m beyond his line, hit Ethan without ever being alongside (0.3 m); Stepino, Ethan and Lars all spun (8.5 / 4.6 / 9.4 s). Lars's touch on the spinning Ethan is the aftermath.
- n9 0:34.8 (#95 Fentzy sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt (#95 Fentzy lost 0.5 s), but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.5 m, closing 15 km/h). Small severity only.
- n11 0:37.2 (#85 thomas_opjo sev 2, medium confidence): Braked early and moved across a car alongside. Into T4 thomas braked 73% earlier than his own laps and moved 1.8 m beyond his line towards the hidden Ferrari, which was coming alongside; only thomas lost time (1.3 s), so a small severity.
- n14 0:45.6 (#13 Jakubm18_F1 sev 1, #85 thomas_opjo sev 1, medium confidence): Light touch: car behind rejoined into the other car. Light contact that nobody really felt (#85 thomas_opjo lost 0.4 s), but the numbers show a wrong move: M7 car behind rejoined into the other car; M3 turned in too early on a car alongside (1.9 m beyond its line); M4 inside car moved across into the car alongside (4.8 m). Small severity only.
- n16 1:07.1 (#19 toni2608 sev 2, medium confidence): Light touch: inside car moved across into the car alongside. Light contact that nobody really felt (#95 Fentzy lost 0.7 s; #19 toni2608 lost 0.5 s), but the numbers show a wrong move: M4 inside car moved across into the car alongside (1.3 m). Small severity only.
- n19 1:43.0 (#13 Jakubm18_F1 sev 1, medium confidence): Light touch: not alongside enough. Light contact that nobody really felt, but the numbers show a wrong move: M2 not alongside enough (1.5 m overlap at turn-in, needs 2.5). Small severity only.
- n20 1:58.8 (#21 Chushi sev 1, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.7 m, closing 6 km/h). Small severity only.
- n21 1:59.7 (#21 JrNeymar2009 sev 1, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.8 m, closing 9 km/h). Small severity only.
- n22 2:01.9 (#95 Fentzy sev 2, medium confidence): Not alongside, tapped the car ahead and spun. At the T6 apex Fentzy, not alongside (-0.7 m, closing 11 km/h), tapped Hamish, started sliding (10 deg) and was clipped by Outdoorflame; Fentzy spun and lost 7.3 s, Hamish nothing. Outdoorflame's touch on a car already sliding in front of him is the aftermath.
- n24 2:27.7 (#21 JrNeymar2009 sev 1, medium confidence): Light touch: inside car moved across into the car alongside. Light contact that nobody really felt, but the numbers show a wrong move: M4 inside car moved across into the car alongside (3.1 m). Small severity only.
- n25 2:33.7 (#21 JrNeymar2009 sev 3, low confidence): Ran into the car ahead. At the T9 apex Jakub nudged JrNeymar (2 km/h) and JrNeymar then ran into Danie from behind (-0.6 m, closing 8 km/h); Danie lost 0.6 s and two places.
- n26 2:44.9 (#85 thomas_opjo sev 2, medium confidence): Lost the car into a car alongside. At the T9 apex thomas, braking far harder than on his own laps (1.0 vs 0.3), lost the car (34 deg) and slid 4.6 m beyond his line into Stepino; thomas spun, Stepino lost only 0.2 s.
- n27 3:09.8 (#85 thomas_opjo sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap 0.2 m, closing 35 km/h). Small severity only.
- n28 3:18.2 (#83 Outdoorflame83 sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.2 m, closing 20 km/h). Small severity only.
- n29 3:18.4 (#85 thomas_opjo sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.4 m, closing 20 km/h). Small severity only.
- n30 3:34.4 (#85 thomas_opjo sev 6, high confidence): Squeezed a car alongside at the apex. At the T4 apex Stepino was alongside (2.2 m) and thomas moved 1.7 m beyond his line towards him with 2.9 m to spare on his other side; Stepino went off and lost 13.4 s.
- n31 3:43.0 (#83 Outdoorflame83 sev 1, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -1.4 m, closing 8 km/h). Small severity only.
- n32 4:30.6 (#19 Danie119 sev 4, medium confidence): Moved across on the straight. On the straight Danie moved 1.8 m beyond his line into Jakub, who was fully alongside (4.7 m) with under 1 m left; with Danie on his line there is no touch (+1.5 m). Both lost 1.2-1.7 s.
- n33 4:37.2 (racing incident, low confidence): Three cars at the T4 apex. At the T4 apex Ethan, just ahead, came across Jakub's nose and Danie then tapped Jakub; losses only 0.6-1.0 s and the numbers do not show one clear wrong move.
- n34 4:37.4 (#85 thomas_opjo sev 4, medium confidence): Late block on the straight. Stepino was closing at 37 km/h (2.4 m behind 0.2 s before) and thomas moved 5.5 m across (3.5 m beyond his line) in front of him; with thomas on his line there is no touch (+4.5 m). Both lost 0.7-0.8 s.
- n35 4:59.1 (#85 thomas_opjo sev 4, #8 Stepino81 sev 4, medium confidence): Not alongside enough + turned in on him. At the T3 apex thomas went for the inside with only 0.9 m overlap at turn-in and no room left (0.05 m), and Stepino came 1.0 m off his line towards him; both went off (2.3 / 1.5 s). Both were too eager for the place.
- n36 5:01.3 (#50 DevilDriver2396 sev 1, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt (#50 DevilDriver2396 lost 0.3 s), but the numbers show a wrong move: M1 ran into the car ahead (best overlap -1.0 m, closing 9 km/h). Small severity only.
- n38 5:15.8 (#85 thomas_opjo sev 4, medium confidence): Braked too late into the car ahead. Into T4 thomas closed 29 km/h on Stepino, never alongside (-0.1 m), braking twice as hard as on his own laps and already sliding; he hit Stepino (off 0.25 s) and spun himself. His third touch on Stepino from behind.
- n40 5:48.1 (Car #2 (Ferrari '26, Norwegian) sev 5, high confidence): Ran into the car ahead under braking. Into T4 the hidden Ferrari #2 closed on Hamish, never alongside (-0.2 m), and tapped him under braking; Hamish lost 6.2 s.
- n41 5:49.8 (#8 ItzH1ddegam1ng sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.2 m, closing 15 km/h); M1 ran into the car ahead (best overlap -1.4 m, closing 9 km/h). Small severity only.
- n42 5:51.6 (#70 kintune zenko sev 1, medium confidence): Light touch: not alongside enough. Light contact that nobody really felt (#70 kintune zenko lost 0.3 s), but the numbers show a wrong move: M2 not alongside enough (-3.0 m overlap at turn-in, needs 2.5). Small severity only.
- n43 6:05.4 (#13 khr138183 sev 5, medium confidence): Clipped the car ahead on the straight. On the straight khr, not alongside (-0.2 m, 0.6 m to the side), clipped NEX's rear at 236 km/h; NEX spun and lost 11 s and P4->P8, khr went off and retired. Without overlap the car ahead owns its line.
- n44 6:11.6 (#8 ItzH1ddegam1ng sev 2, medium confidence): Tap from behind on the straight. ItzH closed 29 km/h on Stepino on the straight and tapped him (no overlap); Stepino lost no time, so a small severity.
- near_miss-15-18-261 4:21.5 (#13 Jakubm18_F1 sev 4, low confidence): Failed take-out: moved into a car alongside. Jakub moved 2.9 m towards Danie, who was alongside (1.5 m); Danie had to brake (+0.43), put a wheel off and was 25 km/h slower than normal. Judged as if it had hit.
- near_miss-15-18-370 6:10.8 (#13 Jakubm18_F1 sev 4, low confidence): Failed take-out: moved into a car alongside. Jakub moved 3.9 m towards Danie, who was alongside (3.2 m) and had to move 2.5 m away and brake (+0.38), 27 km/h slower than normal; they passed 0.3 m apart. Judged as if it had hit.

## 2026-11-25_20-33-07_Jeddah
37 contact incidents, 70 no-contact candidates: 28 fault, 3 both, 1 racing incident, 75 none.

| Driver | Points |
|---|---|
| #58 NEX | -15.5 |
| #8 ItzH1ddegam1ng | -9 |
| #13 khr138183 | -6 |
| #21 EthanMoonski | -4 |
| #2 jayferr1269 | -4 |
| Car #2 (Ferrari '26, Norwegian) | -3.5 |
| #21 Chushi | -3 |
| #85 thomas_opjo | -3 |
| #20 QDR_SHW1KS | -1 |
| #13 Jakubm18_F1 | -1 |
| #3 TTV/GreMi_Gaming | -1 |
| #8 Stepino81 | -1 |
| #95 Fentzy | -0.5 |
| #28 Aston Martin '26 #28 | -0.5 |
| #15 SSL Grimes44 | -0.5 |
| #21 [ET8] Hamish | -0.5 |

- n3 0:09.7 (#58 NEX sev 4, medium confidence): Squeezed a car alongside at the apex. At the T1 apex on lap 1 the hidden Aston #28 was alongside (1.8-2.4 m) with no road left and NEX came 2.2 m off his line towards him; the Aston went off for 1.75 s and lost 1.25 s and P13->P16. The earlier NEX/Jakub brush cost little.
- n5 0:20.0 (#21 Chushi sev 4, #58 NEX sev 3, low confidence): Hit the car ahead + rejoined into a car. Lap 1 into T2 Chushi came from 9 m back closing 26 km/h, never alongside and already sliding, and hit jayferr at the apex (0.55 s, a place). On the T2 exit NEX came back from 1 s off track and moved 1.4 m beyond his line into Chushi, who lost 1.1 s. The Ferrari's tap on Chushi is the aftermath.
- n6 0:21.9 (#85 thomas_opjo sev 4, medium confidence): Moved across a car alongside. Into T2 thomas was passing the hidden Aston #28, which was still alongside (3.5 m), and moved 2.2 m beyond his line towards it; the Aston went off for 2 s and lost a place.
- n7 0:22.4 (#21 EthanMoonski sev 4, high confidence): Rejoined into a car alongside. On the T2 exit Ethan came back from 1.5 s off track and moved 1.9 m beyond his line into Stepino, who was fully alongside (5 m); Stepino lost 1.9 s.
- n8 0:27.6 (#20 QDR_SHW1KS sev 1, #95 Fentzy sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.2 m, closing 20 km/h); M1 ran into the car ahead (best overlap -1.0 m, closing 8 km/h); M1 ran into the car ahead (best overlap -0.5 m, closing 6 km/h). Small severity only.
- n9 0:27.7 (Car #2 (Ferrari '26, Norwegian) sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.2 m, closing 13 km/h). Small severity only.
- n10 0:33.8 (#28 Aston Martin '26 #28 sev 2, medium confidence): Moved across into a car alongside. At the T3 apex on lap 1 the hidden Aston #28 moved 4.2 m beyond his line into GreMi, who was alongside; GreMi lost only 0.4 s, so a small severity.
- n11 0:36.1 (#58 NEX sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap 0.1 m, closing 22 km/h). Small severity only.
- n12 0:40.2 (#13 Jakubm18_F1 sev 3, low confidence): Moved across on the straight. On the straight jayferr was passing Jakub (2 m overlap) and Jakub came 0.8 m off his line towards him; with Jakub on his line there is no touch (+0.8 m). jayferr lost 1.3 s.
- n13 0:44.4 (Car #2 (Ferrari '26, Norwegian) sev 4, medium confidence): Moved across a car alongside at the apex. At the T4 apex jayferr was alongside (2.7 m) and the hidden Ferrari #2 moved 3.0 m beyond his line towards him; with the Ferrari on his line there is no touch (+2.5 m). jayferr lost 1.3 s and P10->P13.
- n14 0:45.2 (#58 NEX sev 6, high confidence): Not alongside enough into T4. Into T4 NEX came up the inside late (-1.4 m at 1 s, 0.6 m at turn-in, 2.3 m only at the touch) with 0.65 m left; Jakub stayed on his line and they crashed: Jakub lost 22.6 s, NEX 8 s.
- n16 0:52.4 (racing incident, medium confidence): Caught a car that was already sliding. khr was already sliding (15 deg) and 24% under his normal apex speed at T5 when Kegis, closing 21 km/h, caught him; khr spun and lost 6.5 s. A mistake ahead that the car behind could hardly avoid.
- n17 1:12.5 (#15 SSL Grimes44 sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap 0.3 m, closing 24 km/h); M6b possible late block (front moved 1.0 m, closing 24 km/h): check. Small severity only.
- n18 1:19.9 (#8 ItzH1ddegam1ng sev 1, medium confidence): Light touch: moved across on a straight into a car alongside. Light contact that nobody really felt, but the numbers show a wrong move: M6 moved across on a straight into a car alongside (1.5 m). Small severity only.
- n21 1:29.2 (#15 SSL Grimes44 sev 1, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt (#8 ItzH1ddegam1ng lost 0.8 s; #15 SSL Grimes44 lost 0.9 s), but the numbers show a wrong move: M1 ran into the car ahead (best overlap 0.2 m, closing 6 km/h). Small severity only.
- n22 1:30.4 (#13 khr138183 sev 4, #2 jayferr1269 sev 3, low confidence): Not alongside + moved off his line into him. At the T7 apex khr had dropped back from alongside (2.6 m 1 s before, -0.2 m at the touch) but kept his nose in, while jayferr moved 2.2 m beyond his line towards him; with jayferr on his line there is no touch (+2.5 m). jayferr lost 7.7 s. Both could easily have avoided it.
- n24 1:40.8 (#20 QDR_SHW1KS sev 3, medium confidence): Tap from behind under braking. Into T1 QDR closed 9 km/h on Hamish without overlap and tapped him; Hamish lost 0.6 s and a place.
- n26 2:38.6 (Car #2 (Ferrari '26, Norwegian) sev 1, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.2 m, closing 9 km/h); M1 ran into the car ahead (best overlap 0.9 m, closing 5 km/h). Small severity only.
- n27 3:01.7 (#13 khr138183 sev 4, medium confidence): Not alongside, sliding into the car ahead. khr, not alongside at turn-in (-0.1 m) and sliding 18 deg into T7, hit the hidden Ferrari #2 and then spun; GreMi and the hidden Aston clipped the spinning car (aftermath). Losses 0.5-1.0 s for the others.
- n28 3:29.5 (#3 TTV/GreMi_Gaming sev 1, medium confidence): Light touch: not alongside enough. Light contact that nobody really felt (Car #2 (Ferrari '26, Norwegian) off 0.5 s), but the numbers show a wrong move: M2 not alongside enough (-3.3 m overlap at turn-in, needs 2.5). Small severity only.
- n29 4:16.7 (#21 [ET8] Hamish sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.0 m, closing 17 km/h). Small severity only.
- n30 4:51.5 (#3 TTV/GreMi_Gaming sev 3, medium confidence): Turned in on a car alongside. Into T1 the hidden Ferrari #2 was alongside on the inside (2.5 m, ahead 2 s before) and GreMi moved 3.4 m beyond his line towards him while braking; only GreMi lost time (6.6 s), so a lower severity.
- n31 5:00.8 (#58 NEX sev 4, high confidence): Ran into the car ahead on the exit. On the T1 exit NEX, never alongside (-0.1 m), closed 7 km/h into GreMi's rear; GreMi went off for 0.5 s and lost 0.9 s.
- n32 5:49.6 (#8 ItzH1ddegam1ng sev 3, low confidence): Late moves in front of closing cars. On the run to T6 ItzH moved 3.2 m across in front of the hidden Aston (tap, 0.4 s lost) and then 3.4 m across as khr closed at 27 km/h, who hit him: two late moves in front of faster cars.
- n33 6:07.3 (#8 ItzH1ddegam1ng sev 1, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap 0.1 m, closing 4 km/h). Small severity only.
- n34 6:27.4 (#8 ItzH1ddegam1ng sev 5, high confidence): Ran into the car ahead at the apex. At the T1 apex ItzH, never alongside (-1.2 to -2.3 m), closed 16 km/h into khr, who was a little loose but on his line; khr spun and lost 2.2 s and two places.
- n35 7:22.0 (#15 SSL Grimes44 sev 1, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap 0.0 m, closing 5 km/h). Small severity only.
- n36 7:31.5 (#95 Fentzy sev 1, medium confidence): Light touch: inside car moved across into the car alongside. Light contact that nobody really felt, but the numbers show a wrong move: M4 inside car moved across into the car alongside (1.5 m). Small severity only.
- unsafe_rejoin-0-19-25 0:25.5 (#8 Stepino81 sev 3, low confidence): Unsafe rejoin. Stepino rejoined at 163 km/h with Grimes 9 m behind at 231 km/h; they passed 0.6 m apart. No contact or time lost, so a small severity (rejoining safely is the rejoiner's job, even after being pushed off).
- unsafe_rejoin-3-11-25 0:25.5 (#21 EthanMoonski sev 3, medium confidence): Unsafe rejoin. Ethan rejoined after 4.5 s off at 135 km/h, 4 m in front of Jakub at 213 km/h; they passed 0.4 m apart. No contact, so a small severity.
- weave-9-1-62 1:02.8 (#2 jayferr1269 sev 4, low confidence): Weaving in front of a close car. jayferr changed direction three times with GreMi 8 m behind on the straight: weaving to break the tow is reckless even without contact.
- weave-14-13-467 7:47.2 (#8 ItzH1ddegam1ng sev 4, low confidence): Weaving in front of a close car. ItzH changed direction three times with khr 5 m behind on the straight: weaving in front of a close car is reckless even without contact.

## 2026-11-28_14-19-06_Melbourne
5 contact incidents, 10 no-contact candidates: 4 fault, 2 both, 0 racing incident, 9 none.

| Driver | Points |
|---|---|
| #15 vanderdeured | -6.5 |
| #2 jayferr1269 | -5 |
| #86 Overfast-_ | -5 |
| #62 KLI_DAGOON | -5 |
| #21 EthanMoonski | -3 |
| #3 TTV/GreMi_Gaming | -0.5 |

- n2 1:03.7 (#15 vanderdeured sev 2, #3 TTV/GreMi_Gaming sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt (#15 vanderdeured lost 0.3 s; #3 TTV/GreMi_Gaming lost 0.3 s), but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.5 m, closing 6 km/h); M1 ran into the car ahead (best overlap -0.6 m, closing 16 km/h). Small severity only.
- n3 1:46.7 (#2 jayferr1269 sev 5, #15 vanderdeured sev 5, medium confidence): Not alongside enough + braked where nobody brakes. On the run to T6 jayferr went for the pass closing 21 km/h without being alongside (0.1 m overlap, -1.0 m just before) and should have backed out, while vanderdeured braked (0.65) where nobody brakes; jayferr spun and lost 3 s.
- n4 4:53.7 (#86 Overfast-_ sev 5, high confidence): Ran into the car ahead. Into T10 Overfast was never alongside (-0.4 m, -1.9 m just before), closed 10 km/h with no room on his side and hit the leader Stepino, who was on his line; both spun, Stepino lost 7.4 s and P1->P4.
- n5 5:39.3 (#62 KLI_DAGOON sev 5, high confidence): Ran into the car ahead into T1. Into T1 KLI_DAGOON was not alongside (-0.25 m, -1.6 m just before), closed 17 km/h and came 0.9 m off his line towards Overfast; Overfast went off for 1.5 s and lost 2.9 s.
- unsafe_rejoin-1-4-118 1:58.3 (#15 vanderdeured sev 3, low confidence): Unsafe rejoin. vanderdeured rejoined at 157 km/h with KLI_DAGOON arriving at 193 km/h, who had to steer away hard (0.96); no contact, no time lost, so a small severity.
- weave-0-5-364 6:04.4 (#21 EthanMoonski sev 4, low confidence): Weaving in front of a close car. Ethan changed direction five times with GreMi 6 m behind: weaving in front of a close car is reckless even without contact.

## 2026-11-28_14-36-53_Abu_Dhabi
23 contact incidents, 16 no-contact candidates: 13 fault, 0 both, 2 racing incident, 24 none.

| Driver | Points |
|---|---|
| #2 ella5365 | -17.0 |
| #62 KLI_DAGOON | -6.5 |
| #13 SRSRawer | -3.5 |
| #3 TTV/GreMi_Gaming | -0.5 |
| #20 QDR_SHW1KS | -0.5 |

- n3 0:24.7 (#3 TTV/GreMi_Gaming sev 2, medium confidence): Not alongside enough, only himself hurt. Lap 1 T2: GreMi came up the inside without being alongside at turn-in (-1.6 m) and 1.6-2.5 m beyond his line towards Ethan; only GreMi lost out (0.5 s, off 1 s, a place), Ethan lost 0.1 s. Small severity.
- n4 0:25.0 (#13 SRSRawer sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt (#15 vanderdeured lost 0.4 s), but the numbers show a wrong move: M1 ran into the car ahead (best overlap 0.6 m, closing 10 km/h). Small severity only.
- n6 0:46.8 (#13 SRSRawer sev 4, high confidence): Ran wide on the exit into a car alongside. On the T3 exit SRSRawer, on the inside with vanderdeured fully alongside (4.0 m), ran 2.0 m beyond his line towards him instead of taking the wider line; vanderdeured went off and lost 0.8 s and a place.
- n8 2:46.4 (#13 SRSRawer sev 1, medium confidence): Light touch: not alongside enough. Light contact that nobody really felt, but the numbers show a wrong move: M2 not alongside enough (0.7 m overlap at turn-in, needs 2.5). Small severity only.
- n9 3:10.1 (#20 QDR_SHW1KS sev 2, low confidence): Moved towards a car alongside. On the run to T2 QDR came 0.6 m off his line towards Outdoorflame, who was alongside (1.8 m); with QDR on his line there is no touch. Outdoorflame lost only 0.2 s but also the lead. Small severity.
- n10 3:40.7 (#62 KLI_DAGOON sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -1.9 m, closing 15 km/h). Small severity only.
- n12 4:57.6 (#62 KLI_DAGOON sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap 0.4 m, closing 27 km/h). Small severity only.
- n13 4:59.4 (racing incident, medium confidence): Side by side on the exit. On the T3 exit Outdoorflame (on his normal line) came across as QDR dropped from alongside (3.3 -> 0.5 m); QDR lost 0.8 s, no place. Neither left his line.
- n15 5:08.9 (#2 ella5365 sev 6, high confidence): Ran into the car ahead at high speed. ella5365 closed 28 km/h from behind (-1.9 m, never alongside) into the T3 apex and hit jayferr, who spun and lost 3.4 s and P8->P11. High closing speed.
- n16 5:31.0 (#2 ella5365 sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.1 m, closing 17 km/h). Small severity only.
- n18 5:43.1 (#2 ella5365 sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.2 m, closing 18 km/h). Small severity only.
- n20 6:37.7 (#62 KLI_DAGOON sev 5, medium confidence): Late move under braking. Into T3 KLI_DAGOON moved 2.9 m beyond his line under full braking towards ella5365, who was alongside (0.7-1.9 m); ella lost 1 s and two places. A late move across under braking.
- n21 6:42.8 (racing incident, low confidence): Barely alongside on the exit. On the T3 exit KLI_DAGOON was barely alongside on the inside (0.8-1.2 m) and steered away, vanderdeured stayed on his line; both lost about 0.6 s.
- n22 6:52.4 (#62 KLI_DAGOON sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap 0.5 m, closing 12 km/h). Small severity only.
- n23 6:59.8 (#2 ella5365 sev 6, medium confidence): Ran wide on the exit into a car alongside. On the T4 exit the two were fully alongside (4.0 m); ella5365 on the inside came 0.6-0.7 m off his line towards KLI_DAGOON (ella on his line: no touch, +0.8 m; KLI on his line: still a touch). Both lost about 10 s.

## 2026-11-28_14-59-56_Las_Vegas
32 contact incidents, 33 no-contact candidates: 16 fault, 3 both, 2 racing incident, 44 none.

| Driver | Points |
|---|---|
| #15 vanderdeured | -5.5 |
| #8 Stepino81 | -4.5 |
| #38 NXS Senpaioza | -4.5 |
| #20 QDR_SHW1KS | -3 |
| #21 EthanMoonski | -1.5 |
| #2 jayferr1269 | -1 |
| #69 GodRichardfalamo | -0.5 |
| #3 TTV/GreMi_Gaming | -0.5 |

- n1 0:08.0 (#8 Stepino81 sev 4, medium confidence): Dive from too far back into T2. Lap 1 into T2 Stepino came from 3 m behind at turn-in (closing 38 km/h, braking 33% later than his own laps) and moved 2.4-5 m beyond his line into CryWoLi, who lost a place. A dive like that counts the same whatever the outcome.
- n2 0:08.9 (#13 SRSRawer sev 1, #21 EthanMoonski sev 2, medium confidence): Light touch: inside car moved across into the car alongside. Light contact that nobody really felt, but the numbers show a wrong move: M4 inside car moved across into the car alongside (3.2 m); M1 ran into the car ahead (best overlap -0.2 m, closing 18 km/h); M1 ran into the car ahead (best overlap -0.3 m, closing 16 km/h). Small severity only.
- n3 0:13.9 (#50 DevilDriver2396 sev 1, medium confidence): Light touch: inside car moved across into the car alongside. Light contact that nobody really felt, but the numbers show a wrong move: M4 inside car moved across into the car alongside (1.9 m). Small severity only.
- n4 0:14.3 (#69 GodRichardfalamo sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt (#69 GodRichardfalamo lost 0.5 s), but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.1 m, closing 16 km/h); M6b possible late block (front moved 3.0 m, closing 16 km/h): check. Small severity only.
- n5 0:28.9 (#38 NXS Senpaioza sev 4, #15 vanderdeured sev 5, low confidence): Not alongside enough + ran in from far back. Lap 1 into T4 Senpaioza was not quite alongside at turn-in (1.8 m, needs 2.5) and drifted 0.9 m beyond his line into GodRichardfalamo, who lost 4.7 s and seven places. At the apex vanderdeured came from 9 m back 1 s before, closing 30 km/h, and hit Senpaioza (1.3 s lost).
- n6 0:30.1 (#3 TTV/GreMi_Gaming sev 2, medium confidence): Light touch: not alongside enough. Light contact that nobody really felt (#3 TTV/GreMi_Gaming lost 0.5 s), but the numbers show a wrong move: M2 not alongside enough (-1.6 m overlap at turn-in, needs 2.5); M4 inside car moved across into the car alongside (3.1 m). Small severity only.
- n7 0:31.2 (#2 jayferr1269 sev 3, medium confidence): Not alongside, tapped the car ahead. Lap 1 T4 apex: jayferr was not alongside (-0.2 m, -3.5 m just before), closed 19 km/h and tapped KLI_DAGOON, who was on his line; jayferr spun (11.4 s), KLI lost 0.75 s.
- n8 0:38.5 (#8 Stepino81 sev 1, medium confidence): Light touch: turned in too early on a car alongside. Light contact that nobody really felt (#69 CryWoLi lost 0.4 s), but the numbers show a wrong move: M3 turned in too early on a car alongside (0.7 m beyond its line). Small severity only.
- n11 0:47.5 (#15 vanderdeured sev 2, #38 NXS Senpaioza sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt (#15 vanderdeured lost 0.6 s), but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.6 m, closing 12 km/h); M1 ran into the car ahead (best overlap -0.6 m, closing 19 km/h). Small severity only.
- n12 1:02.5 (#38 NXS Senpaioza sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.9 m, closing 12 km/h). Small severity only.
- n14 1:31.6 (#38 NXS Senpaioza sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.2 m, closing 10 km/h). Small severity only.
- n15 2:54.4 (#21 EthanMoonski sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap 0.2 m, closing 13 km/h); M6b possible late block (front moved 1.8 m, closing 13 km/h): check. Small severity only.
- n16 2:59.4 (#8 Stepino81 sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.6 m, closing 11 km/h). Small severity only.
- n17 3:19.0 (#21 EthanMoonski sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.7 m, closing 14 km/h); M6 moved across on a straight into a car alongside (1.1 m). Small severity only.
- n21 4:11.6 (#8 Stepino81 sev 2, medium confidence): Moved across a car alongside, small. At the T7 apex Stepino, on the inside, came 1.7 m beyond his line into CryWoLi, who was alongside (3.8 m); both lost about 0.5 s.
- n22 4:15.3 (#3 TTV/GreMi_Gaming sev 1, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt (#13 SRSRawer lost 0.4 s), but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.4 m, closing 3 km/h). Small severity only.
- n23 4:19.3 (#8 Stepino81 sev 2, medium confidence): Moved across on the straight, small. On the straight Stepino moved 1.6 m beyond his line into Ethan, who was alongside (2.7 m); only Stepino lost out (two places).
- n24 4:50.1 (racing incident, medium confidence): Moving back to the racing line as a car closes. On the straight Ethan moved back to the racing line (2.9 m) as Senpaioza closed 17 km/h without being alongside (-0.1 m): Senpaioza should have backed out and Ethan could have left more space. Ethan lost 0.5 s.
- n26 5:30.3 (#21 EthanMoonski sev 1, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.8 m, closing 6 km/h). Small severity only.
- n31 6:58.2 (racing incident, medium confidence): Side by side, neither left his line. Senpaioza and CryWoLi were side by side from T5 to T6 (2.7-4 m); both stayed near their lines (-0.1 / -0.8 m) and neither line avoids the touch. Senpaioza lost 1.1 s and a place.
- near_miss-5-2-195 3:15.5 (#20 QDR_SHW1KS sev 4, low confidence): Failed take-out: moved into a car alongside. QDR moved 2.5 m towards Outdoorflame, who was alongside (1.8 m) and had to steer away (0.62); no contact and no time lost. Judged as a light side hit.

## 2026-11-28_15-18-50_Losail
26 contact incidents, 50 no-contact candidates: 17 fault, 3 both, 4 racing incident, 52 none.

| Driver | Points |
|---|---|
| #2 Prijo_1926 | -19 |
| #8 Stepino81 | -8 |
| #62 KLI_DAGOON | -5.5 |
| #15 vanderdeured | -5.5 |
| #69 CryWoLi | -5 |
| #21 EthanMoonski | -5 |
| #50 DevilDriver2396 | -3 |
| #69 GodRichardfalamo | -2 |
| #2 jayferr1269 | -1.5 |
| #34 Enaif_Qadr | -1.5 |
| #38 NXS Senpaioza | -1 |
| #2 ReekyStingray56 | -0.5 |

- n3 0:10.1 (#8 Stepino81 sev 4, high confidence): Moved across under braking into a car alongside. Into T1 on lap 1 Stepino moved 4.9 m beyond his line under braking towards GreMi, who was fully alongside (4.5 m) with no room left; with Stepino on his line there is no touch (+2.3 m). GreMi was pushed wide and lost two places.
- n4 0:11.0 (#62 KLI_DAGOON sev 5, #15 vanderdeured sev 5, medium confidence): Braked too late + turned in late. Into T1 KLI_DAGOON came from 3.6 m back closing 41 km/h and braked too late, while vanderdeured turned in 2.3 m beyond his line across him; KLI spun (7.1 s, also brushing Ethan) and vanderdeured spun.
- n5 0:12.3 (#69 GodRichardfalamo sev 1, medium confidence): Light touch: inside car moved across into the car alongside. Light contact that nobody really felt, but the numbers show a wrong move: M4 inside car moved across into the car alongside (3.4 m). Small severity only.
- n6 0:13.2 (#8 Stepino81 sev 5, medium confidence): Moved across a car alongside. On the run to T2 Stepino moved 4.0 m across (0.7 m beyond his line) into ReekyStingray56, who was alongside (4.0 m); Reeky slid 30 deg and lost 2.3 s and P7->P14. jayferr's tap on the sliding Reeky is the aftermath.
- n7 0:19.4 (#2 Prijo_1926 sev 3, #2 jayferr1269 sev 3, low confidence): Moved across + closed without overlap. At the T2 apex Prijo came 2.9 m beyond his line across jayferr (with Prijo on his line there is no touch), while jayferr, just back from an off and no longer alongside (-0.4 m), kept closing (10 km/h); jayferr lost 1.1 s and a place. Both could easily have avoided it.
- n8 0:22.9 (#69 CryWoLi sev 1, medium confidence): Light touch: moved across on a straight into a car alongside. Light contact that nobody really felt, but the numbers show a wrong move: M6 moved across on a straight into a car alongside (2.7 m). Small severity only.
- n9 0:23.3 (#2 jayferr1269 sev 2, high confidence): Rejoined into a car alongside. jayferr came back from 2.25 s off track into Ethan, who was alongside (4.6 m); only jayferr lost out (1.0 s, four places), so a small severity.
- n10 0:24.5 (#34 Enaif_Qadr sev 3, medium confidence): Rejoined into a car alongside. Enaif_Qadr came back from an off (0.5 s) and moved 1.1 m beyond his line into Senpaioza, who was alongside (2.2 m) and went off for 2 s, though he lost no time. Senpaioza's later brush with Ethan cost nothing.
- n11 0:30.6 (racing incident, low confidence): Brush on the exit. On the T3 exit Ethan brushed Prijo (barely measurable, closing 0 km/h, no room on his side); Prijo, just back from an off, lost 1.3 s and a place.
- n12 0:37.2 (#21 EthanMoonski sev 5, high confidence): Braked too softly into the car ahead. Into T5 Ethan was never alongside (-2.1 m just before), closed 27 km/h braking only 0.29 (field 0.5) and hit CryWoLi, who lost 1.5 s and two places.
- n13 0:38.0 (#34 Enaif_Qadr sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.6 m, closing 13 km/h). Small severity only.
- n15 0:40.4 (#69 CryWoLi sev 5, #2 Prijo_1926 sev 8, medium confidence): Rejoined without space + aggressive rejoin. On the T5 exit CryWoLi came back from 0.75 s off without space and Prijo, on his line, hit him: both could have avoided it. Then Prijo rejoined from 1.25 s off so aggressively onto the racing line that jayferr had no time to avoid him (jayferr lost 3.1 s).
- n16 0:46.5 (racing incident, low confidence): Lap 1 pack into T6. Lap 1 T6: four touches in the pack at 6-25 km/h closing; the touches cost little (0.5-0.9 s). CryWoLi's 3 s loss came on the straight after, where he drifted towards GodRichardfalamo, who was fully alongside with no room left.
- n17 0:58.6 (racing incident, medium confidence): Side by side onto the straight. vanderdeured and GodRichardfalamo side by side from T7 onto the straight (1.3-3 m); vanderdeured, with no room on his side, drifted 0.9 m in. Both lost about 1 s; no clear wrong move.
- n18 1:12.5 (racing incident, low confidence): Falling back from alongside after an off. vanderdeured, just back from an off and dropping back from alongside, touched Prijo, who had no room on his side; vanderdeured slid and lost 4.9 s, Prijo nothing. The data do not show one clear wrong move.
- n20 1:26.7 (#62 KLI_DAGOON sev 2, medium confidence): Ran into a slow car ahead. On the T11 exit KLI_DAGOON closed 38 km/h on vanderdeured, who was slow after his own off and steering away, and spun himself (10 s); vanderdeured lost 0.5 s. A slow car well ahead must be avoided; only KLI was really hurt, so a small severity.
- n21 1:52.0 (#15 vanderdeured sev 2, medium confidence): Moved towards a car alongside. On the run to T2 vanderdeured, alongside (3.1 m), moved 2.7 m towards Prijo with 0.55 m room on his side; only vanderdeured lost time (1.0 s).
- n22 3:04.5 (#50 DevilDriver2396 sev 1, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap 0.0 m, closing 5 km/h). Small severity only.
- n23 3:09.5 (#2 ReekyStingray56 sev 2, medium confidence): Light touch: inside car moved across into the car alongside. Light contact that nobody really felt, but the numbers show a wrong move: M4 inside car moved across into the car alongside (1.2 m). Small severity only.
- n24 4:11.0 (#3 TTV/GreMi_Gaming sev 1, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt (#3 TTV/GreMi_Gaming lost 0.3 s), but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.6 m, closing 4 km/h). Small severity only.
- n26 6:57.3 (#38 NXS Senpaioza sev 3, medium confidence): Tap from behind. On the run to T12 Senpaioza closed 21 km/h on Overfast without overlap and tapped him; Overfast lost 0.3 s and a place.
- unsafe_rejoin-12-7-30 0:30.7 (#69 GodRichardfalamo sev 3, medium confidence): Unsafe rejoin. GodRichardfalamo rejoined 4 m in front of vanderdeured (161 vs 180 km/h), who had to brake (+0.5); they passed 0.7 m apart. No contact, so a small severity.
- weave-0-2-56 0:56.5 (#50 DevilDriver2396 sev 4, low confidence): Weaving in front of a close car. Devil changed direction three times with Outdoorflame 6 m behind on lap 1: weaving in front of a close car is reckless even without contact.
- unsafe_rejoin-12-15-72 1:12.0 (#69 GodRichardfalamo sev 3, medium confidence): Unsafe rejoin. GodRichardfalamo rejoined 5 m in front of Prijo (216 vs 238 km/h), who had to steer away; they passed 0.2 m apart. No contact, so a small severity.

## 2026-11-28_15-37-25_Miami
48 contact incidents, 61 no-contact candidates: 31 fault, 4 both, 1 racing incident, 73 none.

| Driver | Points |
|---|---|
| #20 therealmford | -11 |
| #62 KLI_DAGOON | -6.5 |
| #50 DevilDriver2396 | -6.0 |
| #13 SRSRawer | -5 |
| #86 Overfast-_ | -3 |
| #2 ReekyStingray56 | -1.5 |
| #2 Prijo_1926 | -1.5 |
| #3 TTV/GreMi_Gaming | -1.5 |
| #83 Outdoorflame83 | -1.0 |
| #8 Stepino81 | -1 |
| #15 vanderdeured | -1.0 |
| #25 EliasHIF2010 | -1 |
| #34 Enaif_Qadr | -0.5 |
| #38 NXS Senpaioza | -0.5 |
| #2 jayferr1269 | -0.5 |

- n1 0:07.5 (#34 Enaif_Qadr sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.7 m, closing 10 km/h, braked 28% later than own laps). Small severity only.
- n2 0:09.1 (#13 SRSRawer sev 5, high confidence): Late dive, not alongside. Into T1 on lap 1 SRSRawer came from 13.8 m back, braked 29% later than his own laps, closed 35 km/h and was 2.5 m beyond his line towards jayferr1269 with only 0.5 m overlap; jayferr slid, lost 1.0 s and a place. He should have backed out.
- n4 0:09.5 (#62 KLI_DAGOON sev 4, #2 ReekyStingray56 sev 2, medium confidence): Braked too late + moved across. Into T1 on lap 1 KLI_DAGOON braked 23% later than his own laps and closed 23 km/h on the Mclaren #81 without being alongside; it lost 1.6 s and two places. Straight after, ReekyStingray56, only 1.1 m alongside, moved 1.2 m beyond his line into KLI; that touch cost less (Reeky 0.9 s, KLI 1.0 s).
- n7 0:20.0 (#2 Prijo_1926 sev 1, #38 NXS Senpaioza sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap 0.4 m, closing 19 km/h); M8 both moved toward each other side by side (2.6 / 1.8 m). Small severity only.
- n8 0:23.8 (#62 KLI_DAGOON sev 4, low confidence): Moved across a car alongside. On the run to T2 on lap 1 KLI_DAGOON moved 4.5 m across (2.0 m beyond his line) into ReekyStingray56, who was alongside (1.8 m) and stayed on his line; both spun (Reeky 1.2 s, KLI 2.6 s). The cars ahead were in trouble, but Reeky had nowhere to go and KLI could have stayed straight.
- n9 0:26.8 (#20 therealmford sev 4, high confidence): Not alongside, closed into the car ahead. On lap 1 on the run to T3 therealmford came from 8.2 m back, was only 0.34 m alongside, closed 21 km/h and was 2.0 m beyond his line towards the Mclaren #81, which lost 1.3 s.
- n10 0:29.5 (#83 Outdoorflame83 sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap 0.2 m, closing 11 km/h). Small severity only.
- n11 0:31.8 (#8 Stepino81 sev 1, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt (#3 TTV/GreMi_Gaming lost 0.3 s), but the numbers show a wrong move: M1 ran into the car ahead (best overlap 0.5 m, closing 5 km/h). Small severity only.
- n12 0:34.7 (#2 jayferr1269 sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt (#2 jayferr1269 lost 0.5 s), but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.1 m, closing 16 km/h). Small severity only.
- n13 0:50.0 (#83 Outdoorflame83 sev 2, medium confidence): Light touch: not alongside enough. Light contact that nobody really felt, but the numbers show a wrong move: M2 not alongside enough (-1.9 m overlap at turn-in, needs 2.5). Small severity only.
- n15 0:54.4 (#20 therealmford sev 6, high confidence): Hit the car ahead from far back. Into T5 on lap 1 therealmford arrived from 33 m back a second before, under full braking but too fast, and hit jayferr1269, who was on his line (0.1 m off); jayferr spun and lost 13.3 s and three places. therealmford spun and retired.
- n16 0:56.3 (racing incident, medium confidence): Side by side, both on line. At T5 KLI_DAGOON and the Mclaren #81 were well alongside (3.1-6.7 m) and both stayed on their lines; the Mclaren lost 2.0 s. Neither could easily avoid the squeeze.
- n17 1:01.9 (#13 SRSRawer sev 1, medium confidence): Light touch: not alongside enough. Light contact that nobody really felt (#8 Stepino81 lost 0.8 s; #13 SRSRawer lost 0.9 s), but the numbers show a wrong move: M2 not alongside enough (-3.9 m overlap at turn-in, needs 2.5). Small severity only.
- n18 1:07.3 (#15 vanderdeured sev 2, medium confidence): Moved across a car alongside. At the T8 apex on lap 1 vanderdeured moved 1.5 m beyond his line into Prijo_1926, who was alongside (2.8 m) with only 0.8 m room left; Prijo lost 0.85 s and a place. Small, lap 1.
- n19 1:08.0 (#3 TTV/GreMi_Gaming sev 1, medium confidence): Light touch: inside car moved across into the car alongside. Light contact that nobody really felt (#3 TTV/GreMi_Gaming lost 0.3 s), but the numbers show a wrong move: M4 inside car moved across into the car alongside (1.2 m). Small severity only.
- n22 1:42.3 (#3 TTV/GreMi_Gaming sev 1, medium confidence): Light touch: inside car moved across into the car alongside. Light contact that nobody really felt (#13 SRSRawer lost 0.3 s), but the numbers show a wrong move: M4 inside car moved across into the car alongside (1.8 m). Small severity only.
- n23 2:31.4 (#62 KLI_DAGOON sev 1, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.8 m, closing 7 km/h). Small severity only.
- n24 2:32.4 (#3 TTV/GreMi_Gaming sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.5 m, closing 22 km/h). Small severity only.
- n25 2:59.4 (#62 KLI_DAGOON sev 2, medium confidence): Closed into the car ahead. At T9 on lap 2 KLI_DAGOON came from 8 m back, closed 18 km/h and tapped vanderdeured twice before being alongside; vanderdeured lost 0.5 s and KLI spun himself. Small severity.
- n28 4:05.9 (#13 SRSRawer sev 1, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -1.3 m, closing 3 km/h). Small severity only.
- n29 4:10.1 (#2 ReekyStingray56 sev 1, medium confidence): Light touch: not alongside enough. Light contact that nobody really felt, but the numbers show a wrong move: M2 not alongside enough (1.6 m overlap at turn-in, needs 2.5). Small severity only.
- n30 4:16.7 (#25 EliasHIF2010 sev 1, low confidence): Not quite alongside at turn-in. At T9 on lap 3 EliasHIF2010 went for the inside with 1.9-2.3 m overlap (just short of the 2.5 m needed) and touched DevilDriver2396 twice; Devil lost the lead but no time, Elias lost 0.5 s. Very light.
- n32 5:14.3 (#2 Prijo_1926 sev 3, medium confidence): Ran into the car ahead. On the straight on lap 4 Prijo_1926 came from 7.5 m back and closed 29 km/h into ReekyStingray56 without being alongside; Reeky lost 0.3 s and a place.
- n34 5:24.2 (#15 vanderdeured sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt (#86 Overfast-_ lost 0.3 s; #15 vanderdeured lost 0.4 s), but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.2 m, closing 13 km/h). Small severity only.
- n38 6:15.6 (#50 DevilDriver2396 sev 1, medium confidence): Light touch: moved across on a straight into a car alongside. Light contact that nobody really felt (#50 DevilDriver2396 lost 0.4 s; #25 EliasHIF2010 lost 0.3 s), but the numbers show a wrong move: M6 moved across on a straight into a car alongside (2.9 m). Small severity only.
- n40 6:44.5 (#50 DevilDriver2396 sev 5, medium confidence): Moved across a car alongside + rejoined into a car. At T5 on the last lap DevilDriver2396 on the inside moved 3.0 m beyond his line into Outdoorflame83, who was fully alongside (4.2 m) and moving away; Outdoorflame went off for 2 s, lost 2.1 s and a place. Devil then came back from his own off and moved 2.3 m beyond his line into EliasHIF2010, who was alongside (4.3 m); Elias lost 0.4 s.
- n41 6:53.1 (#50 DevilDriver2396 sev 2, #83 Outdoorflame83 sev 1, low confidence): Turned in on a car alongside + tap from behind. Into T7 on the last lap DevilDriver2396 came 2.5 m beyond his line towards EliasHIF2010, who was alongside (3.7 m) and moving away; then Outdoorflame83, not alongside, tapped Elias at 8 km/h at the apex. Elias lost only 0.45 s, so small severities.
- n42 7:05.3 (#86 Overfast-_ sev 4, high confidence): Braked too late into the car ahead. At T5 on the last lap Overfast-_ braked 25% later than his own laps, was never alongside and closed 24 km/h on vanderdeured, who lost 1.2 s and a place.
- n43 7:14.6 (#2 ReekyStingray56 sev 1, #3 TTV/GreMi_Gaming sev 1, medium confidence): Light touch: not alongside enough. Light contact that nobody really felt (#3 TTV/GreMi_Gaming lost 0.4 s; #2 ReekyStingray56 lost 0.3 s), but the numbers show a wrong move: M2 not alongside enough (1.1 m overlap at turn-in, needs 2.5); M3 turned in too early on a car alongside (1.1 m beyond its line). Small severity only.
- n44 7:15.6 (#25 EliasHIF2010 sev 3, low confidence): Moved across in a three-wide fight. Three wide into T9 on the last lap: DevilDriver2396 in the middle with Outdoorflame83 outside and EliasHIF2010 inside (3.6-3.9 m overlap). Elias came 1.1 m beyond his line towards Devil, who had no room left; Devil dropped two places. Elias could have held his line.
- n45 7:25.3 (#50 DevilDriver2396 sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.1 m, closing 14 km/h). Small severity only.
- n46 7:40.5 (#86 Overfast-_ sev 1, medium confidence): Light touch: not alongside enough. Light contact that nobody really felt, but the numbers show a wrong move: M2 not alongside enough (0.0 m overlap at turn-in, needs 2.5); M4 inside car moved across into the car alongside (1.6 m). Small severity only.
- n48 8:01.1 (#8 Stepino81 sev 3, medium confidence): Late lunge, moved across. At T9 on the last lap Stepino81 was 2.0 m behind half a second before, arrived alongside closing 16 km/h and 1.9 m beyond his line towards KLI_DAGOON, who steered away (3.7 m) and lost the place.
- near_miss-15-14-27 0:27.0 (#2 ReekyStingray56 sev 3, low confidence): Unsafe rejoin across a car. Coming back from his spin on lap 1, ReekyStingray56 moved 11 m across the track towards the Mclaren #81, which had to brake (0.54) and steer away (0.8). He should have waited for the car to pass.
- unsafe_rejoin-12-15-123 2:03.7 (#2 Prijo_1926 sev 2, medium confidence): Unsafe rejoin. Prijo_1926 came back from an off 8 m ahead of ReekyStingray56 at a slower speed (115 vs 131 km/h), and Reeky had to brake (0.54). Small.
- unsafe_rejoin-1-16-358 5:58.1 (#3 TTV/GreMi_Gaming sev 3, low confidence): Unsafe rejoin. GreMi_Gaming rejoined from a standstill after 2 s off track and SRSRawer, arriving at 118 km/h, had to brake hard (0.81) and pass within 2 m.

## 2026-11-28_15-58-29_Hungaroring
36 contact incidents, 34 no-contact candidates: 21 fault, 3 both, 1 racing incident, 45 none.

| Driver | Points |
|---|---|
| #13 SRSRawer | -12.5 |
| #69 Ayrton_Senna109 | -2.5 |
| #69 CryWoLi | -2.5 |
| #83 Outdoorflame83 | -2.0 |
| #15 vanderdeured | -2 |
| #34 Enaif_Qadr | -0.5 |
| #2 jayferr1269 | -0.5 |
| #2 Prijo_1926 | -0.5 |

- n1 0:11.9 (#8 Stepino81 sev 1, medium confidence): Light touch: not alongside enough. Light contact that nobody really felt (#8 Stepino81 lost 0.8 s), but the numbers show a wrong move: M2 not alongside enough (-3.0 m overlap at turn-in, needs 2.5). Small severity only.
- n2 0:12.4 (#69 Ayrton_Senna109 sev 3, #83 Outdoorflame83 sev 3, low confidence): Ran into the car ahead (lap 1 chain). Into T1 on lap 1 Ayrton_Senna109 came from 13 m back, closed 21 km/h and hit Outdoorflame83 without being alongside. Outdoorflame then closed 31 km/h on jayferr1269 and moved 1.7 m beyond his line into Prijo_1926, who lost 1.0 s and three places. Senna started it, but Outdoorflame still had room to back out.
- n4 0:21.9 (racing incident, medium confidence): Side by side, both on line. On the run to T2 on lap 1 Ayrton_Senna109 and CryWoLi were alongside (1.2-1.9 m) and both on their lines, with Senna out of room on the outside; Senna went off and lost 1.2 s. Prijo's later tap on CryWoLi cost nothing.
- n6 0:22.6 (#34 Enaif_Qadr sev 2, low confidence): Not alongside, closed into the car ahead. Into T2 on lap 1 Enaif_Qadr, not alongside (-0.25 m), closed 12 km/h on Overfast-_, who also drifted 1.0 m towards him; Enaif spun and GreMi_Gaming, with nowhere to go, clipped the spinning car and lost three places. Lap 1, small severity.
- n9 0:34.7 (#3 TTV/GreMi_Gaming sev 1, medium confidence): Light touch: moved across on a straight into a car alongside. Light contact that nobody really felt (#3 TTV/GreMi_Gaming lost 0.8 s; #69 CryWoLi lost 0.6 s), but the numbers show a wrong move: M6 moved across on a straight into a car alongside (2.2 m). Small severity only.
- n10 0:35.2 (#83 Outdoorflame83 sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.6 m, closing 21 km/h). Small severity only.
- n11 0:45.2 (#69 CryWoLi sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt (#3 TTV/GreMi_Gaming lost 0.5 s), but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.4 m, closing 12 km/h, braked 30% later than own laps). Small severity only.
- n16 1:14.6 (#13 SRSRawer sev 1, medium confidence): Light touch: inside car moved across into the car alongside. Light contact that nobody really felt (#3 TTV/GreMi_Gaming lost 0.5 s; #13 SRSRawer lost 0.5 s), but the numbers show a wrong move: M4 inside car moved across into the car alongside (2.0 m). Small severity only.
- n17 1:20.8 (#2 jayferr1269 sev 1, medium confidence): Light touch: not alongside enough. Light contact that nobody really felt (#2 jayferr1269 lost 0.4 s), but the numbers show a wrong move: M2 not alongside enough (1.8 m overlap at turn-in, needs 2.5). Small severity only.
- n18 1:36.0 (#83 Outdoorflame83 sev 2, medium confidence): Slid into a car alongside. On the T1 exit Outdoorflame83 was sliding (26 deg) and came 2.9 m beyond his line into ReekyStingray56 alongside (1.4 m); Reeky lost 0.7 s and a place.
- n19 1:45.2 (#69 CryWoLi sev 2, low confidence): Tapped the car ahead. At the T2 apex CryWoLi, not alongside, tapped Stepino81 at 6 km/h; Stepino, with no room left, lost 0.6 s and a place.
- n20 1:50.0 (#25 EliasHIF2010 sev 1, medium confidence): Light touch: not alongside enough. Light contact that nobody really felt, but the numbers show a wrong move: M2 not alongside enough (-0.1 m overlap at turn-in, needs 2.5). Small severity only.
- n22 1:59.8 (#69 Ayrton_Senna109 sev 2, #69 CryWoLi sev 3, low confidence): Battle with repeated contact. Through T4-T7 Ayrton_Senna109 and CryWoLi touched four times: Senna closed 16 km/h into T4, CryWoLi moved 2.3 m across on the straight and then closed into Senna twice (12 and 9 km/h) without being alongside. Both could easily have left more space; losses 0.8 / 0.65 s.
- n25 2:56.7 (#13 SRSRawer sev 2, medium confidence): Light touch: inside car moved across into the car alongside. Light contact that nobody really felt, but the numbers show a wrong move: M4 inside car moved across into the car alongside (2.6 m). Small severity only.
- n27 3:22.4 (#69 CryWoLi sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.1 m, closing 15 km/h); M2 not alongside enough (0.3 m overlap at turn-in, needs 2.5). Small severity only.
- n30 4:20.0 (#3 TTV/GreMi_Gaming sev 1, #13 SRSRawer sev 1, low confidence): Both drifted together. On the T1 exit GreMi_Gaming, just back from an off with no room, and SRSRawer both came about 1.8 m towards each other; SRSRawer lost 0.5 s. Both could have given more room; very light.
- n31 4:50.4 (#2 Prijo_1926 sev 2, medium confidence): Ran into the car ahead. Braking into T5 Prijo_1926 braked 16% later than his own laps and closed 12 km/h into SRSRawer without being alongside; Prijo lost 0.5 s himself.
- n33 5:36.5 (#13 SRSRawer sev 6, medium confidence): Late block on the straight. On the run to T1 at over 300 km/h Prijo_1926 pulled out to pass and SRSRawer moved 5.2 m across beyond his line after him, closing 21 km/h; with SRSRawer on his line there is no touch. Both spun and Prijo lost 5.9 s.
- n35 6:27.7 (#13 SRSRawer sev 4, medium confidence): Unsafe rejoin into traffic. At T7 SRSRawer came back from a 1.75 s off with no room and moved up to 4.8 m towards the traffic: jayferr1269 braked hard, touched him and lost 1.1 s, then vanderdeured, arriving 46 km/h faster, hit him too.
- unsafe_rejoin-12-16-38 0:38.2 (#15 vanderdeured sev 3, medium confidence): Unsafe rejoin. vanderdeured came back from an off 5 m ahead of Ayrton_Senna109, who was 23 km/h faster and had to brake fully (1.0) to avoid him.
- unsafe_rejoin-11-4-69 1:09.1 (#13 SRSRawer sev 2, medium confidence): Unsafe rejoin. SRSRawer came back from an off 2 m ahead of jayferr1269, who had to brake (0.45); the gap stayed near 3 m. Small.
- near_miss-16-9-195 3:15.6 (#69 Ayrton_Senna109 sev 3, low confidence): Moved across a car alongside. At 247 km/h Ayrton_Senna109 moved 2.5 m towards ReekyStingray56, who was fully alongside (4.7 m), until the cars nearly touched; Reeky had to brake (0.62).
- unsafe_rejoin-11-6-225 3:45.0 (#13 SRSRawer sev 2, medium confidence): Unsafe rejoin. SRSRawer came back from an off 11 m ahead of Enaif_Qadr, who was 47 km/h faster and had to brake (0.42). Small.
- near_miss-12-4-343 5:43.6 (#15 vanderdeured sev 3, low confidence): Moved across a car alongside. At 247 km/h vanderdeured moved 1.9 m towards jayferr1269, who was fully alongside (5.1 m), until the cars nearly touched; jayferr had to brake (0.63) and lost speed.
- near_miss-4-11-378 6:18.8 (#2 jayferr1269 sev 2, low confidence): Moved across a car alongside. jayferr1269 moved 2.2 m towards SRSRawer alongside (3.3 m); SRSRawer braked a little and steered away. Small.

## 2026-11-28_16-16-31_Brazil
24 contact incidents, 37 no-contact candidates: 16 fault, 0 both, 2 racing incident, 43 none.

| Driver | Points |
|---|---|
| #69 Ayrton_Senna109 | -4.5 |
| #2 jayferr1269 | -3.5 |
| #2 Prijo_1926 | -3 |
| #86 Overfast-_ | -0.5 |
| #34 Enaif_Qadr | -0.5 |
| #8 niet_Lars123 | -0.5 |
| #15 vanderdeured | -0.5 |

- n1 0:09.2 (#86 Overfast-_ sev 1, medium confidence): Not alongside enough at turn-in. Into T1 on lap 1 Overfast-_ had only 0.2 m overlap at turn-in and came 2.6 m beyond his line towards Ayrton_Senna109, who had no room left; only Overfast lost (0.3 s and a place). Very light.
- n2 0:09.6 (#2 Prijo_1926 sev 4, medium confidence): Not alongside, moved across. Into T1 on lap 1 Prijo_1926 was not alongside (-0.9 m at turn-in) and moved 2.3 m beyond his line into ReekyStingray56; with Prijo on his line there is no touch. Reeky spun and lost three places. GreMi_Gaming then clipped the sliding Prijo, which was unavoidable.
- n5 0:21.5 (#2 ReekyStingray56 sev 1, medium confidence): Moved across on a straight. On lap 1 ReekyStingray56 moved 3.0 m beyond his line on the straight into vanderdeured alongside, who had no room left; only Reeky lost a little (0.1 s and a place). Very light.
- n6 0:24.8 (#86 Overfast-_ sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.7 m, closing 16 km/h). Small severity only.
- n10 1:48.6 (#34 Enaif_Qadr sev 2, low confidence): Closed into a car alongside. On the run to T4 Enaif_Qadr came from 4 m back, closing 20 km/h, and touched Stepino81 with only 1.5 m overlap; Stepino lost 0.6 s and a place.
- n12 2:04.9 (#86 Overfast-_ sev 1, medium confidence): Light touch: turned in too early on a car alongside. Light contact that nobody really felt, but the numbers show a wrong move: M3 turned in too early on a car alongside (1.3 m beyond its line). Small severity only.
- n13 2:06.6 (racing incident, medium confidence): Side by side, both on line. On the T7 exit BestNoah2468 (1.9 m alongside, falling back) and Stepino81 touched with both on their lines and little room on either side; both went off and lost out. Neither could easily avoid it.
- n14 2:30.6 (#69 Ayrton_Senna109 sev 2, medium confidence): Moved across a car alongside. At T1 Ayrton_Senna109, just back from a short off, came 1.7 m beyond his line towards Kegis, who had no room left; Kegis lost the lead.
- n15 2:47.0 (racing incident, medium confidence): Side by side, both on line. On the T2 exit Ayrton_Senna109 and Kegis were alongside (2.2-2.7 m) and both on their lines; both went off but lost only 0.2 s.
- n16 2:49.3 (#8 niet_Lars123 sev 1, medium confidence): Light touch: not alongside enough. Light contact that nobody really felt, but the numbers show a wrong move: M2 not alongside enough (-3.6 m overlap at turn-in, needs 2.5). Small severity only.
- n17 2:50.7 (#2 jayferr1269 sev 1, medium confidence): Light touch: moved across on a straight into a car alongside. Light contact that nobody really felt, but the numbers show a wrong move: M6 moved across on a straight into a car alongside (1.6 m). Small severity only.
- n18 2:58.5 (#69 Ayrton_Senna109 sev 2, medium confidence): Tapped the car ahead. At T4 Ayrton_Senna109, not alongside, tapped Kegis at 8 km/h; Kegis, with no room left, lost 0.6 s.
- n19 3:22.8 (#2 jayferr1269 sev 2, medium confidence): Light touch: inside car moved across into the car alongside. Light contact that nobody really felt, but the numbers show a wrong move: M4 inside car moved across into the car alongside (1.0 m); M1 ran into the car ahead (best overlap 0.1 m, closing 41 km/h); M6b possible late block (front moved 3.5 m, closing 41 km/h): check. Small severity only.
- n20 3:44.5 (#8 niet_Lars123 sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt (#8 niet_Lars123 lost 0.3 s), but the numbers show a wrong move: M1 ran into the car ahead (best overlap -1.2 m, closing 25 km/h). Small severity only.
- n21 4:21.9 (#69 Ayrton_Senna109 sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.6 m, closing 11 km/h). Small severity only.
- n23 5:47.9 (#15 vanderdeured sev 2, medium confidence): Moved across a car alongside. On the T7 exit vanderdeured came 2.6 m beyond his line towards GreMi_Gaming, who was fully alongside (4.8 m); GreMi lost 0.7 s.
- near_miss-3-10-202 3:22.0 (#2 jayferr1269 sev 4, low confidence): Moved across a car alongside. At 77 km/h jayferr1269 moved 3.3 m towards Prijo_1926, who was alongside (3.1 m); Prijo braked fully, steered hard away and spun without contact.
- weave-11-13-212 3:32.3 (#69 Ayrton_Senna109 sev 4, low confidence): Weaving in front of a car. Ayrton_Senna109 changed direction three times in front of Kegis at a 5.4 m gap.

## 2026-11-28_16-32-09_Spa
25 contact incidents, 26 no-contact candidates: 17 fault, 1 both, 0 racing incident, 33 none.

| Driver | Points |
|---|---|
| #69 Ayrton_Senna109 | -5.5 |
| #2 Kegis | -3.0 |
| #2 Prijo_1926 | -0.5 |
| #86 Overfast-_ | -0.5 |
| #83 Outdoorflame83 | -0.5 |
| #3 TTV/GreMi_Gaming | -0.5 |
| #69 CryWoLi | -0.5 |
| #15 BestNoah2468 | -0.5 |
| #8 niet_Lars123 | -0.5 |

- n2 0:10.5 (#2 Prijo_1926 sev 2, medium confidence): Braked too late into the car ahead. Into T1 on lap 1 Prijo_1926 braked 30% later than his own laps and closed 36 km/h from 8 m back on vanderdeured; vanderdeured lost only 0.3 s, Prijo slid and lost 1.05 s.
- n3 0:30.7 (#86 Overfast-_ sev 1, medium confidence): Rejoined into a car. On lap 1 Overfast-_ came back from an off and moved 3.9 m beyond his line into GreMi_Gaming; GreMi lost only 0.35 s. Very light.
- n5 0:34.5 (#2 Kegis sev 3, low confidence): Moved across a car alongside. Into T6 on lap 1 Ayrton_Senna109 was alongside (2.1 m) with 0.9 m room left and Kegis came 1.4 m beyond his line towards him; Senna slid and lost 4.2 s and a place. The v12 lines had both on line, so low confidence.
- n6 0:45.8 (#83 Outdoorflame83 sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.3 m, closing 12 km/h). Small severity only.
- n8 1:13.7 (#86 Overfast-_ sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt (#86 Overfast-_ lost 0.4 s), but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.2 m, closing 18 km/h). Small severity only.
- n9 1:15.8 (#2 Kegis sev 1, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.1 m, closing 8 km/h). Small severity only.
- n10 1:42.6 (#2 Kegis sev 1, medium confidence): Light touch: turned in too early on a car alongside. Light contact that nobody really felt (#69 CryWoLi lost 0.5 s; #2 Kegis lost 0.8 s), but the numbers show a wrong move: M3 turned in too early on a car alongside (2.1 m beyond its line). Small severity only.
- n11 1:46.9 (#69 Ayrton_Senna109 sev 2, medium confidence): Closed into the car ahead. Braking into T15 on lap 1 Ayrton_Senna109, not alongside, closed 21 km/h on jayferr1269, who had 0.6 m room left; jayferr lost a place.
- n12 1:55.9 (#2 Kegis sev 2, medium confidence): Not alongside, moved across. At T1 Kegis was not alongside at turn-in (-3.6 m) and came 1.1 m beyond his line towards CryWoLi, who lost 0.6 s and a place.
- n13 2:00.8 (#69 Ayrton_Senna109 sev 1, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -4.1 m, closing 8 km/h). Small severity only.
- n14 2:09.5 (#2 Kegis sev 2, low confidence): Tapped the car ahead. On the straight Kegis touched BestNoah2468 three times while drafting and pulling out, once closing 6 km/h with BestNoah out of room; BestNoah lost 0.5 s and two places.
- n15 2:14.5 (#69 Ayrton_Senna109 sev 5, low confidence): Moved across a car alongside. On the straight Ayrton_Senna109 (0.7 m alongside) came 1.45 m beyond his line towards jayferr1269, who had no room left on his side; jayferr spun, went off for 4.75 s and lost 6.6 s and two places.
- n18 3:47.4 (#3 TTV/GreMi_Gaming sev 2, medium confidence): Slid into a car alongside. At T1 GreMi_Gaming slid (8 deg) 4.8 m beyond his line into niet_Lars123 alongside, who had no room left; Lars lost 0.4 s and a place.
- n19 4:15.1 (#25 EliasHIF2010 sev 1, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.5 m, closing 3 km/h). Small severity only.
- n20 4:36.9 (#69 CryWoLi sev 1, low confidence): Moved across on a straight. On the run to T10 CryWoLi moved 2.4 m across towards Kegis, who was barely alongside; Kegis lost a place but only 0.2 s. Very light.
- n24 7:56.6 (#2 Kegis sev 3, low confidence): Late block on the straight. On the last lap CryWoLi pulled out to pass and Kegis moved 2.4 m (2.0 m beyond his line) towards him with CryWoLi closing 13 km/h; CryWoLi braked, lost 1.9 s and a place. Into T8 CryWoLi was still not far enough alongside.
- n25 8:04.0 (#15 BestNoah2468 sev 2, #69 CryWoLi sev 2, low confidence): Both drifted together. On the run to T9 BestNoah2468 and CryWoLi were alongside (3.1 m); BestNoah came 1.4 m beyond his line and the lines put CryWoLi 0.5 m towards him. Both could have left more room; both lost 1-1.5 s.
- unsafe_rejoin-11-0-364 6:04.2 (#8 niet_Lars123 sev 2, low confidence): Unsafe rejoin. niet_Lars123 came back from an off 5 m ahead of GreMi_Gaming, who put two wheels off and was 33 km/h down; the gap stayed 4.5 m. Small.

## 2026-11-28_16-50-54_Silverstone_Race2
11 contact incidents, 13 no-contact candidates: 6 fault, 2 both, 0 racing incident, 16 none.

| Driver | Points |
|---|---|
| #3 jayferr1269 | -8.5 |
| #15 Outdoorflame83 | -4 |
| #6 Stepino81 | -1 |
| #7 Prijo_1926 | -0.5 |
| #4 ReekyStingray56 | -0.5 |
| #5 Kegis | -0.5 |

- n3 0:21.9 (#6 Stepino81 sev 3, medium confidence): Not alongside, closed into the car ahead. At T2 on lap 1 Stepino81, not alongside, closed 13 km/h and was 2.0 m beyond his line towards jayferr1269, who steered away and lost 1.0 s and a place.
- n4 0:39.5 (#3 jayferr1269 sev 5, medium confidence): Not alongside enough, should back out. Into T3 on lap 1 jayferr1269 was 1.7 m behind half a second before and only 0.9 m alongside at the touch; vanderdeured, on his line and steering away, spun with him (3.7 s, off 4 s).
- n5 1:42.8 (#3 jayferr1269 sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt (#20 Ayrton_Senna109 lost 0.4 s), but the numbers show a wrong move: M1 ran into the car ahead (best overlap -1.5 m, closing 19 km/h). Small severity only.
- n6 3:18.1 (#15 Outdoorflame83 sev 4, low confidence): Turned in on a car alongside. At T11 niet_Lars123 had been alongside before turn-in (2.7-4.2 m) and had no room left; Outdoorflame83 came 0.9 m off his expected line towards him (lines). Lars spun and lost 13.4 s and four places. The fact sheet puts Outdoorflame on his line, so low confidence.
- n8 5:38.5 (#6 Stepino81 sev 1, medium confidence): Light touch: inside car moved across into the car alongside. Light contact that nobody really felt (#6 Stepino81 lost 0.3 s), but the numbers show a wrong move: M4 inside car moved across into the car alongside (3.1 m). Small severity only.
- n9 7:00.9 (#3 jayferr1269 sev 4, #7 Prijo_1926 sev 2, low confidence): Both drifted together. On the T11 exit jayferr1269 on the inside came 1.8 m beyond his line towards Prijo_1926, who was alongside (2.45 m) and also 0.6 m off his line towards jayferr (lines). Prijo spun and lost 7.6 s. Both could have left room; jayferr moved more.
- n10 8:13.9 (#4 ReekyStingray56 sev 2, #5 Kegis sev 2, low confidence): Tap from behind + squeeze on the exit. On the last lap ReekyStingray56 tapped Kegis into T11 from behind (closing 27 km/h, not alongside); on the exit Kegis, alongside (2.9 m), came 2.2 m towards Reeky, who went off for 1.75 s. Positions stayed the same.
- unsafe_rejoin-3-10-113 1:53.0 (#15 Outdoorflame83 sev 3, medium confidence): Unsafe rejoin. Outdoorflame83 came back from a 5 s off 7 m ahead of Stepino81, who had to steer hard away (0.95) and slid 12 deg; the gap shrank to 0.7 m.

## 2026-11-28_17-09-35_Baku_Race2
15 contact incidents, 22 no-contact candidates: 7 fault, 4 both, 1 racing incident, 25 none.

| Driver | Points |
|---|---|
| #9 vanderdeured | -4.5 |
| #4 ReekyStingray56 | -4 |
| #24 Najetacek19 | -3.5 |
| #23 niet_Lars123 | -3 |
| #7 Prijo_1926 | -1.5 |
| #3 jayferr1269 | -0.5 |
| #15 Outdoorflame83 | -0.5 |
| #2 TTV/GreMi_Gaming | -0.5 |

- n1 0:07.4 (#24 Najetacek19 sev 2, medium confidence): Braked too late into the car ahead. Into T1 on lap 1 Najetacek19 braked 31% later than his own laps and tapped Overfast-_ from behind; Overfast lost 0.5 s and two places. Overfast's later tap on jayferr1269 cost jayferr nothing in places.
- n2 0:08.3 (#23 niet_Lars123 sev 4, medium confidence): Moved across a car alongside. At T1 on lap 1 niet_Lars123 had just passed Prijo_1926, who was still alongside (2.9 m) and steering away, and moved 4.8 m across (0.5 m beyond his line) into him; Prijo went off and lost 2.3 s and seven places.
- n3 0:12.2 (#4 ReekyStingray56 sev 4, #9 vanderdeured sev 4, low confidence): Rejoined across + braked too late. On the T1 exit on lap 1 ReekyStingray56 came back from a 1.5 s off and moved 6.9 m across the track, while vanderdeured braked 33% later than his own laps and closed 43 km/h from 12.6 m back; they touched and Reeky lost a lot of time. Both could easily have avoided it.
- n4 0:17.7 (#24 Najetacek19 sev 4, #3 jayferr1269 sev 2, medium confidence): Not alongside + squeezed. At T2 on lap 1 Najetacek19 was barely alongside (0.6 m at the touch, behind half a second before) and should have backed out; jayferr1269 was 0.5 m off his line towards him. jayferr spun and lost 5.3 s and three places.
- n5 0:18.9 (#9 vanderdeured sev 3, #4 ReekyStingray56 sev 3, low confidence): Moved across + arrived too fast on a spinning car. At T2 on lap 1 vanderdeured, alongside niet_Lars123 (4.2 m) with almost no room, came 0.7 m off his line towards him and spun; 1.3 s later ReekyStingray56 arrived from 9.7 m back closing 43 km/h and hit the spinning car. Reeky lost 14 s, vanderdeured 2.2 s.
- n7 0:44.1 (#7 Prijo_1926 sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt (#7 Prijo_1926 lost 0.5 s), but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.5 m, closing 14 km/h). Small severity only.
- n8 1:03.3 (#9 vanderdeured sev 2, #15 Outdoorflame83 sev 2, low confidence): Slow car moved across + closed fast. At T6 on lap 1 vanderdeured, slow after his spin, came 1.05 m towards Outdoorflame83, who closed 34 km/h from 7.5 m back; losses 2.2 / 1.25 s. Both could easily have avoided it.
- n9 2:38.4 (#2 TTV/GreMi_Gaming sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.3 m, closing 14 km/h). Small severity only.
- n10 4:16.5 (racing incident, medium confidence): Side by side, both on line. Into T3 Overfast-_ and Stepino81 were alongside (2.5 m) and both near their lines, with Stepino out of room; Overfast lost 0.9 s and the place.
- n12 4:24.2 (#24 Najetacek19 sev 1, medium confidence): Light touch: inside car moved across into the car alongside. Light contact that nobody really felt, but the numbers show a wrong move: M4 inside car moved across into the car alongside (1.4 m). Small severity only.
- n13 4:42.2 (#6 Stepino81 sev 1, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.4 m, closing 9 km/h). Small severity only.
- n15 10:11.8 (#7 Prijo_1926 sev 3, low confidence): Touch while passing on a straight. On the last lap Prijo_1926 came by 53 km/h faster and, fully alongside (4.1 m), touched vanderdeured, who had no room left (0.45 m); the lines put Prijo 0.5 m towards him. vanderdeured lost 1.1 s and the place.

## 2026-11-29_14-13-58_Imola
12 contact incidents, 7 no-contact candidates: 11 fault, 1 both, 0 racing incident, 7 none.

| Driver | Points |
|---|---|
| #8 Stepino81 | -5.5 |
| #69 CryWoLi | -2.5 |
| #2 Prijo_1926 | -1 |
| #3 TTV/GreMi_Gaming | -0.5 |

- n1 0:09.2 (#15 vanderdeured sev 1, #69 CryWoLi sev 1, low confidence): Both drifted together. Side by side at 280 km/h on lap 1 (1.6-2.2 m overlap for 2 s) vanderdeured and CryWoLi both moved towards each other (1.6 and 1.9 m in the last second) and both ran wide, losing only 0.5-0.6 s and no place. Both could easily have avoided it; very light.
- n2 0:13.9 (#8 Stepino81 sev 2, low confidence): Moved across a car alongside. At T2 on lap 1 Stepino81 on the inside came 1.4 m beyond his line towards Overfast-_ alongside; Overfast went wide and lost the lead but no time.
- n3 0:28.3 (#69 CryWoLi sev 2, low confidence): Closed into the car ahead. Into T5 on lap 1 CryWoLi, not alongside, closed 12 km/h and touched vanderdeured; vanderdeured then came back up the inside without being alongside enough. vanderdeured lost 1.1 s and a place, partly his own doing.
- n4 1:26.7 (#8 Stepino81 sev 5, medium confidence): Moved across a car alongside on a straight. At 330 km/h Overfast-_ had been alongside for 2 s (1.4-2.2 m) and Stepino81 moved 2.4 m towards him, 1.4 m beyond his line, while Overfast moved away; Overfast went off for 3 s and lost 2.3 s and two places.
- n6 1:37.6 (#2 Prijo_1926 sev 3, medium confidence): Moved across before clear. Prijo_1926 passed the slower Overfast-_ and moved 1.5 m across while Overfast's nose was still 1 m alongside; Overfast was squeezed to the edge (0.08 m left) and lost two places.
- n7 2:51.1 (#19 toni2608 sev 1, medium confidence): Light touch: inside car moved across into the car alongside. Light contact that nobody really felt (#19 toni2608 lost 0.5 s), but the numbers show a wrong move: M4 inside car moved across into the car alongside (1.7 m). Small severity only.
- n8 3:27.4 (#3 TTV/GreMi_Gaming sev 1, low confidence): Tapped the car ahead. At T7 GreMi_Gaming, not alongside, touched Stepino81 (closing 0 km/h); Stepino lost 0.5 s. toni2608's tap on GreMi on the exit cost only toni. Very light.
- n9 4:01.7 (#69 CryWoLi sev 2, medium confidence): Clipped the car ahead while pulling out. At 314 km/h CryWoLi, 16 km/h faster and not yet alongside, clipped toni2608's rear while pulling out; toni lost 0.4 s and the place.
- n10 5:31.6 (#3 TTV/GreMi_Gaming sev 1, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.7 m, closing 7 km/h). Small severity only.
- n11 6:28.9 (#69 CryWoLi sev 3, low confidence): Moved across a car alongside. Through T9 Stepino81 was alongside on the outside (2.6-3.7 m for 1 s) and CryWoLi on the inside moved 4.1 m towards him while Stepino steered 2.6 m away and still got hit; Stepino went off and lost the lead. The v12 lines had both on line, so low confidence.
- n12 6:30.0 (#3 TTV/GreMi_Gaming sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.2 m, closing 10 km/h). Small severity only.
- near_miss-7-6-213 3:33.4 (#69 CryWoLi sev 2, low confidence): Moved across a car alongside. At 263 km/h CryWoLi moved 2.3 m towards toni2608, who was alongside (3.0 m), to 0.75 m apart; toni had to brake (0.45). Small.

## 2026-11-29_14-32-43_Zandvoort
6 contact incidents, 8 no-contact candidates: 3 fault, 1 both, 1 racing incident, 9 none.

| Driver | Points |
|---|---|
| #3 TTV/GreMi_Gaming | -3.5 |
| #8 Stepino81 | -3 |
| #15 vanderdeured | -3 |
| #69 Ayrton_Senna109 | -0.5 |

- n1 0:07.6 (#8 Stepino81 sev 4, #15 vanderdeured sev 4, high confidence): Braked too late + turned in early. On the T2 exit on lap 1 Stepino81 braked too late and closed 14 km/h into vanderdeured, while vanderdeured turned in early and closed the door on him with Stepino 0.55 m alongside. Both spun: Stepino lost 3.5 s and four places, vanderdeured 2.35 s and four places.
- n3 1:35.4 (#3 TTV/GreMi_Gaming sev 4, medium confidence): Rejoined across a car + moved across. At T4 GreMi_Gaming came back from his own off (sliding 10 deg) and moved 7 m across into Prijo_1926, who had to steer 5.4 m away; on the run to T5 GreMi then moved 1.45 m beyond his line into Stepino81, who went off and lost 1.3 s. GreMi lost 5 s himself.
- n4 4:59.9 (racing incident, medium confidence): Side by side, both on line. Ayrton_Senna109 dived up the inside of toni2608 into T3 with 4 m overlap, right at the inside line, and they touched twice through the corner; both stayed within 0.4 m of their expected lines. toni lost 0.85 s and the place.
- n5 5:20.9 (#69 Ayrton_Senna109 sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap 0.0 m, closing 17 km/h). Small severity only.
- unsafe_rejoin-0-2-17 0:17.8 (#3 TTV/GreMi_Gaming sev 2, low confidence): Slow rejoin. On lap 1 GreMi_Gaming came back from an off at 91 km/h with Ayrton_Senna109 arriving at 201 km/h; Senna had to brake (0.6) and passed 2.9 m away. Small.

## 2026-11-29_14-52-16_Baku
23 contact incidents, 33 no-contact candidates: 11 fault, 5 both, 0 racing incident, 40 none.

| Driver | Points |
|---|---|
| #8 Stepino81 | -10.0 |
| #81 FPR_SAMUEL | -8.5 |
| #4 EthanMoonski | -7.0 |
| #86 Overfast-_ | -5 |
| #19 toni2608 | -1 |

- n2 0:13.3 (#86 Overfast-_ sev 5, high confidence): Braked too late into the car ahead. Into T2 on lap 1 Overfast-_, never alongside (-1.05 m), closed 22 km/h under braking and hit Ayrton_Senna109, pushing him into kintune zenko; Senna spun and lost 3.2 s and nine places.
- n3 0:15.0 (#81 FPR_SAMUEL sev 1, medium confidence): Light touch: inside car moved across into the car alongside. Light contact that nobody really felt, but the numbers show a wrong move: M4 inside car moved across into the car alongside (2.5 m). Small severity only.
- n4 0:28.6 (#81 FPR_SAMUEL sev 2, low confidence): Moved across a car alongside. Through T3 on lap 1 FPR_SAMUEL on the inside came 2.0-2.5 m towards toni2608, who was fully alongside (4.5 m); toni lost the place but no time. The v12 lines had both on line.
- n5 0:33.6 (#69 Ayrton_Senna109 sev 1, low confidence): Not alongside enough. On the run to T4 on lap 1 Ayrton_Senna109 was barely alongside and touched vanderdeured, who had no room left; vanderdeured lost 0.3 s and a place. Very light.
- n7 0:43.1 (#8 Stepino81 sev 4, #4 EthanMoonski sev 4, high confidence): Not alongside + turned in early. Braking into T5 on lap 1 Stepino81 was only 1.2 m alongside and should have backed out, while EthanMoonski turned in early on him. Ethan spun and lost 3.0 s and seven places.
- n10 1:20.1 (#4 EthanMoonski sev 1, medium confidence): Light touch: not alongside enough. Light contact that nobody really felt, but the numbers show a wrong move: M2 not alongside enough (-4.4 m overlap at turn-in, needs 2.5). Small severity only.
- n11 1:27.5 (#4 EthanMoonski sev 1, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.3 m, closing 9 km/h). Small severity only.
- n13 1:58.9 (#19 toni2608 sev 1, low confidence): Inside car drifted out. At T2 toni2608 on the inside came 0.9 m beyond his line with no room left and touched Overfast-_ alongside; Overfast lost 0.3 s and a place. Very light.
- n15 2:20.1 (#3 TTV/GreMi_Gaming sev 1, medium confidence): Light touch: not alongside enough. Light contact that nobody really felt, but the numbers show a wrong move: M2 not alongside enough (-0.1 m overlap at turn-in, needs 2.5). Small severity only.
- n16 2:35.8 (#81 FPR_SAMUEL sev 6, high confidence): Ran into the car ahead. At T6 FPR_SAMUEL came from 16 m back, never alongside (-1.6 m), and hit toni2608 under braking; toni spun and lost 7.8 s.
- n17 3:57.9 (#8 Stepino81 sev 1, medium confidence): Light touch: inside car moved across into the car alongside. Light contact that nobody really felt (#69 Ayrton_Senna109 off 0.5 s), but the numbers show a wrong move: M4 inside car moved across into the car alongside (3.4 m). Small severity only.
- n18 5:20.3 (#81 FPR_SAMUEL sev 1, medium confidence): Light touch: inside car moved across into the car alongside. Light contact that nobody really felt, but the numbers show a wrong move: M4 inside car moved across into the car alongside (2.0 m). Small severity only.
- n19 7:39.9 (#8 Stepino81 sev 2, #4 EthanMoonski sev 2, low confidence): Both turned towards each other. Braking into T5 on the last lap Stepino81 got alongside EthanMoonski late (0.3 m 1 s before, 3.1 m at the touch) and came 1.4 m beyond his line, while the lines put Ethan 1.0 m off his line towards him. Both lost under 1 s; both could have given more room.
- n20 7:50.9 (#8 Stepino81 sev 2, #4 EthanMoonski sev 2, low confidence): Both squeezed side by side. At T6 on the last lap Stepino81 and EthanMoonski were side by side for 2 s (3.2-5.9 m); Stepino on the inside moved 3 m towards Ethan and the lines put Ethan 0.5 m towards Stepino. Both lost time (2.1 / 1.6 s), no place.
- n21 7:56.8 (#8 Stepino81 sev 4, #4 EthanMoonski sev 4, high confidence): Both too eager, both should back out. At T7 on the last lap Stepino81 and EthanMoonski were alongside (3.6 m) and both came towards each other (Ethan 1.8 m beyond his line, Stepino with only 1.1 m room left). Both were too eager for the position; Stepino lost 2.0 s and a place, Ethan 1.4 s.
- n22 8:13.4 (#8 Stepino81 sev 4, #19 toni2608 sev 3, high confidence): Turned in early side by side + did not back out. On the last lap Stepino81 turned in too early while side by side with toni2608 into T10, and toni, alongside (3.5 m), came 2.9 m beyond his line instead of saving the situation; toni spun and lost 6.6 s and two places.

## 2026-11-29_15-12-31_Austria
30 contact incidents, 57 no-contact candidates: 17 fault, 1 both, 1 racing incident, 68 none.

| Driver | Points |
|---|---|
| #25 Yeetmendab | -8 |
| #69 CryWoLi | -6 |
| #86 Overfast-_ | -3 |
| #69 Ayrton_Senna109 | -1.0 |
| #2 Prijo_1926 | -1 |
| #8 Stepino81 | -0.5 |
| #81 FPR_SAMUEL | -0.5 |
| #4 EthanMoonski | -0.5 |
| #2 jayferr1269 | -0.5 |

- n1 0:10.4 (#69 CryWoLi sev 4, medium confidence): Braked too late into the car ahead. Into T1 on lap 1 in the wet CryWoLi, never alongside (-0.8 m), arrived 32 km/h faster than FPR_SAMUEL and hit him, then bounced into Prijo_1926; Prijo lost 1.1 s and a place, FPR 1.2 s.
- n4 0:11.5 (#8 Stepino81 sev 1, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap 0.5 m, closing 5 km/h, braked 24% later than own laps). Small severity only.
- n5 0:12.7 (#19 toni2608 sev 1, medium confidence): Light touch: not alongside enough. Light contact that nobody really felt, but the numbers show a wrong move: M2 not alongside enough (1.6 m overlap at turn-in, needs 2.5). Small severity only.
- n8 0:30.3 (#69 CryWoLi sev 4, medium confidence): Moved across a car alongside. At T2 on lap 1 CryWoLi moved 3.4 m towards the Cadillac #77 (1.2 m beyond his line) while it was alongside (1.5 m) and steering away; the Cadillac lost 2.5 s and a place, CryWoLi slid and lost 11 s.
- n10 0:42.5 (#8 Stepino81 sev 2, medium confidence): Moved across a car alongside. Into T3 on lap 1 Stepino81 moved 2.5 m towards EthanMoonski (1.5 m beyond his line) while Ethan was fully alongside (4.9 m) with little room; Ethan slid and lost the place but only 0.3 s.
- n11 0:46.7 (#25 Yeetmendab sev 1, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.5 m, closing 4 km/h). Small severity only.
- n13 0:57.1 (#25 Yeetmendab sev 5, #81 FPR_SAMUEL sev 2, low confidence): Dive from behind + slide + closing fast. On lap 1 in the wet Yeetmendab dived vanderdeured at the T4 apex from behind (-4.2 m at turn-in, closing 19 km/h; vanderdeured lost 1.25 s), then slid 3.3 m off his line into FPR_SAMUEL at T5. On the straight after, FPR_SAMUEL closed 47 km/h into Yeetmendab without being alongside.
- n14 1:08.2 (#81 FPR_SAMUEL sev 1, low confidence): Ran wide on the exit. On the T5 exit FPR_SAMUEL, alongside (4.4 m), moved 1.5 m beyond his line towards vanderdeured; neither car slid or slowed after the touch. Very light.
- n15 1:47.1 (#8 Stepino81 sev 1, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.4 m, closing 5 km/h). Small severity only.
- n17 2:02.9 (#8 Stepino81 sev 1, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.7 m, closing 7 km/h). Small severity only.
- n21 3:19.5 (#4 EthanMoonski sev 2, low confidence): Lost control in front of a car. After two harmless touches side by side at 290 km/h, EthanMoonski, already sliding on the wet straight with Stepino81 right behind, lost the car and spun; Stepino went off for 4.5 s and lost two places.
- n22 4:16.2 (#69 Ayrton_Senna109 sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt (#69 Ayrton_Senna109 lost 0.3 s), but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.2 m, closing 23 km/h). Small severity only.
- n23 4:29.5 (#2 jayferr1269 sev 2, low confidence): Not alongside enough. Into T2 jayferr1269 got alongside EthanMoonski late (0.4 m at turn-in) and passed; Ethan slid and lost the place but only 0.25 s.
- n24 4:48.0 (#69 Ayrton_Senna109 sev 2, medium confidence): Light touch: ran into the car ahead. Light contact that nobody really felt, but the numbers show a wrong move: M1 ran into the car ahead (best overlap -0.4 m, closing 11 km/h). Small severity only.
- n25 5:35.3 (racing incident, medium confidence): Pass, both on line. QDR_SHW1KS passed kintune zenko at T2 with both within 0.4 m of their lines; kintune lost 0.8 s and the place. Wet race.
- n26 5:58.9 (#86 Overfast-_ sev 4, medium confidence): Late dive, moved across. Fighting for the lead at T4 Overfast-_ was behind until the last moment (-2.2 m half a second before, 0.6 m at the touch), closed 13 km/h and moved 3 m towards Outdoorflame83, who slid 34 deg and lost 2.1 s.
- n27 6:13.8 (#8 Stepino81 sev 1, medium confidence): Tapped the car ahead. On the straight Stepino81 tapped Prijo_1926 from behind; Prijo lost 0.5 s. Very light.
- n30 6:44.7 (#25 Yeetmendab sev 4, medium confidence): Late dive into the car ahead. Into T7 Yeetmendab was 2.2 m behind half a second before and arrived 20 km/h faster, hitting jayferr1269, who slid 37 deg and went off.
- near_miss-3-16-382 6:22.7 (#2 Prijo_1926 sev 3, low confidence): Moved across a car alongside. At 177 km/h Prijo_1926 moved 3.5 m towards jayferr1269, who was alongside (1.7 m), until they nearly touched; jayferr had to brake (0.62) and lost 21 km/h.

## 2026-11-29_15-30-26_Brazil
19 contact incidents, 48 no-contact candidates: 13 fault, 2 both, 1 racing incident, 51 none.

| Driver | Points |
|---|---|
| #19 toni2608 | -13 |
| #69 Ayrton_Senna109 | -12.5 |
| #2 Prijo_1926 | -8 |
| #8 Stepino81 | -3.5 |
| #2 jayferr1269 | -2 |
| #70 kintune zenko | -1 |
| #15 vanderdeured | -1.0 |
| #81 FPR_SAMUEL | -0.5 |

- n1 0:05.0 (#70 kintune zenko sev 3, low confidence): Not alongside enough. On the run to T1 on lap 1 kintune zenko came from behind (-0.5 m half a second before) 17 km/h faster and touched Outdoorflame83 at 2.7 m overlap; Outdoorflame slid and lost four places, kintune three. Neither moved towards the other, so low confidence.
- n3 0:08.8 (#69 Ayrton_Senna109 sev 2, low confidence): Braked too late, moved across. Into T1 on lap 1 Ayrton_Senna109 braked 41% later than his own laps and came 3.6 m towards GreMi_Gaming, who was alongside (3.3 m); the lines put GreMi 0.5 m towards Senna. Only Senna lost real time (1.0 s).
- n6 0:12.4 (#19 toni2608 sev 5, high confidence): Rejoined the racing line too fast. On lap 1 toni2608 came back onto the racing line very fast at the T1 apex, right in front of Prijo_1926, who could not do anything; toni lost 2.7 s and five places.
- n8 0:22.1 (#2 Prijo_1926 sev 6, #19 toni2608 sev 6, high confidence): Both drifted together. On the straight on lap 1 Prijo_1926 and toni2608 were side by side (2.2 m) and both drifted towards each other; both should have left more space. toni spun and retired, Prijo lost 3.0 s.
- n9 0:25.9 (#69 CryWoLi sev 1, medium confidence): Light touch: not alongside enough. Light contact that nobody really felt, but the numbers show a wrong move: M2 not alongside enough (-5.2 m overlap at turn-in, needs 2.5). Small severity only.
- n10 0:27.1 (#69 Ayrton_Senna109 sev 4, medium confidence): Late dive into the car ahead. At T2 on lap 1 Ayrton_Senna109 came from 12.5 m back a second before and arrived 27 km/h faster, hitting jayferr1269 at the apex; jayferr lost 1.3 s and three places.
- n11 0:27.2 (#15 vanderdeured sev 2, medium confidence): Light touch: inside car moved across into the car alongside. Light contact that nobody really felt (#25 Yeetmendab off 0.5 s), but the numbers show a wrong move: M4 inside car moved across into the car alongside (3.2 m); M6 moved across on a straight into a car alongside (1.3 m). Small severity only.
- n12 0:39.3 (#8 Stepino81 sev 4, #69 Ayrton_Senna109 sev 4, high confidence): Hit the car ahead, twice in a row. On the T3 exit on lap 1 Stepino81, not alongside, hit vanderdeured, and Ayrton_Senna109, closing 17 km/h, hit Stepino straight after. vanderdeured lost 1.1 s, Stepino 1.6 s, Senna 6.2 s.
- n13 0:51.8 (#69 Ayrton_Senna109 sev 5, medium confidence): Ran into the car ahead. On the run to T6 on lap 1 Ayrton_Senna109 was never properly alongside (0.65 m at the touch) and closed 11 km/h on Stepino81, who stayed on his line; both spun and Stepino lost 1.5 s.
- n15 1:31.2 (racing incident, low confidence): Side by side at speed. FPR_SAMUEL and CryWoLi were alongside at 290 km/h for 2 s (1.3-1.7 m); FPR moved away from his line and CryWoLi drifted 0.9 m towards him while staying on his expected line. Both crashed and retired. Neither left the line he was expected to hold.
- n16 1:37.2 (#8 Stepino81 sev 2, low confidence): Moved across on a straight. At 313 km/h Stepino81 moved 1.1 m beyond his line towards vanderdeured, who was 0.8 m alongside; vanderdeured slid and lost 1.65 s but gained two places.
- n17 2:39.6 (#2 jayferr1269 sev 3, low confidence): Inside car ran wide. Into T1 jayferr1269 passed vanderdeured on the inside and came 2.1 m beyond his line towards him, running vanderdeured out of road; vanderdeured lost 2.4 s and two places. The v12 lines had both on line.
- near_miss-15-6-23 0:23.7 (#2 jayferr1269 sev 3, low confidence): Moved across a car alongside. At 320 km/h on lap 1 jayferr1269 moved 3.3 m towards CryWoLi, who was alongside (3.5 m), to 0.2 m apart; CryWoLi had to brake (0.88) and steer away.
- near_miss-10-6-24 0:24.9 (#81 FPR_SAMUEL sev 2, low confidence): Moved across a car alongside. On lap 1 FPR_SAMUEL moved 3.2 m towards CryWoLi, who was fully alongside (4.4 m); CryWoLi braked hard and steered away with 1 m to spare. Small.
- corner_cut-12-27 0:27.5 (#15 vanderdeured sev 2, low confidence): Gained by cutting the corner. On lap 1 vanderdeured cut the corner by 1.3 m, gained 1.4 s and passed Yeetmendab and jayferr1269 without giving the places back. The game did not penalise it.
- unsafe_rejoin-2-15-41 0:41.0 (#69 Ayrton_Senna109 sev 3, medium confidence): Unsafe rejoin. Ayrton_Senna109 came back from an off 14 m ahead of jayferr1269, who was 23 km/h faster and had to brake fully (1.0) to keep a 1 m gap.

## Least-sure candidates from this batch (for the final 20)

1. 28 Nov Spa n15 (Ayrton_Senna109 sev 5): jayferr spun after Senna came 1.45 m beyond his line on the straight, but jayferr also moved 1.2 m towards Senna; he had no room on his side, which may be why. If jayferr drifted first it is both.
2. 28 Nov Miami n8 (KLI_DAGOON sev 4): the fact sheet has KLI 2.0 m beyond his line, the v12 lines have both on line. Lap 1 with chaos ahead; could be a racing incident.
3. 28 Nov Silverstone R2 n6 (Outdoorflame83 sev 4): the lines put Outdoorflame 0.9 m towards niet_Lars123, the fact sheet puts him on his line and Lars moving across. Lars lost 13 s, so the call matters.
4. 28 Nov Spa n5 (Kegis sev 3): Senna lost 4.2 s; fact sheet has Kegis 1.4 m beyond his line, lines have both on line.
5. 29 Nov Brazil n15 (racing incident): both cars retired at 290 km/h. CryWoLi drifted 0.9 m towards FPR_SAMUEL but stayed on his expected line. GreMi asked for fewer racing incidents; it could be CryWoLi sev 3-4.
6. 29 Nov Brazil n17 (jayferr1269 sev 3): fact sheet has jayferr 2.1 m beyond his line on the inside, lines have both on line; vanderdeured lost 2.4 s and two places.
7. 28 Nov Baku R2 n3 and n5 (both, 4/4 and 3/3): two lap-1 chain touches between ReekyStingray56 and vanderdeured where each was partly a victim of the other; the split could easily be one-sided.
8. 28 Nov Hungaroring n2 (Ayrton_Senna109 3 + Outdoorflame83 3): a chain where Senna hit Outdoorflame first; Outdoorflame may have been pushed into the cars ahead rather than closing on his own.
9. 29 Nov Austria n13 (Yeetmendab 5 + FPR_SAMUEL 2): FPR closed 47 km/h into Yeetmendab, who moved 1.9 m (a possible late block). It is unclear who caused that last touch.
10. 29 Nov Austria n21 (EthanMoonski sev 2): Ethan lost the car on the wet straight with Stepino right behind. Losing grip in the rain may not be a fault at all.
11. Weaving calls at sev 4 with no contact (28 Nov Brazil weave-11-13-212 Senna, Melbourne Ethan, Losail DevilDriver, Jeddah jayferr and ItzH): the scan counts direction changes, which can also be normal line choice or slipstream moves.
12. Ghosted overlaps called none (28 Nov Baku R2, 29 Nov Baku and Austria near misses): if GreMi wants moves towards a ghosted car to count, several become sev 2-3.
13. 29 Nov Brazil corner_cut-12-27 (vanderdeured sev 2): gained 1.4 s and two places on lap 1 without a game penalty; it may have been avoiding the T2 pile-up.
