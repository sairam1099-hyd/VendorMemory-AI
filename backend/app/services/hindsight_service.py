"""Vectorize Hindsight Cloud integration: isolated per-supplier memory retain and recall."""

import re
from typing import List, Optional, Tuple
from hindsight_client import Hindsight
from hindsight_client_api.exceptions import NotFoundException

from app.core.config import Settings
from app.schemas.invoice import RecalledExceptionLimit


class HindsightRecallResult:
    def __init__(
        self,
        succeeded: bool,
        facts: List[dict],
        limits: List[RecalledExceptionLimit],
        error_message: Optional[str] = None,
    ) -> None:
        self.succeeded = succeeded
        self.facts = facts
        self.limits = limits
        self.error_message = error_message


def supplier_bank_id(settings: Settings, normalized_supplier: str) -> str:
    return f"{settings.hindsight_bank_prefix}__{normalized_supplier}"


def _close_client(client: Hindsight) -> None:
    close_fn = getattr(client, "close", None)
    if callable(close_fn):
        try:
            close_fn()
        except Exception:
            pass


def _make_client(settings: Settings) -> Hindsight:
    if not settings.hindsight_api_key:
        raise RuntimeError("HINDSIGHT_API_KEY is not configured")
    return Hindsight(base_url=settings.hindsight_base_url, api_key=settings.hindsight_api_key)


_CAP_PATTERN = re.compile(
    r"APPROVED_EXCEPTION\s*\|\s*charge_type=([a-zA-Z0-9_\-]+)\s*\|\s*max_approved_amount=([0-9]+(?:\.[0-9]+)?)\s*\|\s*reason=([^|\n]+)",
    re.IGNORECASE,
)
_NL_CAP_PATTERN = re.compile(
    r"approved exception[^.\n]*?(freight|surcharge|[a-z]+)[^.\n]*?up to[^0-9]*([0-9,]+(?:\.[0-9]+)?)",
    re.IGNORECASE,
)


def parse_exception_limits_from_facts(facts: List[dict]) -> List[RecalledExceptionLimit]:
    """Extract structured exception caps from recalled Hindsight memory text/metadata."""
    limits: List[RecalledExceptionLimit] = []
    seen = set()

    for fact in facts:
        text = fact.get("text", "") or ""
        meta = fact.get("metadata") or {}

        if isinstance(meta, dict) and meta.get("status") == "approved_exception":
            charge_type = str(meta.get("charge_type", "")).strip().lower()
            max_amt_raw = meta.get("max_approved_amount")
            reason = str(meta.get("reason", text)).strip()
            if charge_type and max_amt_raw is not None:
                try:
                    max_amt = float(max_amt_raw)
                    key = (charge_type, max_amt)
                    if key not in seen:
                        seen.add(key)
                        limits.append(
                            RecalledExceptionLimit(
                                charge_type=charge_type,
                                max_approved_amount=max_amt,
                                reason=reason,
                                approved_date=meta.get("date"),
                                reviewer=meta.get("reviewer"),
                            )
                        )
                        continue
                except (TypeError, ValueError):
                    pass

        match = _CAP_PATTERN.search(text)
        if match:
            charge_type = match.group(1).strip().lower()
            max_amt = float(match.group(2))
            reason = match.group(3).strip()
            key = (charge_type, max_amt)
            if key not in seen:
                seen.add(key)
                limits.append(
                    RecalledExceptionLimit(
                        charge_type=charge_type,
                        max_approved_amount=max_amt,
                        reason=reason,
                    )
                )
            continue

        nl_match = _NL_CAP_PATTERN.search(text)
        if nl_match:
            charge_type = nl_match.group(1).strip().lower()
            max_amt = float(nl_match.group(2).replace(",", ""))
            key = (charge_type, max_amt)
            if key not in seen:
                seen.add(key)
                limits.append(
                    RecalledExceptionLimit(
                        charge_type=charge_type,
                        max_approved_amount=max_amt,
                        reason=text,
                    )
                )

    return limits


def retain_fact(
    settings: Settings,
    bank_id: str,
    content: str,
    tags: List[str],
    metadata: dict,
    document_id: Optional[str] = None,
) -> Tuple[bool, Optional[str]]:
    """Retain a verified supplier fact or human decision into Hindsight Cloud."""
    try:
        client = _make_client(settings)
    except Exception as exc:
        return False, str(exc)

    try:
        clean_meta = {str(k): str(v) for k, v in metadata.items() if v is not None}
        client.retain(
            bank_id=bank_id,
            content=content,
            tags=tags,
            metadata=clean_meta,
            document_id=document_id,
        )
        return True, None
    except Exception as exc:
        return False, str(exc)
    finally:
        _close_client(client)


def recall_supplier_memory(
    settings: Settings,
    bank_id: str,
    query: str,
) -> HindsightRecallResult:
    """Recall facts for a supplier bank. Returns empty list cleanly if bank does not exist yet (404)."""
    try:
        client = _make_client(settings)
    except Exception as exc:
        return HindsightRecallResult(succeeded=False, facts=[], limits=[], error_message=str(exc))

    try:
        resp = client.recall(bank_id=bank_id, query=query)
        raw_results = getattr(resp, "results", []) or []
        facts: List[dict] = []
        for item in raw_results:
            facts.append(
                {
                    "text": getattr(item, "text", str(item)),
                    "type": getattr(item, "type", "world"),
                    "tags": getattr(item, "tags", []) or [],
                    "metadata": getattr(item, "metadata", {}) or {},
                    "occurred_start": str(getattr(item, "occurred_start", "") or ""),
                }
            )
        limits = parse_exception_limits_from_facts(facts)
        return HindsightRecallResult(succeeded=True, facts=facts, limits=limits)
    except NotFoundException:
        # New supplier with no retained memories yet
        return HindsightRecallResult(succeeded=True, facts=[], limits=[])
    except Exception as exc:
        return HindsightRecallResult(succeeded=False, facts=[], limits=[], error_message=str(exc))
    finally:
        _close_client(client)


def reflect_supplier_memory(
    settings: Settings,
    bank_id: str,
    query: str,
) -> Tuple[bool, str, Optional[str]]:
    """Run Hindsight reflect on a supplier bank (used in P1 Memory Center)."""
    try:
        client = _make_client(settings)
    except Exception as exc:
        return False, "", str(exc)

    try:
        resp = client.reflect(bank_id=bank_id, query=query)
        text = getattr(resp, "text", "") or str(resp)
        return True, text, None
    except NotFoundException:
        return True, "No retained memories exist yet for this supplier.", None
    except Exception as exc:
        return False, "", str(exc)
    finally:
        _close_client(client)


def delete_supplier_bank(settings: Settings, bank_id: str) -> bool:
    """Delete a demo memory bank safely during reset (only banks with demo prefix)."""
    if not bank_id.startswith(f"{settings.hindsight_bank_prefix}__"):
        raise ValueError(f"Refusing to delete non-demo Hindsight bank: {bank_id}")
    client = _make_client(settings)
    try:
        client.delete_bank(bank_id=bank_id)
        return True
    except NotFoundException:
        return True
    finally:
        _close_client(client)
