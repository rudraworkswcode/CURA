from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from app.db import CuraStore, get_store
from app.schemas import AssistantChatRequest, AssistantChatResponse, AssistantStatusResponse
from app.services.assistant_service import (
    AssistantServiceError,
    chat_with_assistant,
    get_assistant_status,
)
from app.services.ocr_service import MissingGeminiApiKeyError

router = APIRouter(prefix="/assistant", tags=["CURA AI Assistant"])


@router.get("/status", response_model=AssistantStatusResponse)
def assistant_status() -> AssistantStatusResponse:
    return AssistantStatusResponse(**get_assistant_status())


@router.post("/chat", response_model=AssistantChatResponse)
def chat_endpoint(
    body: AssistantChatRequest,
    store: CuraStore = Depends(get_store),
) -> AssistantChatResponse:
    try:
        result = chat_with_assistant(
            store,
            message=body.message,
            history=[t.model_dump() for t in body.history],
            user_role=body.user_role,
            patient_id=body.patient_id,
            current_page=body.current_page,
        )
        return AssistantChatResponse(**result)
    except MissingGeminiApiKeyError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail={"detail": str(exc), "error_code": exc.error_code},
        ) from exc
    except AssistantServiceError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail={"detail": str(exc), "error_code": exc.error_code},
        ) from exc
