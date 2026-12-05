from __future__ import annotations

import json
import os
from pathlib import Path
import re
from typing import Any

from dotenv import dotenv_values

from app.config import get_settings

BACKEND_ENV_PATH = Path(__file__).resolve().parent.parent.parent / ".env"

DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite"
DEPRECATED_GEMINI_MODELS = {"gemini-1.5-flash", "gemini-1.5-pro", "gemini-2.0-flash", "gemini-2.5-flash"}
FALLBACK_GEMINI_MODELS: tuple[str, ...] = (
    "gemini-3.5-flash-lite",
    "gemini-3.5-flash",
    "gemini-3.6-flash",
)

ALLOWED_IMAGE_MIME_TYPES: dict[str, str] = {
    "image/jpeg": "image/jpeg",
    "image/jpg": "image/jpeg",
    "image/png": "image/png",
    "image/webp": "image/webp",
}

EXTENSION_MIME_MAP: dict[str, str] = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
}

OCR_EXTRACTION_PROMPT = (
    "You are an OCR transcription engine for Indian medical prescriptions and medicine strips/bottles. "
    "Inspect this image and extract ONLY the visible medicine brand names and/or active pharmaceutical salts. "
    "Do NOT recommend drugs, do NOT suggest swaps, do NOT calculate dosage changes, and do NOT invent medicines "
    "not visible in the image. "
    "Return strictly a JSON array of objects with keys: "
    "brand_name (string: Indian brand name or active salt printed/written on the prescription or strip), "
    "active_salt (string or null: generic active salt if visible), "
    "strength (string or null: strength such as '40 mg', '650 mg', '50 mcg' if visible), "
    "doses_per_day (integer: daily frequency such as OD=1, BD=2, TDS=3, default 1). "
    "If no legible medicines are present in the image, return an empty JSON array []."
)

_FENCE_RE = re.compile(r"^```(?:json)?\s*|\s*```$", re.IGNORECASE)
_FREQ_MAP = {"od": 1, "qd": 1, "hs": 1, "bd": 2, "bid": 2, "tds": 3, "tid": 3, "qid": 4}


class OcrServiceError(RuntimeError):
    """Base error for structured OCR service failures."""

    def __init__(self, message: str, *, error_code: str = "OCR_FAILED", status_code: int = 502):
        super().__init__(message)
        self.error_code = error_code
        self.status_code = status_code


class MissingGeminiApiKeyError(OcrServiceError):
    """Raised when GEMINI_API_KEY is missing from environment and backend/.env."""

    def __init__(
        self,
        message: str = (
            "GEMINI_API_KEY is missing. Add GEMINI_API_KEY to backend/.env "
            "to enable Gemini Vision prescription and medicine strip OCR."
        ),
    ):
        super().__init__(message, error_code="MISSING_GEMINI_API_KEY", status_code=503)


class OcrExtractionError(OcrServiceError):
    """Raised when Gemini Vision API returns an error or invalid payload."""

    def __init__(self, message: str):
        super().__init__(message, error_code="OCR_FAILED", status_code=502)


def resolve_image_mime_type(content_type: str | None, filename: str | None = None) -> str | None:
    """Validate and normalize an uploaded image MIME type to JPG, PNG, or WEBP."""
    ct = (content_type or "").split(";")[0].strip().lower()
    if ct in ALLOWED_IMAGE_MIME_TYPES:
        return ALLOWED_IMAGE_MIME_TYPES[ct]
    if ct and ct != "application/octet-stream":
        return None
    if filename:
        ext = Path(filename).suffix.lower()
        return EXTENSION_MIME_MAP.get(ext)
    return None


def _resolve_gemini_config() -> tuple[str, str]:
    """Read GEMINI_API_KEY and GEMINI_MODEL from environment or backend/.env."""
    settings = get_settings()
    env_vals: dict[str, str | None] = {}
    if BACKEND_ENV_PATH.exists():
        env_vals = dotenv_values(BACKEND_ENV_PATH)

    if "GEMINI_API_KEY" in os.environ:
        api_key = os.environ["GEMINI_API_KEY"].strip()
    else:
        api_key = (env_vals.get("GEMINI_API_KEY") or settings.gemini_api_key or "").strip()

    if "GEMINI_MODEL" in os.environ:
        model = os.environ["GEMINI_MODEL"].strip()
    else:
        model = (env_vals.get("GEMINI_MODEL") or settings.gemini_model or DEFAULT_GEMINI_MODEL).strip()

    if not model or model in DEPRECATED_GEMINI_MODELS:
        model = DEFAULT_GEMINI_MODEL

    return api_key, model


