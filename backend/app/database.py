import certifi
from sqlalchemy import create_engine
from sqlalchemy.engine import make_url
from sqlalchemy.orm import sessionmaker, declarative_base

from .config import settings

# TiDB Cloud only accepts encrypted (TLS) connections. Verify its certificate with
# certifi's trusted CA list. A local MySQL on your own machine is left without TLS.
_db_host = make_url(settings.DATABASE_URL).host
_connect_args = {} if _db_host in (None, "localhost", "127.0.0.1") else {"ssl": {"ca": certifi.where()}}

engine = create_engine(
    settings.DATABASE_URL,
    connect_args=_connect_args,
    # Vercel sends several requests to one copy of the backend at the same time. With a single
    # connection, 60 at once got stuck waiting for each other for 30 seconds and failed. Now up
    # to 10 can work together, and main.py lets the rest wait their turn (MAX_AT_ONCE).
    pool_size=3,          # kept open
    max_overflow=9,       # opened only when busy, then closed (2 spare for usage.py)
    pool_timeout=10,      # an error after 10 seconds is better than hanging
    pool_pre_ping=False,  # skip the extra round-trip — a fresh/warm connection doesn't need a health check
    pool_recycle=300,     # recycle idle connections before the database host closes them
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
