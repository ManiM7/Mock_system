from datetime import UTC, datetime

from bson import ObjectId
from bson.errors import InvalidId
from fastapi import HTTPException, status


def utcnow() -> datetime:
    return datetime.now(UTC)


def parse_object_id(value: str, what: str = "Resource") -> ObjectId:
    """Convert a path parameter to an ObjectId, answering 404 when it is malformed."""
    try:
        return ObjectId(value)
    except (InvalidId, TypeError):
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"{what} not found") from None
