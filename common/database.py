
from sqlalchemy import create_engine
from sqlalchemy.engine import URL
from sqlalchemy.orm import sessionmaker, declarative_base

from common.config import get_settings

settings = get_settings()

database_url = URL.create(
    drivername="mysql+pymysql",
    username=settings["DB_USER"],
    password=settings["DB_PASSWORD"],
    host=settings["DB_HOST"],
    port=int(settings.get("DB_PORT", 3306)),
    database=settings["DB_NAME"]
)

engine = create_engine(
    database_url,
    pool_pre_ping=True,
    pool_recycle=1800
)

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine
)

Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
