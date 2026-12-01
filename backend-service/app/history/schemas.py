from datetime import datetime
from typing import Literal

from pydantic import BaseModel

Outcome = Literal["matched", "no_match", "disabled"]
BodyEncoding = Literal["utf-8", "base64"]


class Pair(BaseModel):
    name: str
    value: str


class LoggedRequest(BaseModel):
    method: str
    path: str
    full_url: str
    query_params: list[Pair]
    path_params: dict[str, str]
    headers: list[Pair]
    body: str
    body_encoding: BodyEncoding = "utf-8"
    body_size: int = 0
    body_truncated: bool = False
    content_type: str | None = None


class LoggedResponse(BaseModel):
    status_code: int
    headers: list[Pair]
    body: str
    body_encoding: BodyEncoding = "utf-8"
    body_size: int = 0
    body_truncated: bool = False


class RequestLogOut(BaseModel):
    id: str
    timestamp: datetime
    outcome: Outcome
    mock_id: str | None
    mock_name: str | None
    scenario_id: str | None
    scenario_name: str | None
    request: LoggedRequest
    response: LoggedResponse
    execution_time_ms: float
    is_replay: bool
    replayed_from: str | None
    client_ip: str | None


class RequestLogSummary(BaseModel):
    id: str
    timestamp: datetime
    outcome: Outcome
    method: str
    path: str
    query_string: str
    status_code: int
    mock_id: str | None
    mock_name: str | None
    scenario_name: str | None
    execution_time_ms: float
    is_replay: bool
    replayed_from: str | None


class HistoryPage(BaseModel):
    items: list[RequestLogSummary]
    total: int
    page: int
    size: int


class ClearResult(BaseModel):
    deleted: int
