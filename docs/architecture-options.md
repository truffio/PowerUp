# PowerUp (Power Balance): architecture options

Date: 2026-12-27. Based on game design specification v0.2.

## Spec summary and drivers

The player runs an electricity system on an illustrated 2D map, simulated hour by hour, across 5 maps and 4 difficulty tiers. Most of the spec (costs, weather, outages, finance) is content that any architecture can hold. These are the requirements that decide the architecture:

| # | Driver | Where in the spec |
|---|---|---|
| D1 | **Runs in the browser, on desktop and tablet, with touch.** Uses a game engine. | Your constraint; §1, §14, PB-015 |
| D2 | **Deterministic simulation.** Same seed and actions give the same result at any speed and after save/resume. | §4, PB-011, PB-021 |
| D3 | **Simulation runs without the graphics**, so 20 map/tier combinations can be tested over many seeds. | §16, §19, PB-013, PB-020 |
| D4 | **Half game, half dashboard.** Charts, tables, forecasts, a glossary and reports sit around the map, with accessible labels. | §14, §15 |
| D5 | **Data-driven content.** Maps, technologies and tiers are validated JSON, with one engine for all tiers. | §16, PB-014, PB-016 |

There is no login, multiplayer or server requirement, so none of the options has a backend. Raw speed is not a strong driver either: 20 years is only 175,200 hourly steps. A toy loop of that length over 60 assets took about 0.2 s on this PC. Real rules will be heavier, but the size is manageable. University stress tests, which repeat the run over many seeds, are the exception.

## Assumptions and open questions

- 2D illustrated maps with fixed building plots, as in the concept art. No 3D.
- Single player, with saves on the player's own device. No accounts.
- Built mainly by one person with AI help, so code and content that live in text files are an advantage.
- Open: is a visual scene editor important to you? If so, option C gains ground.
- Open: should the game work offline once loaded? All three options can add this later.

## Shared by options A and B

