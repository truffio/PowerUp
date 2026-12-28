# Power Balance — Game Design Specification

**Version:** 0.4 — Build anything anywhere, with consequences that grow with difficulty  
**Date:** 2026-12-27  
**Target:** Browser game, desktop and tablet  
**Audience:** Children aged approximately 8–12, teenagers and adults  
**Genre:** Educational energy-system management / strategy simulation

## 1. Product vision

Power Balance places the player in charge of an electricity system serving a growing territory. The player must keep electricity affordable and available, invest in new infrastructure, and progressively eliminate greenhouse-gas emissions from electricity generation before consuming a finite cumulative CO₂ budget.

The game depicts an energy transition rather than a greenfield construction exercise. Players inherit power stations, demand, financial obligations and geographical constraints. They cannot instantly replace operating infrastructure; new plants need appropriate sites, money and construction time. Fossil generation can therefore be a useful bridge, while continued consumption of the carbon budget creates pressure to replace it.

The intended lesson is neither that renewables always fail nor that any particular technology is indispensable. Multiple pathways may succeed, depending on resources, demand profiles, storage, construction sequencing and economics.

### Design pillars

1. **Keep the lights on.** Electricity demand must be served continuously, not merely on an annual average.
2. **Plan ahead.** New infrastructure takes time and money to become operational.
3. **Respect the territory.** Geography, weather and finite suitable sites constrain development.
4. **Manage cumulative carbon.** Past emissions cannot be undone by simply stopping future emissions.
5. **Make trade-offs visible.** A good plan balances reliability, cost, timing and emissions.
6. **Be approachable, not simplistic.** A child can understand the controls; an adult can explore the underlying model.
7. **Be technology-neutral.** The simulation, not scripted ideological preferences, determines viable strategies.

### Product boundaries

The game models the electricity sector, not total societal greenhouse-gas emissions. It is a simplified energy-system simulation, not a professional grid planning or power-flow tool. The initial model tracks operational CO₂, not full lifecycle emissions. Nuclear is classified as low-carbon, non-renewable generation.

## 2. Player role and game structure

The player acts as the energy authority for a territory comprising homes, commercial activity and industry. The authority can invest in generation, storage, grid infrastructure and demand-side measures, and manage existing power stations.

A play session consists of selecting a scenario, assessing the inherited system, managing the transition, and demonstrating a reliable low-carbon system. Campaign scenarios have independent maps and starting conditions; each is playable at four educational difficulty tiers (§2.1), producing 20 map/tier combinations. Progress unlocks new challenges. Free play allows customizable scenarios and optional continuation after victory.

### Primary decisions

- Which energy technologies to build, where, how many and when.
- Which existing stations to retain, reduce, mothball or retire.
- How much storage or reliability reserve to invest in.
- Whether to invest in efficiency or shift flexible demand.
- Whether to import electricity or expand an interconnection, where available.
- When to spend government funding and when to save it for a larger project.
- Whether to tolerate temporary shortages or additional emissions during construction.

The player does not directly control population growth, weather or underlying resource geography. They may influence demand through efficiency and demand-response projects.

### 2.1 Difficulty architecture — four educational tiers

Geography and difficulty are independent. The same map can be played at Elementary, Secondary, College or University level. These names describe simulation depth, not a prerequisite qualification or age restriction. The core physical rules do not change: energy conservation, site constraints, finite storage, fossil emissions and the cumulative carbon budget apply in every tier.

| Feature | Elementary | Secondary | College | University |
|---|---|---|---|---|
| Player experience | Build, observe, learn | Run a simple utility | Manage competing risks | Plan and operate a realistic system |
| Hourly balance | Automatic, simple display | Automatic, detailed daily graphs | Configurable dispatch/reserves | Forecast-aware dispatch, zonal constraints |
| Demand and weather | Predictable seasonal patterns; mild variability | Seasonal patterns and multi-day events | Correlated weather; uncertain demand and forecasts | Historical/reanalysis profiles, correlated extremes, sector flexibility |
| Storage and hydro | Finite energy; automatic scheduling | SOC and reservoir controls | Reserve targets and water budgets | Forecast-based energy scheduling and competing water constraints |
| Construction | Fixed duration; upfront price | Fixed baseline; announced delays | Random delays, staged payments, contingency | Planning/licensing, staged commissioning, correlated schedule/cost risk |
| Maintenance | Hidden/disabled outages | Automatic planned outages; advance alerts | Player schedules maintenance within windows | Condition, ageing, cycling, derating, crews/outage coordination |
| Forced outages | Disabled | Mild automatic random outages, easily understood | Technology-specific outages and repairs | Unit/component-level forced outages, deratings, shared-cause risk |
| Finance | Quarterly government funding; simple operating cost | Quarterly funding; fixed + variable expense and fuel prices | Quarterly funding; financing, price variability, project cash-flow | Quarterly funding; debt service, cost of capital, escalation, lifecycle costs |
| Grid | Copper plate | Copper plate and simple interconnector | Optional limited interconnection | Zonal transfer limits, losses and N-1 screening |
| Environmental accounting | Direct CO₂ and simple meter | Direct CO₂, imports included | Direct CO₂, intensity and fuel burn | Optional separate lifecycle CO₂e reporting; direct-budget scope unchanged |
| Forecasts | Long, accurate warning | Announced average forecasts | Uncertain forecasts, reserve warning | Forecast distributions and stress testing |
| Player guidance | Interactive tutorial and recommendations | Explanations and suggested mitigations | Diagnostic alerts | Detailed reports, optional automation |
| Victory reliability target* | 99.0% | 99.5% | 99.9% | 99.95% plus stress tests |

*Proposed game targets, not industry regulatory standards. A 12-month rolling qualification window and positive carbon budget apply at all tiers. A severe immediate collapse remains a loss at every tier, but recovery grace periods differ.

#### Tier-specific gameplay

- **Elementary (easy):** build a wind farm, solar array, dam or any other facility; watch electricity production and demand change throughout the day. A single cash balance, simple cost display, weather icons and an understandable carbon gauge are sufficient. The player is never required to schedule maintenance.
- **Secondary (moderate):** introduce maintenance windows, storage management, fuel expenses and predictable demand peaks. Routine maintenance is performed automatically at suitable times; the player chooses whether to keep capacity in reserve and sees the operational consequences.
- **College (hard):** introduce construction overruns, unexpected outages, repair timelines, economic dispatch choices, debt and realistic reserves. The player is responsible for timing maintenance and preserving enough backup capacity, with actionable notifications.
- **University (expert):** add zonal transmission constraints, unit commitment abstractions, correlated failures, equipment ageing, resource and construction uncertainty, lifecycle economics and formal adequacy tests. The player can inspect detailed engineering quantities and choose automated operating policies. No daily manual clicking is required.

#### Difficulty overlay (initial configuration seeds)

The baseline data set in §7 is referenced by all tiers. Multipliers below are **game-design aids**, applied consistently across eligible technologies; they are not empirical differences between technologies or school audiences. Show the active difficulty assumptions in the detailed view.

| Parameter | Elementary | Secondary | College | University |
|---|---:|---:|---:|---:|
| Player capital subsidy on eligible new CAPEX | 35% | 15% | 0% | 0% |
| Baseline project lead-time multiplier | 0.50 | 0.75 | 1.00 | 1.00 |
| Initial cash multiplier | 1.50 | 1.20 | 1.00 | 1.00 |
| Carbon allowance multiplier | 1.40 | 1.15 | 1.00 | 1.00 |
| Fuel price variability (relative to baseline) | None | ±10% | ±30% | Scenario/time-series driven |
| Forced outage target multiplier† | 0 | 0.25 | 1.00 | 1.00 |
| Scheduled maintenance duration multiplier | 0 | 0.50 | 1.00 | 1.00 |
| Construction overrun model | Off | Announced scenario event | Seeded triangular risk | Phase-specific, correlated risk |
| Minimum forecast warning (typical) | 12 months | 6 months | 3 months | Forecast-dependent |
| Financing | Grant / upfront | Upfront | Loans, staged payments | Debt, cost of capital, staged payments |

†Applied to the modelled fractional forced unavailability target, not to a per-hour probability. Planned and forced losses must not be counted twice. Financial support is shown as a subsidy, not a claim that real-world equipment costs less. Lead-time compression is explicitly labelled a learning-mode simplification; real-world relative ordering is preserved. Never modify emission factors or eliminate solar night-time variability to make a tier easier. The underlying hourly model runs in every tier.

