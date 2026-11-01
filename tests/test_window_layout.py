from app.window_layout import WindowLayout, load_layouts, save_layout


def test_save_and_load_round_trip(tmp_path):
    path = tmp_path / "layout.json"
    save_layout("ai", WindowLayout(x=10, y=20, width=900, height=700), path)
    save_layout("rates", WindowLayout(x=-1000, y=0, width=800, height=600), path)
    layouts = load_layouts(path)
    assert layouts["ai"].width == 900
    assert layouts["rates"].x == -1000


def test_missing_or_corrupt_file_yields_no_layouts(tmp_path):
    path = tmp_path / "layout.json"
    assert load_layouts(path) == {}
    path.write_text("not json", encoding="utf-8")
    assert load_layouts(path) == {}
