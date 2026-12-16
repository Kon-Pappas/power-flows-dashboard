# Data dictionary

Every file under `data/`, field by field. Which script writes each file and when is in
[ARCHITECTURE.md](ARCHITECTURE.md) §4; how the derived figures are calculated is in [METHODS.md](METHODS.md).

## Conventions

- **Day:** a Greek calendar day, `YYYY-MM-DD`. Every hourly list and every `Hourly` row is in Greek time (D33):
  position 0 / `H01` = 00:00–01:00. A day has 23, 24 or 25 positions (last Sunday of March / normal / last Sunday of
  October, D26).
- **Sign of flows and schedules:** positive = import into Greece, negative = export.
- **Units:** flows and schedules in MW per hour, which is also MWh for that hour; daily totals in MWh; prices and price
  differences in €/MWh; money in €. Hours inside fact windows are `"HH:00"` strings, the end exclusive (`"24:00"` =
  midnight at the end of the day).
- **`null` means "not available", never 0** (D09). A missing file, a missing row or a missing price is `null`. One
  exception, inherited from the file readers: when an ADMIE row is found but one of its cells is empty, that cell is
  read as 0.
- **Lists in change form** (`ntc_exp`, `ntc_imp`): `[[position, value], …]`, one pair each time the value changes; the
  value holds until the next pair. `[]` = no value at all that day. The NTC changes a few times a day, so this keeps
  the files small (D41).
- **Layout:** month files hold one day per line, newest first, without spaces (D34). Other files are compact JSON,
  except `manifest.json` and `meta.json`, which are indented.

## `data/manifest.json`

Read first by the page. Written by `split_data.write_split()`.

| Field | Meaning |
|---|---|
| `fetched` | time of the last run, UTC ISO (`…Z`) |
| `next_update` | next scheduled run (07:02 Athens), UTC ISO |
| `analysis_generated` | time of the last successful analysis; kept from the previous manifest if the analysis failed |
| `months` | `YYYY-MM` of every month file, newest first |
| `days` | `{date: complete}` for every stored day, newest first; `complete` = `Flags.complete`. The day picker and its ⚠ marks come from here |

## `data/months/YYYY-MM.json`

A list of the days of the month. Written by `split_data.write_split()` from the days built by
`update_flows.process_day()` and `merge_with_old()`.

| Field | Meaning |
|---|---|
| `Date` | the day |
| `Totals.SCADA.{Albania, Bulgaria, Italy, North Macedonia, Turkey}` | measured net flow of the day per border, MWh: imports − exports from the daily total column of ADMIE's SCADA file. `null` without SCADA |
| `Totals.ISP.{…same five…}` | scheduled net flow of the day per border, MWh: sum of the hourly schedule of the Greek day. `null` without ISP |
| `Hourly[]` | one row per hour of the day |
| `Hourly[].Hour` | `H01` … `H23` / `H24` / `H25` |
| `Hourly[].SCADA_Net` | measured net flow, all five borders, MW (SCADA line `EXPORTS-IMPORTS`, sign turned to + import) |
| `Hourly[].SCADA_AL` … `SCADA_TR` | measured net flow per border, MW (`*_IMP` − `*_EXP` rows) |
| `Hourly[].ISP_Net` | scheduled net flow, all five borders, MW: the hour's mean of the four quarter-hours of "Total Market CBS (+XBID)", without the flow to Crete (D27). Fallback when the country rows cannot be read: the line "Net CBS Schedules", which includes Crete |
| `Hourly[].MCP_GR`, `MCP_BG`, `MCP_IT` | day-ahead price, €/MWh: the mean of the hour's four quarter-hours, `null` unless all four are known. Italy = Italy-South |
| `Market.BG`, `Market.IT` | `isp`, `cpl`, `spr` (hourly lists) and `ntc_exp`, `ntc_imp` (change form) |
| `Market.AL`, `Market.MK`, `Market.TR` | `ntc_exp`, `ntc_imp` only; their hourly schedule is not stored (D41) |
| `Market.*.isp` | scheduled flow on that border per hour, MW |
| `Market.*.cpl` | coupled quarter-hours in the hour, 0–4 (a quarter is coupled when the two prices differ by less than 0.01 €/MWh). `null` when a price is missing or the Greek price came from ADMIE |
| `Market.*.spr` | mean of (Greek − neighbour) price over the decoupled quarter-hours of the hour, €/MWh; 0 when all four are coupled. Negative = Greece cheaper, so the market wants flow towards the neighbour |
| `Market.*.ntc_exp` | day-ahead NTC Greece → neighbour, MW (ENTSO-E A61) |
| `Market.*.ntc_imp` | day-ahead NTC neighbour → Greece, MW |
| `PriceSrc.GR_admie` | positions of the hours whose `MCP_GR` came from ADMIE (D50). The field exists only on such days |
| `Flags.scada` | SCADA totals for all five borders and `SCADA_Net` for every hour |
| `Flags.isp` | ISP totals for all five borders and `ISP_Net` for every hour |
| `Flags.mcp_gr`, `mcp_bg`, `mcp_it` | number of hours with a price |
| `Flags.complete` | the only definition of a complete day (D13, METHODS §0); recalculated for the whole history on every run |

## `data/facts/YYYY-MM.json`

The analysis of the days of one month. Written by `split_data.write_split()` from `analysis.build()`, only after a
successful analysis.

| Field | Meaning |
|---|---|
| `month` | `YYYY-MM` |
| `days` | `{date: [fact, …]}`, every day of the month, facts sorted by `score`, highest first; `[]` = nothing to say |
| `limits` | `{date: {BG: {to_n, to_gr}, IT: {to_n, to_gr}}}`, the observed limit of each direction (MW, `null` if too little history); only days where at least one value exists |

