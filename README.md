# PowerUp

PowerUp (working game title: Power Balance) is an educational energy-transition management game for children, teens and adults. Build and operate an electricity system that serves growing demand, stays solvent, and transitions to low-carbon generation within a finite cumulative CO₂ budget.

## Project status

Design and simulation planning. No playable application has been implemented yet.

- [Game design specification](docs/game-design-specification.md): complete game mechanics, five geographical scenarios, four education-based difficulty tiers, researched reference parameters and acceptance requirements.
- [`config/`](config/): starter simulation parameter data, derived from the specification.
- [`assets/concept-art/`](assets/concept-art/): environment and asset concept boards (not final production sprites).
- [`docs/development-roadmap.md`](docs/development-roadmap.md): implementation sequence and validation gates.

## Proposed implementation

Browser-first TypeScript application, with a deterministic simulation core independent of rendering, and a 2D map renderer (Phaser is a candidate). Begin with Alpine River Valley at Elementary difficulty; then increase simulation detail and expand the campaign.

The game is technology-neutral. Geography, demand, storage, engineering constraints, construction lead times and cumulative emissions determine which energy portfolios are viable.
