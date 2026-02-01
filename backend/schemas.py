from pydantic import BaseModel
from typing import Optional, List


class TTSRequest(BaseModel):
    text: str
    language: str = "Auto"
    speaker: str = "Ryan"
    instruct: Optional[str] = None


class VoiceDesignRequest(BaseModel):
    text: str
    language: str = "Auto"
    instruct: str  # Natural language voice description


class ChatRequest(BaseModel):
    message: str
    history: Optional[List[dict]] = None
    system_prompt: Optional[str] = None


class ChatTTSRequest(BaseModel):
    message: str
    history: Optional[List[dict]] = None
    system_prompt: Optional[str] = None
    speaker: str = "Ryan"
    language: str = "Auto"
    speed: str = "normal"  # "slow" | "normal" | "fast"
