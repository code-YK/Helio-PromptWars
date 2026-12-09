"""Prompt templates live next to this file as markdown. Bump PROMPT_VERSION whenever a prompt
changes: it is part of every cache key, so old AI text is never served for a new prompt."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

PROMPT_VERSION = "2026-12-10.1"

_DIR = Path(__file__).parent


@lru_cache
def load_prompt(name: str) -> tuple[str, str]:
    """Return (system, human) templates from prompts/<name>.md, split on '## system' / '## human'."""
    text = (_DIR / f"{name}.md").read_text(encoding="utf-8")
    _, _, rest = text.partition("## system")
    system, _, human = rest.partition("## human")
    return system.strip(), human.strip()
