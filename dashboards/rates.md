# Rates Dashboard

Treasury yields, inflation, credit spreads, and a handful of other
macro/commodity indicators. Spec: [rates.json](./rates.json). Default time
range: `1Y`. Series are sourced from FRED (`fred` plugin) and from Yahoo
Finance (`stock` plugin, via `yfinance` — used here for index tickers that
mirror a FRED series from a second provider). All are refreshed per
[config/sources.yaml](../config/sources.yaml) (FRED daily, stock tickers every
15 minutes during market hours).

## Panels

### SOFR/3M/10Y/30Y
- **Series:** `fred:DGS10`, `fred:DGS2`, `fred:DGS3MO`, `fred:DGS30`,
  `fred:SOFR`
- **Transform:** none (raw %)
- **What it shows:** The core Treasury yield curve (3-Month, 2-Year, 10-Year,
  30-Year Constant Maturity Rates) alongside SOFR (Secured Overnight
  Financing Rate), the benchmark overnight rate that replaced LIBOR.

### Balance of Trade
- **Series:** `fred:IMPCH - fred:EXPCH`, `fred:IMPCA - fred:EXPCA`,
  `fred:IMPMX - fred:EXPMX`, `fred:IMPJP - fred:EXPJP`,
  `fred:IMP0003 - fred:EXP0003`
- **Transform:** none (expression: imports minus exports, $)
- **What it shows:** U.S. goods trade balance with China, Canada, Mexico,
  Japan, and the EU. Positive values mean a trade deficit with that partner
  (imports exceed exports).

### CPI/PPI YoY%
- **Series:** `fred:CPIAUCSL` (CPI, all items), `fred:CPILFESL` (core CPI, ex
  food & energy), `fred:PPIFIS` (Producer Price Index)
- **Transform:** `yoy` (year-over-year % change)
- **What it shows:** Headline and core consumer inflation alongside producer
  (wholesale) price inflation. PPI often leads CPI since producer cost
  changes get passed through to consumers with a lag.

### 30Y Mortgage Rate
- **Series:** `fred:MORTGAGE30US`
- **Transform:** none (raw %, weekly)
- **What it shows:** Freddie Mac's average 30-year fixed mortgage rate.

### Existing Home Sales
- **Series:** `fred:EXHOSLUSM495S`
- **Transform:** none (raw thousands of units, seasonally adjusted annual rate)
- **What it shows:** Existing-home sales (single-family homes, condos, and
  co-ops) from the National Association of Realtors, a leading indicator of
  housing-market activity and mortgage demand.

### Diesel
- **Series:** `fred:GASDESW * 42`
- **Transform:** none (expression: per-gallon price × 42 gallons/barrel)
- **What it shows:** US ultra-low-sulfur diesel retail price, converted from
  FRED's native per-gallon quote to a $/barrel figure for comparability with
  crude oil prices.

### Yen per $$$
- **Series:** `fred:DEXJPUS`
- **Transform:** none (raw JPY/USD)

### Retail Sales
- **Series:** `fred:RSAFS`
- **Transform:** none (raw $ millions, plotted on a **log scale** y-axis)
- **What it shows:** Advance Retail Sales: Retail Trade and Food Services, a
  monthly read on consumer spending. Log scale makes the *rate* of growth
  visually comparable across the chart regardless of the absolute level at
  the time, and keeps the line's slope meaningful when zoomed out to longer
  ranges (e.g. 5Y/Max) where the series has grown substantially.

### IRX vs DGS3MO
- **Series:** `stock:IRX` (`^IRX`, Yahoo Finance), `fred:DGS3MO`
- **Transform:** none (raw %)
- **What it shows:** A cross-source sanity check between Yahoo Finance's
  `^IRX` (13-week T-Bill index) and FRED's fitted Constant-Maturity-Treasury
  curve value at 3 months — here the two lines run **~15-25 bps apart**,
  which is expected rather than a data error. T-Bills are discount
  securities quoted on a **bank discount basis** (`^IRX`), while `DGS3MO` is
  a **bond-equivalent yield** off FRED's fitted CMT curve; discount yields
  are mathematically always a bit lower than bond-equivalent yields for the
  same price (~10 bps of the gap), and `^IRX` tracks one specific
  on-the-run bill rather than the fitted curve (the remaining ~10-15 bps,
  from that bill's on-the-run liquidity premium). Treasury notes/bonds don't
  have this discount-basis conversion at all, since they're coupon-bearing
  and already quoted as yield-to-maturity — which is why a similar
  comparison on a coupon security would show only a few basis points of gap.

### Inflation Expectations
- **Series:** `fred:DGS5 - fred:DFII5`, `fred:DGS10 - fred:DFII10`,
  `fred:DGS30 - fred:DFII30`
- **Transform:** none (expression: nominal yield minus TIPS/real yield, same
  maturity)
- **What it shows:** The market's implied average annual inflation
  expectation over each horizon — the compensation investors demand in
  nominal Treasuries over real (TIPS) yields to offset expected CPI
  inflation. Rising breakevens signal the market pricing in higher future
  inflation; falling breakevens signal disinflation/recession expectations.
  Reuses the already-archived `DGSn`/`DFIIn` series via a query expression,
  the same pattern as the dashboard's "Balance of Trade" panel — no new
  source or backfill needed.

### CCC Credit Risk
- **Series:** `fred:BAMLH0A3HYC`
- **Transform:** none (raw %, option-adjusted spread over Treasuries)
- **What it shows:** Credit-risk compensation demanded for the riskiest
  (CCC-and-below) tier of high-yield corporate bonds. A widening spread
  signals rising perceived default risk at the bottom of the credit
  spectrum — often an earlier/sharper warning sign than broader credit
  indices.

### Yield Curve
- **Type:** `yieldcurve` (not `line` - see below)
- **Series:** `fred:DGS1MO`, `fred:DGS3MO`, `fred:DGS6MO`, `fred:DGS1`,
  `fred:DGS2`, `fred:DGS5`, `fred:DGS7`, `fred:DGS10`, `fred:DGS20`,
  `fred:DGS30`, paired 1:1 with `maturityLabels: ["1M", "3M", "6M", "1Y",
  "2Y", "5Y", "7Y", "10Y", "20Y", "30Y"]`
- **Transform:** none (raw %); `timeRange: "1M"` is set on the panel itself
  (independent of the dashboard's global time-range selector), since only
  the latest value of each series is used
- **What it shows:** The current Treasury par yield curve - yield plotted
  against maturity, not calendar time, unlike every other panel on this
  dashboard. The `yieldcurve` panel type (`frontend/src/panels/yieldcurve.js`)
  takes only the *last* point of each trace, rather than the line panel's
  full time series. It also shows the 10Y-2Y spread (e.g. "10Y–2Y: +0.32%")
  in the panel's %-change overlay slot, colored red when inverted (10Y
  yield below 2Y) - the classic recession-watch signal. No new data source
  was needed: all ten maturities were already being archived for other
  panels on this dashboard.

## Notes
- Panels comparing a `stock:` ticker against a `fred:` series exist as
  cross-source sanity checks, not because the two are expected to be
  identical — see the 13-Week T-Bill panel above for a worked example of how
  to reason about an expected gap vs. a real discrepancy.
- `rebase100` is not used on this dashboard's newer panels where the two
  series already share units and are on a comparable scale; it's reserved
  for panels mixing a level and a rate, or two levels of very different
  magnitude (see [jobs.md](./jobs.md) for worked examples).