def _parse_doses_per_day(raw_value: Any) -> int:
    if isinstance(raw_value, bool) or raw_value is None:
        return 1
    if isinstance(raw_value, (int, float)):
        return max(1, min(12, int(raw_value)))
    text = str(raw_value).strip().lower()
    if text in _FREQ_MAP:
        return _FREQ_MAP[text]
    match = re.search(r"\d+", text)
    if match:
        return max(1, min(12, int(match.group(0))))
    return 1


def _parse_ocr_response_text(raw_text: str) -> list[dict[str, Any]]:
    text = _FENCE_RE.sub("", (raw_text or "").strip()).strip()
    if not text:
        return []
    try:
        parsed = json.loads(text)
    except json.JSONDecodeError as exc:
        # Attempt to salvage a JSON array embedded inside prose
        array_match = re.search(r"\[.*\]", text, re.DOTALL)
        if not array_match:
            raise OcrExtractionError("Gemini Vision returned non-JSON OCR output.") from exc
        try:
            parsed = json.loads(array_match.group(0))
        except json.JSONDecodeError as inner_exc:
            raise OcrExtractionError("Gemini Vision returned malformed JSON OCR output.") from inner_exc

    if isinstance(parsed, dict):
        for key in ("medications", "drugs", "items", "medicines"):
            if isinstance(parsed.get(key), list):
                parsed = parsed[key]
                break
    if not isinstance(parsed, list):
        return []

    cleaned: list[dict[str, Any]] = []
    seen: set[tuple[str, str]] = set()
    for item in parsed:
        if isinstance(item, str):
            name = item.strip()
            if not name:
                continue
            entry = {
                "brand_name": name,
                "active_salt": None,
                "strength": None,
                "doses_per_day": 1,
            }
        elif isinstance(item, dict):
            raw_brand = item.get("brand_name") or item.get("name") or item.get("drug_name") or item.get("active_salt")
            if not raw_brand or not str(raw_brand).strip():
                continue
            active_salt = item.get("active_salt") or item.get("salt")
            strength = item.get("strength") or item.get("dosage")
            entry = {
                "brand_name": str(raw_brand).strip(),
                "active_salt": str(active_salt).strip() if active_salt else None,
                "strength": str(strength).strip() if strength else None,
                "doses_per_day": _parse_doses_per_day(item.get("doses_per_day")),
            }
        else:
            continue

        dedupe_key = (entry["brand_name"].lower(), (entry["active_salt"] or "").lower())
        if dedupe_key in seen:
            continue
        seen.add(dedupe_key)
        cleaned.append(entry)
    return cleaned


def _call_gemini_vision(
    *,
    api_key: str,
    model: str,
    image_bytes: bytes,
    mime_type: str,
) -> str:
    from google import genai
    from google.genai import types

    client = genai.Client(api_key=api_key)
    candidates: list[str] = []
    for candidate in (model, *FALLBACK_GEMINI_MODELS):
        if candidate and candidate not in candidates:
            candidates.append(candidate)

    last_exc: Exception | None = None
    for candidate_model in candidates:
        try:
            response = client.models.generate_content(
                model=candidate_model,
                contents=[
                    types.Part.from_bytes(data=image_bytes, mime_type=mime_type),
                    OCR_EXTRACTION_PROMPT,
                ],
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                ),
            )
            return (response.text or "[]").strip()
        except Exception as exc:
            last_exc = exc
            err_text = str(exc).upper()
            if "404" in err_text or "NOT_FOUND" in err_text or "NO LONGER AVAILABLE" in err_text:
                continue
            raise

    assert last_exc is not None
    raise last_exc


def extract_medications_from_image(
    image_bytes: bytes,
    mime_type: str = "image/jpeg",
) -> tuple[list[dict[str, Any]], bool]:
    """Extract medications from prescription or medicine strip image via Gemini Vision OCR.

    Returns (extracted_items, used_mock_fallback). Always raises MissingGeminiApiKeyError when
    GEMINI_API_KEY is unset so callers receive a clear structured error.
    """
    normalized_mime = resolve_image_mime_type(mime_type)
    if not normalized_mime:
        raise OcrServiceError(
            "Unsupported image format. Please upload a JPG, PNG, or WEBP image.",
            error_code="INVALID_IMAGE_TYPE",
            status_code=400,
        )

    api_key, model = _resolve_gemini_config()
    if not api_key:
        raise MissingGeminiApiKeyError()

    try:
        raw_text = _call_gemini_vision(
            api_key=api_key,
            model=model,
            image_bytes=image_bytes,
            mime_type=normalized_mime,
        )
    except OcrServiceError:
        raise
    except Exception as exc:
        raise OcrExtractionError(f"Gemini Vision API request failed: {exc}") from exc

    cleaned = _parse_ocr_response_text(raw_text)
    return cleaned, False
