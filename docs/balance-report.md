# Balance report: Alpine River Valley, Elementary

Task T10 (#58, #44), 2026-12-28. Scripted players played the real game over 20 weather patterns each. They looked at the screens once a month and used only what a player can see: cash, prices, forecast, goals. No game value was changed.

**In short:** the valley can be won in several ways, no technology is required, and doing nothing loses. The most important problem is that an old coal plant kept "just in case" can block the win without the game saying why.

## Results

Years are the middle value, with the range in brackets.

| Strategy | Coal plant | Won | Years to win or lose | Hours short | Lowest reservoir | Carbon left |
|---|---|---:|---|---:|---:|---:|
| Wind, then second dam | kept | 20 of 20 | 6.1 (4.7–6.1) | 0 | 27% | 73% |
| | closed | 20 of 20 | 6.1 (4.7–6.1) | 0 | 27% | 73% |
| Dam, then wind and battery | kept | 20 of 20 | 5.8 | 0 | 27% | 60% |
| | closed | 20 of 20 | 5.1 | 0 | 21% | 62% |
| Mixed: wind, solar, dam, battery | kept | 20 of 20 | 6.2 (6.2–6.3) | 0 | 27% | 77% |
| | closed | 20 of 20 | 6.1 (6.0–6.1) | 0 | 14% | 78% |
| Wind, solar, batteries, no new dam | kept or closed | 20 of 20 | 5.2 (4.7–5.2) | 0 | 27% | 73% |
| Wind only | kept or closed | 20 of 20 | 5.2 (4.7–5.2) | 0 | 27% | 73% |
| **Dam and solar, no wind** | **kept** | **10 of 20** | 12.1 (8.0–12.2); the others had not won after 20 | 0 | 27% | 49% |
| | closed | 20 of 20 | 5.1 | 0 | 27% | 63% |
| Slow child: waits two years, buys small | kept | 20 of 20 | 13.1 | 0 | 26% | 15% |
| Child who picks at random | kept | 3 of 20 | wins at 5.2; loses on carbon at 15.3 (12.8–19.2) | 0 | 23% | 0% |
| Solar only | kept or closed | 0 of 20 | carbon, 19.0 | 0 | 17% | 0% |
| Gas replaces coal | closed | 0 of 20 | carbon, 16.3 | 0 | 13% | 0% |
| Do nothing | kept | 0 of 20 | carbon, 8.0 | 0 | 25% | 0% |
| Wind, closes coal without looking at the forecast | closed | 0 of 20 | shortages, 3.1 | 203 | 0% | 77% |
| Closes coal on day one | closed | 0 of 20 | shortages, after 73 days | 296 | 0% | 100% |
| Spends every dollar | kept | 0 of 20 | cash, 2.4 | 0 | 27% | 79% |

"Closed" means: as soon as the station screen shows no shortage without coal. *Limiting* coal instead wins at the same time as closing it, within about a month, but lets the reservoir fall to about 10% and causes 1–3 hours of shortage in some games.

**Why the others lose.** Solar gives little in winter, so coal keeps running. Gas emits a third as much as coal, so it only buys time. The random child spreads money over small or poor projects.

## Your questions

**Does coal kept as a backup block the win?** Yes, in some plans. Each day the operator runs coal a little to keep the reservoir above 30% later in the year, even when it is over 90% full. That spoils the "Run clean" goal in autumn and winter.

- Dam and solar: 10 of 20 games had not been won after 20 years. Closing coal wins all 20 in 5.1 years. Dam, wind and battery: 0.7 years later.
- I also tried 192 clean fleets, opened together in year 5, with three weather patterns. About 110 could win without coal. In 4–6 of those, coal delayed or stopped the win. T1's 30 of 148 counted something different, so the two figures are not comparable.
- **Can the player see why?** No. The goals screen says "Replace the 8 MW that the coal plant makes on average with cleaner supply", which suggests building more. In every blocked fleet the coal plant's own screen already said the valley could manage without it, but nothing sends the player there.

**Does money stop mattering?** Not for active players. Their cash falls to $3M–$9M at the lowest point, and win with $25M–$165M. But they wait a lot: they hold the price of one 30 MW wind farm ($38M with a small cushion) in 52–75% of months, mostly while saving for something bigger. A player who builds little is never short of money after year 1: $148M after year 2, $444M after 8 years of doing nothing.

**Is the dry season felt?** Only by those who are not ready.

| Years 3–4 | Coal used | Lowest reservoir | Hours short |
|---|---:|---:|---:|
| Wind, then dam | 64 GWh (2 without the event) | 31% (39%) | 0 |
| Mixed | 81 GWh (22) | 31% (37%) | 0 |
| Do nothing | 263 GWh (186) | 30% (37%) | 0 |
| Wind, coal closed too soon | 0 | 0% (37%) | 196 (11), and all 20 games lost |

With coal still open, the player sees more coal and lower water, but never a shortage.

**Are there too many alerts?** No: 1.2 to 2.6 a year in all, whether or not the player closes them. That is one every 9–20 minutes at 1x, 2–5 minutes at 2x and 20–40 seconds at 3x. The low-reservoir alert comes about once in five years at most (more often only in games being lost to shortages), not every winter, because the operator protects 30%.

**How long is a win?** For 5.1–6.2 years: **124–151 minutes at 1x, 31–38 at 2x, 4–5 at 3x.** The slow child needs 319, 80 or 11 minutes. Saving for three wind farms and building them takes until year 2.3, about 55 minutes at 1x.

**Is every defeat warned about in time?** In game time, yes. In real time, not at high speed.

| Defeat | First warning before the end | At 2x | At 3x |
|---|---|---:|---:|
| Carbon | 3.6 years or more | 22 min | 3 min |
| Cash below zero | 30 days | 30 s | 4 s |
| Shortage: "Not enough electricity" | 23–111 days | 23 s or more | 3 s or more |
| Shortage: "you could lose the game" | 3–15 days | 3 s or more | **0.4 s or more** |

**Are batteries useful?** Hardly. Dams already cover the evenings, so a $49M battery delivers 0 to 2 GWh in a whole game. The same plans without batteries win at the same time, within 0.1 years. A child who buys one will see it sit full.

## What is good

- At least five clearly different plans win in every weather pattern. Wind, solar, batteries, a second dam, gas, new coal and nuclear can each be left out.
- Doing nothing loses after 8 years, with no shortage before. There was no shortage in the first 30 days in 100 weather patterns.
- Following the forecast is safe: closing coal when it says so never lost a game with the agreed values.
- A slow child still wins, with 15% of the carbon budget left.

## What is not

- Backup coal can block the win, and the game points the wrong way.
- The final warnings are too short at 3x.
- Two purchases of wind are enough to win, and batteries add nothing.
- Good players use only 22–40% of the carbon budget, so it puts pressure only on slow ones.

## Proposed changes, most important first

Changes 2 and 5 were tried with a changed configuration. The effect of 1 is the difference between keeping and closing coal; 3 and 4 were not tried.

| | Change | Measured effect |
|---|---|---|
| 1 | **Say what to do about backup coal.** In `nextStep` (`src/sim/rules/goals.ts`): if "Run clean" is missed and the forecast without that station shows no shortage, say "The coal plant runs only to save water for later. Your other stations can manage without it (estimate). Pause or close it." Open that station from the message. | Dam and solar: from 10 of 20 wins to 20 of 20, in 5.1 years. Dam first: 0.7 years sooner |
| 2 | **Protect less water.** `warnings.lowReservoirShare` in `config/game-rules.json`: 0.25 → 0.15. The operator then protects 20% instead of 30%, and the alert moves to 15%. | Even with coal kept, dam and solar wins 20 of 20 in 6.1 years. Wind, then dam: 6.1 → 4.2 years. Lowest reservoir about 17%. No new shortages in winning games |
| 3 | **Pause when a danger alert appears** (`src/runtime/session.ts`), or at least drop to 1x. | Winning games had no danger alerts in the four main plans, so it would not interrupt them. Losing by doing nothing had two |
| 4 | **Be honest about batteries.** Add to the battery's build text: "Your dams already cover most evenings. A battery helps most when you have more sun or wind than you can use." | Avoids a $49M disappointment |
| 5 | **Leave money and carbon as they are.** | Funding of $80 instead of $100 per MWh: wins come about 1 year later, and dam and solar with coal kept never wins. Carbon budget of 1.5 Mt: good players notice nothing, but the slow child loses all 20 games |

Allowing more carbon in the "Run clean" goal (0.01 → 0.05 t/MWh) also unblocks dam and solar (20 of 20, 6.1 years), but it weakens the goal. Change 2 does the same without that. A harder dry season (60% less water instead of 40%) changed almost nothing for prepared players.

**For the coordinator to decide:** changes 1 and 3 affect the rules and the runtime; change 2 alters an agreed value. I suggest 1, 2 and 3 before the first playable.

**Done since this report:** change 1, as text only: the goals screen now says to pause or close a station the valley can manage without. `tests/balance/coal-advice.test.ts` plays dam and solar by following it. The results above were measured before this change. Changes 3 and 4 are made too (decisions D-09 and D-10). Change 2 waits for a decision.

## Limits

- Scripts are not children. They never misread a screen, and they check exactly once a month.
- Only Elementary was tested. Nothing here shows whether shortages should reduce funding: winning games had almost none.

## Repeat it

- `npm run test:balance` checks the main claims (22 tests, about 20 seconds).
- `node tools/balance-study.mjs <part>` prints the figures. Parts: `results`, `single`, `cash`, `alerts`, `dry`, `battery`, `notice`, `blocked`, `lost`, `variants`, `trace`. Some take several minutes.
