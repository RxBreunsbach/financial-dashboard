from pathlib import Path
from unittest.mock import patch

from app.kiosk import launch_dashboards


def test_kiosk_uses_isolated_minimal_disk_cache(tmp_path: Path) -> None:
    profile = tmp_path / "rates"
    with (
        patch("app.kiosk._find_browser", return_value="chrome"),
        patch("app.kiosk._profile_dir", return_value=str(profile)),
        patch("app.kiosk.subprocess.Popen") as popen,
    ):
        launch_dashboards(["rates"], restore=False)

    args = popen.call_args.args[0]
    assert f"--user-data-dir={profile}" in args
    assert f"--disk-cache-dir={profile / 'http-cache'}" in args
    assert "--disk-cache-size=1" in args
