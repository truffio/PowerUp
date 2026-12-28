# Source

- `contract/`: the types, commands, questions and answers shared by all parts, with example data.
- `sim/`: the simulation. No browser, clock or drawing code, so the same decisions always give the same result.
- `runtime/`: runs the simulation in a background thread; speed, saving and files.
- `map/`: the drawn valley (Phaser).
- `ui/`: screens and panels (React).

## Languages

Every text is written in both languages side by side, with `tr('Goals', 'Objectifs')` from `contract/language.ts`. Use `wordTable` or a getter for a constant: a `tr` in a constant keeps the language the game was loaded in. French names of places and levels are in `contract/names.ts`, and the French glossary in `ui/learn/entriesFrench.ts`. A new place in `config/` needs a name there. Saved games hold the English names, and alerts in both languages.

Values live in `config/`, not in the code. Open the game with `?fake=main` (or `busy`, `shortage`, `won`, `lost`, `start`) to see a screen with example data.
