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
import "./panels/yieldcurve.js";

const LOAD_RETRY_MS = 5_000;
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

/** True if any trace's archive data starts later than the requested range's start,
 * meaning the archive doesn't go back far enough to cover the full requested history
 * for this panel (e.g. a recently-added source) - as opposed to a trace's first
 * *returned* point merely landing after the exact start due to its sampling period
 * (e.g. a monthly series' point-on-the-1st vs. a mid-month requested start).
 * "Max" is excluded since its requested start is an arbitrary sentinel, not a real
 * expectation of how far back data should go. */
function hasIncompleteHistory(results, range) {
  if (range.trim().toUpperCase() === "MAX") return false;
  const requestedStart = results[0]?.requested_start;
  if (!requestedStart) return false;
  return results.some(
    (result) =>
      result.earliest_available &&
      new Date(result.earliest_available) > new Date(requestedStart),
  );
}

/** Shows each series' % change from its first to last visible point (and,
 * when `showDailyChange` is set on the dashboard spec, a secondary 1-day
 * change line below each) - multi-series lines use the trace colors. */
function updateChange(panelId, traces, showDailyChange, highlightChange) {
  const el = document.getElementById(`panel-change-${panelId}`);
  el.replaceChildren();
  const multi = traces.length > 1;
  el.classList.toggle("multi", multi);
  traces.forEach((trace, i) => {
    const first = trace.points[0]?.value;
    const last = trace.points.at(-1)?.value;
    if (trace.points.length < 2 || !first || last == null) return;
    const pct = ((last - first) / Math.abs(first)) * 100;
    const color = multi ? COLOR_PALETTE[i % COLOR_PALETTE.length].value : null;

    const line = document.createElement("div");
    line.textContent = `${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%`;
    if (color) line.style.color = color;
    el.appendChild(line);
    if (!multi && highlightChange) periodChanges.set(panelId, { pct, el: line });

    // 1-day change: the last two points of whatever's already fetched, so
    // this reflects the latest daily close-to-close move for any range with
    // daily+ granularity. (On the "1D" range specifically, points are
    // intraday, so this instead reflects the latest intraday tick-to-tick
    // move rather than a full trading day - a reasonable approximation.)
    if (showDailyChange) {
      const prev = trace.points.at(-2)?.value;
      if (prev != null) {
        const dailyPct = ((last - prev) / Math.abs(prev)) * 100;
        const dailyLine = document.createElement("div");
        dailyLine.className = "panel-change-daily";
        dailyLine.textContent = `${dailyPct >= 0 ? "+" : ""}${dailyPct.toFixed(2)}%`;
        el.appendChild(dailyLine);
        if (!multi && highlightChange) dailyChanges.set(panelId, { pct: dailyPct, el: dailyLine });
      }
    }
  });
}

/** Latest daily % change per single-series panel, for extreme highlighting. */
const dailyChanges = new Map();

/** Latest period (first-to-last visible point) % change per single-series panel. */
const periodChanges = new Map();

/** Colors the largest gainer green and the largest loser red across panels. */
function highlightExtremes(changes, gainClass, lossClass) {
  const live = [...changes.values()].filter((d) => d.el.isConnected);
  live.forEach((d) => d.el.classList.remove(gainClass, lossClass));
  if (live.length < 2) return;
  const best = live.reduce((a, b) => (b.pct > a.pct ? b : a));
  const worst = live.reduce((a, b) => (b.pct < a.pct ? b : a));
  if (best.pct > 0) best.el.classList.add(gainClass);
  if (worst.pct < 0) worst.el.classList.add(lossClass);
}

