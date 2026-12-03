# Financial Dashboard

A personal dashboard for visualizing current and historical financial data (stocks, bonds/rates via FRED, crypto), with collected data stored locally for later re-visualization.

## What It Does

1. **Collect** — Source plugins (`backend/app/sources/`) fetch historical data (FRED, Yahoo Finance, Coinbase); a background scheduler (`backend/app/scheduler.py`) re-fetches each series per its cron schedule in `config/sources.yaml` (FRED daily, crypto every 15 minutes, and stocks every 15 minutes on weekdays). Stock refreshes can be skipped after the daily bar is complete.
2. **Archive** — Fetched observations are stored in a source-agnostic Parquet archive. A new observation for the same series and timestamp replaces the previous value, so earlier revisions are not retained.
3. **Query** — The `/query` API reads the archive with DuckDB, evaluates series expressions (e.g. `fred:DGS10 - fred:DGS2`), applies optional transforms, and resamples to a chart-friendly number of points.
4. **Visualize** — The frontend loads a dashboard spec (JSON) and renders each panel (Plotly line charts, or a Plotly yield-curve snapshot panel) in a `gridstack.js` grid layout, polling `/query` for every panel on a fixed interval so all panels refresh together.
5. **Edit** — An in-browser edit mode lets you drag/resize panels, add/remove/edit panels, and save the layout back to the dashboard's JSON file.

## File Locations

| Role                   | Path                                                            |
| ---------------------- | --------------------------------------------------------------- |
| Backend app entry      | `backend/app/main.py`                                           |
| Data source plugins    | `backend/app/sources/*.py`                                      |
| Archive writer/query   | `backend/app/archive/writer.py`, `backend/app/archive/query.py` |
| Backfill CLI           | `backend/app/cli.py`                                            |
| Series/schedule config | `config/sources.yaml`                                           |
| Data archive (output)  | `data/archive/<source>/<series>/<YYYY-MM>.parquet` (gitignored) |
| Dashboard specs        | `dashboards/*.json`                                             |
| Dashboard docs         | `dashboards/*.md` (optional, per-dashboard)                     |
| Frontend engine        | `frontend/src/engine/`                                          |
| Frontend panel types   | `frontend/src/panels/`                                          |
| Secrets                | `.env` (gitignored, see `.env.example`)                         |
| Tests                  | `tests/`                                                        |

Archive rows contain `timestamp`, `series_id`, and `value`; stock and crypto rows also contain `open`, `high`, `low`, `close`, and `volume`. The archive and kiosk window layouts are excluded from Git and should be backed up separately.

## API Endpoints

| Endpoint                      | Description                                                    |
| ------------------------------ | ---------------------------------------------------------------- |
| `GET /health`                 | Liveness check                                                  |
| `GET /query`                  | `series`, `range`, `transform` params → resampled points        |
| `GET /dashboards/{name}`      | Load a dashboard spec from `dashboards/{name}.json`             |
| `PUT /dashboards/{name}`      | Save a dashboard spec to `dashboards/{name}.json`               |
| `GET /dashboards/{name}/docs` | Load a dashboard's documentation from `dashboards/{name}.md`    |
| `PUT /window-layout/{name}`   | Save a kiosk window's reported position/size (see Kiosk Mode)   |

## Requirements

- Python 3.12+
- Node.js 20+ (Vite 8 requires 20.19+ or 22.12+)
- A free [FRED API key](https://fred.stlouisfed.org/docs/api/api_key.html) for the FRED plugin (stocks and crypto plugins need no key)
- Optional: a free [Finnhub API key](https://finnhub.io/register) — used to patch today's stock bar with a real-time quote when Yahoo Finance hasn't finalized the day's Close yet (Yahoo can leave Close/Open/High/Low null for a few hours after market close even though Volume is already posted)
- Dependencies listed in `pyproject.toml` (backend) and `frontend/package.json` (frontend)

## Setup

```powershell
# Backend
python -m venv .venv
.\.venv\Scripts\pip install -e ".[dev]"
Copy-Item .env.example .env   # then fill in FRED_API_KEY (and optionally FINNHUB_API_KEY)

# Frontend
cd frontend
npm install
cd ..
```

## Usage

```powershell
# Backfill historical data into the archive (reads config/sources.yaml)
.\.venv\Scripts\backfill --start 2020-01-01

# Backfill just one newly added series, without re-fetching everything else
.\.venv\Scripts\backfill --start 2020-01-01 --series stock:URA

# Run both the backend and frontend dev servers together (Ctrl+C stops both)
.\.venv\Scripts\dev
```

Or run them separately in two terminals:

```powershell
# Backend API (http://localhost:8000)
.\.venv\Scripts\uvicorn app.main:app --reload --app-dir backend

# Frontend dev server (http://localhost:5173)
cd frontend
npm run dev
```

Visit `http://localhost:5173/?dashboard=rates` to view the sample dashboards (`rates`, `markets`, `jobs`, `ai`, `invesco-solar` — see `dashboards/*.json`). Each dashboard can have an optional `dashboards/{name}.md` file with notes on where its panels' data comes from and how it's calculated; if present, it's shown via the "Docs" button in the dashboard's header.

Set `highlightChange` to `false` on a panel to exclude it from the dashboard's best/worst period and daily change highlights while still showing its percentages.
Set `highlightDailyChangeBorders` to `true` on a dashboard to outline its daily best and worst panels in green and red.

### Kiosk Mode

To open a dashboard in a headerless (no address bar/tabs) browser window, e.g. for a dedicated monitor, with the dev servers already running:

```powershell
.\.venv\Scripts\kiosk rates
```

Requires Chrome or Edge. Defaults to Chrome; pass `--browser edge` to use Edge instead. Pass a different dashboard name as the argument (defaults to `rates`), and optionally `--width`/`--height`.

Each kiosk window reports its position and size to the backend, which saves them to `data/window_layout.json` (gitignored). The next `kiosk` or `fresh_start` reopens each dashboard where you left it. Passing `--width`/`--height` ignores the saved layout.

Kiosk windows use a separate, minimal browser disk cache to avoid stale or corrupt cached frontend files preventing a dashboard from loading.

### Fresh Start

To reset everything in one step — stopping any backend, frontend, or kiosk windows left over from a previous run, then starting the backend, frontend, and a kiosk window for every dashboard in `dashboards/`:

```powershell
.\.venv\Scripts\fresh_start
```

Ctrl+C stops the backend and frontend (kiosk windows stay open, since they're independent browser processes).

If a dashboard is stuck on "Loading…" (e.g. after the machine wakes from sleep), run `fresh_start` again — it force-stops and relaunches every backend/frontend/kiosk process, and the frontend also times out and retries any hung request on its own.

### Running Tests

```powershell
.\.venv\Scripts\pytest -q
```
