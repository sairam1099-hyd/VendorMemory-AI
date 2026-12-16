"""Step 1 Verification Script: real Hindsight retain/recall, bank isolation, and LLM JSON output."""

import json
import os
import sys
import uuid
from pathlib import Path
from dotenv import load_dotenv
from pydantic import BaseModel


class SampleExtraction(BaseModel):
    supplier_name: str
    invoice_number: str
    total_amount: float
    currency: str


def verify_hindsight() -> None:
    from hindsight_client import Hindsight

    api_key = os.getenv("HINDSIGHT_API_KEY", "").strip()
    base_url = os.getenv("HINDSIGHT_BASE_URL", "https://api.hindsight.vectorize.io").strip()
    prefix = os.getenv("HINDSIGHT_BANK_PREFIX", "vendormemory-demo").strip()

    if not api_key:
        raise RuntimeError("HINDSIGHT_API_KEY is missing in .env")

    client = Hindsight(base_url=base_url, api_key=api_key)
    run_id = uuid.uuid4().hex[:8]
    bank_a = f"{prefix}__verify-a-{run_id}"
    bank_b = f"{prefix}__verify-b-{run_id}"

    try:
        client.retain(
            bank_id=bank_a,
            content="Supplier Alpha verified terms: Net 30, bank ending 4821, freight approved up to 5000 INR.",
            tags=["verification-test"],
            metadata={"source": "verify_connections.py"},
        )
        recall_a = client.recall(bank_id=bank_a, query="What is the freight exception limit?")
        recall_b = client.recall(bank_id=bank_b, query="What is the freight exception limit?")

        results_a = getattr(recall_a, "results", []) or []
        results_b = getattr(recall_b, "results", []) or []

        print(f"[Hindsight] Bank A recalled {len(results_a)} item(s); Bank B recalled {len(results_b)} item(s).")
        if len(results_a) == 0:
            raise RuntimeError("Hindsight retain/recall returned 0 results for Bank A")
        if len(results_b) != 0:
            raise RuntimeError("Hindsight supplier isolation check failed: Bank B saw Bank A data")
    finally:
        for bank in (bank_a, bank_b):
            try:
                client.delete_bank(bank_id=bank)
            except Exception:
                pass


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
    try:
        verify_hindsight()
        verify_llm_json()
        print("ALL STEP 1 LIVE CHECKS PASSED.")
        return 0
    except Exception as exc:
        print(f"VERIFICATION FAILED: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
