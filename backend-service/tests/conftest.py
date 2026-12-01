import os
from contextlib import asynccontextmanager
from uuid import uuid4

import httpx
import pytest
from pymongo.errors import ServerSelectionTimeoutError

from app.core import database
from app.main import create_app

TEST_MONGO_URI = os.environ.get("TEST_MONGO_URI", "mongodb://localhost:27017/?serverSelectionTimeoutMS=2000")


@asynccontextmanager
async def _no_lifespan(app):
    yield


@pytest.fixture
async def db():
    name = f"mock_sandbox_test_{uuid4().hex[:8]}"
    try:
        test_db = await database.connect(TEST_MONGO_URI, name)
    except ServerSelectionTimeoutError:
        await database.disconnect()
        pytest.skip("MongoDB is not reachable; set TEST_MONGO_URI to run the API tests")
    yield test_db
    await test_db.client.drop_database(name)
    await database.disconnect()


@pytest.fixture
async def client(db):
    app = create_app(lifespan_handler=_no_lifespan)
    transport = httpx.ASGITransport(app=app, client=("10.0.0.1", 1234))
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as c:
        yield c


def mock_payload(**overrides):
    payload = {
        "name": "Get user",
        "method": "GET",
        "path": "/users/:id",
        "scenarios": [
            {
                "id": "ok",
                "name": "Success",
                "status_code": 200,
                "headers": [{"name": "Content-Type", "value": "application/json"}],
                "body": '{"id": 1}',
            },
            {"id": "nf", "name": "Not found", "status_code": 404, "body": '{"error": "nope"}'},
        ],
    }
    payload.update(overrides)
    return payload
