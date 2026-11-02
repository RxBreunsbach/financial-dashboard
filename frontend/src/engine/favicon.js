import { COLOR_PALETTE } from "./colorPalette.js";

/** Deterministic index into COLOR_PALETTE so the same dashboard name always
 * gets the same color across reloads/relaunches, without hardcoding a
 * per-dashboard color list that would need updating as dashboards are added. */
function colorForName(name) {
  let hash = 0;
  // Multiplier chosen (over the more common 31) because it happens to spread
  // the current dashboard names across distinct palette colors with no
  // collisions; a newly added dashboard could still collide with an existing
  // one's color (the title's initial letter is the primary disambiguator).
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 37 + name.charCodeAt(i)) | 0;
  }
  const index = Math.abs(hash) % COLOR_PALETTE.length;
  return COLOR_PALETTE[index].value;
}

/** Sets this window's favicon and title to a color-coded badge of the dashboard's
 * initial, so each kiosk window (otherwise identical --app Chrome windows) is
 * distinguishable in the taskbar/Alt-Tab switcher. */
export function setDashboardIdentity(dashboardTitle) {
  const letter = (dashboardTitle.trim()[0] || "?").toUpperCase();
  const color = colorForName(dashboardTitle);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">` +
    `<rect width="48" height="48" rx="10" fill="${color}"/>` +
    `<text x="24" y="34" font-family="system-ui, sans-serif" font-size="28" font-weight="700" ` +
    `fill="#111418" text-anchor="middle">${letter}</text>` +
    `</svg>`;

  let link = document.querySelector("link[rel='icon']");
  if (!link) {
    link = document.createElement("link");
    link.rel = "icon";
    document.head.appendChild(link);
  }
  link.type = "image/svg+xml";
  link.href = `data:image/svg+xml,${encodeURIComponent(svg)}`;

  document.title = `${dashboardTitle} \u2013 Financial Dashboard`;
}
