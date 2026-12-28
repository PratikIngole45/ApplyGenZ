import uuid
from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel


class ResumeVersionResponse(BaseModel):
    id: uuid.UUID
    version_number: int
    file_name: str
    file_type: str
    file_size_bytes: int
    parse_status: str
    ats_score: Optional[float] = None
    is_tailored: bool
    parsed_json: Optional[dict] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class ResumeResponse(BaseModel):
    id: uuid.UUID
    title: str
    is_primary: bool
    primary_version_id: Optional[uuid.UUID] = None
    created_at: datetime
    versions: List[ResumeVersionResponse] = []

    model_config = {"from_attributes": True}
