"""Bank account extraction, HMAC-SHA256 hashing, and masking before LLM/Hindsight calls."""

import hashlib
import hmac
import re
from typing import Optional, Tuple

_BANK_PATTERNS = [
    re.compile(
        r"(?:account|a/c|acct|iban|bank\s*no\.?|remit\s*to)[^\n\r:]*[:\-#]?\s*([A-Z]{2}\d{2}[A-Z0-9]{8,28}|\*{2,}\d{4}|\d[\d\s\-]{6,22}\d)",
        re.IGNORECASE,
    ),
]


def normalize_account_digits(raw_account: str) -> str:
    """Strip spaces/hyphens so formatting variations hash identically."""
    return re.sub(r"[\s\-]", "", raw_account.strip().upper())


def extract_bank_account(text: str) -> Tuple[Optional[str], Optional[str]]:
    """Extract raw bank account token and last-4 digits from document text via deterministic regex."""
    for pattern in _BANK_PATTERNS:
        match = pattern.search(text)
        if match:
            cleaned = normalize_account_digits(match.group(1))
            if len(cleaned) >= 4:
                return cleaned, cleaned[-4:]
    return None, None


def hash_bank_account(raw_account: str, secret: str) -> str:
    """Compute a keyed HMAC-SHA256 digest; never store raw bank account numbers."""
    normalized = normalize_account_digits(raw_account)
    return hmac.new(
        secret.encode("utf-8"),
        normalized.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()


def mask_sensitive_bank_text(text: str) -> str:
    """Mask bank account numbers in untrusted invoice text before sending to LLM or Hindsight."""

    def _replace(match: re.Match[str]) -> str:
        full = match.group(0)
        token = match.group(1)
        cleaned = normalize_account_digits(token)
        last4 = cleaned[-4:] if len(cleaned) >= 4 else "XXXX"
        return full.replace(token, f"****{last4}")

    masked = text
    for pattern in _BANK_PATTERNS:
        masked = pattern.sub(_replace, masked)
    return masked


def sha256_bytes(content: bytes) -> str:
    """Hash uploaded file bytes for exact duplicate detection."""
    return hashlib.sha256(content).hexdigest()
