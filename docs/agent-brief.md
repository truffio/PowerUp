# Working on a task

Read first: your task issue (`gh issue view <n>`), `docs/implementation-plan.md`, `docs/decisions.md`, `src/contract/`, and the feature issues your task lists. The specification is long: read only the sections the features cite.

1. **Start from `dev`.** In your worktree run `git checkout -B task/<id> dev`, check that `src/contract/` exists, then `npm ci --prefer-offline`.
2. **Edit only the paths your task owns.** Files marked `STUB owned by <id>` are yours to replace; keep the exported names and signatures. If the contract does not fit, work around it and ask for the change in your report.
3. **The simulation owns the facts.** Screens and map display `Snapshot` and answers to queries. Never copy a rule or a price into a screen.
4. **Words.** Plain English a 10-year-old can follow, sentence case, no jargon without an explanation. Money and units through `src/ui/common/format.ts`. Say "about" and "estimate" for forecasts. No technology is called the right answer.
5. **Screens** must work with mouse, touch (targets at least 44 px, nothing only on hover) and keyboard; carry no meaning by colour alone; survive 125% text; and fit 1440x900, 1180x820 and 820x1180. Use `theme.css` variables, one CSS file per folder, class names prefixed with your area.
6. **Look at your work.** Run `node node_modules/vite/bin/vite.js --port <your port> --strictPort` in the background with `?fake=main`, `busy`, `shortage`, `won`, `lost` or `start`, and take pictures with `node tools/screenshot.mjs <url> <scratch file.png> <width> <height> [button text ...]`. Compare with the wireframes in `docs/ui/wireframes/` (their figures are examples only).
7. **Stop every process you start**, by its own process ID, and only those. Other tasks are running on this computer.
8. **Tests** go in your test folder and cover every item under "Implementation tests" in the issue. Test behaviour and limits, not implementation details. Never weaken a test to make it pass.
9. **Keep commands quick.** Run only your own tests while working. `npm run check` runs the four full checks side by side and must pass at the end.
10. **Commit** on your branch only, mentioning the issue (`(T1, #49)`). Do not push, merge, or edit GitHub. End commit messages with:

    Co-Authored-By: Claude <noreply@anthropic.com>
    Claude-Session: https://claude.ai/code/session_01KjrpM7UDBJCN1Tav7hNoMp

**Report** in under 400 words: branch and commit, what works, test files and counts, differences from the wireframes or plan, contract changes you want, known limits.
