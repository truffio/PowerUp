# PowerUp: first cut of the interface

Date: 2026-12-27. Covers the First playable milestone: Alpine River Valley at Elementary. Open `index.html` in this folder to see every drawing in one page.

The drawings are deliberately grey. They show what is on each screen and what happens when you tap, not the final look. Blue numbers match the lists below. The figures are plausible examples, not simulation results.

## How the screens connect

```mermaid
flowchart LR
  S[Start] --> T[Tutorial] --> M[Main map]
  S --> M
  M -->|tap a free plot| B[Build]
  B -->|poor site| W[Warning] --> M
  B --> M
  M -->|tap a station| P[Station]
  M --> F[Plan and history]
  M --> C[Money and carbon]
  M --> G[Goals]
  M --> L[Glossary]
  M --> N[Menu and saves]
  M -->|win or lose| R[Results] --> S
```

The map is always the base. Everything else opens over it and closes back to it. Tablets get the same screens, but side panels become bottom panels.

## Screens

### 1. Start. Status: Agreed
![Start](wireframes/start-desktop.svg)
**Purpose:** choose the map and level, and know what you are taking on.
1. What you inherit, your cash, your carbon budget and the goal.
2. Levels. Those not made yet say "Coming later".
3. Start with or without the tutorial.
4. Continue the last game, if there is one.

**Features:** #14, #38

### 2. Main map. Status: Agreed
![Main](wireframes/main-desktop.svg)
**Purpose:** see how the valley is doing and choose what to do next.
1. Date, time, season and weather. 2. Pause and three speeds. 3. Whether demand is met. 4. Cash and the next funding payment. 5. Carbon budget left.
6. Alerts. Tapping one goes to the cause. 7. Where power comes from now. 8. Buttons for the other screens. 9. Tap any plot or station to open it.

**Features:** #15, #16, #17, #23, #24, #27, #30, #31, #32

**During a shortage**
![Shortage](wireframes/main-desktop-shortage.svg)
1. What is wrong, why, and what you can do. 2. The size of the shortage. 3. Homes go dark.

**Features:** #28, #34

### 3. Build. Status: Agreed
**Decided 2026-12-28:** plot first (A). B is kept for reference only.

**A. Plot first (chosen)**
![Build A](wireframes/build-desktop-A-plot-first.svg)
1. Tap a free plot. 2. Compare everything you could build there. 3. Details of your choice. 4. Choose how many. 5. Build.

**B. Technology first (rejected)**
![Build B](wireframes/build-desktop-B-technology-first.svg)
1. Choose a technology. 2. The map asks for a plot. 3. Stars rate every plot.

A was chosen because it makes players look at the land first, which is the lesson, and it works well by touch. B makes it easier to find the best site for one technology.

**On a tablet**
![Build tablet](wireframes/main-tablet-build.svg)
1. The panel slides up and the map moves to keep the plot visible. 2. Swipe through the choices. 3. Build.

**Poor site**
![Poor site](wireframes/build-desktop-poor-site.svg)
1. Building is never blocked; the consequences are explained. 2. A better place is suggested. 3. The player can build anyway. Higher levels give less help here.

**Features:** #18, #19, #20

### 4. Station. Status: Agreed
![Station](wireframes/station-desktop.svg)
**Purpose:** see what a station does and decide its future. Projects under construction use the same panel, with progress, opening date and a Cancel button that shows the refund.
1. Output, cost and carbon. 2. Limit how much it runs. 3. Pause it or close it for good. 4. What would happen if you closed it now.

**Features:** #19, #20, #21, #22, #23

### 5. Plan and history. Status: Agreed
![Plan](wireframes/plan-desktop.svg)
**Purpose:** see trouble coming, and look back.
1. Next two years, or the last day, month or year. 2. Times when supply may fall short. 3. Coming events and projects.

**Features:** #25, #26, #29

### 6. Money and carbon. Status: Agreed
![Money and carbon](wireframes/money-carbon-desktop.svg)
**Purpose:** understand the two limits you live within.
1. Next funding payment, and why it changed if it did. 2. Money in and out. 3. A savings target the player can set. 4. Carbon left and how long it may last. 5. Which stations emit it.

**Features:** #30, #31, #32. The savings target (3) is **new**.

### 7. Goals. Status: Agreed
![Goals](wireframes/goals-desktop.svg)
1. Five goals, each met or not. 2. Months in a row. 3. A suggested next step.

**Features:** #33

### 8. Results. Status: Agreed
![Results](wireframes/results-desktop.svg)
**Purpose:** learn from the attempt. Losing uses the same screen, starting with the reason.
1. Main results. 2. How the mix changed. 3. Why it worked and what to try. 4. Play again with the same or new weather.

**Features:** #34, #35

### 9. Tutorial. Status: Agreed
![Tutorial](wireframes/tutorial-desktop.svg)
1. One small task at a time. 2. The place to tap stands out. 3. Skip at any time.

**Features:** #36

### 10. Glossary. Status: Agreed
![Glossary](wireframes/glossary-desktop.svg)
1. Search. 2. A short, plain explanation. 3. Where the game's numbers come from.

**Features:** #37, #41

### 11. Menu. Status: Agreed
![Menu](wireframes/menu-desktop.svg)
1. Automatic and named saves. 2. Save to a file as a backup. 3. Text size, movement and sound. 4. Detailed figures, off by default.

**Features:** #38, #39, #40, #41. Saving to a file and "Less movement" are **new**.

## Decisions made

1. **Build:** plot first (A).
2. **Extras:** keep the savings target, saving to a file and "Less movement". Reading the tutorial aloud can wait.

Every First playable feature (#14 to #41) appears on at least one screen.
