# Markets Dashboard

A watchlist of individual stocks, sector ETFs, major indices, and crypto
spanning nuclear/uranium, solar, logistics, consumer staples, and
broad-market benchmarks. Spec: [markets.json](./markets.json). Default time
range: `1M`. Most series are stock/ETF/index tickers sourced from Yahoo
Finance (`stock` plugin, via `yfinance`) and refreshed every 15 minutes
during market hours; the Filecoin panel is sourced from Coinbase (`coinbase`
plugin) and refreshed every 15 minutes around the clock. See
[config/sources.yaml](../config/sources.yaml) for schedules.

## Panels

Every panel plots the raw daily closing price (or index level) in USD (no
transform).

### SMR
- **Series:** `stock:SMR` — NuScale Power, a small modular nuclear reactor
  developer.

### URA
- **Series:** `stock:URA` — Global X Uranium ETF, a basket of uranium
  mining/nuclear-fuel-cycle companies.

### UPS
- **Series:** `stock:UPS` — United Parcel Service

### VDC
- **Series:** `stock:VDC` — Vanguard Consumer Staples ETF

### DJIA
- **Series:** `stock:DJI` (`^DJI`) — Dow Jones Industrial Average, a
  price-weighted index of 30 large U.S. blue-chip companies.

### S&P 500
- **Series:** `stock:GSPC` (`^GSPC`) — S&P 500 Index, a market-cap-weighted
  index of ~500 large U.S. companies; the most commonly cited U.S.
  broad-market benchmark.

### Nasdaq
- **Series:** `stock:IXIC` (`^IXIC`) — Nasdaq Composite Index, heavily
  weighted toward technology companies.

### TAN
- **Series:** `stock:TAN` — Invesco Solar ETF, a basket of global solar-energy
  companies.

### GOOGL
- **Series:** `stock:GOOGL` — Alphabet (Google) Class A

### Russell 2000
- **Series:** `stock:RUT` (`^RUT`) — Russell 2000 Index, a benchmark of
  ~2,000 U.S. small-cap companies; often used as a read on domestic-economy
  sentiment since small caps are more sensitive to U.S. credit conditions and
  less globally diversified than large caps.

### VIX
- **Series:** `stock:VIX` (`^VIX`) — CBOE Volatility Index, derived from
  S&P 500 option prices; a widely watched gauge of expected near-term market
  volatility ("fear gauge").

### Filecoin
- **Series:** `crypto:FIL-USD` — Filecoin (FIL) price in USD, sourced from
  Coinbase (`coinbase` plugin) and refreshed every 15 minutes around the
  clock (crypto markets never close).

## Notes
- Several panels carry a `referenceLine` (e.g. SMR at 16.2, URA at 60, GOOGL
  at 329.91) — a fixed horizontal marker, typically a cost basis or price
  target, not a data-derived value.
- Index tickers use Yahoo's `^` prefix (`^DJI`, `^GSPC`, `^IXIC`, `^RUT`,
  `^VIX`); see [config/sources.yaml](../config/sources.yaml) for the exact
  ticker mapping behind each `stock:` series id.
