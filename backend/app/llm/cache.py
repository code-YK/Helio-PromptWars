"""LRU cache for AI explanations, persisted to a small JSON file so restarts don't regenerate.

Key = alert/target id + audience + lang + PROMPT_VERSION + model, so a prompt or model change
naturally misses. Entries are never refreshed by data polling.
"""

from __future__ import annotations

import json
import threading
from collections import OrderedDict
from pathlib import Path
from typing import Any

from ..config import BACKEND_DIR

DEFAULT_PATH = BACKEND_DIR / ".cache" / "llm_cache.json"


class LLMCache:
    def __init__(self, path: Path | None = DEFAULT_PATH, max_items: int = 256):
        self.path = path
        self.max_items = max_items
        self._d: OrderedDict[str, Any] = OrderedDict()
        self._lock = threading.Lock()
        if path and path.exists():
            try:
                self._d.update(json.loads(path.read_text(encoding="utf-8")))
            except (ValueError, OSError):
                pass

    @staticmethod
    def key(*parts: str) -> str:
        return "|".join(parts)

    def get(self, key: str) -> Any | None:
        with self._lock:
            if key not in self._d:
                return None
            self._d.move_to_end(key)
            return self._d[key]

    def set(self, key: str, value: Any) -> None:
        with self._lock:
            self._d[key] = value
            self._d.move_to_end(key)
            while len(self._d) > self.max_items:
                self._d.popitem(last=False)
            if self.path:
                try:
                    self.path.parent.mkdir(parents=True, exist_ok=True)
                    tmp = self.path.with_suffix(".tmp")
                    tmp.write_text(json.dumps(self._d, ensure_ascii=False), encoding="utf-8")
                    tmp.replace(self.path)
                except OSError:
                    pass

    def __len__(self) -> int:
        return len(self._d)
