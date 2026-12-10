import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services import build_status
from app.store import demo_view, sample_view


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def test_health(client):
    assert client.get("/api/health").json()["ok"]


def test_live_offline_falls_back_to_labelled_sample(client):
    d = client.get("/api/status").json()
    assert d["data_mode"] == "sample"
    assert d["freshness"]["feed_down"] is True
    assert any("sample" in e["message"].lower() for e in d["errors"])


def test_demo_status_uses_official_levels(client):
    d = client.get("/api/status", params={"mode": "demo"}).json()
    assert d["mode_label"].startswith("Demo data")
    cur = d["scales"]["current"]
    # exactly as in the archived noaa-scales.json, not recomputed from Kp 9
    assert (cur["G"]["level"], cur["R"]["level"], cur["S"]["level"]) == (4, 3, 0)
    assert d["scales"]["past_24h"]["G"]["level"] == 5
    assert cur["G"]["provenance"] == "observed"
    assert d["readings"]["kp"]["value"] == 9.0
    assert d["readings"]["xray"]["derived"]["flare_class"] == d["readings"]["xray"]["display"]


@pytest.mark.parametrize("window", ["6h", "24h", "3d", "7d"])
def test_timeline_windows(client, window):
    d = client.get("/api/timeline", params={"mode": "demo", "window": window}).json()
    assert d["errors"] == []
    assert d["xray"]["points"] and d["kp"]["points"] and d["wind_speed"]["points"]
    assert all(p["t"].endswith("Z") for p in d["xray"]["points"])
    assert d["start"] < d["end"]


def test_timeline_rejects_bad_window(client):
    assert client.get("/api/timeline", params={"window": "1y"}).status_code == 422


def test_forecast_and_content(client):
    f = client.get("/api/forecast", params={"mode": "demo"}).json()
    assert f["provenance"] == "official_forecast" and f["issued_at"] == "2024-05-11T00:30:00Z"
    assert len(client.get("/api/glossary").json()["terms"]) >= 10
    q = client.get("/api/quiz", params={"n": 5}).json()["questions"]
    assert len(q) == 5 and all(0 <= x["answer"] < len(x["options"]) for x in q)


def test_quiz_bank_size():
    from app.content import quiz_bank

    assert len(quiz_bank()) >= 12


def test_impacts_matrix_quiet_and_storm(client):
    quiet = client.get("/api/impacts", params={"mode": "sample"}).json()
    assert quiet["levels"] == {"R": 0, "S": 0, "G": 0}
    storm = client.get("/api/impacts", params={"mode": "demo"}).json()
    rad = next(r for r in storm["rows"] if r["system"] == "radiation_environment")
    assert "not assessed" in rad["cells"]["S"]["text"]


def test_impact_text_is_hedged():
    import re

    from app.content import impacts

    for scale in impacts()["scales"].values():
        for lvl in scale["levels"].values():
            for e in lvl["impacts"].values():
                assert not re.search(r"\bwill\b|\bguarantee|\bdefinitely\b|\boutage", e["text"], re.I), e["text"]


def test_explain_rule_path(client):
    d = client.post("/api/explain", json={"mode": "demo"}).json()
    assert d["provenance"] == "explanation_rule"
    assert d["items"] and all(i["impact_id"].startswith("G3.") for i in d["items"])


def test_one_broken_product_degrades_one_card():
    v = demo_view()
    v.payloads = dict(v.payloads)
    v.payloads["scales"] = {"garbage": True}
    v.payloads["xrays_7d"] = "not json rows"
    st = build_status(v)
    # scales fall back to levels quoted in NOAA alert text; other readings survive
    assert st.scales and st.scales.current["G"].source == "NOAA SWPC alert message"
    assert "kp" in st.readings and "xray" not in st.readings
    assert any(e.card == "scales" for e in st.errors)


def test_sample_view_has_no_stale_flags():
    assert not build_status(sample_view()).freshness.stale


def test_rate_limit_key_uses_forwarded_ip_only_from_loopback():
    from starlette.requests import Request

    from app.main import client_key

    def req(peer, xff=None):
        headers = [(b"x-forwarded-for", xff.encode())] if xff else []
        return Request({"type": "http", "client": (peer, 1234), "headers": headers})

    assert client_key(req("127.0.0.1", "203.0.113.7")) == "203.0.113.7"
    # a visitor-supplied first entry can't pick their own bucket: the proxy's appended entry wins
    assert client_key(req("127.0.0.1", "6.6.6.6, 203.0.113.7")) == "203.0.113.7"
    assert client_key(req("198.51.100.2", "203.0.113.7")) == "198.51.100.2"  # spoofed header ignored
    assert client_key(req("127.0.0.1")) == "127.0.0.1"


def test_explain_get_is_rule_only_and_unlimited(client):
    for _ in range(15):
        r = client.get("/api/explain", params={"mode": "demo"})
        assert r.status_code == 200
    assert r.json()["provenance"] == "explanation_rule"


def test_proxy_secret_trust_and_ai_gate(client, monkeypatch):
    from starlette.requests import Request

    from app import main

    monkeypatch.setattr(main.settings, "proxy_secret", "s3cret")

    def req(peer, headers):
        return Request({"type": "http", "client": (peer, 1), "headers": [(k.encode(), v.encode()) for k, v in headers.items()]})

    good = {"x-helio-proxy-secret": "s3cret", "x-helio-client-ip": "203.0.113.9"}
    assert main.client_key(req("10.1.2.3", good)) == "203.0.113.9"
    # wrong secret: forwarded IP ignored, keyed by peer
    assert main.client_key(req("10.1.2.3", {**good, "x-helio-proxy-secret": "nope"})) == "10.1.2.3"

    body = {"question": "What is Bz?", "mode": "demo"}
    assert client.post("/api/chat", json=body).status_code == 403
    assert client.post("/api/chat", json=body, headers=good).status_code == 200
    assert client.post("/api/explain", json={"mode": "demo", "audience": "child"}).status_code == 403
    # reviewed rule text stays public
    assert client.get("/api/explain", params={"mode": "demo"}).status_code == 200
