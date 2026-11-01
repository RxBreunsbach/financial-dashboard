"""Remembered kiosk window placement, so relaunching restores each dashboard's window.

Kiosk windows report their own bounds (the page can read them), so no OS-specific
window APIs are needed and this behaves the same on Windows and macOS.
"""

from __future__ import annotations

import json
import os
import threading
from pathlib import Path

from pydantic import BaseModel, Field

from app.config import WINDOW_LAYOUT_PATH

_write_lock = threading.Lock()  # several kiosk windows report at once


class WindowLayout(BaseModel):
    x: int
    y: int
    width: int = Field(ge=200)
    height: int = Field(ge=200)


def load_layouts(path: Path = WINDOW_LAYOUT_PATH) -> dict[str, WindowLayout]:
    """Returns saved layouts by dashboard name; a missing or unreadable file yields none."""
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    layouts: dict[str, WindowLayout] = {}
    for name, value in raw.items() if isinstance(raw, dict) else []:
        try:
            layouts[name] = WindowLayout(**value)
        except (TypeError, ValueError):
            continue
    return layouts


def save_layout(name: str, layout: WindowLayout, path: Path = WINDOW_LAYOUT_PATH) -> None:
    with _write_lock:
        layouts = load_layouts(path)
        if layouts.get(name) == layout:
            return
        layouts[name] = layout
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(".tmp")
        tmp.write_text(
            json.dumps({k: v.model_dump() for k, v in sorted(layouts.items())}, indent=2) + "\n",
            encoding="utf-8",
        )
        os.replace(tmp, path)
