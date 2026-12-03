"""Launch the dashboard in a headerless (kiosk-style) browser window.

Opens a Chrome/Edge "app mode" window (no address bar, tabs, or bookmarks bar)
pointed at a dashboard. Assumes the frontend dev server is already running
(e.g. via `dev` or `npm run dev`). Cross-platform: only uses shutil.which +
subprocess, no shell-specific syntax.
"""

from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
from pathlib import Path

from app.window_layout import load_layouts

FRONTEND_URL = "http://localhost:5173"
# Lets other tools (e.g. fresh_start) recognize kiosk-launched browser windows by
# their --user-data-dir, matched against the full process command line.
KIOSK_PROFILE_MARKER = "financial-dashboard-kiosk"

# Browser executable names to try via PATH, in order, per platform.
BROWSER_CANDIDATES = {
    "win32": {"chrome": ["chrome"], "edge": ["msedge"]},
    "darwin": {
        "chrome": ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"],
        "edge": ["/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"],
    },
    "linux": {"chrome": ["google-chrome", "chromium-browser", "chromium"], "edge": ["microsoft-edge"]},
}

# Edge/Chrome are typically installed here but not added to PATH on Windows.
WINDOWS_FALLBACK_PATHS = {
    "chrome": [
        r"{ProgramFiles}\Google\Chrome\Application\chrome.exe",
        r"{ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
        r"{LocalAppData}\Google\Chrome\Application\chrome.exe",
    ],
    "edge": [
        r"{ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
        r"{ProgramFiles}\Microsoft\Edge\Application\msedge.exe",
    ],
}


def _find_browser(preferred: str) -> str:
    order = [preferred] + [b for b in ("chrome", "edge") if b != preferred]
    for browser in order:
        for candidate in BROWSER_CANDIDATES.get(sys.platform, {}).get(browser, []):
            if "/" in candidate:
                # Absolute macOS .app path: use directly if it exists.
                if Path(candidate).exists():
                    return candidate
            else:
                path = shutil.which(candidate)
                if path:
                    return path

        if sys.platform == "win32":
            env = {
                "ProgramFiles": os.environ.get("ProgramFiles", r"C:\Program Files"),
                "ProgramFiles(x86)": os.environ.get("ProgramFiles(x86)", r"C:\Program Files (x86)"),
                "LocalAppData": os.environ.get("LocalAppData", ""),
            }
            for template in WINDOWS_FALLBACK_PATHS.get(browser, []):
                path = Path(template.format(**env))
                if path.exists():
                    return str(path)

    raise SystemExit(
        "Could not find Chrome or Edge. Install one of them, or open "
        f"{FRONTEND_URL} manually in app mode."
    )


def launch_dashboards(
    dashboards: list[str],
    browser: str = "chrome",
    width: int = 960,
    height: int = 800,
    restore: bool = True,
) -> None:
    """Opens one headerless browser window per dashboard name.

    With `restore`, a dashboard's last reported window position/size is reused
    (see app.window_layout); otherwise, or when none is saved, windows stack
    at the primary monitor's origin using `width`/`height`. Tiling them left to
    right by index used to be the default, but on multi-monitor setups that
    assumes a single wide contiguous span starting at x=0, which can place
    later windows off the edge of every connected display (invisible, though
    still alt-tabbable) depending on how monitors are actually arranged.
    Stacking at (0, 0) guarantees every window launches fully on-screen; the
    user alt-tabs between them and drags each into place once, after which
    the `kiosk=1` URL flag (making the page report its bounds back to the
    backend) persists the corrected layout for future launches.
    """
    browser_path = _find_browser(browser)
    saved = load_layouts() if restore else {}
    for dashboard in dashboards:
        url = f"{FRONTEND_URL}/?dashboard={dashboard}&kiosk=1"
        profile_dir = Path(_profile_dir(dashboard))
        layout = saved.get(dashboard)
        x, y, w, h = (
            (layout.x, layout.y, layout.width, layout.height)
            if layout
            else (0, 0, width, height)
        )
        subprocess.Popen(
            [
                browser_path,
                f"--app={url}",
                f"--window-size={w},{h}",
                f"--window-position={x},{y}",
                "--new-window",
                f"--user-data-dir={profile_dir}",
                f"--disk-cache-dir={profile_dir / 'http-cache'}",
                "--disk-cache-size=1",
            ]
        )


def main() -> None:
    parser = argparse.ArgumentParser(description="Open one or more dashboards in headerless browser windows.")
    parser.add_argument(
        "dashboards", nargs="*", default=["rates"], help="Dashboard name(s) (default: rates)"
    )
    parser.add_argument("--browser", choices=["chrome", "edge"], default="chrome")
    parser.add_argument("--width", type=int, help="Window width (ignores any remembered position/size)")
    parser.add_argument("--height", type=int, help="Window height (ignores any remembered position/size)")
    args = parser.parse_args()

    explicit_size = args.width is not None or args.height is not None
    launch_dashboards(
        args.dashboards,
        args.browser,
        args.width or 960,
        args.height or 800,
        restore=not explicit_size,
    )


def _profile_dir(dashboard: str) -> str:
    # Separate per-dashboard Chrome profile dirs so each --app window opens
    # as its own top-level window instead of a tab in an existing instance.
    import tempfile

    return str(Path(tempfile.gettempdir()) / "financial-dashboard-kiosk" / dashboard)


if __name__ == "__main__":
    main()
