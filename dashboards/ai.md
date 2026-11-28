# AI Dashboard

Tracks the AI/semiconductor equities ecosystem: GPU and AI-chip makers, foundries,
hyperscalers, and sector ETFs. Spec: [ai.json](./ai.json). Default time range:
`1M`. All series are stock/ETF tickers sourced from Yahoo Finance (`stock`
plugin, via `yfinance`) and refreshed every 15 minutes during market hours per
[config/sources.yaml](../config/sources.yaml).

## Panels

Every panel plots the raw daily closing price in USD (no transform). "What it
shows" below is each ticker's underlying company/fund.

### NVIDIA
- **Series:** `stock:NVDA` — NVIDIA

### SpaceX
- **Series:** `stock:SPCX` — SpaceX (Space Exploration Technologies)

### Intel
- **Series:** `stock:INTC` — Intel

### SOX Index
- **Series:** `stock:SOX` — Philadelphia Semiconductor Index (SOX), a
  capitalization-weighted index of the largest U.S.-listed semiconductor
  companies; a broad read on chip-sector sentiment beyond any single stock.

### AMD
- **Series:** `stock:AMD` — Advanced Micro Devices

### TSMC
- **Series:** `stock:TSM` — Taiwan Semiconductor Manufacturing Company, the
  dominant foundry that fabricates chips for NVIDIA, AMD, Apple, and most
  other fabless chip designers.

### CoreWeave
- **Series:** `stock:CRWV` — CoreWeave, Inc., a GPU-cloud/AI-infrastructure
  provider.

### Microsoft
- **Series:** `stock:MSFT` — Microsoft

### Apple
- **Series:** `stock:AAPL` — Apple Inc., consumer hardware/services
  bellwether and one of the largest holders of cash/capital for AI capex
  among the "Magnificent Seven."

### VGT Tech ETF
- **Series:** `stock:VGT` — Vanguard Information Technology ETF, a broad
  basket across the technology sector (not semiconductor-specific).

### Vertiv
- **Series:** `stock:VRT` — Vertiv Holdings Co, data-center power and
  cooling infrastructure provider that benefits from AI-driven data-center
  buildout independent of which chipmaker/hyperscaler wins.

### Oracle
- **Series:** `stock:ORCL` — Oracle Corporation

### Anthropic
- **Series:** `stock:ANT` — Anthropic, PBC Class A Common Stock, a private-market
  ticker (same mechanism as SpaceX/`SPCX` above) that Yahoo Finance tracks via
  secondary-market trading data, not a traditional public listing. OpenAI does
  not currently have an equivalent working ticker on Yahoo Finance.

## Notes
- Panels can carry a `referenceLine` - a fixed horizontal marker on the
  chart, typically a price level of personal interest (e.g. a cost basis or
  target), not a data-derived value. None of this dashboard's panels
  currently use one (see the Rates/Jobs dashboards for live examples).
- Yahoo Finance sometimes leaves today's Close/Open/High/Low null for a few
  hours after market close even though Volume is already posted; if
  `FINNHUB_API_KEY` is configured, that bar is patched with a live quote
  instead of left blank (see [sources/stock.py](../backend/app/sources/stock.py)).