College and University use a configurable financing facility to avoid making high-capital options inaccessible solely because of an upfront cash requirement. Elementary/Secondary scenarios can additionally provide project-specific educational grants, transparently displayed. A scenario is not required to be solvable using every technology; it must have feasible low-carbon pathways with the technologies and sites allowed.

#### Difficulty progression and replay

The progression screen shows five geographical maps × four difficulty tiers. Players may start at any unlocked tier; completion awards a badge by map and tier. Tutorial modules introduce new mechanics on tier advancement. Changing difficulty during active play is disabled for scored runs; free play may offer a restart with the same map and different tier. Saves record the tier, parameter-set version, seed and all enabled features.

## 3. Core gameplay loop

1. **Observe:** Inspect electricity demand, current available production, weather, stored energy, cash, construction and remaining carbon budget.
2. **Forecast:** Identify upcoming demand increases, seasonal peaks, maintenance, and projected carbon exhaustion.
3. **Plan:** Compare technologies, assess suitable sites, select projects and evaluate estimated costs and schedules.
4. **Commit:** Pay for projects, allocate sites, establish a construction queue and make operating decisions.
5. **Simulate:** Advance time; demand, weather, generation, construction, storage, cash and emissions evolve.
6. **Respond:** Investigate shortages, surplus, unexpected events and budget changes.
7. **Transition:** Retire or reduce fossil generation only as sufficient replacement capability becomes available.
8. **Repeat:** Continue until victory or defeat.

The game runs in real time with pause and variable simulation speed. It must be possible to plan and inspect while paused. Construction and operation advance only when simulation time advances.

## 4. Time and simulation

The game maintains a continuous simulated calendar with hours, days, months, seasons and years. Electricity balance is evaluated on each **one-hour simulation step**, even at high speed; the user interface can summarize daily or monthly results. This enables meaningful day/night cycles, multi-day wind lulls and seasonal demand.

Initial speed presets: pause, normal, fast and very fast. Target campaign playtime is approximately 20–45 minutes per scenario, subject to playtesting. The speed controller may advance batches of hourly steps without rendering each step, but must preserve the same numerical outcome as normal speed.

### 4.1 Hourly update order

1. Advance calendar and update scenario events.
2. Complete construction projects and update asset availability.
3. Evaluate demand, weather and resource availability.
4. Compute available generation and charge/discharge limits.
5. Dispatch energy using configured operating policy.
6. Calculate served demand, shortages, surplus, storage state and emissions.
7. Update operating expenses, any government funding payment due and carbon budget.
8. Update statistics, notifications, public satisfaction and victory/defeat state.

Events, weather and starting conditions use a reproducible scenario seed. Speed or pausing must never change the simulated weather sequence or energy accounting.

## 5. Territory and construction system

### 5.1 Map

Each scenario has a 2D top-down or slightly elevated map featuring terrain, settlements, industries, roads, water, power stations, grid connections and buildable plots.

The first implementation uses discrete buildable parcels rather than unrestricted tile-by-tile placement. This makes construction easy on a touch screen and gives resource geography a direct role.

Each plot includes:

- Unique identifier, coordinates and footprint.
- Terrain and zone type.
- A site rating (good, fair or poor) for every technology.
- Local wind and solar resource multipliers.
- Hydro characteristics where relevant.
- Cooling water, flood risk, distance from homes and grid access where relevant.
- Maximum installed capacity or building count.
- Construction cost modifier.
- Occupancy and status.

Land is finite. A high-quality wind ridge cannot accommodate an unlimited number of turbines; viable river dam locations are limited. Sites may allow more than one technology, creating opportunity costs. Terrain affects cost, output and risk rather than merely appearance (§5.3).

### 5.2 Project lifecycle

`Available site → Planned/confirmed → Under construction → Commissioned → Operating → Mothballed or retired`

- On confirmation, validate occupancy, available space and financing. A poor site is never refused (§5.3).
- Elementary/Secondary and the MVP charge the net upfront capital cost after any disclosed subsidy; College/University reserve the plot and use staged payments, financing and contingency (§7.8).
- Construction progresses in simulated time, independent of electricity output.
- An unfinished project supplies no electricity.
- Completion automatically commissions the asset unless the player has configured otherwise. University may commission units within a project in phases; each unit contributes only when commissioned.
- Projects may be cancelled for a configurable partial refund; the site becomes available again.
- Retirement removes generating capacity and operating expense, with a configurable decommissioning cost.
- Mothballed assets remain on the map but cannot dispatch until reactivated after a delay.

Multiple concurrent construction projects are allowed. The number of simultaneous projects may be limited in advanced scenarios; the MVP does not require a workforce model.

### 5.3 Siting: build anything, live with the consequences

**Any technology in the game can be built on any free plot with enough space.** The game never blocks a poor choice. The consequences of a poor site grow with difficulty.

Natural limits are the same at every tier: a panel in a shady valley produces little, and a dam without a river produces nothing. The effects below are game assumptions, scaled by tier:

| Effect of the site | Elementary | Secondary | College | University |
|---|---:|---:|---:|---:|
| Siting severity | 0.25 | 0.5 | 1 | 2 |
| Extra cost, fair / poor site | +4% / +13% | +8% / +25% | +15% / +50% | +30% / +100% |
| Extra building time, fair / poor site | +4% / +13% | +8% / +25% | +15% / +50% | +30% / +100% |
| Breakdown risk, fair / poor site | Off | ×1.25 / ×2 | ×1.5 / ×3 | ×2 / ×5 |
| Output lost in hot or dry spells by coal, gas or nuclear without cooling water | 10% | 20% | 40% | 80% |
| Plant on a floodplain | Warning only | Short closure | Long closure and repair cost | Very long closure and major repair cost |
| Coal, gas or nuclear beside homes | Residents complain | Lower public satisfaction | Protests delay the project | Protests can force a long closure |
| Help before building | Clear warning and a better site suggested | Clear warning | Site rating shown | Site facts only; the player judges |

Cost, time and breakdown effects are the College values multiplied by the severity. Breakdown risk multiplies the forced-outage target in §7.9. Flood and protest events need detailed values before College is built. Every consequence must be explained after it happens, at every tier.

## 6. Electricity demand

Demand is modelled in MW, varying with hour, season, temperature, sector and long-term growth.

Consumer categories:

- Residential: morning/evening peaks; heating and cooling sensitivity.
- Commercial: stronger daytime/working-hour demand.
- Industrial: relatively persistent electrical load, with optional flexible portions.

For each sector:

```text
DemandMW = BaseDemandMW × GrowthFactor × HourlyProfile × SeasonalProfile
           × TemperatureFactor × EfficiencyFactor
```

The profiles are normalized relative to their configured baseline. All demand is nonnegative. The growth factor is scenario-defined and may change through scheduled development events.

New subdivisions, industrial expansions, electric heating and electric vehicles can increase demand. Electrification events should explain that growing electricity demand may accompany emissions reductions outside the electrical sector, although those avoided emissions are not credited to the game's electricity-sector carbon budget.

Efficiency investments lower the relevant base demand. Demand response can shift a bounded portion of flexible demand to later hours without silently deleting its energy requirement. Demand shedding is an emergency action, counted as unmet demand.

The player receives approximate demand forecasts with visible uncertainty. Forecasts are not guaranteed to predict all extreme events.

## 7. Energy technologies and researched reference data

### 7.0 Reference basis, units and provenance

Use one versioned North American reference database, principally U.S. EIA Annual Energy Outlook 2026 (AEO2026), Electricity Market Module, Table 3, April 2026 [R1]. Cost figures in that table are **2025 US dollars**, before interest during construction. They are engineering/model inputs for representative plants, not guarantees, current supplier quotations or Canadian project estimates. Overnight costs include specified contingencies; regional/site costs vary. Fixed O&M is annual per kW of installed power; variable O&M is per MWh actually generated and excludes fuel. Do not treat these as LCOE, retail prices or total financed cost.

The coal reference is the Sargent & Lundy 2024 report, 2023 USD [R2], because the AEO2026 new-build table does not list unabated coal. Coal is inherited on every map and can also be built new (§7.6). Other dated values are marked explicitly and treated as approximate inputs until a proper currency/base-year normalization is applied.

