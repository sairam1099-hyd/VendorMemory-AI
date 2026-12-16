"""Pydantic schemas for extracted invoices, alerts, recalled limits, and review actions."""

from enum import Enum
from typing import List, Optional
from pydantic import BaseModel, Field


class ReviewStatus(str, Enum):
    PENDING_REVIEW = "Pending Review"
    VERIFICATION_REQUIRED = "Verification Required"
    MORE_INFO_REQUIRED = "More Information Required"
    APPROVED = "Approved"
    REJECTED = "Rejected"


class AlertSeverity(str, Enum):
    INFO = "Info"
    WARNING = "Warning"
    CRITICAL = "Critical"


class LineItemSchema(BaseModel):
    description: str
    charge_type: str = "standard"
    amount: Optional[float] = None


class ExtractedInvoiceFields(BaseModel):
    """Structured output schema for LLM extraction (missing values stay null)."""

    supplier_name: Optional[str] = None
    invoice_number: Optional[str] = None
    invoice_date: Optional[str] = None
    due_date: Optional[str] = None
    currency: Optional[str] = None
    payment_terms: Optional[str] = None
    subtotal: Optional[float] = None
    tax_amount: Optional[float] = None
    total_amount: Optional[float] = None
    line_items: List[LineItemSchema] = Field(default_factory=list)


class DeterministicAlert(BaseModel):
    title: str
    category: str
    severity: AlertSeverity
    current_value: str
    previous_verified_value: str
    evidence: str
    recommended_action: str


class RecalledExceptionLimit(BaseModel):
    charge_type: str
    max_approved_amount: float
    reason: str
    approved_date: Optional[str] = None
    reviewer: Optional[str] = None


class SupplierHistoryContext(BaseModel):
    """Exact SQLite baseline facts used for deterministic comparison checks."""

    supplier_id: Optional[int] = None
    supplier_name: Optional[str] = None
    approved_non_exception_amounts: List[float] = Field(default_factory=list)
    approved_invoice_dates: List[str] = Field(default_factory=list)
    verified_payment_terms: Optional[str] = None
    verified_currency: Optional[str] = None
    verified_bank_last4: Optional[str] = None
    verified_bank_hash: Optional[str] = None
    earlier_same_number_invoice_id: Optional[int] = None
    earlier_same_number_date: Optional[str] = None


class InvoiceComparisonInput(BaseModel):
    invoice_number: Optional[str] = None
    invoice_date: Optional[str] = None
    due_date: Optional[str] = None
    currency: Optional[str] = None
    payment_terms: Optional[str] = None
    subtotal: Optional[float] = None
    tax_amount: Optional[float] = None
    total_amount: Optional[float] = None
    bank_last4: Optional[str] = None
    bank_hash: Optional[str] = None
    line_items: List[LineItemSchema] = Field(default_factory=list)
