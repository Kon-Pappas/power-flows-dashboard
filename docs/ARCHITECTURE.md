# Architecture

How the repository turns ADMIE and ENTSO-E data into the page. What each field means is in
[DATA_DICTIONARY.md](DATA_DICTIONARY.md); how each number is calculated is in [METHODS.md](METHODS.md); why things
are as they are is in [DECISIONS.md](DECISIONS.md) (D-numbers below point there, K-numbers to
[KNOWN_ISSUES.md](KNOWN_ISSUES.md)).

## 1. The picture in one diagram

```
cron-job.org ──(workflow_dispatch)──► GitHub Actions: fetch_data.yml
                                         │  1. three tests (no network)
                                         │  2. scripts/update_flows.py ──► ADMIE (SCADA, ISP, backup price)
                                         │        │                    ──► ENTSO-E (prices A44, NTC A61)
                                         │        ├─ scripts/analysis.py    (facts, cash, status, saturation)
                                         │        └─ scripts/split_data.py  (writes data/)
                                         │  3. scripts/data_size.py (log only)
                                         └─ 4. git commit data/
                                                   │
                       GitHub Pages ◄──────────────┘
                            │
          index.html + dashboard.js + css/tailwind.css   (read the JSON files, draw)
```

- **No server and no database.** The data are plain JSON files under `data/`; every update is a git commit by
  "GitHub Action Fetcher" with the message `Auto-update power flows data (YYYY-MM-DD HH:MM Athens)`, the Athens time of the run (D57). GitHub Pages serves the page and the files
  together.
- **One pipeline.** Everything that is fetched and calculated runs inside one call of `scripts/update_flows.py`, which
  imports `analysis.py` and `split_data.py`. The page draws; the only figures it calculates itself are the daily
  arbitrage and the month-to-date sums, from the day rows it has loaded (section 8, D44).
- **Time:** every hourly value is stored in Greek time (`Europe/Athens`, D33). Hour `H01` is 00:00–01:00. A day has
  23, 24 or 25 hours (D26); the count comes from the calendar, never from a file.
- **Sign:** positive = import into Greece, negative = export, for every flow and schedule.

## 2. Scheduling

The only automatic trigger is **cron-job.org**, which starts the workflow through `workflow_dispatch`. The workflow
has no `schedule:` block (D05): GitHub's own cron drifts and, next to the external one, ran the fetch twice a day.

| When (Greek time) | Workflow | What it does |
|---|---|---|
| **07:02 every day** | `fetch_data.yml` (no inputs) | Re-reads the last 5 days (today and the 4 days before) and merges them with what is stored |
| by hand | `fetch_data.yml` with *Start Date* / *End Date* | Backfill or repair of a range (section 6) |
| by hand | `probe_capacity.yml` (*dates*) | Prints what ENTSO-E publishes on transfer capacity for the Greek borders; writes nothing (D40) |

ADMIE publishes the SCADA of day D on the morning of D+1, so the 07:02 run completes day D−1; the other days of the
window are fetched again to pick up late files and corrections. Today itself is fetched too: it gets prices, schedule
and NTC, and stays incomplete until its SCADA appears.

"Next update" on the page and on the hub comes from `next_update_utc()` in `update_flows.py`, built from
`UPDATE_TIME_ATHENS = (7, 2)` with the Athens time zone, so it stays right across the clock changes (D06). If the time
in cron-job.org changes, this constant must change with it.

The workflow has the `concurrency` group `update-data`, without cancelling (D57): a manual run that coincides with the
07:02 run waits for it instead of failing at `git push`.

## 3. The workflow, step by step

`fetch_data.yml`, on `ubuntu-latest` with Python 3.10 and `pandas requests openpyxl xlrd`:

1. `scripts/test_dst_days.py`, `scripts/test_analysis.py`, `scripts/test_split.py`: checks with no network (hour
   handling on 23 / 24 / 25-hour days, the analysis, the monthly files; the last one also reads the real files in
   `data/`). If any check fails, the job stops here and nothing is fetched or committed.
2. `scripts/update_flows.py` with `ENTSOE_TOKEN` (repository secret), `START_DATE` and `END_DATE`.
3. `scripts/data_size.py || true`: prints how much a visitor downloads (D32). Information only, never fails the run.
4. `git add data/` and, if anything changed, commit (with the Athens time in the message) and push.

## 4. The script and the files it writes

`update_flows.py`, in this order:

