# Invesco Solar Dashboard

Tracks the Invesco Solar ETF (TAN) and its largest holdings. Spec:
[invesco-solar.json](./invesco-solar.json). Default time range: `1M`. All series
are stock/ETF tickers sourced from Yahoo Finance (`stock` plugin, via
`yfinance`) and refreshed every 15 minutes during market hours per
[config/sources.yaml](../config/sources.yaml).

## Panels

Every panel plots the raw daily closing price (no transform), in the
listing's local currency. Panel titles show each holding's current weight.

| Company | Series | Weight now | Aug 31 filing | Product focus |
|---|---|---|---|---|
| Nextpower (NXT) | `stock:NXT` | 13.12% | 8.78% | Solar trackers, plus storage, power conversion and electrical equipment |
| First Solar (FSLR) | `stock:FSLR` | 9.50% | 9.85% | U.S.-made thin-film panels for utility-scale projects |
| Enlight Renewable Energy (ENLT) | `stock:ENLT` | 7.83% | 7.19% | Owns solar, wind and storage projects in Israel, Europe and the U.S. |
| Enphase Energy (ENPH) | `stock:ENPH` | 6.10% | 6.53% | Residential microinverters, home batteries and software |
| HA Sustainable Infrastructure (HASI) | `stock:HASI` | 5.06% | 4.61% | Debt and equity financing for clean-energy projects |
| Doral Group Renewable Energy (DORL, Tel Aviv) | `stock:DORL` | 5.05% | 4.66% | Israeli developer and owner of solar and storage projects in Israel, the U.S. and Europe |
| Sunrun (RUN) | `stock:RUN` | 4.57% | 3.78% | Residential solar-plus-battery installation and leases |
| Clearway Energy (CWEN) | `stock:CWEN` | 4.32% | 3.65% | Owns contracted wind, solar, storage and gas plants and pays dividends from them |

The first panel, TAN, is the Invesco Solar ETF itself (`stock:TAN`) for
comparison against the holdings.

## Notes
- Weights are a static snapshot typed into the panel titles/tooltips and this
  doc; they are not fetched. Update them when new fund holdings are published.
- `stock:DORL` uses the Tel Aviv ticker `DORL.TA`, so it trades in Israeli
  agorot (ILA), not USD, and follows Tel Aviv trading hours/holidays.
