from datetime import UTC, datetime, timedelta

from app.cache import ProductCache


class Clock:
    def __init__(self):
        self.t = datetime(2026, 1, 1, tzinfo=UTC)

    def __call__(self):
        return self.t


async def test_last_good_survives_failure_and_goes_stale():
    clock = Clock()
    calls = {"n": 0}

    async def fetch(key):
        calls["n"] += 1
        if calls["n"] > 1:
            raise RuntimeError("feed down")
        return b'[{"product_id": "K04A", "message": "x"}]'

    c = ProductCache(fetch, clock=clock)
    await c.refresh("alerts")
    assert c.freshness("alerts").ok and not c.freshness("alerts").stale

    clock.t += timedelta(minutes=2)
    await c.refresh("alerts")
    f = c.freshness("alerts")
    assert c.entry("alerts").payload == [{"product_id": "K04A", "message": "x"}]  # last-good kept
    assert not f.ok and "feed down" in f.error
    assert not f.stale

    clock.t += timedelta(minutes=30)
    assert c.freshness("alerts").stale


async def test_due_and_never_fetched():
    clock = Clock()

    async def fetch(key):
        raise RuntimeError("down")

    c = ProductCache(fetch, clock=clock)
    assert c.is_due("alerts")
    f = c.freshness("alerts")
    assert not f.ok and f.stale
    await c.refresh("alerts")
    assert not c.is_due("alerts")
    clock.t += timedelta(seconds=61)
    assert c.is_due("alerts")


async def test_bad_json_keeps_previous():
    clock = Clock()
    payloads = iter([b"[]", b"{broken"])

    async def fetch(key):
        return next(payloads)

    c = ProductCache(fetch, clock=clock)
    await c.refresh("kp")
    await c.refresh("kp")
    assert c.entry("kp").payload == []
    assert c.entry("kp").error


async def test_ensure_does_not_cancel_slow_fetch():
    import asyncio

    clock = Clock()

    async def fetch(key):
        await asyncio.sleep(0.2)
        return b"[]"

    c = ProductCache(fetch, clock=clock)
    await c.ensure(["kp"], timeout=0.01)
    assert c.entry("kp").payload is None
    await asyncio.sleep(0.3)
    assert c.entry("kp").payload == []
