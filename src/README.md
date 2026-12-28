# Source

- `contract/`: the types, commands, questions and answers shared by all parts, with example data.
- `sim/`: the simulation. No browser, clock or drawing code, so the same decisions always give the same result.
- `runtime/`: runs the simulation in a background thread; speed, saving and files.
- `map/`: the drawn valley (Phaser).
- `ui/`: screens and panels (React).

Values live in `config/`, not in the code. Open the game with `?fake=main` (or `busy`, `shortage`, `won`, `lost`, `start`) to see a screen with example data.