| Technology/reference plant | Reference size MW | Lead time years | Overnight USD/kW | Fixed O&M USD/kW-year | Variable O&M USD/MWh | Heat rate MMBtu/MWh |
|---|---:|---:|---:|---:|---:|---:|
| PV tracking | 150 | 2 | 1,484 | 23.60 | 0 | — |
| Onshore wind | 200 | 3 | 1,712 | 34.57 | 0 | — |
| Offshore wind | 900 | 4 | 3,711 | 161.09 | 0 | — |
| Conventional hydro | 100 | 4 | 3,280 | 51.30 | 1.71 | — |
| Gas combined cycle (single shaft) | 627 | 3 | 1,086 | 16.23 | 3.49 | 6.226 |
| Gas combustion turbine (aeroderivative) | 211 | 2 | 2,275 | 9.99 | 5.97 | 9.447 |
| Nuclear large light-water reactor | 2,156 | 6 | 8,255 | 163.40 | 2.62 | — |
| Nuclear SMR reference | 480 | 6 | 9,831 | 127.62 | 3.32 | — |
| Lithium-ion battery (4 h) | 150 | 1 | 1,521 | 41.84 | 0 | — |
| Unabated coal, USC (2023 USD; R2) | 650 | n/a† | 4,103 | 61.60 | 6.40 | 8.638 |

†New coal uses the four-year lead time that AEO2023 assumed [R3]. Hydro baseline is a selected reference site, not an average for a major new reservoir. EIA reports substantial regional cost variation [R1]. Plant size is the reference project's rated MW, not a mandatory game unit.

### 7.0.1 Game asset sizing and baseline starting catalog

The game uses smaller representative units suited to fictional territories. Multiplication of reference unit costs by game MW is a transparent **game approximation** and not an engineering estimate for smaller installations; economies of scale, first-of-kind premiums and project context matter. At University level use actual site/multiple-unit configurations when calibrated. The game catalog is denominated in approximate constant 2025 USD; 2023 coal O&M proxies and 2024 nuclear fuel data are kept explicitly dated pending normalization.

| Game unit | Scheduled years at College/University | Indicative capex $M before site/tier adjustments | Annual fixed O&M $M | Variable O&M excluding fuel $/MWh | Operational combustion CO₂ t/MWh |
|---|---:|---:|---:|---:|---:|
| Solar 20 MW | 2 | 29.68 | 0.472 | 0 | 0 |
| Onshore wind 30 MW | 3 | 51.36 | 1.037 | 0 | 0 |
| Offshore wind 60 MW (extension) | 4 | 222.66 | 9.665 | 0 | 0 |
| Hydro 100 MW | 4 | 328.00 | 5.130 | 1.71 | 0* |
| Gas combined cycle 100 MW (scaled) | 3 | 108.60 | 1.623 | 3.49 | 0.329 |
| Gas peaker 50 MW (scaled) | 2 | 113.75 | 0.500 | 5.97 | 0.500 |
| Nuclear 300 MW SMR (scaled) | 6 | 2,949.30 | 38.286 | 3.32 | 0 |
| Battery 50 MW / 200 MWh | 1 | 76.05 | 2.092 | 0 | No direct emissions |
| Legacy coal 100 MW | — | Sunk cost | 6.160** | 6.40** | 0.960** |

*Reservoir and lifecycle greenhouse-gas emissions are omitted from the direct-combustion carbon model; actual full lifecycle impacts are nonzero and site dependent. University may separately report lifecycle CO₂e with consistent boundaries. **Coal O&M uses 2023-dollar proxies; legacy heat rate set at 10 MMBtu/MWh (game assumption for an older plant), rather than representing the new USC reference as an existing fleet average.

CapitalCost = referenceOvernightUSDperKW × ratedMW × 1,000 × siteCostFactor; subtract separately displayed subsidies for player payment. FixedO&M = fixedUSDperKWYear × ratedMW × 1,000 prorated in hours. Use battery energy and power ratings jointly: four-hour costs cannot be extrapolated to arbitrary storage durations without separate $/kW and $/kWh components.

### 7.0.2 Fuel, emissions and operating costs

EIA 2025 U.S. delivered power-sector fuel-price observations: natural gas $3.85/MMBtu; coal $2.42/MMBtu [R4]. For comparison, observed annual gas prices ranged $2.40–$7.21/MMBtu during 2020–2025; use this history to generate plausible price scenarios, not an assumed universal future distribution. NEI/EUCG's 2024 nuclear fleet fuel cost is $5.65/MWh (2024 USD) [R5]; use approximately $5.65 as a separate fuel-cost proxy, not the report's total generating cost, which would double-count O&M. Actual fuel costs depend on location, contracts and unit efficiency.

FuelCostUSDperMWh = heatRateMMBtuPerMWh × fuelPriceUSDperMMBtu  
DirectCO2TonnesPerMWh = heatRateMMBtuPerMWh × fuelCO2kgPerMMBtu / 1,000

EIA combustion coefficients: natural gas 52.91 kg CO₂/MMBtu; coal all types 95.99 kg CO₂/MMBtu [R6].

| Unit | Example fuel $/MWh | Non-fuel VOM $/MWh | Total variable cost $/MWh | Direct CO₂ t/MWh |
|---|---:|---:|---:|---:|
| Gas combined cycle | 23.97 | 3.49 | 27.46 | 0.329 |
| Gas peaker | 36.37 | 5.97 | 42.34 | 0.500 |
| New USC coal reference | 20.90 | 6.40 | 27.30 | 0.829 |
| Legacy coal game proxy | 24.20 | 6.40 | 30.60 | 0.960 |
| SMR nuclear proxy | 5.65 | 3.32 | 8.97 | 0 |

These are variable costs only, not total electricity cost, and legacy/nuclear proxy input dollar years differ slightly. Fixed O&M, capital, financing, grid and site costs remain separate. University may model heat-rate degradation at partial load and startup fuel, but must not add fuel cost twice.

### 7.1 Solar

- Modular and relatively quick to build.
- Local sunlight, season and cloud cover affect output.
- Zero production at night.
- Limited by appropriate land or rooftop capacity.

### 7.2 Wind

- Output depends on local wind conditions.
- Available during the day and night, but not guaranteed at any specific hour.
- Wind conditions are spatially correlated; adjacent farms should not behave as independent random generators.
- Strong-wind shutdown can be included in the advanced model.

### 7.3 Hydroelectricity

- Limited viable sites; high upfront investment and multi-year construction.
- Reservoir hydro can dispatch within turbine capacity and water availability.
- Reservoir energy inventory changes with inflows, generation and spillage.
- Drought and seasonal inflows reduce available energy.
- Run-of-river hydro is a possible later asset with output driven more directly by river flow.

### 7.4 Natural gas

- Dispatchable within operational capacity, relatively flexible.
- Can cover peaks and shortages while replacement assets are constructed.
- Fuel operating costs and emissions increase only with generation, subject to any future startup/idle model.
- Reducing utilisation slows carbon-budget depletion even before retirement.

### 7.5 Nuclear

- Large investment; long planning and build timeline.
- Dependable low-carbon generation, apart from maintenance and outages.
- Can be built anywhere, but needs cooling water, firm ground and distance from homes to work well (§5.3).
- MVP dispatch may curtail nuclear output; detailed minimum output, ramping and fuel-cycle constraints are advanced options.
- No requirement to build nuclear to win.

### 7.6 Coal

- Legacy, dispatchable fossil generation with high modeled direct CO₂ intensity.
- Inherited on every map. New coal plants can also be built, using the 2023 reference plant in §7.0. They cost far more than the inherited plant, which is already paid for.
- Every campaign map starts with coal. Retirement sequencing matters everywhere and is central to the Industrial Heartland scenario.

### 7.7 Resource capacity factors and equipment availability

Real-world capacity factors are retrospective energy production divided by theoretical nameplate energy, not firm capacity, mechanical availability or a guaranteed minimum output. EIA 2025 U.S. fleet averages [R7]: solar PV 24.0%, wind 33.8%, conventional hydro 34.4%, nuclear 91.1%, coal 48.9%, combined cycle 58.4%, gas turbine 10.5%. Fossil/nuclear utilisation depends on dispatch and outages; renewable factors depend on weather, equipment and curtailment. Do not impose the fleet-average utilisation as a mandatory hourly capacity limit on a dispatchable plant.

