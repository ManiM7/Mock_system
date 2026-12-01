import re
from datetime import datetime
from typing import Any
from urllib.parse import urlencode

from bson import ObjectId
from fastapi import HTTPException, status
from pymongo import DESCENDING
from pymongo.asynchronous.database import AsyncDatabase

from app.core.database import REQUEST_LOGS
from app.history.schemas import HistoryPage, RequestLogOut, RequestLogSummary
from app.runtime.engine import IncomingRequest, decode_body, execute, save_log

_SUMMARY_PROJECTION = {
    "request.body": 0,
    "request.headers": 0,
    "response.body": 0,
    "response.headers": 0,
}


def _id_or_none(value: Any) -> str | None:
    return str(value) if value is not None else None


def to_out(doc: dict[str, Any]) -> RequestLogOut:
    return RequestLogOut(
        **{k: v for k, v in doc.items() if k not in ("_id", "mock_id", "replayed_from")},
        id=str(doc["_id"]),
        mock_id=_id_or_none(doc.get("mock_id")),
        replayed_from=_id_or_none(doc.get("replayed_from")),
    )


def to_summary(doc: dict[str, Any]) -> RequestLogSummary:
    req = doc["request"]
    return RequestLogSummary(
        id=str(doc["_id"]),
        timestamp=doc["timestamp"],
        outcome=doc["outcome"],
        method=req["method"],
        path=req["path"],
        query_string=urlencode([(p["name"], p["value"]) for p in req.get("query_params", [])]),
        status_code=doc["response"]["status_code"],
        mock_id=_id_or_none(doc.get("mock_id")),
        mock_name=doc.get("mock_name"),
        scenario_name=doc.get("scenario_name"),
        execution_time_ms=doc["execution_time_ms"],
        is_replay=doc.get("is_replay", False),
        replayed_from=_id_or_none(doc.get("replayed_from")),
    )


def build_query(
    method: str | None = None,
    status_code: int | None = None,
    status_class: int | None = None,
    outcome: str | None = None,
    mock_id: ObjectId | None = None,
    search: str | None = None,
    is_replay: bool | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
) -> dict[str, Any]:
    query: dict[str, Any] = {}
    if method:
        query["request.method"] = method.upper()
    if status_code is not None:
        query["response.status_code"] = status_code
    elif status_class is not None:
        query["response.status_code"] = {"$gte": status_class * 100, "$lt": status_class * 100 + 100}
    if outcome:
        query["outcome"] = outcome
    if mock_id is not None:
        query["mock_id"] = mock_id
    if search:
        pattern = {"$regex": re.escape(search), "$options": "i"}
        query["$or"] = [{"request.path": pattern}, {"mock_name": pattern}]
    if is_replay is not None:
        query["is_replay"] = is_replay
    if date_from or date_to:
        query["timestamp"] = {}
        if date_from:
            query["timestamp"]["$gte"] = date_from
        if date_to:
            query["timestamp"]["$lte"] = date_to
    return query


async def list_logs(db: AsyncDatabase, query: dict[str, Any], page: int, size: int) -> HistoryPage:
    cursor = (
        db[REQUEST_LOGS]
        .find(query, _SUMMARY_PROJECTION)
        .sort("timestamp", DESCENDING)
        .skip((page - 1) * size)
        .limit(size)
    )
    items = [to_summary(doc) async for doc in cursor]
    total = await db[REQUEST_LOGS].count_documents(query)
    return HistoryPage(items=items, total=total, page=page, size=size)


async def _get_doc(db: AsyncDatabase, log_id: ObjectId) -> dict[str, Any]:
    doc = await db[REQUEST_LOGS].find_one({"_id": log_id})
    if not doc:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "History entry not found")
    return doc


async def get_log(db: AsyncDatabase, log_id: ObjectId) -> RequestLogOut:
    return to_out(await _get_doc(db, log_id))


async def replay(db: AsyncDatabase, log_id: ObjectId) -> RequestLogOut:
    """Send a recorded request through the mock engine again as a new request."""
    original = await _get_doc(db, log_id)
    req = original["request"]
    if req.get("body_truncated"):
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "This request's body was too large to store completely, so it cannot be replayed exactly.",
        )
    incoming = IncomingRequest(
        method=req["method"],
        path=req["path"],
        full_url=req["full_url"],
        query_params=[(p["name"], p["value"]) for p in req.get("query_params", [])],
        headers=[(h["name"], h["value"]) for h in req.get("headers", [])],
        body=decode_body(req.get("body", ""), req.get("body_encoding", "utf-8")),
        client_ip="replay",
    )
    result = await execute(db, incoming, replayed_from=original["_id"])
    await save_log(db, result.log_doc)
    return to_out(result.log_doc)


async def delete_log(db: AsyncDatabase, log_id: ObjectId) -> None:
    result = await db[REQUEST_LOGS].delete_one({"_id": log_id})
    if result.deleted_count == 0:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "History entry not found")


async def clear_logs(db: AsyncDatabase, query: dict[str, Any]) -> int:
    result = await db[REQUEST_LOGS].delete_many(query)
    return result.deleted_count
