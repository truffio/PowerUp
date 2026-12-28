# Decisions

Newest first. These take precedence over the specification where they differ.

| ID | Date | Decision |
|---|---|---|
| D-11 | 2026-12-28 | The game opens in French. English stays available on the start screen and in the menu. The language never changes what happens in a game. |
| D-10 | 2026-12-28 | The battery's description says that running dams already cover most evenings (#62). |
| D-09 | 2026-12-28 | Time pauses when a new danger alert appears, at any speed (#60). A dismissed alert that returns as a reminder does not pause again. |
| D-08 | 2026-12-28 | First playable includes a savings target, saving to a file and a "Less movement" setting. Reading the tutorial aloud waits. |
| D-07 | 2026-12-28 | Building starts from the map: choose a plot, then what to build. |
| D-06 | 2026-12-28 | Alpine River Valley starting values agreed: $60M cash and 2.1 Mt carbon budget at Elementary, eight plots. See `alpine-river-valley-data.md`. |
| D-05 | 2026-12-27 | Any technology can be built on any free plot with enough space, including nuclear and new coal. The consequences of a poor site grow with difficulty (spec §5.3). |
| D-04 | 2026-12-27 | Electricity is never sold. Income is government funding every three simulated months, and unspent cash carries over (spec §10). |
| D-03 | 2026-12-27 | Every map starts with an existing, polluting coal plant that is already paid for. |
| D-02 | 2026-12-27 | Work happens on the `dev` branch. The first milestone is Alpine River Valley at Elementary. |
| D-01 | 2026-12-27 | Browser game built with Phaser 4, React and a simulation in a background thread (option B in `architecture-options.md`). |

## Still open

- How much water the dam operator holds back (#61), and the rules in `config/game-rules.json`: the project owner is still testing.
- Whether shortages should reduce funding, and by how much (#44). Built as specified for now: never below 75%.
- Balance of the other maps and levels, whose starting cash is probably too high (#44).
