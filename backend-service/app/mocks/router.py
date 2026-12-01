from fastapi import APIRouter, Query, Response, status

from app.core.database import get_db
from app.core.utils import parse_object_id
from app.mocks import service
from app.mocks.schemas import ActiveScenarioIn, HttpMethod, MockIn, MockOut, ToggleIn

router = APIRouter(prefix="/api/mocks", tags=["mocks"])


@router.get("", response_model=list[MockOut])
async def list_mocks(
    search: str | None = Query(None, max_length=200),
    method: HttpMethod | None = None,
    enabled: bool | None = None,
):
    return await service.list_mocks(get_db(), search, method, enabled)


@router.post("", response_model=MockOut, status_code=status.HTTP_201_CREATED)
async def create_mock(data: MockIn):
    return await service.create_mock(get_db(), data)


@router.get("/{mock_id}", response_model=MockOut)
async def get_mock(mock_id: str):
    return await service.get_mock(get_db(), parse_object_id(mock_id, "Mock"))


@router.put("/{mock_id}", response_model=MockOut)
async def update_mock(mock_id: str, data: MockIn):
    return await service.update_mock(get_db(), parse_object_id(mock_id, "Mock"), data)


@router.delete("/{mock_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_mock(mock_id: str):
    await service.delete_mock(get_db(), parse_object_id(mock_id, "Mock"))
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.patch("/{mock_id}/toggle", response_model=MockOut)
async def toggle_mock(mock_id: str, data: ToggleIn | None = None):
    enabled = data.enabled if data else None
    return await service.set_enabled(get_db(), parse_object_id(mock_id, "Mock"), enabled)


@router.patch("/{mock_id}/active-scenario", response_model=MockOut)
async def set_active_scenario(mock_id: str, data: ActiveScenarioIn):
    return await service.set_active_scenario(get_db(), parse_object_id(mock_id, "Mock"), data.scenario_id)


@router.post("/{mock_id}/duplicate", response_model=MockOut, status_code=status.HTTP_201_CREATED)
async def duplicate_mock(mock_id: str):
    return await service.duplicate_mock(get_db(), parse_object_id(mock_id, "Mock"))