Scenario seed resource targets (game design assumptions, to be calibrated against regional profiles):

| Region | Solar annual potential CF | Wind annual potential CF | Hydro annual potential CF if sites exist |
|---|---:|---:|---:|
| Alpine River Valley | 16–20% | 25–35% | 40–55% |
| Sunbelt Basin | 25–32% | 15–25% | No eligible reservoir sites |
| Windward Island | 15–22% | 35–50% | Site-specific / limited |
| Industrial Heartland | 17–25% | 25–38% | Site-specific |
| Greenbelt | 20–25% | 25–35% | 25–40% |

These are target ranges for generated resource profiles, not claimed measured regional data. Distinguish resource-only potential from observed net CF. Normalize profiles against a weather-only target, then calibrate realized net factor against a reference including losses/curtailment. Never apply an observed CF as an additional multiplier on already-calibrated hourly generation.

Storage reference: 85% round-trip efficiency, four-hour default duration, 15-year modeled life with augmentation included in fixed O&M, from NREL 2024 ATB [R8]. Use charge and discharge efficiencies each sqrt(0.85) ≈ 0.922. A separate degradation model may be enabled in University, but if so do not also charge augmentation already included in fixed O&M without adjustment.

### 7.8 Construction development, cost risk and delays

Use the EIA reference scheduled project lead times as an initial integrated delivery interval, not a measure of time from first shovel to commissioning. For advanced tiers distinguish concept/design, permits and site preparation, grid interconnection, equipment procurement, civil works, installation, testing and commercial operation; these can overlap. The IEA 2025 report [R9], Figure 1.6, estimates typical U.S. development periods of roughly 1–4 years for utility solar, 2–5 for onshore wind, 3–7 for offshore wind and 7–11 for nuclear. These include planning; globally reactors built since 2000 averaged about seven years of construction, with significant variation. Do not add a second complete development interval to the EIA lead time. University may choose regional lead times calibrated from a reference library.

**Real project check — Canada (CAD; not substituted directly into the USD catalog):**

- BC Hydro Site C (John Horgan Dam): construction began in summer 2015, first unit online October 2024, full operation August 2025; about 1,100 MW of capacity at full operation [R10]. Fiscal 2025 regulatory report forecast C$16 billion project cost [R11], compared with the initial C$8.335 billion estimate plus separate C$440M reserve reported in 2016 [R12]. Large hydro can therefore take much longer and cost far more per kW than a generic small reference project.
- OPG Darlington SMR: as reported in May 2025, a first 300 MW unit targeted grid connection by end-2030, with the first-unit estimate C$6.1B and another C$1.6B for shared infrastructure; four-unit estimate C$20.9B including interest, escalation and contingencies [R13]. These are announced estimates, not observed final costs. A first-of-kind 300 MW Canadian project cannot be priced reliably by simply scaling a reference SMR dollar-per-kW figure.

Construction uncertainty below is a **proposed game distribution, not an observed probability or statistical quantile**. A triangular distribution is defined as minimum/mode/maximum delay relative to base duration:

| Technology group | College delay fraction | University delay fraction | Conditional extra CAPEX fraction on delayed/complex projects |
|---|---|---|---|
| PV / battery | 0 / 0 / 0.25 | 0 / 0.05 / 0.50 | 0–15% |
| Onshore wind | 0 / 0.05 / 0.30 | 0 / 0.10 / 0.60 | 0–25% |
| Gas plants | 0 / 0.05 / 0.35 | 0 / 0.10 / 0.75 | 0–30% |
| Offshore wind | 0 / 0.10 / 0.50 | 0 / 0.15 / 1.00 | 0–45% |
| Hydro | 0 / 0.10 / 0.60 | 0 / 0.20 / 1.25 | 0–60%; scenario tail risk |
| Nuclear | 0 / 0.10 / 0.60 | 0 / 0.25 / 1.25 | 0–75%; scenario tail risk |

Project-specific delay samples and overrun costs are correlated; never double count baseline project contingencies. Include rare scenario-authored larger events, notably complex first-of-kind projects, only after fairness tests. Announced milestones give actionable notice. Elementary has no unexpected delay; Secondary uses announced scripted delays in the tutorial or otherwise small, clearly forecast deviations. The delay distributions must be recalibrated if a defensible project-level dataset is obtained.

### 7.9 Maintenance, forced outages and repairs

Use separate states for normal operation, planned maintenance, forced outage, partial derating and retirement. They are independent of weather resource availability and dispatch. Facilities may have multiple units (e.g. turbine, reactor, inverter blocks), so a single component fault need not shut down a whole wind/solar farm. An availability calculation applies only once.

**Observed operator reliability anchor:** PJM's weighted 2021–2025 EFORd values, effective June 2026 [R14], report nuclear 1.103%, combined cycle 4.205%, combustion turbines 6.965% (≥50 MW: 6.177%), conventional hydro 8.837%, pumped hydro 4.610%, and fossil-steam all fuels 15.687%. The fossil-steam value is not a coal-only statistic. PJM's market monitor reports coal-only annual EFORd of 12.1%, 8.7%, 11.6% in 2023–25 respectively [R15], supporting a roughly 11% baseline proxy for legacy coal. These are regional observed capacity-equivalent forced unavailability *when needed*, not a probability of breakdown each hour. Definitions per NERC GADS [R16]. Use them as calibration anchors, not as directly transferable unit failure rates.

Solar study of 1,128 commercial/utility PV systems found median technical availability 99% and lower P90 availability 95% [R17]. NREL wind cost model assumes 98% plant availability when wind is in operating range [R18]; that is an engineering assumption, not observed wind failure statistics. These figures include availability losses, so distinguish planned/forced components before using them together.

For initial implementation, adopt the following **explicitly synthetic game reliability priors**. q is target full-outage-equivalent forced unavailability *conditional on not in scheduled maintenance*. MTTR is a simulated mean repair duration, not an observed technology-wide repair time. Planned maintenance is specified independently. The IEEE Reliability Test System (1996) [R19] provides a historical test benchmark with hydro repair 20 h, coal 40–100 h, nuclear 150 h and combustion-turbine (oil) 50 h; use these only as order-of-magnitude examples, not modern measurements. EIA reports nuclear refueling approximately every 18–24 months [R20].

| Game unit | q forced target: College/University | MTTR hours (game prior) | Planned outage/maintenance (game prior) | Evidence/assumption |
|---|---:|---:|---|---|
| PV inverter block | 1.0% | 24 | Modular work; 1 day/year equivalent, avoid double-counting | Total technical availability [R17]; split assumed |
| Onshore wind turbine | 1.5% | 72 | 2 days/year | Plant technical availability [R18]; split assumed |
| Offshore wind turbine | 3.0% | 120 | 4 days/year | Provisional remote-repair stress assumption |
| Hydro unit | 8.8% | 48 | 14 days/year per unit | PJM EFORd [R14]; schedule and repair assumed |
| Gas combined-cycle train | 4.2% | 72 | 14 days/year | PJM [R14]; schedule and repair assumed |
| Gas peaker | 7.0% | 48 | 7 days/year | PJM [R14]; schedule and repair assumed |
| Legacy coal unit | 11.0% | 100 | 28 days/year | PJM monitor [R15] and historical IEEE benchmark |
| Nuclear reactor | 1.1% | 150 | 30 days every 18 months | PJM [R14], EIA cycle [R20]; duration assumed |
| Battery inverter block | 2.0% | 24 | 2 days/year | No comparable fleet outage rate verified; game prior |

PV/wind q plus planned losses are illustrative splits of availability, not calibrated component-level data. University should replace assumptions with published operator/GADS duration distributions or vendor fleet information if accessible. NERC's GADS multi-year statistical brochures [R21] are the preferred next data source for conventional-fleet repair durations, incident counts, forced and planned equivalent unavailability. Battery and offshore outage frequency/repair rates remain research gaps.

