from __future__ import annotations

import json
from typing import Any

from app.config import get_settings

OCR_EXTRACTION_PROMPT = (
    "You are an OCR transcription engine for Indian medical prescriptions. "
    "Extract ONLY the listed medicines from this image. "
    "Do NOT recommend drugs, do NOT suggest swaps, and do NOT calculate dosage changes. "
    "Return strictly a JSON array of objects with keys: "
    "brand_name (string), active_salt (string or null), strength (string or null), doses_per_day (integer, default 1)."
)

MOCK_OCR_FALLBACK_ITEMS: list[dict[str, Any]] = [
    {
        "brand_name": "Telmikind 40",
        "active_salt": "Telmisartan",
        "strength": "40 mg",
        "doses_per_day": 1,
    },
    {
        "brand_name": "Jan Aushadhi Levothyroxine 50mcg",
        "active_salt": "Levothyroxine Sodium",
        "strength": "50 mcg",
        "doses_per_day": 1,
    },
]


def extract_medications_from_image(
    image_bytes: bytes,
    mime_type: str = "image/jpeg",
) -> tuple[list[dict[str, Any]], bool]:
    """Extract medications from prescription photo via Gemini Vision OCR only.

    Returns (extracted_items, used_mock_fallback).
    """
    settings = get_settings()

    if not settings.gemini_api_key.strip():
        if settings.ocr_mock_fallback:
            # shortcut: deterministic sample OCR extraction when GEMINI_API_KEY is unset for offline demos
            return list(MOCK_OCR_FALLBACK_ITEMS), True
        raise RuntimeError("GEMINI_API_KEY is not configured and OCR_MOCK_FALLBACK is disabled.")

    from google import genai
    from google.genai import types

    client = genai.Client(api_key=settings.gemini_api_key)
    response = client.models.generate_content(
        model=settings.gemini_model,
        contents=[
            types.Part.from_bytes(data=image_bytes, mime_type=mime_type),
            OCR_EXTRACTION_PROMPT,
        ],
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            temperature=0.0,
        ),
    )

    raw_text = (response.text or "[]").strip()
    parsed = json.loads(raw_text)
    if isinstance(parsed, dict) and "medications" in parsed:
        parsed = parsed["medications"]
    if not isinstance(parsed, list):
        parsed = []

    cleaned: list[dict[str, Any]] = []
    for item in parsed:
        if not isinstance(item, dict) or not item.get("brand_name"):
            continue
        cleaned.append(
            {
                "brand_name": str(item["brand_name"]).strip(),
                "active_salt": str(item["active_salt"]).strip() if item.get("active_salt") else None,
                "strength": str(item["strength"]).strip() if item.get("strength") else None,
                "doses_per_day": max(1, int(item.get("doses_per_day") or 1)),
            }
        )
    return cleaned, False
