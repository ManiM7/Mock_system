import re
from typing import Any

from bson import ObjectId
from fastapi import HTTPException, status
from pymongo import DESCENDING, ReturnDocument
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError

from app.core.database import MOCKS
from app.core.paths import path_key
from app.core.utils import utcnow
from app.mocks.schemas import MockIn, MockOut


def to_out(doc: dict[str, Any]) -> MockOut:
    data = {k: v for k, v in doc.items() if k not in ("_id", "path_key")}
    return MockOut(id=str(doc["_id"]), **data)


def _not_found() -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, "Mock not found")


async def _conflict(db: AsyncDatabase, data: MockIn) -> HTTPException:
    existing = await db[MOCKS].find_one(
        {"method": data.method, "path_key": path_key(data.path)}, {"name": 1, "path": 1}
    )
    who = f" ('{existing['name']}' at {existing['path']})" if existing else ""
    return HTTPException(
        status.HTTP_409_CONFLICT,
        f"A mock for {data.method} {data.path} already exists{who}. "
        "Add a scenario to the existing mock instead, or use a different path.",
    )


def _document(data: MockIn) -> dict[str, Any]:
    doc = data.model_dump()
    doc["path_key"] = path_key(data.path)
    return doc


async def list_mocks(
    db: AsyncDatabase,
    search: str | None = None,
    method: str | None = None,
    enabled: bool | None = None,
) -> list[MockOut]:
    query: dict[str, Any] = {}
    if search:
        pattern = {"$regex": re.escape(search), "$options": "i"}
        query["$or"] = [{"name": pattern}, {"path": pattern}, {"description": pattern}]
    if method:
        query["method"] = method.upper()
    if enabled is not None:
        query["enabled"] = enabled
    cursor = db[MOCKS].find(query).sort("updated_at", DESCENDING)
    return [to_out(doc) async for doc in cursor]


async def get_mock(db: AsyncDatabase, mock_id: ObjectId) -> MockOut:
    doc = await db[MOCKS].find_one({"_id": mock_id})
    if not doc:
        raise _not_found()
    return to_out(doc)


async def create_mock(db: AsyncDatabase, data: MockIn) -> MockOut:
    now = utcnow()
    doc = {**_document(data), "created_at": now, "updated_at": now}
    try:
        result = await db[MOCKS].insert_one(doc)
    except DuplicateKeyError:
        raise await _conflict(db, data) from None
    doc["_id"] = result.inserted_id
    return to_out(doc)


async def update_mock(db: AsyncDatabase, mock_id: ObjectId, data: MockIn) -> MockOut:
    try:
        doc = await db[MOCKS].find_one_and_update(
            {"_id": mock_id},
            {"$set": {**_document(data), "updated_at": utcnow()}},
            return_document=ReturnDocument.AFTER,
        )
    except DuplicateKeyError:
        raise await _conflict(db, data) from None
    if not doc:
        raise _not_found()
    return to_out(doc)


async def delete_mock(db: AsyncDatabase, mock_id: ObjectId) -> None:
    result = await db[MOCKS].delete_one({"_id": mock_id})
    if result.deleted_count == 0:
        raise _not_found()


async def set_enabled(db: AsyncDatabase, mock_id: ObjectId, enabled: bool | None) -> MockOut:
    if enabled is None:
        current = await get_mock(db, mock_id)
        enabled = not current.enabled
    doc = await db[MOCKS].find_one_and_update(
        {"_id": mock_id},
        {"$set": {"enabled": enabled, "updated_at": utcnow()}},
        return_document=ReturnDocument.AFTER,
    )
    if not doc:
        raise _not_found()
    return to_out(doc)


async def set_active_scenario(db: AsyncDatabase, mock_id: ObjectId, scenario_id: str) -> MockOut:
    doc = await db[MOCKS].find_one_and_update(
        {"_id": mock_id, "scenarios.id": scenario_id},
        {"$set": {"active_scenario_id": scenario_id, "updated_at": utcnow()}},
        return_document=ReturnDocument.AFTER,
    )
    if not doc:
        await get_mock(db, mock_id)  # raises 404 if the mock itself is missing
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Unknown scenario id")
    return to_out(doc)


async def duplicate_mock(db: AsyncDatabase, mock_id: ObjectId) -> MockOut:
    """Copy a mock to a free path (``<path>/copy``, ``<path>/copy-2``…), disabled."""
    source = await get_mock(db, mock_id)
    data = MockIn(**source.model_dump(exclude={"id", "created_at", "updated_at"}))
    data.name = f"{source.name} (copy)"[:120]
    data.enabled = False
    base = source.path.rstrip("/")
    for attempt in range(1, 100):
        suffix = "copy" if attempt == 1 else f"copy-{attempt}"
        data.path = f"{base}/{suffix}"
        taken = await db[MOCKS].find_one({"method": data.method, "path_key": path_key(data.path)}, {"_id": 1})
        if not taken:
            return await create_mock(db, data)
    raise HTTPException(status.HTTP_409_CONFLICT, "Could not find a free path for the copy")