**Failure model:** approximate conditional forced unavailability q with a two-state up/down process. For operating exposure measured in hours, let repair rate μ = 1/MTTR and failure hazard λ = [q/(1−q)]/MTTR. Each eligible exposure interval Δt has probability 1−exp(−λΔt) of failure in this simplified clock. Sample a repair duration with mean MTTR; keep the asset unavailable until restoration. If using an exact continuous-time transition model, handle multiple transitions within a step; otherwise validate the discrete-step realized occupancy. For demand-conditioned conventional rates, Uptime/exposure policy must distinguish available idle time from required service, and simulated equivalent unavailability should be measured using consistent demand conditioning. At q=0 outages are disabled. With q=4.2% and MTTR 72 h, inferred λ ≈ 0.000609/h when exposed; this is a modeling example, not an actual measured gas breakdown hazard.

The maintenance scheduler warns before due dates, suggests lower-demand periods, reserves crew windows at University, and applies planned downtime when started. Deferred maintenance eventually increases hazard and decreases availability (game-configurable multiplier; e.g. 1.25 × overdue hazard, capped, subject to testing). Prevent deliberate indefinite deferral from eliminating the entire planned-outage model. Maintenance expense is accrued within fixed O&M by default; only explicitly exceptional repairs or added crew contracts add separate cost. Keep scheduled outages separate from forced outages, resource drought/calm and economic curtailment.

University adds partial derating, age/cycling stress, common-mode outages, startup failures, repair logistics and correlated weather/fuel-supply impacts. Reliability tests estimate loss-of-load hours, expected unserved energy and reserve shortfall across multiple weather/contingency sequences; N-1 screening is a simplified contingency check, not a claim of full grid-code compliance.

## 8. Electricity simulation

### 8.1 Core quantities

- MW measures instantaneous power or a facility's maximum power rating.
- MWh measures energy over an interval.
- For a one-hour step, energy in MWh = average power in MW × 1 hour.
- Installed capacity is the sum of asset nameplate MW; available capacity is the maximum output possible in that hour.
- Actual output is the amount dispatched. It may be less than available capacity.

For each operational variable renewable asset:

```text
AvailableMW = RatedMW × Availability × ResourceFactor(hour, season, weather, site)
0 ≤ ResourceFactor ≤ 1
```

For dispatchable generation, availability includes maintenance and outage state. Reservoir hydro additionally limits dispatch by available stored water-energy equivalent and inflow.

### 8.2 Dispatch

Default automatic dispatch prioritizes low operational emissions while preserving energy balance. The player manages assets rather than adjusting every generator hourly.

Default policy:

1. Serve demand with available wind and solar.
2. Allocate available firm low-carbon generation (nuclear and reservoir hydro); preserve reservoir reserves when configured.
3. Discharge storage up to its available energy and power limits.
4. Serve remaining demand using enabled dispatchable fossil assets, lowest CO₂ intensity first, and permitted electricity imports according to configurable emissions and cost.
5. Charge storage with otherwise unused available low-carbon energy, within charge limits.
6. Curtail or export any remaining surplus. Exports earn no money.
7. Record unmet demand when total usable supply is insufficient.

Dispatch order is a simple MVP heuristic, not an optimal unit-commitment solver. Alternative policies and forecast-aware storage scheduling may be added later. The player may choose to reserve storage or hydro for expected peak hours; a policy must not create energy or violate physical constraints.

```text
ServedMW = min(DemandMW, NetPowerAvailableToConsumersMW)
UnservedMWh = (DemandMW - ServedMW) × StepHours
CurtailmentMWh = unused available generation that cannot be stored/exported
```

Energy supplied to charge batteries, energy exported, and energy served to customers must not be double-counted.

### 8.3 Storage

Battery state of charge (SOC) is stored in MWh. Each asset has a power rating, energy capacity and separate charge/discharge efficiencies.

```text
SOC_next = SOC + ChargeMW × ChargeEfficiency × StepHours
               - DischargeMW / DischargeEfficiency × StepHours
0 ≤ SOC_next ≤ EnergyCapacityMWh
```

Baseline charge and discharge efficiencies: sqrt(0.85) ≈ 0.922 each (85% round-trip efficiency), from NREL ATB [R8]. Charging and discharging cannot occur simultaneously in the same battery during one step. A 50 MW / 200 MWh battery cannot deliver 50 MW indefinitely; at full SOC the simplified delivered energy is approximately 184.4 MWh with the specified discharge efficiency (SOC defined on internal energy basis). If a vendor rating instead defines usable AC discharge energy, convert consistently rather than deducting discharge losses twice.

Storage does not generate electricity and cannot erase the emissions of the electricity used to charge it.

Hydro reservoirs use a similar energy-inventory abstraction, with separately configured inflow, maximum turbine output, storage capacity and drought behaviour.

### 8.4 Transmission and imports

Elementary and Secondary, including the MVP, assume one interconnected electrical grid inside the territory. Pylons and substations are visual infrastructure, and build parcels represent grid-connected locations.

Advanced mode divides the territory into electrical zones connected by transmission links with MW capacities, losses and construction times. Links constrain usable transfers; generation on the wrong side of a bottleneck may be curtailed while another zone experiences shortages.

Where interconnections exist, imports have a price, available MW limit and configured emissions factor. Import emissions count toward the scenario carbon budget to prevent shifting fossil generation outside the map. Unavailable imports cannot be assumed in reliability forecasts.

### 8.5 Worked example

At an evening peak of 115 MW, solar output is 0 MW, wind is 15 MW, hydro is dispatching 40 MW and a battery can deliver 30 MW. That leaves 30 MW of unmet demand unless another source is dispatched. A gas plant can supply the 30 MW, emitting approximately 9.9 tonnes of CO₂ during that hour at the reference combined-cycle factor of 0.329 t/MWh. With an adequate alternative available, the same hourly demand may be served without direct fossil emissions.

## 9. Carbon budget and environmental objective

Every scenario defines a finite cumulative emissions allowance in tonnes of CO₂. It is a **non-replenishing resource**.

```text
StepCO2 = Σ(ActualGenerationMWh_i × CO2Factor_i)
          + ImportedElectricityMWh × ImportedCO2Factor
CumulativeCO2_next = CumulativeCO2 + StepCO2
RemainingCarbonBudget = InitialCarbonBudget - CumulativeCO2
```

The game displays both an instantaneous emissions rate and cumulative consumption. It also estimates the remaining time at the recent emissions rate, clearly marked as a projection, not a fixed deadline. Carbon accounting continues during construction and during shortages if fossil plants are operating. The budget cannot be restored by selling assets, reducing future emissions or restarting from a later save.

No arbitrary time limit is imposed. A scenario may continue indefinitely if the territory remains viable and emissions stay within its budget. Zero operational CO₂ is the preferred objective; a configurable near-zero emissions intensity threshold can also qualify if the scenario allows it.

## 10. Economy

The energy authority is a public body. **It does not sell electricity.** Its income is a government funding payment every three simulated months. It pays operating and capital costs from its cash account, and unspent cash carries over without limit, so the player can save for larger projects.

```text
FundingPayment = ReferenceDemandMWh(quarter) × FundingRate × ReliabilityFactor
ReliabilityFactor = max(0.75, ServedFraction(previous quarter)); 1.0 for the first payment
OperatingCost = Σ(ActualGenerationMWh_i × VariableCost_i)
                + FixedCostAccrual + ImportCost + StorageCost
Cash_next = Cash + FundingPayment (when due) - OperatingCost - CapitalPayments
            - DecommissioningPayments
```

Funding rules:

- The first payment arrives at the start of the scenario, in addition to the initial cash, then every three months.
- ReferenceDemandMWh is the territory's scheduled demand for the quarter, before efficiency savings and shortages. Funding therefore grows with the territory, and saving electricity never reduces it.
- Shortages reduce the next payment, but never below 75%, so a struggling player can recover.
- The game always shows the next payment's date and expected amount, and explains any reduction.
- Capital subsidies (§2.1) are separate and reduce a project's price when it is built.
- At the start of every scenario, funding must exceed operating costs so that cash can build up.

The initial funding rate is $100 per MWh of reference demand, a game assumption that must be tuned for solvability. For scale, reference 2025 U.S. retail averages [R22]: residential $172.30/MWh, commercial $133.70/MWh, industrial $85.10/MWh, all sectors $135.60/MWh. These include services beyond generation. Fixed annual costs, fuel, import rates, funding and starting capital vary by scenario and must be tuned for solvability.

