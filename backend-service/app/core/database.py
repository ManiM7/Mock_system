import logging

from pymongo import ASCENDING, DESCENDING, AsyncMongoClient
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import OperationFailure

from app.core.config import get_settings

log = logging.getLogger(__name__)

MOCKS = "mocks"
REQUEST_LOGS = "request_logs"
TTL_INDEX_NAME = "timestamp_ttl"


class _State:
    client: AsyncMongoClient | None = None
    db: AsyncDatabase | None = None


_state = _State()


def get_db() -> AsyncDatabase:
    if _state.db is None:
        raise RuntimeError("Database is not connected")
    return _state.db


async def connect(uri: str | None = None, db_name: str | None = None) -> AsyncDatabase:
    settings = get_settings()
    _state.client = AsyncMongoClient(uri or settings.mongo_uri, tz_aware=True)
    _state.db = _state.client[db_name or settings.mongo_db]
    await _state.client.admin.command("ping")
    await ensure_indexes(_state.db, settings.history_ttl_days)
    log.info("Connected to MongoDB database '%s'", _state.db.name)
    return _state.db


async def disconnect() -> None:
    if _state.client is not None:
        await _state.client.close()
    _state.client = None
    _state.db = None


async def ensure_indexes(db: AsyncDatabase, history_ttl_days: int) -> None:
    mocks = db[MOCKS]
    # One mock per method + path shape (e.g. /users/:id and /users/:userId clash).
    await mocks.create_index([("method", ASCENDING), ("path_key", ASCENDING)], unique=True)
    await mocks.create_index([("updated_at", DESCENDING)])

    logs = db[REQUEST_LOGS]
    await logs.create_index([("timestamp", DESCENDING)])
    await logs.create_index([("mock_id", ASCENDING), ("timestamp", DESCENDING)])
    await logs.create_index([("replayed_from", ASCENDING)])

    existing = await logs.index_information()
    if history_ttl_days > 0:
        seconds = history_ttl_days * 86400
        current = existing.get(TTL_INDEX_NAME, {}).get("expireAfterSeconds")
        if current != seconds:
            if TTL_INDEX_NAME in existing:
                await logs.drop_index(TTL_INDEX_NAME)
            try:
                await logs.create_index(
                    [("timestamp", ASCENDING)], name=TTL_INDEX_NAME, expireAfterSeconds=seconds
                )
            except OperationFailure as exc:  # pragma: no cover - defensive
                log.warning("Could not create TTL index: %s", exc)
    elif TTL_INDEX_NAME in existing:
        await logs.drop_index(TTL_INDEX_NAME)
