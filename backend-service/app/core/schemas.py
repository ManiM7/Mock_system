from pydantic import BaseModel, Field


class KeyValue(BaseModel):
    """A header or query parameter. Stored as a list of pairs so that names may
    repeat and may contain characters MongoDB dislikes in field names ('.', '$')."""

    name: str = Field(min_length=1, max_length=256)
    value: str = Field(default="", max_length=8192)
