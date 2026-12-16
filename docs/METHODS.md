# Methods

How each number on the page is calculated, one section per tab, with the decisions behind it (D-numbers point to
[DECISIONS.md](DECISIONS.md)). This is a reference text: the methodology window of the page is written in
`dashboard.js` (`methodologyData`), in English and Greek, and when a method changes both are updated. Fields are
described in [DATA_DICTIONARY.md](DATA_DICTIONARY.md).

## 0. Common to all tabs

**Scope.** The five interconnections with Albania, Bulgaria, Italy, North Macedonia and Turkey. The flow to Crete is
not cross-border and is left out of every figure (D27).

**Greek time (D33).** SCADA is measured in Greek time; the day-ahead market and the ISP schedule run on the market day
in Central European Time, one hour behind. Every hourly value is stored on the Greek day: hour 00–01 takes the last
market hour (23:00–24:00 CET) of the previous market day, and hours 01–24 take the first 23 hours of the market day.
So each hour shows the measured flow, the schedule and the price of the same real hour. Prices are fetched for two
market days, and the ISP needs the file of the day and of the day before. Days of 23 and 25 hours keep their real
number of hours (D26).

**Prices.** ENTSO-E sends quarter-hour or hourly points and leaves out points equal to the previous one; those take
the previous value. An hourly price is the mean of the hour's four quarter-hours, and only exists when all four are
known. When ENTSO-E has no Greek price for some hours, those hours take ADMIE's hourly day-ahead price (rounded,
within about 0.5 €/MWh of ENTSO-E); the page notes it on the day, and ENTSO-E replaces it once published (D50).
Bulgaria and Italy (Italy-South) have no backup.

**Complete day (D10, D13).** A day is complete when it has SCADA for every hour, a Greek price for every hour, and a
Bulgarian or Italian price for every hour if that border carried any flow. A price series with more than 12 hours at
exactly 0 is treated as broken. The pipeline decides (`Flags.complete`); the page only reads it. An incomplete day is
marked ⚠, its cash flow is shown as "n/a", and it is left out of every month and period total.

**What is re-fetched.** Every run re-reads the last 5 days. A new fetch never deletes stored values: SCADA, ISP and
prices are kept when the new ones are worse, and each hourly list of a line (schedule, coupling, NTC) keeps the stored
value in every hour that has no new one; a new value, also 0, wins (D09, D47, D49).

## 1. Daily ISP vs SCADA

- **Measured (SCADA), per border:** imports − exports of the day, from the daily total of ADMIE's SCADA file (MWh).
  The pipeline checks that the hours add up to this total and logs any gap over 2 MWh.
- **Scheduled (ISP), per border:** the sum of the hourly schedule of the Greek day. The schedule is ADMIE's
  "Total Market CBS (+XBID)" section: the final schedule after intraday trading, per country, without Crete. Each
  country's quarter-hours are checked against its total in the file.
- **Zero flow:** when a line is at zero all day (every hour below 1 MW), a note gives the period at zero that contains
  the day shown, from `status.zero_episodes` (D36).

## 2. Hourly Profiles

- **Net flow per hour:** measured (`SCADA_Net`) and scheduled (`ISP_Net`, the mean of four quarter-hours, without
  Crete).
- **Prices:** Greece, Bulgaria, Italy, as described in §0, shown as context.
- **Notes:** the zero-flow note as in §1, and the ADMIE price note (which hours) on days with `PriceSrc`.

## 3. Daily Arbitrage

Calculated in the page from the day's rows (`computeHourlyEconomics()` in `dashboard.js`).

- **Value of an hour on a border:** |measured flow| × Greek price. All five borders use the Greek price: the value of
  the flow for the Greek market (D44). Until 13 Nov 2026 Bulgaria and Italy used the mean of the two prices, which
  counted half of the congestion rent; the whole history uses the Greek price now.
- **Exports** earn (+), **imports** cost (−). Cash flow = € of exports − € of imports. Average export or import price =
  € ÷ MWh of that direction.
- **Transit netting (optional, off by default):** in an hour where Bulgaria and Italy flow in opposite directions
  (power crossing Greece), the switch values only the net volume |BG + IT|, once, on the larger of the two borders.
  Volumes in MWh never change; only the cash flow does.
- **Incomplete day:** cash flow "n/a".

## 4. MTD Position

Calculated in the page from the complete days of the chosen month (`renderMTDTab()`).

- **Month-to-date cash flow:** sum of the daily cash flows (§3, without transit netting), drawn as a running total.
- **Exports, imports:** GWh, and average price = € ÷ MWh over the month.
- **Best and worst day:** the complete day with the highest and the lowest cash flow.
- **Left out:** incomplete days, listed under the cards.
- **Zero flow:** per line, the days at zero within the month, from `status.zero_episodes`.

## 5. By country

From `analysis_core.json` (`analysis.py`), over the whole period.

- **Cash flow per day** (`day_cash()`): the rule of §3 for each border, complete days only; hours without flow or
  price are skipped. Summed per week (Monday–Sunday, key = the Monday) and per month (D36). The table adds the months
  up; average price = `rev` ÷ `exp_mwh` and `cost` ÷ `imp_mwh`.
