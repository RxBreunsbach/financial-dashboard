import "gridstack/dist/gridstack.min.css";
import { GridStack } from "gridstack";
import "./style.css";
import { fetchSeries } from "./engine/apiClient.js";
import {
  loadDashboard,
  substituteVariables,
} from "./engine/dashboardLoader.js";
import { createDocsButton } from "./engine/docsModal.js";
import { createEditMode } from "./engine/editMode.js";
import { addPanelWidget, GRID_COLUMNS, GRID_SCALE } from "./engine/gridWidgets.js";
import { setDashboardIdentity } from "./engine/favicon.js";
import { startWindowLayoutReporting } from "./engine/kioskLayout.js";
import { KNOWN_SERIES } from "./engine/knownSeries.js";
import { COLOR_PALETTE } from "./engine/colorPalette.js";
import { createTimeRangeSelector } from "./engine/timeRangeControls.js";
import { getPanel } from "./panels/registry.js";
import "./panels/line.js";

const REFRESH_INTERVAL_MS = 60_000; // periodically re-fetch every panel so all data stays current

const params = new URLSearchParams(window.location.search);
const dashboardName = params.get("dashboard") || "rates";

if (params.get("kiosk") === "1") startWindowLayoutReporting(dashboardName);

const titleEl = document.querySelector("#app-title");
const lastUpdatedEl = document.querySelector("#last-updated");
const controlsEl = document.querySelector("#controls");
const gridEl = document.querySelector("#grid");

