"""In-memory TTL cache for live NOAA products with last-good fallback and staleness flags."""

from __future__ import annotations

import asyncio
import json
import logging
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from .models import ProductFreshness
from .sources.noaa import PRODUCTS
from .timeutil import iso_z, now_utc

log = logging.getLogger("helio.cache")

Fetcher = Callable[[str], Awaitable[bytes]]


@dataclass
class Entry:
    payload: Any = None
    fetched_at: datetime | None = None  # time of the last *successful* fetch
    last_attempt: datetime | None = None
    error: str | None = None
    version: int = 0  # bumps on every successful refresh


def decode(key: str, raw: bytes) -> Any:
    if PRODUCTS[key].kind == "text":
        return raw.decode("utf-8", errors="replace")
    return json.loads(raw)


class ProductCache:
    def __init__(self, fetcher: Fetcher, clock: Callable[[], datetime] = now_utc, ttl_scale: float = 1.0):
        self._fetch = fetcher
        self._clock = clock
        self._ttl_scale = ttl_scale
        self._entries: dict[str, Entry] = {k: Entry() for k in PRODUCTS}
        self._locks: dict[str, asyncio.Lock] = {k: asyncio.Lock() for k in PRODUCTS}

    def ttl(self, key: str) -> float:
        return PRODUCTS[key].ttl_s * self._ttl_scale

    def stale_after(self, key: str) -> float:
        # a product is "stale" once it misses ~3 refreshes, and never sooner than 10 minutes
        return max(3 * self.ttl(key), 600)

    def entry(self, key: str) -> Entry:
        return self._entries[key]

    def is_due(self, key: str) -> bool:
        e = self._entries[key]
        ref = e.last_attempt
        return ref is None or (self._clock() - ref).total_seconds() >= self.ttl(key)

    async def refresh(self, key: str) -> Entry:
        async with self._locks[key]:
            e = self._entries[key]
            e.last_attempt = self._clock()
            try:
                raw = await self._fetch(key)
                e.payload = decode(key, raw)
                e.fetched_at = self._clock()
                e.error = None
                e.version += 1
            except Exception as exc:  # noqa: BLE001 - keep last-good payload on any failure
                e.error = f"{type(exc).__name__}: {exc}"[:200]
                log.warning("refresh %s failed: %s", key, e.error)
            return e

    async def refresh_due(self) -> None:
        due = [k for k in PRODUCTS if self.is_due(k)]
        if due:
            await asyncio.gather(*(self.refresh(k) for k in due))

    async def ensure(self, keys: list[str], timeout: float) -> None:
        """Make sure each key has been attempted at least once (first request after boot)."""
        missing = [k for k in keys if self._entries[k].fetched_at is None and not self._locks[k].locked()]
        pending = [k for k in keys if self._entries[k].fetched_at is None]
        tasks = [asyncio.ensure_future(self.refresh(k)) for k in missing]
        waiters = tasks + [asyncio.ensure_future(self._wait_lock(k)) for k in pending if k not in missing]
        if waiters:
            # tasks keep running past the timeout; the request just stops waiting for them
            _, slow = await asyncio.wait(waiters, timeout=timeout)
            if slow:
                log.warning("initial fetch still running for %d products", len(slow))

    async def _wait_lock(self, key: str) -> None:
        async with self._locks[key]:
            return

    def freshness(self, key: str) -> ProductFreshness:
        e = self._entries[key]
        if e.fetched_at is None:
            return ProductFreshness(ok=False, error=e.error or "not fetched yet", stale=True)
        age = (self._clock() - e.fetched_at).total_seconds()
        return ProductFreshness(
            ok=e.error is None,
            fetched_at=iso_z(e.fetched_at),
            age_s=round(age, 1),
            stale=age > self.stale_after(key),
            error=e.error,
        )

    async def run_forever(self, interval_s: float) -> None:
        while True:
            try:
                await self.refresh_due()
            except Exception:  # noqa: BLE001
                log.exception("refresh loop error")
            await asyncio.sleep(interval_s)