- **Line ceiling** (`ceilings()`): the highest measured hourly flow in each direction, with date and hour, and the 99th
  percentile of the hours in that direction.
- **Saturation by month, Bulgaria and Italy** (`saturation_monthly()`), on days with SCADA and all coupling values:
  share of saturated hours (§6); congestion rent; "physically passed" = measured MWh ÷ scheduled MWh in the saturated
  hours, both counted in the direction of the price difference. On the AC lines to Bulgaria it is low, because power
  spreads over parallel paths; the DC cable to Italy carries almost exactly its schedule.
- **Zero days:** the days at zero of the whole period, per country.

## 6. Interconnector day

Facts of the day from `data/facts/YYYY-MM.json` (`analysis.day_facts()`); the page turns them into sentences and shows
up to five, highest score first. Each day uses only the days before it as history.

**Coupling (D34, D35).** Per quarter-hour of the day-ahead market, Greece and the neighbour are coupled when their
prices differ by less than 0.01 €/MWh. For each hour: `cpl` = coupled quarters, `spr` = mean difference
(Greek − neighbour) over the decoupled quarters. An hour counts as **saturated** when `cpl` < 4 and |`spr`| ≥ 1 €/MWh;
it counts as the share (4 − `cpl`) / 4 of an hour. Greece–Italy keeps a gap of a few cents almost all the time, which
the 1 €/MWh threshold ignores. Negative `spr` = Greece cheaper, market flow towards the neighbour (`to_n`).

**Decoupling windows.** Consecutive saturated hours in the same direction form a window, with hours, mean and highest
difference. The main direction of the day is the one of the longest window. With SCADA, in the saturated hours of the
main direction:

- scheduled and measured peak (MW) and energy (MWh);
- **congestion rent (estimate)** = Σ |schedule| × |difference| × share of the hour, over all saturated hours. It is
  collected by the two system operators; it is not part of the arbitrage cash flow;
- **share of NTC** = the highest schedule ÷ NTC of that hour. The schedule is final (with intraday trading) and the
  NTC is day-ahead, so it can pass 100 % (D41);
- without NTC, **share of the observed limit** = scheduled peak ÷ observed limit.

**Observed limit (D35, D39).** The 95th percentile of the scheduled flow in the same direction over the last 30 days
before the day; at least 24 hourly values are needed. Drawn as a flat dashed line only on days without NTC.

**Probable capacity limitation (D39), only without NTC.** In at least 3 saturated hours of one direction the schedule
stays at the same value (±3 MW) below 85 % of the observed limit: the commercial capacity was probably reduced to that
value. Drawn as a yellow dashed segment.

**Transfer capacity, NTC (D41, D42).** ENTSO-E's day-ahead forecasted transfer capacity per border and direction,
drawn as a grey dashed step line. **Reduced:** below 85 % of its median over the last 30 days (at least 72 hourly
values) for at least 2 consecutive hours. **Zero:** 0 MW all day, reported on the first such day only.

**Other facts.**

| Fact | Rule |
|---|---|
| Coupled all day | prices known for every hour and no saturated hour |
| Flow against the prices | measured flow of at least 1 MW opposite to the direction of the price difference, in saturated hours |
| First decoupling | the 7 days before had prices and no saturated hour |
| Largest difference of the month | the day's highest difference is above every earlier day of the month; at least 3 days of the month with prices |
| Zero flow for hours (D53) | at least 3 consecutive measured hours below 1 MW on a day that is not at zero and not a restart day; with the lowest NTC of the two directions in those hours when it is known and above 0 |
| Zero start / restart (D36) | the first day at zero, or the first day with flow after days at zero (with the hour); shown as zero-flow notes, not sentences |
| New maximum | the day's highest measured hourly flow in one direction is above every earlier hour; only with at least 30 earlier measured days |
| Deviation from the schedule | the day's mean \|measured − scheduled\| net flow is above the 90th percentile of the last 30 days (at least 10 days) |

On a day when a line is at zero all day, it gets no decoupling sentences; from its second day at zero it gets no NTC sentences either (D36). The zero-flow notes say it instead.

**Hour by hour, Greece–Bulgaria and Greece–Italy (D39, D43).** Bars = measured flow (only with SCADA); white step line
= schedule; shaded columns = saturated hours; grey dashed = NTC (or the observed limit without NTC); yellow dashed =
probable limitation.

**Today.** Before SCADA arrives, only what is final is shown: prices, coupling and NTC, and the schedule once ADMIE has published it; no bars, no measured figures.

## 7. Limitations

- SCADA is provisional and may be revised by ADMIE; ISP is a schedule, not a measurement.
- The cash flow values every border at the Greek price: it is not bilateral settlement and leaves out transmission
  fees and contracts. The congestion rent is an estimate from public data.
- NTC is available from 1 April 2026 with ENTSO-E's gaps (for example Turkey, 28 Nov – 3 Dec 2026). The final schedule
  is compared with the day-ahead NTC.
- The observed limit, the probable limitation and the deviation are estimates from the data, not official values.