Every fact has `type` and `score`; all but `deviation` also have `line` (`AL`, `BG`, `IT`, `MK`, `TR`). Directions:
`to_n` = towards the neighbour (export), `to_gr` = towards Greece; in `new_max`, `exp` / `imp`.

| `type` | Score | Other fields |
|---|---|---|
| `zero_start` | 90 | first day of a whole day at zero flow |
| `restart` | 90 | `hour`: first hour with flow after one or more days at zero |
| `zero_hours` | 85 | `windows[{from, to, hours}]`, `hours`, `ntc_mw` (lowest NTC of the two directions in those hours, or `null`) (D53) |
| `ntc_zero` | 85 | `dirs`: directions whose NTC is 0 all day, on the first such day only |
| `ntc_reduced` | 80 | `dirs[{dir, windows[{from, to, min, max}], usual_mw}]` |
| `limitation` | 75 | `dir`, `cap_mw`, `limit_mw`, `hours`, `windows[{from, to}]`; only on days without NTC for the line (D39) |
| `new_max` | 70 | `dir`, `mw`, `hour`, `prev_mw` |
| `first_decoupling` | 60 | `days`: after this many days fully coupled |
| `max_spread_month` | 50 | `spread`: largest price difference of the month so far, €/MWh |
| `deviation` | 40 | `mw`: mean hourly gap between measured and scheduled net flow; `p90_mw`: the 90th percentile of the last 30 days |
| `against` | 30 + 3 per hour | `hours`, `mwh`: measured flow against the direction of the price difference |
| `decoupled` | 20 + rent / 1 000 €, at most 100 | see below |
| `coupled_all_day` | 5 | none |

`decoupled` (Bulgaria and Italy only): `windows[{dir, from, to, hours, avg_spread, max_spread}]` (`hours` counts
decoupled quarter-hours, so it can be a fraction), `hours`, `max_spread`, `measured` (the day has SCADA),
`line_zero`. When `measured`, also: `main_dir`, `rent_eur`, `sched_peak_mw`, `act_peak_mw`, `sched_mwh`, `act_mwh`,
`limit_mw`, `pct_of_limit`, `ntc_util_pct`, `ntc_mw`.

## `data/analysis_core.json`

The analysis of the whole period without the facts and limits. Written by `split_data.write_split()`, only after a
successful analysis.

| Field | Meaning |
|---|---|
| `generated` | time of the analysis, UTC ISO |
| `params` | thresholds used: `zero_mw` (1), `coupling_eur` (0.01), `significant_spread_eur` (1), `observed_limit`, `usual_days` (30), `usual_pct` (95), `deviation_pct` (90), `price_rule` |
| `countries`, `coupled` | `["AL", "BG", "IT", "MK", "TR"]`, `["BG", "IT"]` |
| `cash.daily` | `{date: {country: {rev, cost, exp_mwh, imp_mwh, net}}}`, complete days only: € earned on exports, € paid for imports, MWh, `net` = `rev` − `cost` |
| `cash.weekly` | the same summed per week, key = the Monday (Monday–Sunday, D36), plus `days` |
| `cash.monthly` | the same summed per month, key `YYYY-MM`, plus `days` |
| `status.{country}` | `zero_streak` (days at zero up to the newest measured day), `zero_since`, `zero_days` (whole period), `last_restart {date, hour}`, `zero_episodes[{from, to, days, ongoing, restart, from_data_start}]`, `as_of` |
| `saturation.{BG, IT}.{YYYY-MM}` | `days`, `hours`, `dec_hours`, `dec_pct`, `to_n_hours`, `to_gr_hours`, `mwh_to_n`, `mwh_to_gr` (scheduled), `act_mwh_to_n`, `act_mwh_to_gr` (measured), `rent_eur`, `avg_spread`, `against_hours`; days with SCADA and all coupling values only |
| `ceilings.{country}.imp`, `.exp` | highest measured hourly flow in that direction over the period: `mw`, `date`, `hour`, `p99_mw` |

## `data/meta.json`

`fetched` and `next_update`, as in the manifest. Written by `update_flows.write_meta()` after the data. The page does not
read it; the hub does (D06, D48).

## Derived quantities

| Quantity | Definition | Where |
|---|---|---|
| complete day | SCADA for every hour, a Greek price for every hour (at most 12 hours at exactly 0), and a Bulgarian / Italian price for every hour if that border had flow | `update_flows.day_complete()` |
| hour coupled | all four quarter-hours within 0.01 €/MWh | `cpl` = 4 |
| hour saturated (decoupled) | `cpl` < 4 and \|`spr`\| ≥ 1 €/MWh (D35) | `analysis.is_dec()` |
| day at zero | measured flow below 1 MW in every hour of the day | `analysis.is_zero_day()` |
| zero hours | at least 3 consecutive measured hours below 1 MW, on a day that is not at zero (D53) | `analysis.zero_runs()` |
| observed limit | 95th percentile of the scheduled flow in the same direction, last 30 days before the day | `analysis.usual_limit()` |
| usual NTC | median of the NTC in the same direction, last 30 days before the day | `analysis.usual_ntc()` |
| cash flow of an hour | \|flow\| × Greek price, + for exports, − for imports (D44) | `dashboard.js`, `analysis.day_cash()` |
| congestion rent (estimate) | \|schedule\| × \|price difference\| × share of decoupled quarters, saturated hours only | `analysis.py` |
| physically passed | measured ÷ scheduled MWh in the saturated hours of the month | `dashboard.js` (By country) |
