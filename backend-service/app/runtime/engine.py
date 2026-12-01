"""Core mock engine: resolve an incoming request to a mock, build the response and
produce the history log document. Used both by live HTTP calls and by replays."""

import asyncio
import base64
import json
import logging
from dataclasses import dataclass, field
from time import perf_counter
from typing import Any

from bson import ObjectId
from pymongo.asynchronous.database import AsyncDatabase

from app.core.config import get_settings
from app.core.database import MOCKS, REQUEST_LOGS
from app.core.paths import match_path, specificity
from app.core.utils import utcnow

log = logging.getLogger(__name__)

# Headers the server computes itself; copying user-configured values would corrupt the response.
_HOP_BY_HOP = {"content-length", "transfer-encoding", "connection", "keep-alive", "upgrade"}
_NO_BODY_STATUSES = {204, 304}


@dataclass
class IncomingRequest:
    method: str
    path: str  # normalised, without the /mock prefix
    full_url: str
    query_params: list[tuple[str, str]] = field(default_factory=list)
    headers: list[tuple[str, str]] = field(default_factory=list)
    body: bytes = b""
    client_ip: str | None = None


@dataclass
class MockResult:
    status_code: int
    headers: list[tuple[str, str]]
    body: bytes
    log_doc: dict[str, Any]


def encode_body(raw: bytes, limit: int) -> dict[str, Any]:
    """Represent a body for storage: UTF-8 text when possible, base64 otherwise."""
    truncated = len(raw) > limit
    data = raw[:limit]
    try:
        text = data.decode("utf-8") if not truncated else data.decode("utf-8", errors="ignore")
        encoding = "utf-8"
    except UnicodeDecodeError:
        text = base64.b64encode(data).decode("ascii")
        encoding = "base64"
    return {"body": text, "body_encoding": encoding, "body_size": len(raw), "body_truncated": truncated}


def decode_body(body: str, encoding: str) -> bytes:
    return base64.b64decode(body) if encoding == "base64" else body.encode("utf-8")


def _guess_content_type(body: str) -> str:
    stripped = body.strip()
    if stripped[:1] in ("{", "["):
        try:
            json.loads(stripped)
            return "application/json"
        except ValueError:
            pass
    if stripped.startswith("<"):
        return "text/html; charset=utf-8" if "<html" in stripped[:200].lower() else "application/xml"
    return "text/plain; charset=utf-8"


def _header(headers: list[tuple[str, str]], name: str) -> str | None:
    name = name.lower()
    return next((v for k, v in headers if k.lower() == name), None)


async def resolve(db: AsyncDatabase, method: str, path: str):
    """Return ``(mock_doc, path_params, outcome)`` for a method + path."""

    async def candidates_for(m: str):
        docs = await db[MOCKS].find({"method": m}).to_list()
        found = []
        for doc in docs:
            params = match_path(doc["path"], path)
            if params is not None:
                found.append((doc, params))
        return found

    candidates = await candidates_for(method)
    # HEAD falls back to the GET mock, like real HTTP servers do.
    if method == "HEAD" and not any(d["enabled"] for d, _ in candidates):
        candidates += await candidates_for("GET")

    enabled = [c for c in candidates if c[0]["enabled"]]
    pool, outcome = (enabled, "matched") if enabled else (candidates, "disabled")
    if not pool:
        return None, {}, "no_match"
    doc, params = min(pool, key=lambda c: specificity(c[0]["path"]))
    return doc, params, outcome


async def execute(
    db: AsyncDatabase, req: IncomingRequest, replayed_from: ObjectId | None = None
) -> MockResult:
    started = perf_counter()
    settings = get_settings()
    log_id = ObjectId()
    timestamp = utcnow()
    method = req.method.upper()

    mock, path_params, outcome = await resolve(db, method, req.path)
    scenario: dict[str, Any] | None = None

    if outcome == "matched":
        scenarios = mock["scenarios"]
        scenario = next((s for s in scenarios if s["id"] == mock.get("active_scenario_id")), scenarios[0])
        if scenario.get("delay_ms"):
            await asyncio.sleep(scenario["delay_ms"] / 1000)
        status_code = scenario["status_code"]
        body_text = scenario.get("body", "")
        headers = [
            (h["name"], h["value"])
            for h in scenario.get("headers", [])
            if h["name"].lower() not in _HOP_BY_HOP
        ]
    else:
        status_code = 503 if outcome == "disabled" else 404
        error = (
            f"Mock '{mock['name']}' for {method} {mock['path']} is disabled"
            if outcome == "disabled"
            else f"No mock configured for {method} {req.path}"
        )
        body_text = json.dumps({"error": error, "method": method, "path": req.path}, indent=2)
        headers = [("Content-Type", "application/json")]

    if _header(headers, "content-type") is None and body_text:
        headers.append(("Content-Type", _guess_content_type(body_text)))
    headers.append(("X-Mock-Log-Id", str(log_id)))
    if mock is not None:
        headers.append(("X-Mock-Id", str(mock["_id"])))
    if scenario is not None:
        headers.append(("X-Mock-Scenario", scenario["name"]))

    body = b"" if status_code in _NO_BODY_STATUSES or method == "HEAD" else body_text.encode("utf-8")
    execution_time_ms = round((perf_counter() - started) * 1000, 2)

    log_doc = {
        "_id": log_id,
        "timestamp": timestamp,
        "outcome": outcome,
        "mock_id": mock["_id"] if mock else None,
        "mock_name": mock["name"] if mock else None,
        "scenario_id": scenario["id"] if scenario else None,
        "scenario_name": scenario["name"] if scenario else None,
        "request": {
            "method": method,
            "path": req.path,
            "full_url": req.full_url,
            "query_params": [{"name": k, "value": v} for k, v in req.query_params],
            "path_params": path_params,
            "headers": [{"name": k, "value": v} for k, v in req.headers],
            "content_type": _header(req.headers, "content-type"),
            **encode_body(req.body, settings.max_logged_body_bytes),
        },
        "response": {
            "status_code": status_code,
            "headers": [{"name": k, "value": v} for k, v in headers],
            **encode_body(body, settings.max_logged_body_bytes),
        },
        "execution_time_ms": execution_time_ms,
        "is_replay": replayed_from is not None,
        "replayed_from": replayed_from,
        "client_ip": req.client_ip,
    }
    return MockResult(status_code=status_code, headers=headers, body=body, log_doc=log_doc)


async def save_log(db: AsyncDatabase, log_doc: dict[str, Any]) -> None:
    try:
        await db[REQUEST_LOGS].insert_one(log_doc)
    except Exception:  # never let logging failures break the mock response
        log.exception("Failed to save request log %s", log_doc.get("_id"))
