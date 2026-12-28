# Test procedures: First playable

Each objective states what must be shown to a player, then how it is checked. **E2E** runs in a real browser (`tests/e2e/`), **Sim** runs the simulation without graphics (`tests/sim/`, `tests/balance/`), **Manual** needs a person. Unless stated, a procedure starts a new Alpine River Valley game at Elementary with seed 1, without the tutorial.

## Understand the territory

| ID | Feature | Objective | Procedure and expected result | How |
|---|---|---|---|---|
| TO-14.1 | #14 | The player knows what they are taking on | Open the game. Starting plants, $60M, 2.1 million tonnes, goal and level are shown before starting | E2E |
| TO-14.2 | #14 | The level cannot change during a game | Start, open the menu. Elementary is shown with no control to change it; other levels say "Coming later" | E2E |
| TO-14.3 | #14 | Demand is met from day one | Run 30 days with no action. No shortage | Sim |
| TO-15.1 | #15 | The player can explore while paused | Pause, pan, zoom, open the town, dam, coal plant and a free plot. Each shows its facts and actions | E2E |
| TO-16.1 | #16 | Balance is always visible | In normal play, needs, supplied and each source are shown in MW and add up | E2E |
| TO-16.2 | #16 | A shortage differs by words and symbol, not only colour | Close both stations. The bar says "Short by … MW" with a warning symbol | E2E |
| TO-17.1 | #17 | Solar stops at night, wind farms behave alike | Run a year. Solar is zero at night; output of the two ridges is strongly related | Sim |
| TO-17.2 | #17 | Time, season and weather are visible | Advance a day. Date, hour, season and weather text change | E2E |

## Build and run

| ID | Feature | Objective | Procedure and expected result | How |
|---|---|---|---|---|
| TO-18.1 | #18 | Every technology can be compared on a plot | Open South Meadow. Eight choices show size, site, price, time and CO₂; those too big or too expensive say why | E2E |
| TO-19.1 | #19 | A project is paid once, takes time, then produces | Build solar on South Meadow. Cash falls by the price shown; nothing is produced until the opening date; an alert announces it | E2E, Sim |
| TO-19.2 | #19 | Refused projects cost nothing | Try unaffordable, oversized and occupied. Cash and map are unchanged and the reason is given | Sim |
| TO-19.3 | #19 | A poor site warns but never blocks | Choose a gas peaker on Town Edge with enough cash. Consequences and a better place are shown; "Build here anyway" works | E2E |
| TO-20.1 | #20 | Cancelling refunds what was shown | Build, wait, cancel. The refund shown is paid and the plot is free. A finished plant has no cancel action | E2E, Sim |
| TO-21.1 | #21 | Stations can be limited, paused, restarted and closed | Do each to the coal plant. Cost, delay and effect are shown first; closing says it cannot be undone | E2E, Sim |
| TO-21.2 | #21 | Closing too early is warned about | Open "Close for good" on day one. A shortage warning in MW is shown | E2E |
| TO-22.1 | #22 | Batteries lose some energy and run out | Run with a battery. Stored energy stays within limits; energy out is less than energy in; empty means no output | Sim |
| TO-22.2 | #22 | Battery state is readable | Open a battery. MWh stored and "charging", "supplying" or "idle" are shown | E2E |
| TO-23.1 | #23 | Water limits the dam | Remove inflow. The level falls and output drops to what is left | Sim |
| TO-23.2 | #23 | Reservoir level and direction are visible | Start a game. Percentage and rising or falling are on the map | E2E |

## Plan ahead

| ID | Feature | Objective | Procedure and expected result | How |
|---|---|---|---|---|
| TO-24.1 | #24 | Speed never changes results | Run the same commands in batches of 1, 24 and 168 hours. Final states are identical | Sim |
| TO-24.2 | #24 | Pause stops time but not planning | Pause, build. The date stays; the project is accepted | E2E |
| TO-25.1 | #25 | The forecast covers what is coming | Start a project and open the forecast. It covers 24 months, adds the project from its opening date, is marked as an estimate and names risky months | E2E, Sim |
| TO-26.1 | #26 | The past can be reviewed exactly | After a month, open last day, month and year. Values can be read with units, also as a table | E2E |
| TO-27.1 | #27 | Alerts lead to the cause and do not pile up | Cause a long shortage. One alert appears, suggests an action, and tapping it opens the cause | E2E, Sim |
| TO-27.2 | #27 | A danger gives time to act | Pause the coal plant and run at 3×. Time stops when the shortage begins, the alert says so, and the player can go on | E2E, Sim |
| TO-28.1 | #28 | A shortage is seen on the map and recorded | Close both stations. The town goes dark and shows the MW short; the energy not delivered appears in history | E2E |
| TO-29.1 | #29 | The dry season is announced, felt and survivable | Run prepared strategies through years 3 and 4. Warning 12 months before; lower water; higher winter demand; no severe shortage; a summary afterwards | Sim |

## Money and carbon

