from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings, read from environment variables or a .env file."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "Mock & Replay Sandbox"
    mongo_uri: str = "mongodb://localhost:27017"
    mongo_db: str = "mock_sandbox"

    # Comma-separated list of origins allowed to call the API directly (dev only;
    # in Docker the frontend proxies requests so CORS is not needed).
    cors_origins: str = "http://localhost:5173,http://localhost:8080"

    # Delete history entries older than this many days (0 = keep forever).
    history_ttl_days: int = 0

    # Request/response bodies larger than this are truncated in the history log.
    max_logged_body_bytes: int = 1_000_000

    # Insert a few example mocks on startup when the mocks collection is empty.
    seed_demo_data: bool = True

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
