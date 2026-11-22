import Plotly from "plotly.js-dist-min";
import { COLOR_PALETTE, DEFAULT_COLOR } from "../engine/colorPalette.js";
import { registerPanel } from "./registry.js";

function toXY(points) {
  return { x: points.map((p) => p.timestamp), y: points.map((p) => p.value) };
}

/** Builds one Plotly trace per series; auto-assigns palette colors when overlaying more than one. */
function buildTraces(traces, singleColor) {
  return traces.map((trace, i) => {
    const { x, y } = toXY(trace.points);
    const color =
      traces.length === 1
        ? singleColor || DEFAULT_COLOR
        : COLOR_PALETTE[i % COLOR_PALETTE.length].value;
    return {
      x,
      y,
      type: "scatter",
      mode: "lines",
      name: trace.label,
      line: { color },
    };
  });
}

/** A horizontal dotted line + value label at a fixed y-value (e.g. purchase price, decision threshold). */
function buildReferenceLine(referenceLine) {
  if (typeof referenceLine !== "number" || !Number.isFinite(referenceLine)) {
    return { shapes: [], annotations: [] };
  }
  return {
    shapes: [
      {
        type: "line",
        xref: "paper",
        x0: 0,
        x1: 1,
        yref: "y",
        y0: referenceLine,
        y1: referenceLine,
        line: { color: "#8b96a5", width: 1, dash: "dot" },
      },
    ],
    annotations: [
      {
        xref: "paper",
        x: 1,
        xanchor: "right",
        yref: "y",
        y: referenceLine,
        yanchor: "bottom",
        text: String(Math.round(referenceLine * 100) / 100),
        showarrow: false,
        font: { size: 7.65, color: "#8b96a5" },
      },
    ],
  };
}

/** One shared, body-level tooltip so it isn't clipped by a panel's overflow. */
let tooltipEl = null;

function showTooltip(text, anchorRect) {
  if (!tooltipEl) {
    tooltipEl = document.createElement("div");
    tooltipEl.className = "title-tooltip";
    document.body.appendChild(tooltipEl);
  }
  tooltipEl.textContent = text;
  tooltipEl.style.display = "block";
  const margin = 4;
  const left = Math.min(
    anchorRect.left,
    window.innerWidth - tooltipEl.offsetWidth - margin,
  );
  tooltipEl.style.left = `${Math.max(left, margin)}px`;
  tooltipEl.style.top = `${anchorRect.bottom + margin}px`;
}

function hideTooltip() {
  if (tooltipEl) tooltipEl.style.display = "none";
}

/** Line panel: renders one or more overlaid Plotly line traces. Returns { update(points), destroy() }. */
function render(el, data, options = {}) {
  const traces = buildTraces(data.traces, options.color);
  const titleText = options.title;
  const { shapes, annotations } = buildReferenceLine(options.referenceLine);
  Plotly.newPlot(
    el,
    traces,
    {
      title: titleText ? { text: titleText, font: { size: 12.75 } } : undefined,
      showlegend: data.traces.length > 1,
      legend: { orientation: "h", y: -0.2, font: { size: 6.8, color: "#6b7280" } },
      shapes,
      annotations,
      margin: {
        t: titleText ? 32 : 8,
        r: 8,
        b: data.traces.length > 1 ? 40 : 32,
        l: 32,
      },
      paper_bgcolor: "transparent",
      plot_bgcolor: "transparent",
      font: { color: "#cfd3da", size: 9.35 },
      xaxis: {
        gridcolor: "#2a2f37",
        // Flags that the archive doesn't go back far enough to cover the
        // requested range (e.g. a recently-added source), by coloring the
        // date labels instead of silently showing a shorter history.
        tickfont: {
          size: 7.956,
          color: options.incompleteHistory ? "#facc15" : "#cfd3da",
        },
      },
      yaxis: {
        gridcolor: "#2a2f37",
        type: options.logScale ? "log" : "linear",
        // Without this, Plotly's default hover format uses SI-prefix
        // abbreviations with up to 5 significant digits for large values
        // (e.g. "11.68438k"), rather than a plain 2-decimal number.
        hoverformat: ".2f",
      },
    },
    { responsive: true, displayModeBar: false },
  );

  // Plotly's drag layer sits above the SVG title and swallows hover, so a transparent
  // HTML overlay is positioned exactly over the title text to carry the native tooltip.
  const panelEl = el.parentElement;
  let tipEl = null;
  function applyTitleTooltip() {
    const titleEl = el.querySelector(".gtitle");
    if (!titleEl || !options.tooltip) return;
    if (!tipEl) {
      tipEl = document.createElement("div");
      tipEl.className = "panel-title-tip";
      tipEl.addEventListener("mouseenter", () =>
        showTooltip(options.tooltip, tipEl.getBoundingClientRect()),
      );
      tipEl.addEventListener("mouseleave", hideTooltip);
      panelEl.appendChild(tipEl);
    }
    const t = titleEl.getBoundingClientRect();
    const p = panelEl.getBoundingClientRect();
    Object.assign(tipEl.style, {
      left: `${t.left - p.left}px`,
      top: `${t.top - p.top}px`,
      width: `${t.width}px`,
      height: `${t.height}px`,
    });
  }
  applyTitleTooltip();

  // GridStack can finalize an item's true pixel size slightly after mount, and
  // Plotly's own `responsive: true` sometimes misses that first resize, leaving
  // the chart stuck smaller than its container. Watch the container directly.
  const resizeObserver = new ResizeObserver(async () => {
    await Plotly.Plots.resize(el);
    applyTitleTooltip();
  });
  resizeObserver.observe(el);

  return {
    update(points) {
      // Only used for live updates, which only apply to single-series panels (trace 0).
      const { x, y } = toXY(points);
      Plotly.update(el, { x: [x], y: [y] }, {}, [0]);
    },
    destroy() {
      resizeObserver.disconnect();
      hideTooltip();
      tipEl?.remove();
      Plotly.purge(el);
    },
  };
}

registerPanel("line", { render });