| ID | Feature | Objective | Procedure and expected result | How |
|---|---|---|---|---|
| TO-30.1 | #30 | Funding arrives on time and follows the rules | Run two years, with and without shortages. Payment at the start and every three months; never below 75%; the reduction is explained | Sim, E2E |
| TO-31.1 | #31 | The figures add up | Compare the last three months' lines with the change in cash. Equal to the cent | Sim |
| TO-31.2 | #31 | Negative cash gives time to recover | Force cash below zero. A warning gives the days left; defeat comes after 30 days | Sim, E2E |
| TO-32.1 | #32 | Carbon used never comes back | Burn coal, close it. The budget never rises; the rate falls to zero; time left is marked as an estimate | Sim, E2E |
| TO-45.1 | #45 | A savings target helps and buys nothing | Set, change and clear a target. Progress, amount to go and estimated date are shown; an alert says when it is reached; cash is untouched | E2E, Sim |

## Win, lose and learn

| ID | Feature | Objective | Procedure and expected result | How |
|---|---|---|---|---|
| TO-33.1 | #33 | Goals show progress and resets | Meet all goals, then miss one. Months count up, reset, and the missed goal is named. Twelve in a row wins | Sim, E2E |
| TO-34.1 | #34 | Every defeat is warned about | Lose by carbon, shortage and cash. Each has an earlier warning with the margin left, and a plain reason at the end | Sim |
| TO-35.1 | #35 | Results explain and allow another try | Finish a game. Results, mix by year and reasons are shown. "Same weather" repeats the same weather; "new weather" does not | E2E |
| TO-36.1 | #36 | The tutorial teaches by doing | Follow all eight steps, then replay it, then skip it. Each step waits for the action | E2E |
| TO-37.1 | #37 | Explanations can be found again | Dismiss a tip, find it in the glossary, search "MWh" | E2E |

## Play comfortably

| ID | Feature | Objective | Procedure and expected result | How |
|---|---|---|---|---|
| TO-38.1 | #38 | Resuming continues the same future | Save mid-game, reload the page, continue. State and later weather match an uninterrupted run | Sim, E2E |
| TO-38.2 | #38 | A broken save harms nothing else | Damage one save. A clear message appears; the others still load | E2E |
| TO-39.1 | #39 | Everything works by touch | Build, open a station, change speed and open each screen on a tablet with touch only. Targets are at least 44 pixels | E2E |
| TO-39.2 | #39 | Shortcuts work | Space, 1, 2, 3, P, M, G and Esc do what the menu says | E2E |
| TO-40.1 | #40 | Nothing depends on colour, and text can grow | Automated accessibility check on every screen; with bigger text no control is cut off | E2E |
| TO-41.1 | #41 | Sources and assumptions are open | Open "Where our numbers come from". Reference data, game assumptions, subsidy and shortened building times are labelled | E2E |
| TO-46.1 | #46 | A game can be kept as a file | Save to a file, open it, compare. A damaged file gives a clear message and changes nothing | E2E |
| TO-47.1 | #47 | Movement can be reduced | With the device preference on, the setting starts on. Switch it, reload: it is remembered and decoration stops | E2E |
| TO-64.1 | #64 | The game is in French, or English if chosen | Open the game: it is in French. Switch to English and reload: it is kept. Switch back in the menu: the map changes at once | E2E |
| TO-64.2 | #64 | Nothing is left in English | Visit every main screen in French, on desktop and tablet sizes. No English text, no cut-off control | E2E |
| TO-64.3 | #64 | The language only changes words | Play the same game in both languages. The saved states are identical | Sim |

## Results, 2026-12-28

Commit `a6ec406`. All E2E and Sim procedures above pass.

- `npm run check`: 419 tests.
- `npm run test:e2e`: 70 runs on Chromium, at 1440x900, 1180x820 and 820x1180.
- `npm run test:balance`: 25 tests.

The first run of the browser tests found six faults, in TO-16.1, 20.1, 30.1, 39.1 and 40.1 (two). They are fixed. Later the same day, time was made to pause on a new danger alert (TO-27.2), because at 3x the last warning before a shortage defeat could be under a second. With that change: 425 tests and 71 browser runs pass.

The French version (#64) was added after that: 432 tests, 81 browser runs and 25 balance tests pass. One accessibility test tapped a place beyond the edge of a portrait tablet and could fail; it now opens places with the keyboard.

Not checked: other browsers, real tablets, the sounds by ear, and screen readers in use. The manual checklist below has not been started.

## Manual checklist

- [ ] Play 20 minutes on a real iPad and a real Android tablet: smooth, comfortable to tap, no accidental page zoom.
- [ ] A child aged 8 to 12 completes the tutorial without help (#36).
- [ ] View the game in greyscale and with a colour-blindness filter (#40).
- [ ] A full game takes about 20 to 45 minutes (spec §4).
- [ ] The dry season feels like a challenge, not a formality or a trap (#29, #44).
- [ ] A French speaker reads the whole game in French: simple, natural and correct (#64).
