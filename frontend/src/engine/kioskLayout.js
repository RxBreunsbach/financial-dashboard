const API_BASE_URL = "http://localhost:8000";
const POLL_MS = 2000; // browsers have no "window moved" event

// Reports this window's bounds to the backend so a relaunch can restore them.
export function startWindowLayoutReporting(name) {
  let last = "";
  setInterval(() => {
    const layout = {
      x: window.screenX,
      y: window.screenY,
      width: window.outerWidth,
      height: window.outerHeight,
    };
    const minimized = layout.x <= -30000 || layout.y <= -30000;
    const key = JSON.stringify(layout);
    if (minimized || key === last) return;
    last = key;
    fetch(new URL(`/window-layout/${name}`, API_BASE_URL), {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: key,
    }).catch(() => {
      last = ""; // retry on the next tick
    });
  }, POLL_MS);
}
