import os
from sqlalchemy import create_engine, event
from sqlalchemy.orm import declarative_base, sessionmaker
from sqlalchemy.pool import StaticPool

DATABASE_DIR = os.path.dirname(os.path.abspath(__file__))
# Store the database inside the backend folder for easy persistence
DATABASE_URL = f"sqlite:///{os.path.join(DATABASE_DIR, '../data.db')}"

# SQLite configuration for concurrency
engine = create_engine(
    DATABASE_URL,
    connect_args={
        "check_same_thread": False,
        "timeout": 30  # Connection timeout
    },
    # Enable connection pooling with StaticPool for SQLite
    poolclass=StaticPool,
    # Enable write-ahead logging for concurrent writes
    echo=False
)

# Enable WAL (Write-Ahead Logging) mode for concurrent access
@event.listens_for(engine, "connect")
def set_sqlite_pragma(dbapi_conn, connection_record):
    cursor = dbapi_conn.cursor()
    cursor.execute("PRAGMA journal_mode=WAL")
    cursor.execute("PRAGMA synchronous=NORMAL")
    cursor.execute("PRAGMA cache_size=10000")
    cursor.execute("PRAGMA temp_store=MEMORY")
    cursor.close()

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
