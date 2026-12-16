from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    database_url: str = "sqlite:///./documind.db"
    upload_dir: Path = Path("./uploads")
    vector_store_dir: Path = Path("./vector_store")
    max_file_size_mb: int = Field(default=20, ge=1)
    max_pages: int = Field(default=100, ge=1)
    chunk_size: int = Field(default=900, ge=1)
    chunk_overlap: int = Field(default=150, ge=0)
    retrieval_k: int = Field(default=5, ge=1)
    ocr_language: str = "eng"
    tesseract_cmd: str = ""
    frontend_origin: str = "http://localhost:5173"

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    @property
    def max_file_size_bytes(self) -> int:
        return self.max_file_size_mb * 1024 * 1024

    @property
    def cors_origins(self) -> list[str]:
        return [origin.strip() for origin in self.frontend_origin.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    settings.upload_dir.mkdir(parents=True, exist_ok=True)
    settings.vector_store_dir.mkdir(parents=True, exist_ok=True)
    return settings