function formatTimestamp(date, periodAnchored) {
  if (periodAnchored) {
    // Period-anchored series (FRED daily/weekly/monthly values, stock daily bars)
    // label a whole day/week/month rather than a precise moment, always at a fixed
    // UTC time-of-day. Converting that to the viewer's local timezone can roll the
    // displayed calendar date back a day (e.g. UTC midnight becomes "yesterday,
    // 5 PM" in US timezones) - so these show their UTC calendar date instead.
    return date.toLocaleString(undefined, { dateStyle: "medium", timeZone: "UTC" });
  }
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

/** e.g. "10:08AM" - no space before AM/PM, to keep the header's "as of" line compact. */
function formatRefreshTime(date) {
  return date
    .toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
    .replace(" ", "");
}

/** MM/DD label; period-anchored dates use the UTC calendar day (see formatTimestamp). */
function formatMonthDay(date, periodAnchored) {
  return date.toLocaleDateString("en-US", {
    month: "2-digit",
    day: "2-digit",
    ...(periodAnchored ? { timeZone: "UTC" } : {}),
  });
}

/**
 * A series is "period-anchored" if consecutive points repeat the same UTC
 * time-of-day, as opposed to genuinely intraday data (e.g. crypto ticks) whose
 * time-of-day varies point to point. See formatTimestamp for why this matters.
 */
function isPeriodAnchored(points) {
  if (points.length < 2) return false;
  const timeOfDay = (p) => p.timestamp.slice(11, 19); // "HH:MM:SS" portion of the ISO string
  return timeOfDay(points.at(-1)) === timeOfDay(points.at(-2));
}

/** Shows each series' % change from its first to last visible point; multi-series lines use the trace colors. */
function updateChange(panelId, traces) {
  const el = document.getElementById(`panel-change-${panelId}`);
  el.replaceChildren();
  const multi = traces.length > 1;
  el.classList.toggle("multi", multi);
  traces.forEach((trace, i) => {
    const first = trace.points[0]?.value;
    const last = trace.points.at(-1)?.value;
    if (trace.points.length < 2 || !first || last == null) return;
    const pct = ((last - first) / Math.abs(first)) * 100;
    const line = document.createElement("div");
    line.textContent = `${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%`;
    if (multi) line.style.color = COLOR_PALETTE[i % COLOR_PALETTE.length].value;
    el.appendChild(line);
  });
}

const KNOWN_SERIES_LABELS = new Map(KNOWN_SERIES.map((s) => [s.id, s.label]));

/** Friendly legend name for a series expression, falling back to the raw expression. */
function traceLabel(expr) {
  return KNOWN_SERIES_LABELS.get(expr) || expr;
}

// Dashboard JSON stores panel x/y/w/h pre-multiplied by GRID_SCALE (see
// gridWidgets.js) so resize/drag snaps to much finer increments than a plain
// 12-column/few-row grid would allow, without changing any panel's actual
// on-screen size or position.
const GRID_MARGIN = 8;

/** Browser's actual visible height available for the grid (window.innerHeight
 * minus the header and Chrome's own chrome/toolbars, which shrink
 * window.innerHeight rather than the page's CSS viewport). */
function availableGridHeight() {
  const headerHeight = document.querySelector("header").offsetHeight;
  const gridPadding = 16; // #grid has 0.5rem padding on top and bottom
  return window.innerHeight - headerHeight - gridPadding;
}

/**
 * Sizes grid rows so the dashboard's actual rendered layout height fills the
 * browser's visible height exactly, instead of overflowing past the screen.
 * GridStack packs panels into an irregular masonry layout, so the number of
 * vertical margin gaps a given dashboard's rows actually need isn't known
 * ahead of time - it depends on how panels of different heights happen to
 * stack in each column. Rather than guessing that count, this measures the
 * grid's real rendered height at a trial cellHeight and solves for the
 * cellHeight that hits availableHeight exactly, since rendered height is an
 * affine function of cellHeight (height = cellHeight * totalGridUnits +
 * fixedMarginPixels, where fixedMarginPixels only depends on the layout, not
 * on cellHeight).
 */
function fitCellHeightToScreen(grid, gridEl, totalGridUnits) {
  const trialCellHeight = 40;
  grid.cellHeight(trialCellHeight);
  const marginPixels = gridEl.scrollHeight - trialCellHeight * totalGridUnits;
  const finalCellHeight = Math.max(
    20,
    Math.floor((availableGridHeight() - marginPixels) / totalGridUnits),
  );
  grid.cellHeight(finalCellHeight);
}

async function main() {
  const { spec, variables } = await loadDashboard(dashboardName);
  titleEl.textContent = spec.title;
  setDashboardIdentity(spec.title);

  const totalGridUnits = Math.max(
    4 * GRID_SCALE,
    ...spec.panels.map((p) => (p.y || 0) + (p.h || 4 * GRID_SCALE)),
  );
  const grid = GridStack.init(
    {
      column: GRID_COLUMNS,
      margin: GRID_MARGIN,
      // Without this, GridStack CSS-transitions position/size changes, so the
      // synchronous scrollHeight read in fitCellHeightToScreen below would
      // measure a mid-transition value instead of the final layout.
      animate: false,
    },
    gridEl,
  );
  const instances = new Map();
  const renderTokens = new Map();
  const panelLatestTimestamps = new Map();
  let timeRangeSelector;

  for (const panelSpec of spec.panels) {
    addPanelWidget(grid, panelSpec);
  }
  fitCellHeightToScreen(grid, gridEl, totalGridUnits);
  window.addEventListener("resize", () => {
    fitCellHeightToScreen(grid, gridEl, totalGridUnits);
  });

  function updateLastUpdatedDisplay() {
    let latest = null;
    for (const entry of panelLatestTimestamps.values()) {
      if (!latest || entry.date > latest.date) latest = entry;
    }
    lastUpdatedEl.textContent = latest
      ? `as of ${formatTimestamp(latest.date, latest.periodAnchored)} -- ${formatRefreshTime(new Date())}`
      : "";
  }

  function destroyPanel(panelId) {
    instances.get(panelId)?.destroy();
    instances.delete(panelId);
  }

  async function renderPanel(panelSpec) {
    // Guards against out-of-order async responses: if range/series change again
    // before this call's fetch resolves, a newer renderPanel call for the same
    // panel bumps the token, and this stale call becomes a no-op instead of
    // overwriting the newer render with older data.
    const token = (renderTokens.get(panelSpec.id) ?? 0) + 1;
    renderTokens.set(panelSpec.id, token);

    const seriesList = Array.isArray(panelSpec.series)
      ? panelSpec.series
      : [panelSpec.series];
    const range = panelSpec.timeRange || timeRangeSelector.value;
    const resolvedExprs = seriesList.map((s) =>
      substituteVariables(s, variables),
    );

    const results = await Promise.all(
      resolvedExprs.map((expr) =>
        fetchSeries(expr, range, panelSpec.transform || "none"),
      ),
    );
    if (renderTokens.get(panelSpec.id) !== token) return;

    const traces = results.map((result, i) => ({
      label: traceLabel(resolvedExprs[i]),
      points: result.points,
    }));

    const latestByTrace = traces
      .map((t) => {
        const last = t.points.at(-1);
        return last && { timestamp: last.timestamp, periodAnchored: isPeriodAnchored(t.points) };
      })
      .filter(Boolean)
      .reduce(
        (latest, c) => (!latest || c.timestamp > latest.timestamp ? c : latest),
        null,
      );
    if (latestByTrace) {
      const latest = {
        date: new Date(latestByTrace.timestamp),
        periodAnchored: latestByTrace.periodAnchored,
      };
      panelLatestTimestamps.set(panelSpec.id, latest);
      document.getElementById(`panel-latest-date-${panelSpec.id}`).textContent =
        formatMonthDay(latest.date, latest.periodAnchored);
    } else {
      panelLatestTimestamps.delete(panelSpec.id);
      document.getElementById(`panel-latest-date-${panelSpec.id}`).textContent =
        "";
    }
    updateLastUpdatedDisplay();

    updateChange(panelSpec.id, traces);(panelSpec.id);

    const el = document.getElementById(`panel-chart-${panelSpec.id}`);
    const panelModule = getPanel(panelSpec.type);
    const instance = panelModule.render(
      el,
      { traces },
      {
        title: panelSpec.title,
        tooltip: panelSpec.tooltip,
        color: panelSpec.color,
        referenceLine: panelSpec.referenceLine,
        logScale: panelSpec.logScale,
      },
    );
    instances.set(panelSpec.id, instance);
  }

  async function renderAll() {
    await Promise.all(
      spec.panels.map((panelSpec) =>
        panelSpec.series
          ? renderPanel(panelSpec).catch((err) =>
              showPanelError(panelSpec.id, err),
            )
          : undefined,
      ),
    );
  }

  // The dashboard JSON's `timeRange` is only a fallback default (and gets overwritten
  // whenever edit mode's Save button runs, capturing whatever's active at that moment).
  // The range you actually pick while browsing is remembered per-dashboard in
  // localStorage instead, so it survives reloads independent of that save behavior.
  const timeRangeStorageKey = `financial-dashboard:timeRange:${dashboardName}`;
  const storedTimeRange = localStorage.getItem(timeRangeStorageKey);

  timeRangeSelector = createTimeRangeSelector(
    controlsEl,
    storedTimeRange || spec.timeRange || "1Y",
    (range) => {
      localStorage.setItem(timeRangeStorageKey, range);
      renderAll().catch(reportError);
    },
  );

  createDocsButton(controlsEl, dashboardName);

  createEditMode({
    grid,
    spec,
    dashboardName,
    controlsEl,
    gridEl,
    renderPanel,
    destroyPanel,
  });

  await renderAll();
  setInterval(() => {
    renderAll().catch(reportError);
  }, REFRESH_INTERVAL_MS);
}

function reportError(err) {
  console.error(err);
  titleEl.textContent = `Error: ${err.message}`;
}

function showPanelError(panelId, err) {
  console.error(err);
  const el = document.getElementById(`panel-chart-${panelId}`);
  if (el) el.textContent = `Error: ${err.message}`;
}

main().catch(reportError);
