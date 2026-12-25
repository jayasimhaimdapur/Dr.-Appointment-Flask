import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


class Config:
    DB_HOST = os.getenv("DB_HOST", "127.0.0.1").strip()
    DB_PORT = int(os.getenv("DB_PORT") or 3306)
    DB_USER = os.getenv("DB_USER", "root")
    DB_PASSWORD = os.getenv("DB_PASSWORD", "")
    DB_NAME = os.getenv("DB_NAME", "doctor_appointment")
    DB_SSL_VERIFY = os.getenv("DB_SSL_VERIFY", "true").lower() != "false"

    HOST = os.getenv("HOST", "127.0.0.1")
    PORT = int(os.getenv("PORT") or 3000)

    CORS_ORIGINS = [
        origin.strip()
        for origin in os.getenv(
            "CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000"
        ).split(",")
        if origin.strip()
    ]

    MAX_CONTENT_LENGTH = 100 * 1024  # 100kb limit matching Express

    @classmethod
    def db_info(cls) -> dict:
        return {
            "host": cls.DB_HOST,
            "port": cls.DB_PORT,
            "user": cls.DB_USER,
            "database": cls.DB_NAME,
        }
