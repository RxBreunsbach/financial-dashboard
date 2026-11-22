import Plotly from "plotly.js-dist-min";
import { registerPanel } from "./registry.js";

/**
 * Yield-curve panel: unlike the line panel (which plots each trace's full time
 * series against calendar time), this plots only the *latest* value of each
 * trace against an ordinal maturity axis (e.g. "1M", "2Y", "10Y") - a
 * snapshot of the curve's shape at a point in time, not a time series.
 *
 * `options.maturityLabels` must align 1:1 with the panel's `series` array
 * (e.g. series: ["fred:DGS1MO", "fred:DGS2", ...], maturityLabels: ["1M", "2Y", ...]).
 */
/**
 * Shows the 10Y-2Y spread (e.g. "10Y\u20132Y: +0.32%") in the panel's %-change
 * overlay slot, which is otherwise unused here (showChangeOverlay: false
 * disables main.js's generic per-trace %-change list, which doesn't make
 * sense for a snapshot). Negative (inverted) spreads are the classic
 * recession-watch signal, so they're colored red instead of the normal green.
 */
function renderSpread(el, labels, values) {
  const changeEl = el.parentElement.querySelector(".panel-change");
  if (!changeEl) return;
  const i10y = labels.indexOf("10Y");
  const i2y = labels.indexOf("2Y");
  const v10y = i10y >= 0 ? values[i10y] : null;
  const v2y = i2y >= 0 ? values[i2y] : null;
  if (v10y == null || v2y == null) {
    changeEl.textContent = "";
    return;
  }
  const spread = v10y - v2y;
  changeEl.textContent = `10Y\u20132Y: ${spread >= 0 ? "+" : ""}${spread.toFixed(2)}%`;
  changeEl.style.color = spread >= 0 ? "#22c55e" : "#ef4444";
}

function render(el, data, options = {}) {
  const labels = options.maturityLabels || data.traces.map((t) => t.label);
  const values = data.traces.map((t) => t.points.at(-1)?.value ?? null);

  renderSpread(el, labels, values);

  Plotly.newPlot(
    el,
    [
      {
        x: labels,
        y: values,
        type: "scatter",
        mode: "lines+markers",
        line: { color: options.color || "#3b82f6" },
        marker: { size: 5 },
      },
    ],
    {
      title: options.title ? { text: options.title, font: { size: 12.75 } } : undefined,
      margin: {
        t: options.title ? 32 : 8,
        r: 8,
        b: 32,
        l: 32,
      },
      paper_bgcolor: "transparent",
      plot_bgcolor: "transparent",
      font: { color: "#cfd3da", size: 9.35 },
      xaxis: { type: "category", gridcolor: "#2a2f37", tickfont: { size: 7.956 } },
      yaxis: { gridcolor: "#2a2f37" },
    },
    { responsive: true, displayModeBar: false },
  );

  // Simple native tooltip for v1, rather than line.js's custom hover overlay
  // (which measures/tracks the Plotly-rendered title text specifically).
  if (options.tooltip) el.title = options.tooltip;

  // GridStack can finalize an item's true pixel size slightly after mount, and
  // Plotly's own `responsive: true` sometimes misses that first resize, leaving
  // the chart stuck smaller than its container. Watch the container directly.
  const resizeObserver = new ResizeObserver(() => {
    Plotly.Plots.resize(el);
  });
  resizeObserver.observe(el);

  return {
    // A snapshot, not a stream: every refresh goes through a full render() call
    // (see main.js's renderPanel), so there's nothing to patch incrementally.
    update() {},
    destroy() {
      resizeObserver.disconnect();
      Plotly.purge(el);
    },
  };
}

registerPanel("yieldcurve", { render, showChangeOverlay: false });
