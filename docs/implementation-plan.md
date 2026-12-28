# Implementation plan: First playable

Date: 2026-12-28. Scope: Alpine River Valley at Elementary, features #14 to #41 and #45 to #47.

**Approval:** the user asked for the build to start without a review of this plan. All work lands on `dev`. `main` is not touched, and no pull request to `main` is opened.

## Inputs and assumptions

- `docs/decisions.md` overrides the specification. Architecture: option B (Phaser 4, React, simulation in a background thread).
- `docs/ui/ui-proposal.md` and its wireframes are the reference for every screen. Their figures are examples; `config/` wins where they differ.
- No test-objective issues existed. The objectives and their procedures are in `docs/test-procedures.md`, not in separate issues.
- TypeScript stays on 6.0, because the lint tools do not support 7 yet.

### Gaps filled for this build

The specification leaves these open. They are game assumptions, stored in `config/game-rules.json` and easy to change.

| Topic | Value used |
|---|---|
| Cancelling a project | Refund of 80% of the price paid, multiplied by the share of construction still to do |
| Closing a station for good | Costs 5% of its full building price; $5M for the old coal plant |
| Paused (mothballed) station | 30% of fixed cost; 30 days to restart |
| Dam size | 50 MW per unit when bought, as in the agreed Alpine data |
| Dam away from a river | Can be built, produces nothing |
| Plant larger than the plot | Shown with the reason, cannot be bought (D-05: "with enough space") |
| Speeds | 6, 24 and 168 simulated hours per second |
| Choices on a plot | Eight: the seven in the wireframe plus the gas peaker, which the agreed Alpine data also rates |
| Winning reserve test | A simulated run of difficult days for each month of the coming year, using dependable supply only |
| Map art | Original drawn artwork. The concept board has five plots and a gas plant, but the map needs eight plots and a coal plant |

## Contract (fixed first, in T0)

| File | What it fixes |
|---|---|
| `src/contract/config.ts` | Zod schemas and types for all configuration, plus `loadGameConfig()` |
| `src/contract/state.ts` | `GameState`: everything that is saved, as plain JSON |
| `src/contract/commands.ts` | Player commands and their accepted/refused results |
| `src/contract/snapshot.ts` | The summary sent to the screens about ten times a second |
| `src/contract/queries.ts` | Questions to the simulation: quotes, forecast, history, money, station details, results |
| `src/contract/client.ts` | `GameClient`: the only way the screens and map reach the simulation |
| `src/contract/fixtures.ts` | Example snapshots and a fake client, so screens can be built before the simulation is ready |
| `src/sim/step.ts` | The hourly order from spec §4.1, calling one function per stage |

Rules: the simulation owns the truth; Phaser and React only display it. `src/sim` may not import a browser API, Phaser or React, read the clock, or use `Math.random`, `Math.sin`, `Math.exp`, `Math.pow` and similar (enforced by lint). All randomness comes from seeded streams kept in the state.

## Workstreams and ownership

| Workstream | Owns |
|---|---|
| Foundation | root config files, `src/contract/`, `src/sim/step.ts`, `src/main.tsx`, `src/App.tsx`, `config/game-rules.json` |
| Simulation, physical | `src/sim/physical/`, `tests/sim/physical/` |
| Simulation, rules | `src/sim/rules/`, `tests/sim/rules/` |
| Runtime and saves | `src/runtime/`, `tests/runtime/` |
| Map | `src/map/`, `public/map/`, `tests/map/` |
| Interface | `src/ui/<area>/` and `tests/ui/<area>/`, one folder per task |
| Validation | `tests/balance/`, `tests/e2e/`, `tools/` |

## Waves

```mermaid
flowchart LR
  T0[T0 Foundation and contract] --> T1[T1 Physical simulation]
  T0 --> T2[T2 Rules, money and goals]
  T0 --> T3[T3 Runtime and saves]
  T0 --> T4[T4 Map]
  T0 --> T5[T5 Main screen and menu]
  T0 --> T6[T6 Build and station]
  T0 --> T7[T7 Plan, money, goals, results]
  T0 --> T8[T8 Tutorial and glossary]
  T1 & T2 & T3 & T4 & T5 & T6 & T7 & T8 --> T9[T9 Integration]
  T9 --> T10[T10 Balance]
  T9 --> T11[T11 End-to-end tests]
```

## Tasks

| ID | Task | Wave | Depends on | Model, effort | Features |
|---|---|---|---|---|---|
| T0 | Foundation and contract | 0 | – | Opus, high (coordinator) | all |
| T1 | Physical simulation: weather, dispatch, storage, water, supply forecast | 1 | T0 | Opus, high | #17, #22, #23, #25, #29 |
| T2 | Rules: building, money, carbon, goals, alerts, history | 1 | T0 | Opus, high | #18–#21, #25–#27, #29–#35, #45 |
| T3 | Runtime: worker, speed control, saves, files | 1 | T0 | Opus, medium | #24, #38, #46 |
| T4 | Map: drawn valley, plots, stations, day and night, shortages | 1 | T0 | Opus, medium | #15, #17, #19, #28, #39, #40, #47 |
| T5 | Start screen, top bar, alerts, menu, settings, shortcuts | 1 | T0 | Sonnet, high | #14, #16, #24, #27, #28, #38–#40, #46, #47 |
| T6 | Build panel, poor-site warning, station panel | 1 | T0 | Sonnet, high | #15, #18–#23 |
| T7 | Plan and history, money and carbon, goals, results | 1 | T0 | Sonnet, high | #25, #26, #29–#35, #45 |
| T8 | Tutorial, tips, glossary, sources | 1 | T0 | Sonnet, medium | #36, #37, #41 |
| T9 | Integration and hands-on check | 2 | T1–T8 | Opus, high (coordinator) | all |
| T10 | Balance over many weather patterns | 3 | T9 | Opus, medium | #29, #44 |
| T11 | End-to-end tests in real browsers | 3 | T9 | Sonnet, high | all |

Opus takes the work where a mistake is hard to see (simulation, saves) or has no exact reference (map). Sonnet takes screens that are already well specified.

## Coordination rules

- Edit only the paths your task owns. Contract changes are requested in the task report and made by the coordinator.
- Start from the current `dev`. Commit on your own branch; do not push or merge.
- Stop every process you start, and only those.
- Report every difference from the wireframes or this plan.
- `npm run check` (types, lint, unit tests, build) must pass before a task is finished.

## Test strategy

| Level | Tool | Proves |
|---|---|---|
| Unit | Vitest | Each rule in isolation, including limits and refusals |
| Invariant | Vitest, multi-year runs | Energy, water, cash and carbon add up on every simulated hour (PB-001, 006–010) |
| Replay | Vitest | Same seed and commands give the same state at any batch size and after save and resume (PB-011, 021) |
| Component | Vitest with jsdom | Screens show the right figures, reasons and labels |
| Balance | Vitest over many seeds, run separately | At least two strategies win; doing nothing loses (PB-013) |
| End-to-end | Playwright on Chromium, desktop and tablet touch | The user procedures in `docs/test-procedures.md` |

## Risks

- **Balance.** The agreed values were checked only with a throwaway model, without the reserve test or siting effects. T10 may propose changes; agreed values are not changed silently.
- **Tablet performance** can only be confirmed on a real device.
- **A child's understanding** of the tutorial needs real children.

## How to run

`npm install`, then `npm run dev`. Tests: `npm test`, `npm run test:balance`, `npm run test:e2e`.
