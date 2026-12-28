import json
import secrets
from pathlib import Path
from typing import List, Union
from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    ENV: str = "development"
    APP_NAME: str = "ApplyGenZ"
    API_V1_PREFIX: str = "/api/v1"

    DATABASE_URL: str = "sqlite:///./applygenz_dev.db"
    REDIS_URL: str = "redis://localhost:6379/0"

    JWT_SECRET_KEY: str = ""
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    ENCRYPTION_KEY: str = ""

    STORAGE_BACKEND: str = "local"
    LOCAL_STORAGE_PATH: str = "./storage/resumes"
    S3_ENDPOINT_URL: str = ""
    S3_BUCKET_NAME: str = "applygenz-resumes"

    CORS_ORIGINS: Union[List[str], str] = ["http://localhost:3000"]
    LLM_API_KEY: str = ""
    ADZUNA_APP_ID: str = ""
    ADZUNA_APP_KEY: str = ""
    ADZUNA_COUNTRY: str = "in"
    RAPIDAPI_KEY: str = ""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def _parse_cors_origins(cls, v: Union[List[str], str]) -> List[str]:
        if isinstance(v, list):
            return [str(x).strip().rstrip("/") for x in v if str(x).strip()]
        if isinstance(v, str):
            s = v.strip()
            if not s:
                return ["http://localhost:3000"]
            if s.startswith("["):
                parsed = json.loads(s)
                if isinstance(parsed, list):
                    return [str(x).strip().rstrip("/") for x in parsed if str(x).strip()]
            return [item.strip().rstrip("/") for item in s.split(",") if item.strip()]
        return ["http://localhost:3000"]

    @model_validator(mode="after")
    def _validate_secrets(self) -> "Settings":
        if self.ENV == "production":
            if not self.JWT_SECRET_KEY or len(self.JWT_SECRET_KEY) < 32:
                raise ValueError("JWT_SECRET_KEY must be set (>= 32 chars) in production")
            if not self.ENCRYPTION_KEY:
                raise ValueError("ENCRYPTION_KEY must be set in production")
        else:
            if not self.JWT_SECRET_KEY:
                self.JWT_SECRET_KEY = secrets.token_urlsafe(32)
        return self

    @property
    def storage_dir(self) -> Path:
        path = Path(self.LOCAL_STORAGE_PATH)
        path.mkdir(parents=True, exist_ok=True)
        return path


settings = Settings()
