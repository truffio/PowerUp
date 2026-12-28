# Alpine River Valley: proposed data

Status: **agreed as starting values** on 2026-12-28 (issue #42), to be tuned in the real simulation (#44). The values are in `config/scenarios/alpine-river-valley.json`. They are game assumptions, not measurements of a real valley.

## Plots

Anything can be built on any plot. Ratings affect cost, time and risk (spec §5.3).

| Plot | Land | Room for | Good for | Poor for |
|---|---|---|---|---|
| North Ridge | Ridge | 90 MW | Wind (35% of maximum output on average) | Dam, gas, nuclear, coal |
| East Ridge | Ridge | 90 MW | Wind (32%) | Dam, gas, nuclear, coal |
| River Gorge | Gorge | 50 MW | Dam | Everything else |
| South Meadow | Open | 80 MW | Solar (20%), batteries | Dam, nuclear |
| Old Quarry | Rock | 100 MW | Solar (18%), batteries | Wind, dam |
| Riverside Flats | Floodplain | 300 MW | Gas and coal (cooling water) | Dam, nuclear, batteries |
| Town Edge | Beside homes | 100 MW | Solar (17%), batteries | Wind, dam, gas, nuclear, coal |
| Forest Slope | Steep | 300 MW | Nothing | Almost everything |

## Demand, water and weather

- **Demand:** 70 MW on average with typical peaks of 110 MW in the first year, on winter evenings. It grows 3% a year.
- **Reservoir:** holds 120,000 MWh and starts 75% full. Rivers bring in 420,000 MWh a year, mostly from snowmelt in May to July.
- **River Gorge dam:** adds 50 MW, 50,000 MWh of storage and 210,000 MWh a year.
- **Wind:** strongest in winter. **Sun:** strongest in summer.
- **Challenge:** a dry season from June to November of year 3 (40% less water), then a cold winter (8% more demand). The player is warned 12 months ahead.

## Starting cash and carbon at Elementary

| | Spec value | Proposed |
|---|---:|---:|
| Starting cash | $375M | **$60M** |
| Carbon budget | 4.2 Mt | **2.1 Mt** |

With $375M, a player could buy a winning set of plants on day one and win in about 2.5 years, before the dry season. With $60M, they must save government funding between projects.

## What the quick test showed

Each strategy ran against 20 weather patterns at Elementary, with the proposed values:

| Strategy | Result |
|---|---|
| Wind, then dam | Won 20 of 20, after about 6 years |
| Dam, then wind and battery | Won 20 of 20, after 4–5 years |
| Mixed wind, solar, dam and battery | Won 20 of 20, after about 7 years |
| Wind, solar and batteries, no new dam | Won 20 of 20, after 4–5 years |
| Solar only | Never won in 20 years |
| Replace coal with gas | Lost: carbon budget used up after about 15 years |
| Do nothing | Lost: carbon budget used up after about 8 years |

**Limits of this test:** it used a throwaway hourly model, not the game. It bought plants automatically, as soon as cash allowed. It did not include the forecast reserve test, the siting penalties or a detailed construction model. No winning run had a shortage, so the valley may still be too easy. The old coal plant was allowed to stay as an unused backup.

Only Elementary was tested. The other maps and tiers also start with enough cash to need the same check (#44).
