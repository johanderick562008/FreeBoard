from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    DATABASE_URL: str
    GOOGLE_CLIENT_ID: str
    GOOGLE_CLIENT_SECRET: str
    GOOGLE_REDIRECT_URI: str
    JWT_SECRET: str
    JWT_EXPIRE_MINUTES: int = 259200   # 180 days; renewed every time the app is opened (see /auth/me)
    FRONTEND_ORIGIN: str = "http://localhost:5500"
    ENV: str = "development"
    # Suggestions are emailed through Gmail. SMTP_PASSWORD is a Gmail App Password (16 letters),
    # never the normal Gmail password. Leave empty to only save suggestions (admin still shows them).
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SUGGEST_TO: str = ""                 # where suggestions go; empty = SMTP_USER

    # Live updates (live.py). Without a key, FreeBoard checks for changes every 15 seconds as before.
    ABLY_API_KEY: str = ""
    ABLY_HOST: str = "https://main.realtime.ably.net"

    model_config = SettingsConfigDict(env_file=".env")


settings = Settings()
