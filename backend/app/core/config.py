from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "Northstar Hospital Portal"
    app_env: str = "development"
    database_url: str = "sqlite:///./hospital.db"
    secret_key: str = "development-only-change-this-secret-key"
    frontend_origins: str = "http://localhost:5173"
    cookie_secure: bool = False
    upload_dir: str = "./private_uploads"
    max_upload_mb: int = 5
    seed_demo_data: bool = True

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    @property
    def cors_origins(self) -> list[str]:
        return [origin.strip() for origin in self.frontend_origins.split(",") if origin.strip()]


settings = Settings()
