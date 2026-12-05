from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

_BACKEND_ENV_FILE = Path(__file__).resolve().parent.parent / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(str(_BACKEND_ENV_FILE), ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    supabase_url: str = ""
    supabase_key: str = ""

    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    ocr_mock_fallback: bool = True

    telegram_bot_token: str = ""
    telegram_doctor_chat_id: str = ""
    telegram_caregiver_chat_id: str = ""
    telegram_volunteer_chat_id: str = ""
    telegram_dry_run: bool = True

    app_env: str = "development"
    low_stock_threshold_days: int = 3
    cors_allow_origins: str = "*"

    @property
    def use_supabase(self) -> bool:
        return bool(self.supabase_url.strip() and self.supabase_key.strip())

    @property
    def telegram_live_enabled(self) -> bool:
        return bool(self.telegram_bot_token.strip()) and not self.telegram_dry_run


@lru_cache
def get_settings() -> Settings:
    return Settings()