Construction requires sufficient cash. Elementary/Secondary have no required loans, taxes, inflation or financial markets. College includes optional financing and staged payments. University adds debt service, interest during construction, inflation/escalation and lifecycle financing; track these separately from overnight costs. Negative cash caused by ongoing operating expense triggers a warning and grace period; prolonged insolvency causes defeat.

Players can stockpile cash but cannot buy unlimited capacity because suitable sites, construction lead times, operating costs and carbon are finite.

## 11. Reliability, scoring and objectives

### 11.1 Reliability indicators

- Current balance (MW surplus or shortage).
- Energy demand served over rolling periods (%).
- Unserved energy (MWh).
- Hours with shortages.
- Available dependable capacity during forecast peak.
- Public satisfaction, an accessible proxy affected by repeated outages.

Homes and factories visually dim during shortages. Critical loads receive priority in optional advanced mode. In MVP, allocation is proportional and the map indicates the affected territory.

### 11.2 Victory

Default scenario victory requires all of the following simultaneously for a rolling simulated 12-month qualification window:

- The tier-specific served-demand target in §2.1 (99.0%, 99.5%, 99.9% or 99.95%).
- Direct electricity-sector emissions intensity at or below 0.01 t CO₂/MWh of served demand (0.00 in strict-zero scenarios).
- Carbon budget remains positive.
- Cash remains nonnegative and rolling operating margin (government funding minus operating costs) is nonnegative.
- A forecast reserve test for the next year's peak demand is passed; exact method and margin are scenario-configurable.

The forecast reserve test must use dependable capacity and storage duration rather than raw nameplate capacity; Elementary/Secondary may use representative stress-day profiles, College adds outage contingencies and University uses multi-seed stress tests and N-1 screening. The qualification window begins once complete metrics are available; a failed threshold resets the relevant qualification progress. All thresholds are preliminary game-design choices.

### 11.3 Defeat

- Cumulative CO₂ equals or exceeds the scenario's carbon budget.
- Prolonged severe shortages: default trigger is less than 90% served demand over a rolling 30-day period after a 7-day start grace period.
- Negative cash persists for 30 simulated days.

Provide a warning and reason before avoidable defeat. Carbon exhaustion is immediate. A results screen shows what went wrong, including charts and contributing factors, and offers restart with the same seed.

### 11.4 Scoring

Score is not based on the percentage of renewables alone. Report carbon budget retained, demand served, emissions intensity, total investment, operating margin, transition duration and generation mix. Award medals using configurable scenario targets. The score should reward successful outcomes, not prescribe a specific technology.

## 12. Five geographical scenarios × four educational tiers

All scenarios use the same simulation engine with different terrain, resource profiles, initial assets and constraints. **Every scenario starts with an existing coal plant:** cheap to keep because it is already paid for, able to cover demand on day one, and highly polluting. Players do not start with an expensive plant to pay for. These are proposed College reference seeds, not balanced or validated campaign configurations; overlay §2.1 to obtain four variants of each map. Each must be tested for at least one feasible route and preferably multiple credible strategies before release. Initial demand values are average/peak MW; asset ratings below are installed capacity.

| ID | Level | Avg/peak demand | Initial generation | Annual demand growth | Initial cash | Carbon budget |
|---|---|---|---|---:|---:|---:|
| L1 | Alpine River Valley | 70/110 MW | 100 MW hydro, 100 MW coal | 3% | $250M | 3 Mt |
| L2 | Sunbelt Basin | 80/125 MW | 150 MW coal, 40 MW solar | 4% | $250M | 5 Mt |
| L3 | Windward Island | 45/75 MW | 100 MW coal, 30 MW wind | 3% | $200M | 3 Mt |
| L4 | Industrial Heartland | 250/350 MW | 300 MW coal, 100 MW gas | 3% | $900M | 28 Mt |
| L5 | The Greenbelt | 100/155 MW | 150 MW coal, 30 MW wind, 40 MW hydro | 5% | $350M | 6 Mt |

Existing facilities may be scenario-specific sizes rather than the standard purchasable unit size. Initial hydro reservoir SOC, site inventories, seasonal profiles, planned industrial expansion and fixed costs must be configured explicitly. The numbers above are starting hypotheses; no playability simulation has yet been run.

### L1 — Alpine River Valley

A lush mountain valley with a large existing reservoir, narrow river, pine forests, small growing town and an old coal plant. Several attractive hydro sites exist, but their number is limited.

- Teach reservoir management, seasonal demand and construction lead times.
- Stress event: dry season followed by a winter demand peak.
- Opportunities: reservoir hydro expansion, wind ridges, efficiency and limited solar. Nuclear can be built but is not needed, and its price puts it out of reach at Elementary.
- Proposed plots, demand, weather, reservoir and Elementary starting values: `config/scenarios/alpine-river-valley.json`, explained in `docs/alpine-river-valley-data.md`.
- Concept assets: dam, powerhouse, pylon, evergreen cluster, residential house.

### L2 — Sunbelt Basin

An arid desert basin with abundant sunny land, warehouses and a growing population dependent on cooling. No suitable reservoir hydro development sites.

- Teach day/night mismatch and MWh versus MW.
- Stress event: record heat, high evening demand and a series of cloudy/dusty days.
- Opportunities: solar, batteries, demand response, gas bridge and limited wind or eligible firm low-carbon sites if configured.
- Concept assets: photovoltaic array, battery container yard, desert vegetation, gas station, substation.

### L3 — Windward Island

A rocky island with exposed windy hills, offshore potential, port and a relatively small isolated electricity network.

- Teach variable generation, correlated weather and the limits of short-duration storage.
- Stress event: prolonged calm with no mainland imports.
- Opportunities: wind, complementary solar, storage, flexibility and an optional costly mainland interconnection in advanced mode.
- Concept assets: onshore turbine, offshore turbine, coastal cliff edge, fuel generator, fishing harbour.

### L4 — Industrial Heartland

An industrial city with heavy legacy coal dependence, a large lake, railyards and high around-the-clock loads.

- Teach transition sequencing, cumulative emissions and capital-intensive long-term investment.
- Stress event: industrial expansion and scheduled outage of a major unit.
- Opportunities: nuclear-eligible sites, wind, solar, storage, efficiency, gas bridging and coal retirement.
- Concept assets: coal power plant, nuclear generating station, factory, railway track, leafless winter vegetation.

### L5 — The Greenbelt

A mixed agricultural and suburban territory with moderate wind and solar resources, a small river, and rapidly growing residential and commercial demand.

- Teach diversified portfolios, limited land and growth forecasts.
- Stress event: new suburbs, electrified heating and an unexpected commercial demand increase.
- Opportunities: rooftop solar, limited hydro, wind, batteries, efficiency and flexible consumption.
- Concept assets: solar-equipped house, small hydro powerhouse, turbine, battery station, commercial building.

Campaign order may present Greenbelt before Industrial Heartland during playtesting if its difficulty proves lower.

## 13. Weather, growth and events

Weather is generated from location, season, time of day and a reproducible seeded sequence. Solar uses day/night and cloud factors; wind uses persistent regional conditions rather than independent hourly random numbers; reservoirs use seasonal inflow and multi-day/month drought conditions.

| Event | Effect | Player response |
|---|---|---|
| Heat wave | Increased cooling load | Build reserves, storage or efficiency |
| Cold snap | Increased heating load | Prepare firm supply and stored energy |
| Low-wind week | Sustained reduction in wind output | Diversify and preserve reserves |
| Drought | Reduced reservoir inflow/stock | Conserve water, supplement generation |
| Construction delay | Later commissioning | Replan bridge generation and carbon |
| Gas price increase | Higher variable expense | Shift generation, manage finances |
| Industrial expansion | Increased baseline load | Build ahead, efficiency |
| Maintenance/outage | Temporary capacity unavailable | Plan redundancy |

Elementary announces events early and uses milder uncertainty; Secondary introduces automatic planned maintenance and mild outages. College models unexpected failures and delays; University adds correlated conditions and forecast uncertainty. Randomness must not make an otherwise feasible scenario routinely unwinnable.

## 14. User experience and visual direction

### 14.1 Main game screen

