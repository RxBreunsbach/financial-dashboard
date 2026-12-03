from __future__ import annotations

from datetime import datetime, timezone
from unittest.mock import MagicMock, patch

import pandas as pd
import pytest
import requests

from app.sources.stock import StockSource


def _fake_history() -> pd.DataFrame:
    return pd.DataFrame(
        {
            "Open": [900.0, 910.0],
            "High": [915.0, 920.0],
            "Low": [895.0, 905.0],
            "Close": [905.0, 918.0],
            "Volume": [1_000_000, 1_200_000],
        },
        index=pd.DatetimeIndex(["2024-01-02", "2024-01-03"], name="Date"),
    )


def test_fetch_history_shapes_ohlcv_dataframe() -> None:
    source = StockSource("stock:NVDA", ticker="NVDA")
    mock_ticker = MagicMock()
    mock_ticker.history.return_value = _fake_history()

    with patch("app.sources.stock.yf.Ticker", return_value=mock_ticker) as mock_ticker_cls:
        df = source.fetch_history(
            datetime(2024, 1, 1, tzinfo=timezone.utc),
            datetime(2024, 1, 31, tzinfo=timezone.utc),
        )

    mock_ticker_cls.assert_called_once_with("NVDA")
    assert list(df.columns) == ["timestamp", "series_id", "value", "open", "high", "low", "close", "volume"]
    assert len(df) == 2
    assert (df["series_id"] == "stock:NVDA").all()
    assert df["value"].tolist() == [905.0, 918.0]
    assert df["volume"].tolist() == [1_000_000, 1_200_000]


def test_fetch_history_empty_history_returns_empty_dataframe() -> None:
    source = StockSource("stock:NVDA", ticker="NVDA")
    mock_ticker = MagicMock()
    mock_ticker.history.return_value = pd.DataFrame()

    with patch("app.sources.stock.yf.Ticker", return_value=mock_ticker):
        df = source.fetch_history(
            datetime(2024, 1, 1, tzinfo=timezone.utc),
            datetime(2024, 1, 31, tzinfo=timezone.utc),
        )

    assert df.empty
    assert list(df.columns) == ["timestamp", "series_id", "value", "open", "high", "low", "close", "volume"]


def test_ticker_symbol_falls_back_to_series_id_suffix() -> None:
    source = StockSource("stock:AAPL")
    assert source._ticker_symbol() == "AAPL"


def test_fetch_history_end_date_is_padded_so_todays_bar_is_included() -> None:
    """yfinance's `end` is exclusive, so passing the bare `end` date would silently
    drop that day's own bar on every call - regression test for that off-by-one."""
    source = StockSource("stock:NVDA", ticker="NVDA")
    mock_ticker = MagicMock()
    mock_ticker.history.return_value = _fake_history()

    with patch("app.sources.stock.yf.Ticker", return_value=mock_ticker):
        source.fetch_history(
            datetime(2024, 1, 1, tzinfo=timezone.utc),
            datetime(2024, 1, 31, tzinfo=timezone.utc),
        )

    assert mock_ticker.history.call_args.kwargs["start"] == "2024-01-01"
    assert mock_ticker.history.call_args.kwargs["end"] == "2024-02-01"


def _fake_history_with_unfinalized_latest_bar() -> pd.DataFrame:
    return pd.DataFrame(
        {
            "Open": [900.0, float("nan")],
            "High": [915.0, float("nan")],
            "Low": [895.0, float("nan")],
            "Close": [905.0, float("nan")],
            "Volume": [1_000_000, 1_200_000],
        },
        index=pd.DatetimeIndex(["2024-01-02", "2024-01-03"], name="Date"),
    )


def test_fetch_history_patches_unfinalized_bar_with_finnhub_quote(monkeypatch) -> None:
    monkeypatch.setenv("FINNHUB_API_KEY", "test-key")
    source = StockSource("stock:NVDA", ticker="NVDA")
    mock_ticker = MagicMock()
    mock_ticker.history.return_value = _fake_history_with_unfinalized_latest_bar()
    mock_response = MagicMock()
    mock_response.json.return_value = {"c": 918.0, "o": 910.0, "h": 920.0, "l": 905.0}

    with (
        patch("app.sources.stock.yf.Ticker", return_value=mock_ticker),
        patch("app.sources.stock.requests.get", return_value=mock_response) as mock_get,
    ):
        df = source.fetch_history(
            datetime(2024, 1, 1, tzinfo=timezone.utc),
            datetime(2024, 1, 31, tzinfo=timezone.utc),
        )

    mock_get.assert_called_once()
    assert mock_get.call_args.kwargs["params"] == {"symbol": "NVDA", "token": "test-key"}
    assert df["value"].tolist() == [905.0, 918.0]
    assert df["open"].tolist() == [900.0, 910.0]


def test_fetch_history_skips_patch_without_finnhub_key(monkeypatch) -> None:
    monkeypatch.delenv("FINNHUB_API_KEY", raising=False)
    source = StockSource("stock:NVDA", ticker="NVDA")
    mock_ticker = MagicMock()
    mock_ticker.history.return_value = _fake_history_with_unfinalized_latest_bar()

    with (
        patch("app.sources.stock.yf.Ticker", return_value=mock_ticker),
        patch("app.sources.stock.requests.get") as mock_get,
    ):
        df = source.fetch_history(
            datetime(2024, 1, 1, tzinfo=timezone.utc),
            datetime(2024, 1, 31, tzinfo=timezone.utc),
        )

    mock_get.assert_not_called()
    assert pd.isna(df["value"].iloc[-1])


def test_finnhub_error_logs_status_without_exposing_key(monkeypatch, caplog) -> None:
    monkeypatch.setenv("FINNHUB_API_KEY", "sensitive-test-key")
    response = requests.Response()
    response.status_code = 403
    response.url = "https://example.test/quote?token=sensitive-test-key"
    source = StockSource("stock:DORL", ticker="DORL.TA")
    df = pd.DataFrame({"value": [float("nan")]})

    with patch("app.sources.stock.requests.get", return_value=response):
        source._patch_unfinalized_latest_bar(df)

    assert pd.isna(df["value"].iloc[-1])
    assert "stock:DORL" in caplog.text
    assert "403" in caplog.text
    assert "sensitive-test-key" not in caplog.text
