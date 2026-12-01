from datetime import datetime
from typing import Literal
from uuid import uuid4

from pydantic import BaseModel, Field, field_validator, model_validator

from app.core.paths import validate_mock_path
from app.core.schemas import KeyValue

HTTP_METHODS = ("GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS")
HttpMethod = Literal["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]


def new_scenario_id() -> str:
    return uuid4().hex[:8]


class Scenario(BaseModel):
    """One possible response of a mock (e.g. "Success", "Not found", "Slow 500")."""

    id: str = Field(default_factory=new_scenario_id, min_length=1, max_length=64)
    name: str = Field(min_length=1, max_length=100)
    status_code: int = Field(ge=200, le=599)
    headers: list[KeyValue] = Field(default_factory=list, max_length=100)
    body: str = Field(default="", max_length=5_000_000)
    delay_ms: int = Field(default=0, ge=0, le=60_000)


class MockIn(BaseModel):
    name: str = Field(default="", max_length=120)
    description: str = Field(default="", max_length=1000)
    method: HttpMethod
    path: str = Field(min_length=1, max_length=2048)
    enabled: bool = True
    scenarios: list[Scenario] = Field(min_length=1, max_length=50)
    active_scenario_id: str | None = None

    @field_validator("method", mode="before")
    @classmethod
    def _upper_method(cls, v: object) -> object:
        return v.strip().upper() if isinstance(v, str) else v

    @field_validator("path")
    @classmethod
    def _check_path(cls, v: str) -> str:
        return validate_mock_path(v)

    @model_validator(mode="after")
    def _check_scenarios(self) -> "MockIn":
        ids = [s.id for s in self.scenarios]
        if len(ids) != len(set(ids)):
            raise ValueError("Scenario ids must be unique")
        if self.active_scenario_id is None:
            self.active_scenario_id = ids[0]
        elif self.active_scenario_id not in ids:
            raise ValueError("active_scenario_id must be the id of one of the scenarios")
        if not self.name.strip():
            self.name = f"{self.method} {self.path}"
        self.name = self.name.strip()
        return self


class MockOut(MockIn):
    id: str
    created_at: datetime
    updated_at: datetime


class ToggleIn(BaseModel):
    """Set ``enabled`` explicitly, or omit it to flip the current state."""

    enabled: bool | None = None


class ActiveScenarioIn(BaseModel):
    scenario_id: str
