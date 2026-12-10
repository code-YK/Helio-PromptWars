import json
from pathlib import Path

from app.alerts import parse_alert, parse_alerts
from app.snapshots import read_snapshot

DATA = Path(__file__).resolve().parents[1] / "data"

K07 = (
    "Space Weather Message Code: ALTK07\r\nSerial Number: 146\r\nIssue Time: 2024 May 11 0036 UTC\r\n\r\n"
    "ALERT: Geomagnetic K-index of 7\r\n Threshold Reached: 2024 May 11 0036 UTC\r\n"
    "NOAA Scale: G3 - Strong\r\n"
)


def test_parses_official_level_verbatim():
    a = parse_alert({"product_id": "K07A", "issue_datetime": "2024-05-11 00:36:42.807", "message": K07})
    assert a.id == "ALTK07-146"
    assert a.issue_time == "2024-05-11T00:36:00Z"
    assert a.noaa_scale.scale == "G" and a.noaa_scale.level == 3 and a.noaa_scale.label == "Strong"
    assert a.kind == "alert"
    assert a.event_type == "Geomagnetic K-index"
    assert "\r" not in a.raw_text and "Threshold Reached" in a.raw_text


def test_k_index_without_scale_line_gets_no_level():
    msg = "Space Weather Message Code: ALTK04\nSerial Number: 1\nIssue Time: 2026 Nov 28 0117 UTC\n\nALERT: Geomagnetic K-index of 4\n"
    a = parse_alert({"product_id": "K04A", "message": msg})
    assert a.noaa_scale is None  # never inferred from the K value


def test_watch_level_from_headline_is_forecast():
    msg = (
        "Space Weather Message Code: WATA20\nSerial Number: 1142\nIssue Time: 2026 Dec 02 1703 UTC\n\n"
        "WATCH: Geomagnetic Storm Category G1 Predicted\n"
    )
    a = parse_alert({"product_id": "A20F", "message": msg})
    assert a.kind == "watch" and a.provenance == "official_forecast"
    assert a.noaa_scale.level == 1


def test_messy_inputs_do_not_crash():
    junk = [
        None, 5, {}, {"message": ""}, {"message": None}, {"message": "garbage with no fields"},
        {"product_id": "X", "issue_datetime": "nope", "message": "ALERT: something odd\nNOAA Scale: Z9"},
        {"product_id": "EF3A", "issue_datetime": "2026-12-09 05:08:31.180", "message": "CONTINUED ALERT: Electron\n"},
    ]
    out = parse_alerts(junk)
    assert len(out) == 3
    cont = next(a for a in out if a.product_id == "EF3A")
    assert cont.kind == "continued" and cont.issue_time == "2026-12-09T05:08:31Z"
    odd = next(a for a in out if a.product_id == "X")
    assert odd.noaa_scale is None and odd.issue_time is None
    assert parse_alerts({"not": "a list"}) == []


def test_real_payloads_parse_fully():
    for mode in ("samples", "demo"):
        raw = json.loads(read_snapshot(DATA / mode / "alerts.json"))
        out = parse_alerts(raw)
        assert len(out) == len(raw)
        assert all(a.issue_time for a in out)
        assert out == sorted(out, key=lambda a: a.issue_time, reverse=True)


def test_demo_contains_g5():
    out = parse_alerts(json.loads(read_snapshot(DATA / "demo" / "alerts.json")))
    assert any(a.noaa_scale and a.noaa_scale.scale == "G" and a.noaa_scale.level == 5 for a in out)
