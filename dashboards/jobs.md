# Jobs Dashboard

Labor-market dashboard covering job creation, weekly claims, JOLTS churn, and
software-industry hiring demand. Spec: [jobs.json](./jobs.json). Default time
range: `5Y`. All series are sourced from FRED (`fred` plugin) and refreshed
daily per [config/sources.yaml](../config/sources.yaml).

## Panels

### Nonfarm Payrolls
- **Series:** `fred:PAYEMS` — Total Nonfarm Payrolls (thousands of persons, monthly)
- **Transform:** none (raw level)
- **What it shows:** The headline monthly jobs-creation number from the BLS
  employment situation report, plotted as the raw employment level rather
  than the period-over-period change. Trend direction and slope matter more
  here than any single month's value — a flattening or declining line
  signals a cooling labor market.

### Private vs Manufacturing Employment YoY %
- **Series:** `fred:USPRIV` (Total Private Employment), `fred:MANEMP`
  (Manufacturing Employment)
- **Transform:** `yoy` (year-over-year % change)
- **What it shows:** Compares broad private-sector hiring growth against the
  more cyclical manufacturing sector. Manufacturing typically leads turns in
  the overall labor market, so a widening gap (manufacturing falling faster)
  can flag an early-cycle slowdown.

### Jobless Claims (rebased=100)
- **Series:** `fred:ICSA` (Initial Claims), `fred:CCSA` (Continued Claims),
  both weekly
- **Transform:** `rebase100` (both series indexed to 100 at the start of the
  selected range)
- **What it shows:** The most timely labor-market signal available (weekly
  vs. monthly for most other indicators). Initial claims track new layoffs;
  continued claims track how long people stay unemployed once filed. The two
  series differ in level by roughly 8x, so they're rebased to a common index
  for visual comparability rather than plotted at raw scale.

### JOLTS: Job Openings vs Quits Rate
- **Series:** `fred:JTSJOL` (Job Openings, level), `fred:JTSQUR` (Quits
  Rate, %)
- **Transform:** `rebase100`
- **What it shows:** Labor demand (openings) versus worker confidence
  (quits — people tend to quit more readily when they're confident they can
  find a better job). Both falling together typically signals a cooling
  labor market. Data lags about one month behind the employment report.

### JOLTS: Hires vs Layoffs & Discharges
- **Series:** `fred:JTSHIL` (Hires, level), `fred:JTSLDL` (Layoffs &
  Discharges, level)
- **Transform:** `rebase100`
- **What it shows:** Gross hiring versus gross separations (excluding
  quits/retirements). Layoffs rising while hires fall is a classic
  early-recession pattern even before the unemployment rate moves.

### Software Dev Job Postings (Indeed)
- **Series:** `fred:IHLIDXUSTPSOFTDEVE` — Software Development Job Postings
  on Indeed in the United States (daily index, Feb 1 2020 = 100)
- **Transform:** none (raw index)
- **What it shows:** Demand specifically for software development roles,
  independent of economy-wide hiring trends. Useful as a tech-sector-specific
  leading indicator, since software postings cooled much earlier and more
  sharply than overall nonfarm payrolls starting in 2022.

## Notes
- All FRED series require `FRED_API_KEY` in `.env` to backfill/refresh (see
  [.env.example](../.env.example)).
- `rebase100` is used instead of plotting raw levels wherever two series in a
  panel differ substantially in scale or units (e.g. a claims level in the
  millions next to a rate in single-digit percent).
