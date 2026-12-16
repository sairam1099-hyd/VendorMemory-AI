# VendorMemory AI — Hackathon Demo Script (Scenarios A–F)

## 1. Reset & Seed Before Demo
```powershell
.venv\Scripts\python.exe backend\seed_demo.py --reset
```
This resets only demo SQLite data and demo Hindsight banks (`vendormemory-demo__*`), generates 8 synthetic PDFs in `sample_invoices/`, and retains verified baseline history for **ABC Technologies** and **Sharma Traders** into Vectorize Hindsight Cloud.

## 2. Main Demo Flow (Scenario F — Sharma Traders Freight Exception)
1. Open **Upload & Review** (`http://localhost:5173/`).
2. Upload `sample_invoices/scenario_f1_sharma_freight_4500.pdf` (₹22,500 total including ₹4,500 freight).
3. Toggle **Memory OFF** vs **Memory ON**:
   - **Memory OFF:** Shows only current-invoice completeness & arithmetic.
   - **Memory ON:** Recalls Sharma Traders' ₹18,000 baseline from Hindsight and flags `+25%` amount deviation.
4. Click **Approve as Exception**, enter:
   - Charge Type: `freight`
   - Max Approved: `5000`
   - Reason: `freight billed separately, approved up to ₹5,000`
   - Confirm & Retain to Hindsight.
5. Open **Memory Center** to show the 4-zone Retain log (`New Data`, `Recalled Memory`, `AI Explanation`, `Human Outcome`).
6. Upload `sample_invoices/scenario_f2_sharma_freight_4800.pdf` (₹22,800 total, ₹4,800 freight):
   - Still flagged for amount deviation, AND Hindsight recalls the ₹5,000 freight cap and recommends approval!
7. Upload `sample_invoices/scenario_f3_sharma_freight_12000.pdf` (₹30,000 total, ₹12,000 freight):
   - Flagged as **Exception Limit Exceeded** (₹12,000 > ₹5,000 recalled cap). Human always decides.

## 3. Additional Scenarios (A–E)
- **Scenario A (`scenario_a_abc_immediate.pdf`):** Flags Payment Terms (`Immediate` vs `Net 30`), not amount.
- **Scenario B (`scenario_b_abc_bank_change.pdf`):** Flags **Critical Bank Account Change** (`****9044` vs verified `****7732`); approval is locked until independent contact verification is recorded.
- **Scenario C (`scenario_c_abc_repeated_number.pdf`):** Uploading `scenario_a` twice is blocked (409 identical hash); uploading `scenario_c` (different PDF, same invoice number `ABC-8790`) saves and warns linking to the earlier record.
- **Scenario D (`scenario_d_new_supplier.pdf`):** New supplier (`Kiran Print Works`) reports *"Insufficient supplier history to establish a normal pattern"* and leaves missing Due Date as `null`.
- **Scenario E (`scenario_e_abc_net15.pdf`):** Go to **Suppliers -> ABC Technologies**, record a verified terms change to `Net 15`, then upload `scenario_e` — not flagged, while old `Net 30` history remains preserved in Hindsight.
