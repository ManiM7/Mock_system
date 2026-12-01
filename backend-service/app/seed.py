"""Example mocks inserted on first start so the sandbox is usable straight away."""

import json
import logging

from pymongo.asynchronous.database import AsyncDatabase

from app.core.database import MOCKS
from app.mocks.schemas import MockIn
from app.mocks.service import create_mock

log = logging.getLogger(__name__)

JSON = [{"name": "Content-Type", "value": "application/json"}]


def _j(data: object) -> str:
    return json.dumps(data, indent=2)


DEMO_MOCKS = [
    {
        "name": "List users",
        "description": "Returns a list of users. Switch to the 'Empty list' or 'Server error' scenario to test edge cases.",
        "method": "GET",
        "path": "/api/users",
        "scenarios": [
            {
                "id": "ok",
                "name": "Success",
                "status_code": 200,
                "headers": JSON,
                "body": _j(
                    [
                        {"id": 1, "name": "Alice", "email": "alice@example.com"},
                        {"id": 2, "name": "Bob", "email": "bob@example.com"},
                    ]
                ),
            },
            {"id": "empty", "name": "Empty list", "status_code": 200, "headers": JSON, "body": "[]"},
            {
                "id": "err",
                "name": "Server error",
                "status_code": 500,
                "headers": JSON,
                "body": _j({"error": "Internal Server Error"}),
            },
        ],
    },
    {
        "name": "Get user by id",
        "description": "Path parameter example: /api/users/:id matches /api/users/42.",
        "method": "GET",
        "path": "/api/users/:id",
        "scenarios": [
            {
                "id": "ok",
                "name": "Found",
                "status_code": 200,
                "headers": JSON,
                "body": _j({"id": 1, "name": "Alice", "email": "alice@example.com"}),
            },
            {
                "id": "nf",
                "name": "Not found",
                "status_code": 404,
                "headers": JSON,
                "body": _j({"error": "User not found"}),
            },
        ],
    },
    {
        "name": "Create user",
        "description": "Answers 201 after a short delay; switch to 'Validation error' to test 400 handling.",
        "method": "POST",
        "path": "/api/users",
        "scenarios": [
            {
                "id": "created",
                "name": "Created",
                "status_code": 201,
                "delay_ms": 300,
                "headers": [*JSON, {"name": "Location", "value": "/api/users/3"}],
                "body": _j({"id": 3, "name": "Charlie", "email": "charlie@example.com"}),
            },
            {
                "id": "bad",
                "name": "Validation error",
                "status_code": 400,
                "headers": JSON,
                "body": _j({"error": "email is required"}),
            },
        ],
    },
    {
        "name": "Delete user",
        "method": "DELETE",
        "path": "/api/users/:id",
        "scenarios": [{"id": "ok", "name": "Deleted", "status_code": 204}],
    },
    {
        "name": "Slow payment gateway",
        "description": "Simulates a slow upstream: 3 second delay, then a 504 timeout in the second scenario.",
        "method": "POST",
        "path": "/api/payments",
        "scenarios": [
            {
                "id": "slow",
                "name": "Slow success",
                "status_code": 200,
                "delay_ms": 3000,
                "headers": JSON,
                "body": _j({"status": "paid", "transactionId": "txn_123"}),
            },
            {
                "id": "timeout",
                "name": "Gateway timeout",
                "status_code": 504,
                "delay_ms": 5000,
                "headers": JSON,
                "body": _j({"error": "Upstream timed out"}),
            },
        ],
    },
    {
        "name": "Legacy orders endpoint",
        "description": "Disabled on purpose: calling it returns 503 so you can see how disabled mocks behave.",
        "method": "GET",
        "path": "/api/orders",
        "enabled": False,
        "scenarios": [{"id": "ok", "name": "Success", "status_code": 200, "headers": JSON, "body": "[]"}],
    },
]


async def seed_demo_data(db: AsyncDatabase) -> None:
    if await db[MOCKS].estimated_document_count() > 0:
        return
    for data in DEMO_MOCKS:
        await create_mock(db, MockIn(**data))
    log.info("Inserted %d demo mocks", len(DEMO_MOCKS))