1. **Dates** (`dates_from_env()`, D28): with *Start Date* and *End Date*, every day of the range; with *Start Date*
   only, from it to today (Athens); with *End Date* only, the date is ignored and the run is a normal one; with
   neither, the last 5 days, counted on the Greek calendar (D57).
2. **Load** the stored history: `split_data.load_days()` reads every `data/months/YYYY-MM.json`. A file that cannot be
   read stops the run before anything is written (D09).
3. **NTC** for all dates of the run: `prefetch_ntc()` asks ENTSO-E once per border and direction for every block of
   up to 31 days (`NTC_CHUNK_DAYS`, D42).
4. **Each day** (`process_day()`, with `DAY_DELAY_SECONDS` = 2 s between days, D31):
   SCADA → ISP (the day and the day before, D33) → prices of Greece, Bulgaria and Italy → missing Greek hours from
   ADMIE (D50) → coupling per hour for Bulgaria and Italy → NTC of the five borders → `Flags`. Then
   `merge_with_old()` keeps stored values wherever the new fetch has none (D09, D47, D49, D50).
5. **ADMIE ↔ ENTSO-E check** (`compare_admie_entsoe()`): for the newest day of the run with a full Greek price from
   ENTSO-E, the log prints the largest and the mean difference to ADMIE's price. Information only.
6. **Completeness** `Flags.complete` is recalculated for the whole history (`day_complete()`, D13).
7. **Analysis** `analysis.build()` over the whole history, inside `try`. If it fails, the days are still written and
   the facts and core stay as they were.
8. **Write** `split_data.write_split()` (D48), then `write_meta()`: `data/meta.json` is written only after the data.
9. **Summary**: one line per date, `OK` or `ΕΛΛΙΠΕΣ` (incomplete), with SCADA, ISP and the number of price hours.

| File | Written by | Read by |
|---|---|---|
| `data/manifest.json` | `split_data.write_split()` | the page, first |
| `data/months/YYYY-MM.json` | `split_data.write_split()` (only files whose text changed) | the page: the month of the day shown and the month of *MTD Position*; other months when chosen |
| `data/facts/YYYY-MM.json` | `split_data.write_split()` (only after a successful analysis) | the page, with its month; not critical |
| `data/analysis_core.json` | `split_data.write_split()` (only after a successful analysis) | the page, at start; not critical |
| `data/meta.json` | `update_flows.write_meta()` | the hub (kon-pappas.github.io), for "updated"; not the page |

Every file under `data/` has one writer. `write_split()` writes a file only when its text changed, deletes the month
files of months that left the history, and deletes the single files used before D48 (`historical_flows.json`,
`analysis.json`) if they ever reappear.

Without network, `python3 scripts/split_data.py` (or `python3 scripts/analysis.py`) recalculates the analysis from the
month files and rewrites facts, core and manifest; `meta.json` is left as it is.

## 5. Sources and what happens when one fails

| Source | What | Used for |
|---|---|---|
| ADMIE `SystemRealizationSCADA` (admie.gr, `getOperationMarketFile`) | measured flow per border, hourly, and daily totals | `Totals.SCADA`, `SCADA_*` |
| ADMIE `ISP2ISPResults` | schedule per border, quarter-hourly, section "Total Market CBS (+XBID)" | `Totals.ISP`, `ISP_Net`, `Market.*.isp` |
| ENTSO-E A44 (web-api.tp.entsoe.eu) | day-ahead prices of Greece, Bulgaria, Italy-South, per quarter or hour | `MCP_*`, coupling |
| ENTSO-E A61 | day-ahead forecasted transfer capacity (NTC), five borders, both directions | `Market.*.ntc_exp`, `ntc_imp` |
| ADMIE iptoanalytics `dayaheadmarket` | Greek day-ahead price per hour | only hours of `MCP_GR` that ENTSO-E lacks (D50) |

| If… | then… |
|---|---|
| the SCADA file is not published yet or cannot be read | the day has no SCADA (`null`), stays incomplete (⚠), and a stored SCADA of the same day is kept |
| the ISP file of the day or of the day before is missing | no schedule for the day (both are needed for Greek time, D33); a stored schedule is kept |
| the country rows of the ISP cannot be read | `ISP_Net` falls back to the line "Net CBS Schedules", which includes the flow to Crete, and the country totals stay `null` (log line `! ISP ωριαίο από τις χώρες`) |
| ENTSO-E has no Greek price for some hours | those hours come from ADMIE, `PriceSrc.GR_admie` lists them, coupling is unknown there; ENTSO-E replaces them once published (D50) |
| ENTSO-E has no Bulgarian or Italian price | no backup; the day is incomplete if there was flow on that border (D13), and stored prices are kept if they were better |
| an NTC request times out or returns nothing | each hour without a new value keeps the stored one; a new value, also 0, always wins (D47, D49) |
| the analysis fails | days are written; facts and core stay as they were; the manifest keeps the previous `analysis_generated` |
| a month file is corrupt | the run stops before writing anything |

