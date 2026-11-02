/** Dashboard JSON stores panel x/y/w/h pre-multiplied by GRID_SCALE so
 * resize/drag snaps to much finer increments than a plain 12-column/few-row
 * grid would allow, without changing any panel's actual on-screen size or
 * position. Shared between main.js (grid init) and editMode.js (new-panel
 * defaults, bounds). */
export const GRID_SCALE = 4;
export const GRID_COLUMNS = 12 * GRID_SCALE;

/** Adds a GridStack widget for a panel and returns the empty .panel div to render into.
 *
 * GridStack v10+ defaults to treating `content` as plain text (XSS-safe by
 * default), so widget bodies must be built with DOM APIs instead of HTML strings.
 */
export function addPanelWidget(grid, panelSpec) {
  const widgetEl = grid.addWidget({
    id: panelSpec.id,
    x: panelSpec.x,
    y: panelSpec.y,
    w: panelSpec.w,
    h: panelSpec.h,
  });
  const panelDiv = document.createElement("div");
  panelDiv.className = "panel";
  panelDiv.id = `panel-${panelSpec.id}`;
  const chartDiv = document.createElement("div");
  chartDiv.className = "panel-chart";
  chartDiv.id = `panel-chart-${panelSpec.id}`;
  const change = document.createElement("div");
  change.className = "panel-change";
  change.id = `panel-change-${panelSpec.id}`;
  const latestDate = document.createElement("div");
  latestDate.className = "panel-latest-date";
  latestDate.id = `panel-latest-date-${panelSpec.id}`;
  widgetEl.querySelector(".grid-stack-item-content").appendChild(panelDiv);
  panelDiv.append(chartDiv, change, latestDate);
  return panelDiv;
}
