C = {
 3: dict(f=[('jayferr', 5), ('vanderdeured', 5)], type='Not alongside enough + braked where nobody brakes', conf='medium',
   why="On the run to T6 jayferr went for the pass closing 21 km/h without being alongside (0.1 m overlap, -1.0 m just before) and should have backed out, while vanderdeured braked (0.65) where nobody brakes; jayferr spun and lost 3 s."),
 4: dict(f=[('Overfast', 5)], type='Ran into the car ahead', conf='high',
   why="Into T10 Overfast was never alongside (-0.4 m, -1.9 m just before), closed 10 km/h with no room on his side and hit the leader Stepino, who was on his line; both spun, Stepino lost 7.4 s and P1->P4."),
 5: dict(f=[('KLI_DAGOON', 5)], type='Ran into the car ahead into T1', conf='high',
   why="Into T1 KLI_DAGOON was not alongside (-0.25 m, -1.6 m just before), closed 17 km/h and came 0.9 m off his line towards Overfast; Overfast went off for 1.5 s and lost 2.9 s."),
}
S = {
 'unsafe_rejoin-1-4-118': dict(f=('vanderdeured', 3), type='Unsafe rejoin', conf='low', why="vanderdeured rejoined at 157 km/h with KLI_DAGOON arriving at 193 km/h, who had to steer away hard (0.96); no contact, no time lost, so a small severity."),
 'weave-0-5-364': dict(f=('EthanMoonski', 4), type='Weaving in front of a close car', conf='low', why="Ethan changed direction five times with GreMi 6 m behind: weaving in front of a close car is reckless even without contact."),
}
