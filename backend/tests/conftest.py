import sys
from pathlib import Path
import pytest
from fastapi.testclient import TestClient

BACKEND_ROOT = Path(__file__).resolve().parent.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.db import CuraStore, set_store
from app.main import app


RAMESH_ID = "11111111-1111-1111-1111-111111111111"
MEENAKSHI_ID = "22222222-2222-2222-2222-222222222222"


@pytest.fixture()
def client():
    fresh_store = CuraStore(use_supabase=False)
    set_store(fresh_store)
    with TestClient(app) as tc:
        yield tc
    set_store(None)
