# Tests

| Command | What it checks |
|---|---|
| `npm run check` | Types, code rules, unit tests and the build. Runs before every publication |
| `npm run test:e2e` | The game in a real browser, on desktop and tablet sizes. First time: `npx playwright install chromium` |
| `npm run test:balance` | Whole games by scripted players over 20 weather patterns |

The game opens in French, but the tests read the English text: `english.ts` and the browser helpers set it. `french.test.ts` and `e2e/french.spec.ts` check the French game.

What each feature must show, and the latest results: [test procedures](../docs/test-procedures.md).
