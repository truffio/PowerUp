# PowerUp

PowerUp (working game title: Power Balance) is an educational energy-transition management game for children, teens and adults. Build and operate an electricity system that serves growing demand, stays solvent, and transitions to low-carbon generation within a finite cumulative CO₂ budget.

## Project status

**Play it:** https://truffio.github.io/PowerUp/

The first playable version, Alpine River Valley at Elementary level, is playable from start to finish. It still needs checks by people, on real tablets and with children: see the manual checklist in [test procedures](docs/test-procedures.md). Development happens on the `dev` branch. Every push to `dev` that passes the checks is published to that page.

The game opens in French and can be switched to English on the start screen or in the menu.

To run it on your computer: `npm install`, then `npm run dev`.

- [Game design specification](docs/game-design-specification.md): complete game mechanics, five geographical scenarios, four education-based difficulty tiers, researched reference parameters and acceptance requirements.
- [`config/`](config/): starter simulation parameter data, derived from the specification.
- [`assets/concept-art/`](assets/concept-art/): environment and asset concept boards (not final production sprites).
- [`docs/development-roadmap.md`](docs/development-roadmap.md): implementation sequence and validation gates.

## Agreed design

- [Decisions](docs/decisions.md)
- [Screens and wireframes](docs/ui/ui-proposal.md)
- [Alpine River Valley data](docs/alpine-river-valley-data.md)

## Backlog

- [First playable](https://github.com/truffio/PowerUp/milestone/1): Alpine River Valley at Elementary difficulty.
- [Campaign](https://github.com/truffio/PowerUp/milestone/2): all five maps, with Secondary and College difficulty.
- [Extensions](https://github.com/truffio/PowerUp/milestone/3): University difficulty, demand and trade options, free play and scenario editor.
- [Open design questions](https://github.com/truffio/PowerUp/issues?q=is%3Aissue+label%3A%22design+question%22)

## Implementation

Browser game in TypeScript: Phaser 4 draws the map, React runs the panels and charts, and a deterministic simulation core runs in a background thread. See [architecture options and decision](docs/architecture-options.md). Begin with Alpine River Valley at Elementary difficulty; then increase simulation detail and expand the campaign.

The game is technology-neutral. Geography, demand, storage, engineering constraints, construction lead times and cumulative emissions determine which energy portfolios are viable.