## 6. Manual runs

- **Backfill or repair:** *Actions → Daily Power Flows Fetcher → Run workflow*, with *Start Date* and *End Date*
  (`YYYY-MM-DD`). A day takes about 30–60 s; keep a run to about a month. The NTC is fetched in blocks of 31 days
  anyway. Merging means a repeat run never loses stored values (section 5), so a range can be run again safely.
  The history from 1 April 2026 was built this way (D54).
- **Probe:** *Probe ENTSO-E capacity* with a list of dates prints the capacity documents found per border; it has only
  read permission and commits nothing (D40).

## 7. If something looks wrong, look here

1. **The run log** (Actions → the run → *Run Python script*). Lines starting with `!` are failures of a source;
   lines starting with `→` say what was kept from the stored data or taken from ADMIE; the summary at the end gives
   each date `OK` or `ΕΛΛΙΠΕΣ`.
2. **The day picker:** a day marked ⚠ is incomplete (`Flags.complete` is false). The page never decides completeness
   itself (D13, D57).
3. **The day's row** in `data/months/YYYY-MM.json` (one day per line): `Flags` says what is missing; `PriceSrc` says
   which Greek price hours came from ADMIE.
4. **A missing sentence or chart line** on *Interconnector day*: the facts of the day in `data/facts/YYYY-MM.json`, and
   `Market.BG` / `Market.IT` of the day row (schedule, coupling, NTC).
5. **Locally, without network:** `python3 scripts/test_dst_days.py`, `test_analysis.py`, `test_split.py`, then
   `python3 scripts/split_data.py` to rebuild the analysis files from the months, and `python3 scripts/data_size.py`.
6. **NTC gaps** are ENTSO-E's: some days and borders have none (for example Turkey, 28 Nov – 3 Dec 2026). A repeat run
   of the range picks them up if ENTSO-E publishes them later.

## 8. The page

`index.html` holds the shell, the loading overlay, the tabs and the methodology window; `dashboard.js` holds the logic,
both languages and the methodology text; `css/tailwind.css` is the Tailwind CSS built in advance (D55, rebuilt in any
batch that changes classes; command in the README). Chart.js 4.5.1 comes from jsDelivr (D20); GoatCounter counts visits
(D45).

**Start** (`boot()`): `data/manifest.json` and `data/analysis_core.json` together, then the month of the default day
(the newest complete day) and of *MTD Position*, days and facts (D48). Step 1 of the loading overlay follows these
downloads; steps 2–7 draw the six tabs in order (D03). Files are fetched with `cache: 'no-cache'`, so the browser asks
the server whether they changed and downloads them again only if they did (D32). Choosing a day or a month in another
month loads that month's two files.

**Return to the page** (`refreshIfNewer()`, D61, hub item H09): when the tab becomes visible again, and every 15
minutes while it is visible, the page downloads only `data/manifest.json`; if its `fetched` is newer, the loaded months
are dropped, `analysis_core.json` and the months of the current choice are downloaded again and the tabs are redrawn.
The chosen day, month, tab and country stay as they were; a failure leaves the old data on the page.

| Tab | Reads | Calculated in the page |
|---|---|---|
| Daily ISP vs SCADA | `Totals`, zero-flow notes from `status.zero_episodes` | nothing |
| Hourly Profiles | `Hourly` (`SCADA_Net`, `ISP_Net`, `MCP_*`), `PriceSrc` | nothing |
| Daily Arbitrage | `Hourly` (`SCADA_*`, `MCP_GR`), `Flags.complete` | cash flow per hour and country, transit netting (METHODS §3) |
| MTD Position | `Hourly` of the complete days of the month | month-to-date sums, best and worst day (METHODS §4) |
| By country | `cash`, `ceilings`, `saturation`, `status` from the core | period totals and averages from `cash.monthly` |
| Interconnector day | facts of the day, `limits`, `Market.BG` / `Market.IT`, `Hourly.SCADA_BG` / `SCADA_IT` | the sentences, from the facts (`factSentences()`) |

The language is English by default; the visitor's choice is kept in the browser under the key `kp_lang`, shared by all
hub pages (D04).
