"""Step 1 Verification Script: real Hindsight retain & recall (across separate runs),
supplier bank isolation, and strict JSON extraction from the LLM.
"""

import json
import os
import subprocess
import sys
import uuid
from pathlib import Path
from dotenv import load_dotenv
from hindsight_client import Hindsight
from hindsight_client_api.exceptions import NotFoundException
from pydantic import BaseModel


class SampleExtraction(BaseModel):
    supplier_name: str
    invoice_number: str
    total_amount: float
    currency: str


def _get_hindsight_client() -> Hindsight:
    api_key = os.getenv("HINDSIGHT_API_KEY", "").strip()
    base_url = os.getenv("HINDSIGHT_BASE_URL", "https://api.hindsight.vectorize.io").strip()
    if not api_key:
        raise RuntimeError("HINDSIGHT_API_KEY is missing in .env")
    return Hindsight(base_url=base_url, api_key=api_key)


def _close_quietly(client: Hindsight) -> None:
    close_fn = getattr(client, "close", None)
    if callable(close_fn):
        try:
            close_fn()
        except Exception:
            pass


def step_retain(bank_a: str, bank_b: str) -> None:
    client = _get_hindsight_client()
    try:
        resp_a = client.retain(
            bank_id=bank_a,
            content=(
                "Supplier Alpha verified terms: Net 30, bank ending 4821. "
                "Approved exception: freight billed separately, approved up to 5000 INR."
            ),
            tags=["verification-test"],
            metadata={"source": "verify_connections.py", "status": "approved_exception"},
        )
        resp_b = client.retain(
            bank_id=bank_b,
            content="Supplier Beta verified terms: Net 45, office stationery only, bank ending 1109.",
            tags=["verification-test"],
            metadata={"source": "verify_connections.py", "status": "approved"},
        )
        print(
            f"[Hindsight Retain] bank_a={bank_a} success={getattr(resp_a, 'success', True)}; "
            f"bank_b={bank_b} success={getattr(resp_b, 'success', True)}"
        )
    finally:
        _close_quietly(client)


def step_recall_and_isolation(bank_a: str, bank_b: str, bank_missing: str) -> None:
    client = _get_hindsight_client()
    try:
        recall_a = client.recall(bank_id=bank_a, query="What is the freight exception limit?")
        recall_b = client.recall(bank_id=bank_b, query="What is the freight exception limit?")

        results_a = getattr(recall_a, "results", []) or []
        results_b = getattr(recall_b, "results", []) or []

        texts_a = [getattr(item, "text", str(item)) for item in results_a]
        texts_b = [getattr(item, "text", str(item)) for item in results_b]

        print(f"[Hindsight Recall] Bank A recalled {len(results_a)} item(s); Bank B recalled {len(results_b)} item(s).")
        for t in texts_a[:2]:
            print(f"  - Bank A fact: {t[:140]}")

        if not any("5000" in t or "freight" in t.lower() for t in texts_a):
            raise RuntimeError("Hindsight retain/recall did not return the retained freight fact for Bank A")
        if any("Alpha" in t or "5000" in t or "4821" in t for t in texts_b):
            raise RuntimeError("Hindsight supplier isolation check failed: Bank B saw Bank A data")

        missing_404 = False
        try:
            client.recall(bank_id=bank_missing, query="Any history?")
        except NotFoundException:
            missing_404 = True
        print(f"[Hindsight New Bank Check] Uncreated bank returned 404 NotFoundException={missing_404}")
    finally:
        for bank in (bank_a, bank_b):
            try:
                client.delete_bank(bank_id=bank)
            except Exception:
                pass
        _close_quietly(client)


def verify_llm_json() -> None:
    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    gemini_model = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()

    if not gemini_key:
        raise RuntimeError("GEMINI_API_KEY is missing in .env")

    from google import genai

    client = genai.Client(api_key=gemini_key)
    prompt = (
        "Extract JSON from this masked invoice snippet: "
        "Sharma Traders, Invoice ST-900, Total INR 18000.00."
    )
    response = client.models.generate_content(
        model=gemini_model,
        contents=prompt,
        config={
            "response_mime_type": "application/json",
            "response_schema": SampleExtraction,
        },
    )
    parsed = SampleExtraction.model_validate_json(response.text)
    print(f"[Gemini JSON] Verified model={gemini_model}: {json.dumps(parsed.model_dump())}")


def main() -> int:
    load_dotenv(Path(".env"))

    if len(sys.argv) >= 4 and sys.argv[1] == "--retain":
        step_retain(sys.argv[2], sys.argv[3])
        return 0
    if len(sys.argv) >= 5 and sys.argv[1] == "--recall":
        step_recall_and_isolation(sys.argv[2], sys.argv[3], sys.argv[4])
        return 0

    run_id = uuid.uuid4().hex[:8]
    prefix = os.getenv("HINDSIGHT_BANK_PREFIX", "vendormemory-demo").strip()
    bank_a = f"{prefix}__verify-a-{run_id}"
    bank_b = f"{prefix}__verify-b-{run_id}"
    bank_missing = f"{prefix}__verify-missing-{run_id}"

    try:
        subprocess.run([sys.executable, __file__, "--retain", bank_a, bank_b], check=True)
        subprocess.run([sys.executable, __file__, "--recall", bank_a, bank_b, bank_missing], check=True)
        verify_llm_json()
        print("ALL STEP 1 LIVE CHECKS PASSED.")
        return 0
    except Exception as exc:
        print(f"VERIFICATION FAILED: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