- **Map:** dominant play area; terrain, facilities, plots and animated consumption.
- **Top status bar:** simulated date, speed controls, cash, current demand/supply balance and remaining carbon budget.
- **Construction panel:** all technologies, with a site rating for the selected plot; capacity, cost, build duration and resource suitability.
- **Selection panel:** asset output, availability, costs, construction status and permitted actions.
- **Forecast and history:** demand and production time series, generation mix, storage SOC, cumulative carbon and future project completions.
- **Alerts:** actionable warnings linked to the relevant map location or chart.

A child-friendly default interface uses clear units, colour-independent icons, simple phrases and optional explanations. The tier selects default shown controls and explanations. A detailed view exposes MW/MWh, operating expense, resource coefficients, maintenance/repair estimates, financing, and forecast assumptions; the active tier is visible and cannot change during scored runs. Touch targets must be comfortable on tablets. Map zoom and panning, keyboard shortcuts and accessible colour palettes are supported.

The UI never communicates renewable availability solely through colour. For example, an inactive wind turbine is visibly stationary; an empty battery has a numeric state and icon; a blackout dims buildings and displays a warning.

### 14.2 Art direction and assets

Use the previously established illustrated, hand-painted, slightly elevated top-down 2D style. Each regional concept board includes a complete environment and approximately five prop concepts; these boards are visual references, not final production sprites.

Reusable asset sets:

- Generation: solar array, wind turbine, gas station, coal plant, dam/powerhouse, nuclear station.
- Storage and grid: battery yard, pylon, substations, power lines.
- Consumers: houses, apartments, shops, warehouses, industrial factories.
- Terrain: grass, rock, water, riverbanks, forest, sand, snow, roads, railway and coastline.
- Construction: plot outlines, foundation, cranes/scaffolding and progress states.
- UI: energy-source icons, resource indicators, weather symbols and alerts.

Production sprites require transparent backgrounds, consistent scale and anchor points, defined footprints, no baked UI labels, and optional layered animation elements. Turbine blades, flowing water, battery indicators, lighting and construction can be separate animation layers. Nuclear cooling-tower plumes represent water vapour, not CO₂ emissions; visual cues must distinguish them from fossil exhaust.

## 15. Educational experience

The game teaches by consequence and feedback. A guided tutorial invites the player to build solar, observe night-time output, solve a shortage, build storage, inspect its finite energy and initiate longer-lead replacement projects. It then introduces the carbon budget and fossil reduction.

Short contextual explanations appear when a concept becomes relevant. They can be dismissed and reopened in an energy glossary. Post-level summaries explain why the player's strategy worked or failed.

Learning outcomes:

1. Understand power versus energy and installed versus available capacity.
2. Understand variability, dispatchability, storage and resource geography.
3. Recognize the economic and timing constraints of an energy transition.
4. Understand cumulative operational emissions and trade-offs.
5. Compare different low-carbon portfolios without assuming a universal solution.

## 16. Technical architecture proposal

Implement as a browser-first application using TypeScript with an independent simulation core and a 2D renderer (Phaser is a proposed candidate). The simulation must not depend on rendering frame rate. No server is necessary for the first playable version.

### Modules

- Simulation clock and deterministic scheduler.
- Scenario/configuration loader with schema validation.
- Weather and demand models.
- Asset construction/lifecycle system.
- Dispatch, storage and hydro model.
- Economy, emissions and reliability accounting.
- Events, objectives and tutorial.
- Map renderer, user interface and charts.
- Persistence and save migration.

### Data model

| Entity | Essential fields |
|---|---|
| Scenario | id, map, seed, startDate, carbonBudget, cash, demandProfiles, weatherProfiles, plots, initialAssets, events, targets |
| Difficulty | id, featureFlags, cost/subsidy/lead-time overlays, outage and maintenance modifiers, weather/forecast policies, finance, objectives |
| Reference parameter | id, value, unit, currency, baseYear, sourceId, scope, definition, evidenceStatus, range |
| Plot | id, position, footprint, terrain, siteRatings, resourceFactors, occupiedBy |
| Technology | id, category, ratedMW, storageMWh, capitalCost, durationHours, costs, emissionFactor, siteNeeds, availability |
| Asset | id, technologyId, plotId, lifecycleState, commissionedAt, availability, actualMW, stateOfCharge, dispatchPolicy, unitStates, maintenanceDue, repairRemaining, condition |
| Project | id, technologyId, plotId, startAt, completionAt, committedCapital, state, baselineLeadTime, delaySample, contingency, paymentMilestones |
| Simulation state | schemaVersion, difficultyId, parameterSetVersion, time, RNG state, cash, cumulativeCO2, assets, projects, demand state, event state, statistics |

Scenarios, technologies, difficulty overlays, event distributions and reference data are data-driven JSON. Store base values and derived tier-effective values distinctly, with source ID, publication year, currency/base year, unit, definition, geographical scope and status (observed, reference estimate, inferred, or game assumption) for each parameter. A configuration registry resolves reference baseline → scenario/site modifiers → difficulty overlay → seeded event outcomes, without duplicating simulation engines. Add assets and maps without modifying simulation logic where possible. Define units in the schema field names or accompanying metadata. Validate ranges, required references, duplicate IDs and unsupported values.

Saves use browser local storage or IndexedDB as appropriate, with autosave and manual slots. Save all simulation state necessary for deterministic restoration, including random state and historical qualification windows. A later version may support export/import and cloud sync.

## 17. MVP scope and development roadmap

### Phase 1 — Simulation prototype

- One scenario, Alpine River Valley, Elementary tier.
- Hourly demand, weather, generation, dispatch, storage and reservoir logic.
- Construction queue, economy, carbon budget and outcomes.
- Simple charts and test harness; placeholder visuals acceptable.

### Phase 2 — First playable game

- Illustrated map, buildable plots, five primary generation technologies and batteries.
- Construction, asset controls, alerts, time acceleration and save/resume.
- Tutorial and results screen.
- Playable desktop and tablet interface.

### Phase 3 — Campaign release

- All five scenario maps and appropriate legacy coal assets; Elementary and Secondary complete, followed by College and University. All 20 combinations must pass scenario tests before full campaign release.
- Calibrated scenario data, seasonal variability, stress events and difficulty.
- Score summaries, campaign progression, accessibility and art polish.

### Phase 4 — Extensions

- University implementation: multi-zone transmission, interconnectors, advanced availability, financing, stress testing; add offshore wind, pumped hydro, rooftop solar and demand response.
- Debt, project cash-flow milestones and more detailed maintenance.
- Additional real-world-inspired scenarios, including optional data-calibrated regional profiles.
- Scenario editor and advanced dispatch controls.

## 18. Acceptance requirements

| ID | Requirement / verification |
|---|---|
| PB-001 | For every simulation step, validate nonnegative served demand, shortage and energy inventory; reconcile generation, imports, served energy, charging, exports, curtailment and losses. |
| PB-002 | Solar generation is zero during configured night hours and never exceeds installed capacity. |
| PB-003 | Wind generation respects local resource factors and correlated regional conditions. |
| PB-004 | No project generates before completion; completed assets become available according to policy. |
| PB-005 | Occupied plots, oversized projects and unaffordable projects are rejected without mutating cash or map occupancy. Poor sites are accepted, with the §5.3 consequences for the active tier. |
| PB-006 | Battery SOC stays within capacity; charge/discharge losses are included; storage cannot supply more than its power/energy limits. |
| PB-007 | Hydro reservoir inventory respects inflow, spillage, turbine capacity and finite available energy. |
| PB-008 | Carbon accounting is based on actual fossil generation and import emissions; cumulative emissions never decrease. |
| PB-009 | If generation plus usable storage/imports cannot satisfy demand, unmet energy is recorded and the map displays an outage state. |
| PB-010 | Cash reconciles with government funding, operating costs and project transactions. Funding arrives on schedule and follows the §10 rules; unspent cash carries over. |
| PB-011 | Identical seed, actions and elapsed simulated time yield identical simulation outcomes across speed modes and save/resume. |
| PB-012 | Victory requires all configured reliability, emissions, carbon, finance and forecast conditions; defeat activates at configured thresholds. |
| PB-013 | Each released campaign scenario is demonstrated to be solvable with documented, tested playthroughs; no technology is arbitrarily mandated. |
| PB-014 | Scenario and technology values can be changed through validated configuration without altering core simulation code. |
| PB-015 | Main gameplay actions are accessible by mouse and touch; key indicators have labels and units. |
| PB-016 | All four difficulty configurations use the same energy-balance/CO₂ physics; feature switches and modifiers load without branching into distinct engines. |
| PB-017 | Verify each delay distribution and delayed project's revised payment/commission milestones; fixed-timeline tiers remain deterministic. |
| PB-018 | Planned and forced outages reduce capability and cannot create or double-count energy; simulated long-run conditional forced unavailability is within a tested tolerance of configured q. |
| PB-019 | Maintenance, fuel and repair costs reconcile and no O&M component is double counted; financing is separate from overnight cost. |
| PB-020 | All 20 map/tier combinations pass solvability testing, including multiple seeds at uncertain tiers, and reports identify reference data vs game assumptions. |
| PB-021 | Save/resume preserves difficulty, reference parameter version, failure/repair states, maintenance schedule, delays and RNG state. |