- **Phaser 4** (4.3.0, MIT licence): a 2D browser game engine used from code. It handles the map, sprites, camera, animation, touch and sound. It measured 408 KB compressed. Its older Canvas renderer is deprecated, so target WebGL (the browser's graphics-card interface).
- **TypeScript** for everything, built with **Vite**.
- **Simulation core**: plain TypeScript with no Phaser, browser or clock access. It takes a state and player actions and returns the next state. An ESLint rule should block forbidden imports.
- **Zod** checks the JSON configuration and saves. **Vitest** tests the core, and **Playwright** tests the game in real browsers.
- **Determinism rules**: a seeded random generator stored in the save, with a separate stream each for weather, outages and construction. Avoid `Math.sin`, `Math.exp` and similar inside the core, because browsers may round them differently; use fixed tables or our own versions.

## Option A: Simple (Phaser with plain HTML panels)

**In one sentence:** one TypeScript app where Phaser draws the map and hand-written HTML panels show the numbers.

```mermaid
flowchart LR
  J[JSON config] --> S[Simulation core]
  S --> P[Phaser map]
  S --> H[HTML panels and charts]
  P -->|player actions| S
  H -->|player actions| S
  S <--> D[(IndexedDB saves)]
```

**Components:** the shared set, plain HTML/CSS panels, uPlot for charts, and IndexedDB (the browser's built-in database) for saves.

**Hard parts**
- D1: strong. Small download, native touch support.
- D2, D3: strong. The core also runs in Node, so sweeps need no browser.
- D4: adequate for Elementary. Hand-written panels become tangled as College and University add finance, maintenance and forecast screens.
- D5: strong.
- Weak spot: the simulation shares a thread with the graphics, so stress tests can make the game stutter.

**Data:** JSON files in the repository; saves in the browser. Players can lose saves by clearing browser data, so add file export.

**Running it:** static files on a host such as Cloudflare Pages or Netlify. Estimate: $0–20 a month. Little to maintain.

**Building it:** smallest effort. Needs TypeScript and basic Phaser. Biggest unknown: how soon the panels outgrow the approach.

**Risks and limits:** a probable interface rewrite around the College tier.

**Path forward:** to B, keep the core, config, tests and Phaser map; rewrite the panels.

## Option B: Balanced (Phaser, React and a background simulation)

**In one sentence:** Phaser draws the map, React runs the dashboard, and the simulation runs in the background so neither is slowed down.

```mermaid
flowchart LR
  subgraph Page
    P[Phaser map]
    R[React panels and charts]
    ST[Shared view state]
  end
  subgraph Worker[Web Worker]
    S[Simulation core]
  end
  J[JSON config] --> S
  P -->|commands| S
  R -->|commands| S
  S -->|snapshots| ST
  ST --> P
  ST --> R
  S -->|full state| D[(IndexedDB saves)]
  N[Node test runner] --> S
```

**Components:** the shared set, plus:
- **React**: a widely used library for building interfaces from reusable parts. Suits the many panels, and real HTML works with screen readers and browser text zoom.
- **Web Worker**: a background thread built into browsers. The core runs here and answers a small set of typed messages (build, retire, set speed, save).
- **Zustand** for shared view state, **uPlot** for charts, **IndexedDB** for saves.

**Hard parts**
- D1: strong. Slightly larger download than A.
- D2: strong. Commands are stamped with a simulated hour, so replay is a seed plus a list of commands.
- D3: strong. The same core runs in the browser and in Node sweeps.
- D4: strongest of the three.
- D5: strong. Tier features switch both rules and panels from one config.

**Data:** as A. Each save has a schema version, parameter-set version, difficulty and random-generator state.

**Running it:** same as A. Estimate: $0–20 a month.

**Building it:** medium effort. Needs TypeScript, React and basic Phaser. Biggest unknown: how much state to send per update at top speed; send summaries, not every hour.

**Risks and limits:** Phaser and React must not both own the same state. The rule is that the core owns the truth and both only display it. Phaser has no built-in visual editor, so plot positions live in JSON.

**Path forward:** to University scale, add more workers for stress tests. Cloud saves or a scenario editor can be added without touching the core.

## Option C: Ambitious (Godot with a visual editor)

**In one sentence:** the whole game is built in Godot, a full game engine with a visual editor, and exported to the browser.

```mermaid
flowchart LR
  E[Godot editor: maps, scenes, animation] --> G
  J[JSON config] --> G[Godot game in GDScript]
  subgraph Browser
    W[WebAssembly engine] --> G
    G --> C[Canvas: map and all panels]
    G <--> D[(Browser storage)]
  end
  H[Headless Godot] -->|sweeps| G
```

**Components:** Godot 4.8 (MIT licence), GDScript (Godot's own language), Godot's scenes and interface controls, and an add-on or custom drawing for charts. Godot 4 cannot export C# projects to the web, so GDScript is the practical choice.

**What justifies it:** the richer animation layers in §14.2, a visual workflow for five maps, and the phase 4 scenario editor. It could also produce desktop or app-store versions, although the spec does not ask for them.

**Hard parts**
- D1: adequate. Web export works, but it downloads the whole engine, and Godot's documentation warns of WebGL 2 problems in Safari. iPads need early testing.
- D2: achievable with the same rules.
- D3: achievable by running Godot without a window. Slower and more awkward than Node.
- D4: weakest. Panels are drawn on a canvas, so accessibility, text zoom and charts take extra work.
- D5: adequate. JSON loads, but validation is hand-written.

**Data:** JSON config; saves in browser storage through Godot.

**Running it:** static hosting, preferably with compression for the engine file. Estimate: $0–20 a month.

**Building it:** largest effort. Needs Godot and GDScript. Biggest unknowns: tablet performance and load time.

**Risks and limits:** GDScript ties the simulation to Godot, and web is not Godot's main target.

**Path forward:** already the top option. Moving away means rewriting code; config and art carry over.

## Considered and left out

- **Unity**: supports web, including current mobile browsers, but is a heavy engine with a proprietary licence for a 2D game that is half dashboard.
- **PlayCanvas**: strong for 3D in the browser, which this game does not need.

## Comparison

| | A. Simple | B. Balanced | C. Ambitious |
|---|---|---|---|
| Engine | Phaser 4 | Phaser 4 | Godot 4.8 |
| Fit to essentials | High | High | Medium |
| Effort to first playable | Low | Medium | High |
| Running cost (estimate) | $0–20/month | $0–20/month | $0–20/month |
| Maintenance | Low, rising with tiers | Low–Medium | Medium |
| Browser and tablet fit | High | High | Medium |
| Dashboard and accessibility | Medium | High | Low–Medium |
| Automated balance testing | High | High | Medium |
| Room for College/University | Low–Medium | High | Medium |
| Visual map editing | Low | Low | High |
| Lock-in | Low | Low | High |
| Overall risk | Medium | Low | Medium–High |

## Recommendation

**Option B.**

1. The game is as much dashboard as map, and HTML panels do that better than panels drawn by an engine.
2. Balancing 20 combinations is probably the hardest part of the project. A plain TypeScript core can be tested quickly outside the browser.
3. It avoids A's likely interface rewrite for little extra setup.

**What would change this:**
- You only want the Elementary tier, or a quick prototype to test the idea: choose A.
- You want to build maps visually, or ship app-store versions, more than you want rich dashboards: choose C, after an iPad test.
- You want 3D: none of these; revisit PlayCanvas or Unity.

## Spec issues to settle before balancing

**Update, spec v0.3:** every map now starts with coal, and income is periodic government funding. By the same rough estimate, College budgets now last about 7–14 years if the player does nothing, and every map covers its starting peak. The first two issues below are resolved on paper and still need simulation. The figures below describe v0.2.

These do not affect the choice, but they affect whether the scenarios work. They come from a rough yearly estimate using midpoint resource factors, not a simulation.

- **Carbon pressure is weak on four maps.** If the player does nothing, the College budget lasts about 19–22 years, against 14 for Industrial Heartland. Elementary lasts about 19–30 years.
- **Two maps can start with a shortage.** On a still night, Sunbelt Basin has 100 MW available for a 125 MW peak, and The Greenbelt has 140 MW for 155 MW. The fastest fix, a battery, takes 6 months at Elementary and a year at College.
- **Nuclear is far out of reach without loans.** One unit costs about $2,949M, against $61M a year of revenue in Alpine River Valley. Even in Industrial Heartland it is over 13 years of revenue.
- **Missing data:** plots, hourly demand and weather, reservoir sizes, and the efficiency and demand-response projects have no configuration yet.

## First steps (option B)

1. Set up the project (Vite, TypeScript, Phaser, React, tests) and prove one round trip: click a plot, send a command to the worker, and see the map and a panel update. Try it on a real tablet.
2. Define the configuration format, and fill in plots, demand, weather and reservoir data for Alpine River Valley.
3. Build the hourly core for Elementary with tests for energy balance and replay, then run scenario sweeps before investing in final art.

## Decision

**Option B: Phaser 4, React and a background simulation.** Chosen 2026-12-27.

- **Why:** best fit for a game that is half dashboard, a simulation core that can be tested outside the browser, and room for the College and University tiers.
- **Accepted risks:** Phaser has no built-in visual map editor, so plot positions live in JSON. Phaser and React must only display state; the simulation core owns it.
- **Still open:** the spec issues listed above, to settle before balancing.

## Sources

- Godot 4.8 web export: https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html
- Phaser 4.0 changelog: https://raw.githubusercontent.com/phaserjs/phaser/HEAD/changelog/v4/4.0/CHANGELOG-v4.0.0.md
- Unity web browser compatibility: https://docs.unity.com/en-us/engine/6000.6/manual/platform-specific/webgl/intro/browsercompatibility
- Phaser size: measured from the npm package 4.3.0 (`phaser.min.js`, gzip).
