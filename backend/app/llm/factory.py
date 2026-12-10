"""Provider-agnostic chat model factory.

Nothing outside app/llm imports a provider package. Each provider is a small builder that
imports its package lazily, so an uninstalled provider costs nothing until it is selected.
"""

from __future__ import annotations

import importlib
import os
from collections.abc import Callable
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

import yaml
from langchain_core.language_models import BaseChatModel

CONFIG_PATH = Path(__file__).with_name("llm_config.yaml")


class LLMUnavailable(RuntimeError):
    """Raised when the AI path can't run (disabled, no key, package missing). Callers fall back to rule text."""


@dataclass(frozen=True)
class TaskConfig:
    provider: str
    model: str
    api_key_env: str
    temperature: float
    max_output_tokens: int
    timeout_s: float
    max_retries: int
    reasoning_effort: str | None = None  # reasoning models (e.g. gpt-oss): low | medium | high
    structured_method: str | None = None  # with_structured_output method, e.g. json_schema; None = provider default

    @property
    def model_id(self) -> str:
        return f"{self.provider}:{self.model}"


@lru_cache
def load_config(path: str | None = None) -> dict[str, Any]:
    return yaml.safe_load(Path(path or CONFIG_PATH).read_text(encoding="utf-8"))


def task_config(task: str, cfg: dict[str, Any] | None = None) -> TaskConfig:
    cfg = cfg or load_config()
    base = {k: v for k, v in cfg.items() if k != "tasks"}
    base.update((cfg.get("tasks") or {}).get(task) or {})
    return TaskConfig(
        provider=str(base["provider"]),
        model=str(base["model"]),
        api_key_env=str(base.get("api_key_env") or ""),
        temperature=float(base.get("temperature", 0.2)),
        max_output_tokens=int(base.get("max_output_tokens", 800)),
        timeout_s=float(base.get("timeout_s", 12)),
        max_retries=int(base.get("max_retries", 1)),
        reasoning_effort=base.get("reasoning_effort") or None,
        structured_method=base.get("structured_method") or None,
    )


def _import(module: str, attr: str) -> Any:
    try:
        return getattr(importlib.import_module(module), attr)
    except ImportError as exc:
        raise LLMUnavailable(f"provider package '{module}' is not installed") from exc


def _key(tc: TaskConfig) -> str | None:
    if not tc.api_key_env:
        return None
    key = os.environ.get(tc.api_key_env)
    if not key:
        raise LLMUnavailable(f"environment variable {tc.api_key_env} is not set")
    return key


def _google(tc: TaskConfig) -> BaseChatModel:
    cls = _import("langchain_google_genai", "ChatGoogleGenerativeAI")
    return cls(model=tc.model, google_api_key=_key(tc), temperature=tc.temperature,
               max_output_tokens=tc.max_output_tokens, timeout=tc.timeout_s, max_retries=tc.max_retries)


def _anthropic(tc: TaskConfig) -> BaseChatModel:
    cls = _import("langchain_anthropic", "ChatAnthropic")
    return cls(model=tc.model, api_key=_key(tc), temperature=tc.temperature, max_tokens=tc.max_output_tokens,
               timeout=tc.timeout_s, max_retries=tc.max_retries)


def _openai(tc: TaskConfig) -> BaseChatModel:
    cls = _import("langchain_openai", "ChatOpenAI")
    return cls(model=tc.model, api_key=_key(tc), temperature=tc.temperature, max_tokens=tc.max_output_tokens,
               timeout=tc.timeout_s, max_retries=tc.max_retries)


def _groq(tc: TaskConfig) -> BaseChatModel:
    cls = _import("langchain_groq", "ChatGroq")
    kwargs: dict[str, Any] = {
        "model": tc.model,
        "api_key": _key(tc),
        "temperature": tc.temperature,
        # for reasoning models this budget covers reasoning + answer, so keep headroom in the config
        "max_tokens": tc.max_output_tokens,
        "timeout": tc.timeout_s,
        "max_retries": tc.max_retries,
    }
    if tc.reasoning_effort:
        kwargs["reasoning_effort"] = tc.reasoning_effort
    return cls(**kwargs)


def _ollama(tc: TaskConfig) -> BaseChatModel:
    cls = _import("langchain_ollama", "ChatOllama")
    return cls(model=tc.model, temperature=tc.temperature, num_predict=tc.max_output_tokens)


def _fake(tc: TaskConfig) -> BaseChatModel:
    # Offline stand-in that always errors, so the app exercises its fallback path.
    raise LLMUnavailable("fake provider has no responses configured; register one in tests")


PROVIDERS: dict[str, Callable[[TaskConfig], BaseChatModel]] = {
    "google_genai": _google,
    "groq": _groq,
    "anthropic": _anthropic,
    "openai": _openai,
    "ollama": _ollama,
    "fake": _fake,
}


def register_provider(name: str, builder: Callable[[TaskConfig], BaseChatModel]) -> None:
    PROVIDERS[name] = builder


def build_chat_model(task: str, cfg: dict[str, Any] | None = None) -> tuple[BaseChatModel, TaskConfig]:
    """Return a LangChain chat model for `task` ("explain" | "chat" | "translate") and its resolved config."""
    tc = task_config(task, cfg)
    builder = PROVIDERS.get(tc.provider)
    if builder is None:
        raise LLMUnavailable(f"unknown provider '{tc.provider}'")
    return builder(tc), tc