## 19. Validation and open decisions

Before release, validate the researched baseline against region-specific demand/weather data and project/fleet data. Calibrate the synthetic failure/repair priors, project delay distributions and reserve tests with measured source datasets where available. Run paired simulations across tiers to isolate the effects of each new mechanic. Compare stress-day profiles with realistic multi-day events. Conduct age-appropriate usability testing and simulation sweeps for balance, including all-renewable/firm-low-carbon portfolios where geographically plausible.

Outstanding decisions:

- Exact art asset resolution, map size, and final camera angle.
- Final game speed, session duration and progression difficulty.
- Whether loans, imports and efficiency are included in the first playable release or after MVP.
- Advanced dispatch policy (carbon-minimizing, cost-minimizing, forecast-aware, or selectable).
- Full regional weather/load series, cost normalization to 2025 USD, technology-specific maintenance and repair distributions, battery/offshore reliability evidence, and project-level delay dataset.
- Final scenario carbon budgets, starting cash, plot inventories and severity of events.
- Exact reserve-test algorithm and public satisfaction model.

This specification is a proposed design baseline. Published reference values are documented in §20; scaled game values, difficulty modifiers, repair durations, scenario balances and victory thresholds remain provisional and require simulation and educational review. No scenario has been verified playable yet. Production art, final balance data and software implementation remain separate deliverables.


## 20. Research references and data governance

Reference access: 2026-12-27. The baseline deliberately uses dated evidence rather than implying that one region's electricity system or project costs are universal. Prefer source snapshots and document revisions. Do not automatically update a saved game's parameter set; release a new version and re-run balance tests when data changes.

- **[R1] U.S. EIA**, *Assumptions to the Annual Energy Outlook 2026: Electricity Market Module*, April 2026, Table 3 (printed p. 6), regional costs Table 4. https://www.eia.gov/Outlooks/Aeo/assumptions/pdf/EMM_Assumptions.pdf
- **[R2] Sargent & Lundy for EIA**, *Capital Cost and Performance Characteristics for Utility-Scale Electric Power Generating Technologies*, released January 2024, Table 1-2 and Case 1 (coal), 2023 USD. https://www.eia.gov/analysis/studies/powerplants/capitalcost/pdf/capital_cost_AEO2025.pdf
- **[R3] U.S. EIA**, AEO2023 cost and performance assumptions, Table 1, historical lead time for unabated coal. https://www.eia.gov/outlooks/aeo/assumptions/pdf/elec_cost_perf.pdf
- **[R4] U.S. EIA**, *Electric Power Annual*, Table 7.1, delivered fossil fuel costs through 2025. https://www.eia.gov/electricity/annual/table.php?t=epa_07_01.html
- **[R5] Nuclear Energy Institute / EUCG**, *Nuclear Costs in Context*, March 2026, 2024 fleet fuel cost, p. 2. Industry dataset; compare with independent sources when refining. https://www.nei.org/getContentAsset/47fa8caa-9b0d-4029-932c-07f902e82f4f/8d8ff8d6-b2ae-401b-a63c-f6b108e809d2/2024-Costs-in-Context-final.pdf?disposition=inline&language=en-US
- **[R6] U.S. EIA**, CO₂ emissions coefficients, September 18, 2024. https://www.eia.gov/environment/emissions/CO2_vol_mass.php
- **[R7] U.S. EIA**, *Monthly Energy Review*, electricity capacity/usage factors, 2025 average. https://www.eia.gov/TOTALENERGY/data/monthly/pdf/sec7_25.pdf
- **[R8] NREL/NLR**, *2024b Annual Technology Baseline: Utility-Scale Battery Storage*, storage efficiency, duration and O&M methodology. https://atb.nlr.gov/electricity/2024b/utility-scale_battery_storage
- **[R9] International Energy Agency**, *The Path to a New Era for Nuclear Energy*, 2025, printed p. 22, Figure 1.6, development timelines. https://www.iea.org/files/b6a6fc8c-c62e-411d-a15c-bf211ccc06f3/ThePathtoaNewEraforNuclearEnergy.pdf
- **[R10] BC Hydro**, Site C full operation, 2025. https://www.bchydro.com/news/press_centre/news_releases/2025/site-c-full-operation.html
- **[R11] BC Hydro**, *Fiscal 2025 Annual Report to BCUC*, Site C project forecast, Attachment 2 Section 1. https://www.bchydro.com/content/dam/BCHydro/customer-portal/documents/corporate/regulatory-planning-documents/regulatory-filings/reports/fiscal-2025-annual-report-to-bcuc.pdf
- **[R12] BC Hydro**, Site C fact sheet, 2016, initial project cost. https://www.bchydro.com/news/press_centre/news_releases/2016/site-c-fact-sheet.html
- **[R13] Ontario Power Generation**, 2025 Q1 results, Darlington SMR cost and schedule estimates, May 13, 2025. https://www.opg.com/news-resources/newsroom/release/opg-reports-2025-first-quarter-financial-results/
- **[R14] PJM Interconnection**, 2021–2025 weighted EFORd class average values effective June 1, 2026. https://www.pjm.com/-/media/DotCom/planning/res-adeq/res-reports/2021-2025-pjm-generating-unit-class-average-values.pdf
- **[R15] Monitoring Analytics**, *2025 State of the Market Report for PJM*, Vol. 2, Table 5-38 (coal-only annual EFORd). https://www.monitoringanalytics.com/reports/PJM_State_of_the_Market/2025/2025-som-pjm-vol2.pdf
- **[R16] NERC**, *2023 GADS Data Reporting Instructions*, Appendix F, EFOR and EFORd definitions. https://www.nerc.com/globalassets/programs/rapa/gads/conventional/appendix_f_equations_2023_dri.pdf
- **[R17] Deline et al., NREL**, *PV System Availability from Commercial and Utility-Scale Systems*, 2024. https://doi.org/10.2172/2323270
- **[R18] NREL**, *2020 Cost of Wind Energy Review*, reference land-based wind plant availability assumption §4.3.3. https://www.nrel.gov/docs/fy22osti/81209.pdf
- **[R19] IEEE**, *The IEEE Reliability Test System — 1996*, Table 6, historical synthetic engineering benchmark. https://home.engineering.iastate.edu/~jdm/ee553/IEEE-RTS1996.pdf
- **[R20] U.S. EIA**, *Status of U.S. Nuclear Outages*, November 2023, refueling interval. https://www.eia.gov/todayinEnergy/detail.php?id=60942
- **[R21] NERC**, GADS statistical brochures (multi-year all-units reporting; future calibration source for outage metrics). https://www.nerc.com/programs/reliability-assessment--performance-analysis/generating-availability-data-system/gads-conventional/generating-unit-statistical-brochures
- **[R22] U.S. EIA**, *Electric Power Annual*, Table 2.4, 2025 retail prices by end-use sector. https://www.eia.gov/electricity/annual/table.php?t=epa_02_04.html

### Research limitations

The EIA values are estimates for representative U.S. facilities, not a statistical distribution of real projects. The IEA timelines and Canadian projects provide independent checks on lead times, not a basis for exact universal delay probabilities. EFORd measures equivalent forced unavailability conditional on demand, not failure counts or repair hours. Published renewable availability measurements are not directly interchangeable with conventional EFORd. Exact modern technology-specific MTTR, planned outage duration, battery/offshore reliability distributions, regional site costs, real construction-delay distributions and power-sector weather/load samples still require additional extraction/calibration. All such unverified numbers are explicitly tagged as game priors in this version.