function highlightDailyExtremes() {
  highlightExtremes(dailyChanges, "daily-gain", "daily-loss");
  highlightExtremes(periodChanges, "period-gain", "period-loss");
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

/** Retries the initial dashboard-spec fetch with backoff instead of giving up forever:
 * without this, a single transient failure here (e.g. the backend/network not yet back
 * up right after the machine wakes from sleep) would leave the dashboard permanently
 * stuck on an error screen, since the periodic refresh loop below isn't set up until
 * after this first load succeeds. */
async function loadDashboardWithRetry() {
  for (;;) {
    try {
      return await loadDashboard(dashboardName);
    } catch (err) {
      console.error("Failed to load dashboard, retrying...", err);
      titleEl.textContent = `Error: ${err.message} (retrying\u2026)`;
      await new Promise((resolve) => setTimeout(resolve, LOAD_RETRY_MS));
    }
  }
}

async function main() {
  const { spec, variables } = await loadDashboardWithRetry();
  titleEl.textContent = spec.title;
  setDashboardIdentity(spec.title);
  gridEl.classList.toggle("daily-change-borders", spec.highlightDailyChangeBorders === true);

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
    // Optional: a dynamic reference line at another series' latest value (e.g.
    // plotting wage growth against the latest CPI YoY print), instead of a
    // fixed number baked into the dashboard JSON (panelSpec.referenceLine).
    const referenceLineExpr = panelSpec.referenceLineSeries
      ? substituteVariables(panelSpec.referenceLineSeries, variables)
      : null;

    const [results, referenceLineResult] = await Promise.all([
      Promise.all(
        resolvedExprs.map((expr) =>
          fetchSeries(expr, range, panelSpec.transform || "none"),
        ),
      ),
      referenceLineExpr
        ? fetchSeries(referenceLineExpr, range, panelSpec.transform || "none")
        : Promise.resolve(null),
    ]);
    if (renderTokens.get(panelSpec.id) !== token) return;

    const traces = results.map((result, i) => ({
      label: traceLabel(resolvedExprs[i]),
      points: result.points,
    }));
    const incompleteHistory = hasIncompleteHistory(results, range);
    const referenceLine = referenceLineResult
      ? (referenceLineResult.points.at(-1)?.value ?? panelSpec.referenceLine)
      : panelSpec.referenceLine;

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

    const el = document.getElementById(`panel-chart-${panelSpec.id}`);
    const panelModule = getPanel(panelSpec.type);
    if (panelModule.showChangeOverlay !== false) {
      dailyChanges.delete(panelSpec.id);
      periodChanges.delete(panelSpec.id);
      updateChange(panelSpec.id, traces, spec.showDailyChange, panelSpec.highlightChange !== false);
      highlightDailyExtremes();
    }

    const instance = panelModule.render(
      el,
      { traces },
      {
        title: panelSpec.title,
        tooltip: panelSpec.tooltip,
        color: panelSpec.color,
        referenceLine: referenceLine,
        logScale: panelSpec.logScale,
        maturityLabels: panelSpec.maturityLabels,
        incompleteHistory,
      },
    );
    instances.set(panelSpec.id, instance);
  }

  // After a long sleep/wake cycle (or days of uptime), a kiosk tab's existing
  // keep-alive connections can go permanently stale - fetch() then fails or
  // times out forever on every retry, even though the backend is healthy and a
  // brand new tab works fine. Only a full navigation re-establishes working
  // sockets, so once every panel fails together on two refreshes in a row
  // (ruling out one flaky series, or a single transient blip), force a reload
  // rather than leaving the dashboard stuck showing errors indefinitely.
  let consecutiveTotalFailures = 0;

  async function renderAll() {
    const panelsWithSeries = spec.panels.filter((p) => p.series);
    const results = await Promise.allSettled(
      panelsWithSeries.map((panelSpec) => renderPanel(panelSpec)),
    );
    results.forEach((result, i) => {
      if (result.status === "rejected") {
        showPanelError(panelsWithSeries[i].id, result.reason);
      }
    });

    const allFailed =
      panelsWithSeries.length > 0 &&
      results.every((result) => result.status === "rejected");
    if (!allFailed) {
      consecutiveTotalFailures = 0;
      return;
    }
    consecutiveTotalFailures += 1;
    if (consecutiveTotalFailures >= 2 && !document.body.classList.contains("dashboard-editing")) {
      console.warn("All panels failed twice in a row; reloading to recover stale connections.");
      window.location.reload();
    }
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

  const refresh = () => renderAll().catch(reportError);
  setInterval(refresh, REFRESH_INTERVAL_MS);
  // Refresh right away on wake/reconnect instead of waiting for the next interval.
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refresh();
  });
  window.addEventListener("online", refresh);
  await renderAll();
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
