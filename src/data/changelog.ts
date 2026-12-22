export interface ChangelogEntry {
  id: string;
  date: string;
  type: "feat" | "fix" | "docs";
  title?: string;
  message: string;
  milestone?: boolean;
  destination:
    | "home"
    | "tracks"
    | "sessions"
    | "drivers"
    | "driver-dna"
    | "safety"
    | "performance"
    | "prizes"
    | "personal-safety"
    | "race"
    | "incidents";
}

// Curated site updates. Keep these focused on changes visitors can notice;
// raw commit history also contains routine uploads and staff-only corrections.
const changelog: ChangelogEntry[] = [
  {
    id: "christmas-races",
    date: "2026-12-22",
    type: "feat",
    title: "Christmas races, just for fun",
    message:
      "Races from the Christmas streams show in your sessions with a Christmas label. They don't count for your safety rating, performance rating, points, prizes or any ranking.",
    destination: "sessions",
  },
  {
    id: "dirty-streak-highlight",
    date: "2026-12-09",
    type: "feat",
    title: "Dirty multiplier, kick and ban marks in the SR ranking",
    message:
      "The dirty streak is now called the dirty multiplier. The SR ranking marks drivers who carry one into their next race (💥 x1.5), drivers close to the kick threshold or kicked last stream (⚠️ / ❌) and banned drivers (⛔). Your own SR page explains each one in a message at the top.",
    destination: "safety",
  },
  {
    id: "steward-progress",
    date: "2026-12-09",
    type: "feat",
    title: "Live judging progress and faster incident calls",
    message:
      "While the stewards judge a race, the Incidents page now shows how far they are, with a percentage and a bar (\"64%, 29 of 45 incidents judged\"). Once every call is in, the incidents and your new SR go on the site first, before the slower extras, and the page picks them up within seconds, each with its incident id (like 1209-MEL-01) from the start.",
    destination: "incidents",
  },
  {
    id: "dirty-streak-trigger",
    date: "2026-12-09",
    type: "fix",
    title: "Dirty multiplier keeps counting on the incident that makes a race dirty",
    message:
      "If you already carry a dirty multiplier, the incident that makes your next race dirty now counts at that multiplier instead of x1. Only the incidents after it go up to the next step.",
    destination: "safety",
  },
  {
    id: "screen-names-one-driver",
    date: "2026-12-09",
    type: "fix",
    title: "Hidden drivers keep one name across streams",
    message:
      "When the results screen is read a little differently from one stream to the next, a hidden driver now keeps the name he already has instead of turning into a new driver with his own stats and SR.",
    destination: "drivers",
  },
  {
    id: "sr-tier-at-incident",
    date: "2026-12-09",
    type: "fix",
    title: "SR tier set at the moment of each incident",
    message:
      "The SR-tier multiplier now uses your SR right before each incident, so what you already lost earlier in a race counts. An incident's breakdown on your SR page shows the SR it was judged at.",
    destination: "personal-safety",
  },
  {
    id: "kick-points-and-habit-breakdown",
    date: "2026-12-09",
    type: "fix",
    title: "Kick lines and repeat habits in the incident breakdown",
    message:
      "The kick lines now count your penalty points with the dirty-streak and repeat-habit multipliers, but without the SR tier. The lines are 25 points in one race and 40 in one stream. An incident's breakdown on your SR page now shows its repeat-habit multiplier and includes it in the cost.",
    destination: "personal-safety",
  },
  {
    id: "leaderboard-follows-games",
    date: "2026-12-09",
    type: "fix",
    title: "Leaderboard follows the Games filter",
    message:
      "The leaderboard now shows the games picked in the view options. With All games it ranks every F1 26, F1 25 and F2 race together, instead of forcing you to pick one game. The leaderboard and setup pictures in Discord update again too.",
    destination: "drivers",
  },
  {
    id: "hidden-names-lobby-seat",
    date: "2026-12-07",
    type: "fix",
    title: "Hidden drivers named in every race of a stream",
    message:
      "A driver with a hidden name now keeps the name we found for them across the whole stream, even in a race where the results screen could not be read or the lobby switched to F2 cars with new numbers. The race viewer, the incident viewer and the incident texts all show the same name.",
    destination: "incidents",
  },
  {
    id: "live-ai-steward",
    date: "2026-12-03",
    type: "feat",
    title: "Incidents judged during the race",
    message:
      "From 3 December an AI steward follows every race live and judges each incident while the race is still running: contacts, failed take-out attempts, big corner cuts, brake checks, weaving and unsafe rejoins. Nothing shows until it is judged, so a race may show a short \"Being judged\" banner on the Incidents page, and the calls appear within minutes of the flag.",
    destination: "incidents",
  },
  {
    id: "sr-page-option-c",
    date: "2026-12-01",
    type: "feat",
    title: "A clearer personal Safety Rating page",
    message:
      "Your SR page is rebuilt around three tabs: Streams, Driving tips and Prizes, each with a teaser number. Step through your streams with the big back and next arrows or click any point on the SR graph. Each stream tells you in one paragraph what happened, then you pick a race and click an incident: a side panel shows the call, the drivers, the penalty maths and big Protest and Watch buttons. Driving tips now show the live repeat-habit multiplier, and Prizes shows your progress and the standings with you highlighted.",
    milestone: true,
    destination: "personal-safety",
  },
  {
    id: "sr-repeat-habits",
    date: "2026-12-01",
    type: "feat",
    title: "Repeat habits cost more, fixing them pays",
    message:
      "When you cause an incident that one of your top 3 driving tips already warned about, it now costs x1.25 in your Safety Rating once the habit showed up in 3 of your last 40 races, and x1.5 from 6. It stacks with the SR tier and the dirty streak; the incident itself still shows the normal penalty. Stay clear of the habit for 10 races and it's fixed: +2 SR and the extras of that habit are given back. Your race cards show every repeat-habit extra.",
    destination: "personal-safety",
  },
  {
    id: "incident-timing-no-contact",
    date: "2026-12-01",
    type: "fix",
    title: "Incidents open at the right moment",
    message:
      "Every incident now opens on the touch that got the call, not on an earlier brush, and calls without contact (failed take-outs, unsafe rejoins) open where the cars came closest and say 'no contact'. The gap under the replay is now the space between the car bodies, not their centres. Touches in the first five seconds of a race are no longer missed, so every car in a lap-1 pile-up is part of the incident.",
    destination: "incidents",
  },
  {
    id: "incident-ids",
    date: "2026-12-01",
    type: "fix",
    title: "One id per incident, the same call everywhere",
    message:
      "Every incident now has its own id (like 1128-SIL2-05), shown in the incident viewer and on the Safety Rating page. Both pages show the same call, severity and points for it, driver names in the viewer open their Safety Rating at that incident again, and the extra 'racing incident' row next to a fault call is gone. From November on, the incident viewer and the race viewer only show the AI steward's calls.",
    destination: "incidents",
  },
  {
    id: "november-rejudge",
    date: "2026-11-30",
    type: "feat",
    title: "Every November incident judged again",
    message:
      "All November races were judged again by the AI steward, touch by touch: contacts and moves without contact (failed take-outs, brake tests, weaving, unsafe rejoins). Each incident shows who was at fault, the type, the severity and why, with official turn numbers. The incident viewer and Safety Rating now use these calls for November.",
    destination: "incidents",
    milestone: true,
  },
  {
    id: "clean-driving-prizes",
    date: "2026-11-30",
    type: "feat",
    title: "Monthly clean driving prizes",
    message:
      "Every month, three prizes of €10, all drawn live on stream: a draw among the top 5 by SR, a draw among the top 5 cleanest drivers (fewest penalty points per race), and a lottery with one ticket for every clean race. In the top 5 draws, the better your number, the bigger your chance. You need 10 races that month and SR above 50 to take part. The Prizes page shows the live standings and your own month, and your SR page shows where you stand. A finished month stays on show until its winners are drawn. The prizes start in December; November is a test month.",
    destination: "prizes",
    milestone: true,
  },
  {
    id: "driving-tips",
    date: "2026-11-30",
    type: "feat",
    title: "Driving tips on your SR page",
    message:
      "Your personal SR page now shows driving tips based on the incidents where you were at fault, compared with the rest of the league: braking, leaving room, overtaking, lap 1, car control and more. Each tip shows how much SR it cost you, your numbers next to the league's and the incidents to watch, plus what you're doing well and getting better at.",
    destination: "personal-safety",
  },
  {
    id: "dirty-streak-trigger-fix",
    date: "2026-11-30",
    type: "fix",
    title: "Dirty streak no longer hits the incident that starts it",
    message:
      "The incident that makes your race dirty now always costs its normal points. Only the penalties after it, and in your next races, get the dirty streak multiplier.",
    destination: "safety",
  },
  {
    id: "ai-steward-severity-points",
    date: "2026-11-29",
    type: "feat",
    title: "AI steward calls and points per severity",
    message:
      "Incidents of the streams from 15 Nov are now judged by the AI steward, using the expected racing lines, and staff grades still stand. A contact you cause now costs the points of its own severity, from 0.5 for a 2 and 5 for a normal crash (a 5) up to 35 for a 10, and several touches in one incident add up as your worst touch plus half of each other one. Double-header second races are judged too now.",
    destination: "safety",
  },
  {
    id: "incident-rules-v17",
    date: "2026-11-25",
    type: "feat",
    title: "New incident rules (v1.7)",
    message:
      "Incidents are now judged by rulebook v1.7: more light taps and battle touches count as racing incidents, while clear moves into another car still get the blame. Every race from 11 Nov has been judged again with it, so many Safety Ratings went up. Staff grades stay as they were.",
    destination: "safety",
  },
  {
    id: "performance-rating",
    date: "2026-11-25",
    type: "feat",
    title: "New: Performance Rating",
    message:
      "Every driver now has a pace and racecraft score from 1.0 to 10.0 with a Bronze, Silver or Gold rank. See the ranking, your own profile with battle tells, and a battle preview against any rival. Overtaking and defending only count close fights with cars at your pace or quicker, so your grid spot doesn't help or hurt. Your last 40 races count, newest first like the SR, pace is compared head to head across races, and only the best driver in each part gets a 10. The new emblem sits before your SR on the home page, the driver lists, the driver picker and the race viewer.",
    milestone: true,
    destination: "performance",
  },
  {
    id: "faster-race-publish",
    date: "2026-11-25",
    type: "fix",
    message:
      "New races show up on the site much sooner after the race is saved, usually within a minute, even while the previous race is still being analysed.",
    destination: "sessions",
  },
  {
    id: "renamed-gridmi",
    date: "2026-11-25",
    type: "feat",
    title: "GreMi Gang Race Stats is now GridMi",
    message:
      "Same races, stats, safety ratings and links, with a new name in the header, browser tab and link previews.",
    milestone: true,
    destination: "home",
  },
  {
    id: "rulebook-v16",
    date: "2026-11-20",
    type: "feat",
    message:
      "New incident rules (v1.6) for safety rating, made with GreMi over five rounds of real incidents. Calls now compare each car with the rest of the field: braking later or softer than everyone else, moving towards a car that held its line, and rejoining into someone. Bigger moves get a higher severity, and a touch where nobody lost time is no longer an incident. Races from 11 Nov onwards have been judged again with these rules; older races keep their calls. Two hidden-name cars with the same number now show their team too, so calls land on the right car.",
    destination: "safety",
  },
  {
    id: "incident-all-contacts",
    date: "2026-11-16",
    type: "feat",
    message:
      "When an incident has more than one contact, the incident viewer now lists each one with its own call, and marks them all on the timeline. The contact the call comes from is shown in red. Click a contact to jump to it.",
    destination: "incidents",
  },
  {
    id: "exact-incident-links-frozen-calls",
    date: "2026-11-16",
    type: "fix",
    message:
      "Watch links from your safety rating and the staff page now open exactly that incident in the incident viewer, in every race (Bahrain races used to open another race), and older races from October can be watched too. Calls on past races also stay as they were: only a staff decision (a protest or a corrected incident) can still change one, and its severity now shows everywhere: on the safety rating page and in the incident viewer.",
    destination: "incidents",
  },
  {
    id: "award-roles-per-stream",
    date: "2026-11-12",
    type: "fix",
    message:
      "Award highlights and the Discord award roles count only finished streams and change once per stream, never mid-stream or on days without one. A tie keeps the current holder, equal counts favour fewer races, and Cleanest and DOTD need 5 races.",
    destination: "home",
  },
  {
    id: "safety-active-drivers",
    date: "2026-11-12",
    type: "feat",
    message:
      "The safety rating ranking now lists drivers from the last 5 streams (your own driver always stays), with a Last stream switch to see only who raced most recently.",
    destination: "safety",
  },
  {
    id: "incident-race-timer",
    date: "2026-11-12",
    type: "feat",
    message:
      "Incidents show a race timer while they play, in the same minutes:seconds as the race viewer, and new incidents are kept smaller: at most 15 seconds, two corners and three drivers unless it's one pile-up.",
    destination: "incidents",
  },
  {
    id: "driver-dna-updates",
    date: "2026-11-12",
    type: "feat",
    message:
      "Driver DNA now combines richer archetypes and field-aware stats with profile fit history, radar charts, and linked leaderboards.",
    destination: "driver-dna",
  },
  {
    id: "stream-races-only",
    date: "2026-11-10",
    type: "fix",
    message:
      "Results, standings and safety ratings now only count races driven live on stream; offline races are left out automatically.",
    destination: "sessions",
  },
  {
    id: "track-page-polish",
    date: "2026-11-06",
    type: "fix",
    message: "Track filters no longer jump the page or hide behind panels.",
    destination: "tracks",
  },
  {
    id: "track-analysis",
    date: "2026-11-06",
    type: "feat",
    message:
      "Compare corner pace, sort tracks, and follow race and qualifying records.",
    destination: "tracks",
  },
  {
    id: "session-archive-search",
    date: "2026-11-06",
    type: "feat",
    message: "Search sessions by track and type.",
    destination: "sessions",
  },
  {
    id: "league-stats-highlights",
    date: "2026-11-06",
    type: "feat",
    message:
      "Compare expanded league stats and collision blame with one date filter.",
    destination: "drivers",
  },
  {
    id: "incident-viewer-updates",
    date: "2026-11-06",
    type: "feat",
    message:
      "Map, filter, and replay incidents; reviews include blame and steward decisions.",
    destination: "incidents",
  },
  {
    id: "site-ui-refresh",
    date: "2026-11-05",
    type: "feat",
    title: "A fresh look for GreMi Gang Race Stats",
    message: "A cleaner layout, calmer race cards, and simpler navigation.",
    milestone: true,
    destination: "home",
  },
  {
    id: "safety-rating-v25",
    date: "2026-11-04",
    type: "feat",
    message:
      "Safety Rating 2.5 uses your last 30 races and explains score changes.",
    destination: "personal-safety",
  },
  {
    id: "race-viewer-tools",
    date: "2026-11-02",
    type: "feat",
    message:
      "Follow races, jump to incidents, and share links to exact moments.",
    destination: "race",
  },
];

export default changelog;
