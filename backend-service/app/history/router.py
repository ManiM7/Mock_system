from datetime import datetime

from fastapi import APIRouter, Query, Response, status

from app.core.database import get_db
from app.core.utils import parse_object_id
from app.history import service
from app.history.schemas import ClearResult, HistoryPage, Outcome, RequestLogOut
from app.mocks.schemas import HttpMethod

router = APIRouter(prefix="/api/history", tags=["history"])


@router.get("", response_model=HistoryPage)
async def list_history(
    page: int = Query(1, ge=1),
    size: int = Query(25, ge=1, le=200),
    method: HttpMethod | None = None,
    status_code: int | None = Query(None, ge=100, le=599),
    status_class: int | None = Query(None, ge=1, le=5, description="e.g. 2 for 2xx"),
    outcome: Outcome | None = None,
    mock_id: str | None = None,
    search: str | None = Query(None, max_length=200),
    is_replay: bool | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
):
    query = service.build_query(
        method=method,
        status_code=status_code,
        status_class=status_class,
        outcome=outcome,
        mock_id=parse_object_id(mock_id, "Mock") if mock_id else None,
        search=search,
        is_replay=is_replay,
        date_from=date_from,
        date_to=date_to,
    )
    return await service.list_logs(get_db(), query, page, size)


@router.get("/{log_id}", response_model=RequestLogOut)
async def get_entry(log_id: str):
    return await service.get_log(get_db(), parse_object_id(log_id, "History entry"))


@router.post("/{log_id}/replay", response_model=RequestLogOut, status_code=status.HTTP_201_CREATED)
async def replay_entry(log_id: str):
    return await service.replay(get_db(), parse_object_id(log_id, "History entry"))


@router.delete("/{log_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_entry(log_id: str):
    await service.delete_log(get_db(), parse_object_id(log_id, "History entry"))
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("", response_model=ClearResult)
async def clear_history(mock_id: str | None = None):
    query = {"mock_id": parse_object_id(mock_id, "Mock")} if mock_id else {}
    return ClearResult(deleted=await service.clear_logs(get_db(), query))
