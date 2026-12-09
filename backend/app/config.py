from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[1]
DATA_DIR = BACKEND_DIR / "data"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="HELIO_", env_file=(BACKEND_DIR.parent / ".env", BACKEND_DIR / ".env"), extra="ignore"
    )

    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    default_data_mode: str = "live"
    refresh_seconds: int = 60
    fetch_timeout_s: float = 15.0
    # disable network entirely (tests, offline demos): live mode then falls back to samples
    offline: bool = False
    llm_enabled: bool = False
    rate_limit_ai: str = "10/minute"

    @property
    def cors_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
