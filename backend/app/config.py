from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[1]
DATA_DIR = BACKEND_DIR / "data"

# Local development only: export backend/.env into the process environment (provider SDKs read keys
# such as GROQ_API_KEY from there). On Render, real environment variables are set in the dashboard
# and always win. Each service has its own env; there is no shared root .env.
ENV_FILE = BACKEND_DIR / ".env"
if ENV_FILE.exists():
    load_dotenv(ENV_FILE, override=False)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="HELIO_", env_file=ENV_FILE, extra="ignore"
    )

    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    default_data_mode: str = "live"
    refresh_seconds: int = 60
    fetch_timeout_s: float = 15.0
    # disable network entirely (tests, offline demos): live mode then falls back to samples
    offline: bool = False
    llm_enabled: bool = False
    rate_limit_ai: str = "10/minute"
    # Shared with the frontend server. When set, the backend trusts the visitor IP the frontend
    # forwards (x-helio-client-ip) only if x-helio-proxy-secret matches, and AI endpoints refuse
    # requests that didn't come through the frontend (protects the LLM quota).
    proxy_secret: str = ""

    @property
    def cors_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
