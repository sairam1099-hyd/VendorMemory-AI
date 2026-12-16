"""Centralized threshold and validation rules for deterministic invoice checks."""

# Amount check: flag if current total differs by >20% from median of approved, non-exception invoices
AMOUNT_DEVIATION_RATIO = 0.20
AMOUNT_MIN_HISTORY_COUNT = 3

# Billing frequency check: flag if gap in days differs by >50% from median gap
FREQUENCY_DEVIATION_RATIO = 0.50
FREQUENCY_MIN_HISTORY_COUNT = 3

# Arithmetic tolerance (e.g. rounding difference in currency)
ARITHMETIC_TOLERANCE = 0.05

# File upload constraints
MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB
P0_ALLOWED_EXTENSIONS = (".pdf",)
P1_ALLOWED_EXTENSIONS = (".pdf", ".png", ".jpg", ".jpeg")

# Supplier fuzzy matching uncertainty band (0.0 - 1.0)
SUPPLIER_CERTAIN_MATCH_SCORE = 0.90
SUPPLIER_UNCERTAIN_MATCH_SCORE = 0.65
