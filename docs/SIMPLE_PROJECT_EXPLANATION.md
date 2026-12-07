# Simple Project Explanation — Presentation & Viva Guide
# සරල ව්‍යාපෘති පැහැදිලි කිරීම (Sinhala + English)

මෙය ඔබේ විශ්වවිද්‍යා ඉදිරිපත් කිරීමට (presentation) සහ විවාදයට (viva) සූදානම් වීමට උදව් වන
සරල මාර්ගෝපදේශයයි. This file mixes simple Sinhala and English with practical examples,
based ONLY on the actual implementation in this repository.

---

## 1. Project introduction — ව්‍යාපෘති හැඳින්වීම

**English:** FixFlow is an AI-powered repair shop management system. It manages
customers, devices, repair jobs, inventory, POS sales, invoices, payments,
warranties and reports — with AI help for fault diagnosis, repair cost estimation
and repair time estimation.

**සිංහල:** FixFlow කියන්නේ AI භාවිතා කරන අලුත්වැඩියා සේවා කළමනාකරණ පද්ධතියක් (repair shop
management system). ගනුදෙනුකරුවන්, උපාංග (devices), අලුත්වැඩියා රැකියා (repair jobs),
තොග (inventory), POS විකුණුම්, ඉන්වොයිසි, ගෙවීම්, වගකීම් (warranties) සහ වාර්තා කළමනාකරණය
කරනවා. දෝෂ හඳුනාගැනීමට, අලුත්වැඩියා පිරිවැය ඇස්තමේන්තු කිරීමට සහ කාලය ඇස්තමේන්තු කිරීමට AI
උදව් වේ.

## 2. Project aim — අරමුණ

**English:** Replace the manual notebook/spreadsheet workflow of small repair shops
with one shared, persistent, role-based system that never loses records.

**සිංහල:** කුඩා අලුත්වැඩියා නිවාසවල අත්පොත්/Excel ක්‍රමය වෙනුවට, දත්ත නැති නොවන, භූමිකා
(role) අනුව පාලනය වන එක් පද්ධතියක් නිර්මාණය කිරීම.

## 3. Main features — ප්‍රධාන විශේෂාංග

| Feature | සිංහල නම | Where (code) |
|---------|----------|--------------|
| Login (JWT) | පිවිසුම | `frontend/src/pages/LoginPage.tsx` |
| Dashboard | පාලක පුවරුව | `frontend/src/pages/DashboardPage.tsx` |
| Repair management | අලුත්වැඩියා කළමනාකරණය | `frontend/src/pages/RepairIntakePage.tsx` |
| Technician allocation | තාක්ෂණ විශේෂඥ පැතිරීම | `frontend/src/services/repairService.ts` |
| AI diagnosis | AI දෝෂ හඳුනාගැනීම | `ai/app.py` |
| Cost/time prediction | පිරිවැය/කාල ඇස්තමේන්තු | `ai/cost_prediction.py`, `ai/time_prediction.py` |
| POS | විකුණුම් ලක්ෂ්‍යය | `frontend/src/pages/POSPage.tsx` |
| Inventory | තොග කළමනාකරණය | `frontend/src/pages/InventoryPage.tsx` |
| Invoices & payments | ඉන්වොයිසි සහ ගෙවීම් | `frontend/src/pages/InvoicesPage.tsx` |
| Customer portal | ගනුදෙනුකරු ද්වාරය | `frontend/src/pages/PortalPage.tsx` |
| Reports | වාර්තා | `frontend/src/pages/ReportsPage.tsx` |

## 4. Technology stack — තාක්ෂණික සැකසුම

**English:** Frontend = React.js · Backend = Node.js (Express) · Database = MySQL ·
AI/ML = Python (scikit-learn) · Communication = REST API · Authentication = JWT ·
Architecture = Three-Layer.

**සිංහල මතක තබා ගන්න ආකාරය:** "React ඉදිරිපස (frontend), Node.js පසුපස (backend),
MySQL දත්ත ගබඩාව (database), Python AI (machine learning). ඒවා සම්බන්ධ වෙන්නේ REST API
එකක් හරහා, ආරක්ෂාව JWT එකෙන්."

## 5. Three-layer architecture — තුන් ස්තර ගෘහනිර්මාණය

```
Presentation  → React.js   (frontend/)      — පරිශීලකයා දකින දේ
Business      → Node.js    (backend/)       — ව්‍යාපාරික නීති, REST API, JWT
Data          → MySQL      (database/)      — සියලු දත්ත ගබඩා වීම
```

**Viva tip:** "Frontend එක database එකට කෙලින්ම සම්බන්ධ වෙන්නේ නෑ — හැම දෙයක්ම යන්නේ
Node.js REST API එක හරහා." (The frontend never connects to MySQL directly.)

## 6. Frontend explanation — ඉදිරිපස පැහැදිලි කිරීම

React components එකක් එකක් ලෙස pages ලෙස තියෙනවා (`frontend/src/pages/` —
InventoryPage.tsx, POSPage.tsx...). State එකක් (store.tsx) තියෙනවා; ඒක මගින්
සියලු pages දත්ත බෙදා ගනී. භූමිකා (roles) අනුව menu එක වෙනස් වේ
(`frontend/src/app/navigation.ts`).

## 7. Backend explanation — පසුපස පැහැදිලි කිරීම

Node.js + Express මගින් REST API එකක් හදලා තියෙනවා (`backend/src/routes/`).
`server.ts` එකෙන් start වෙනවා. Routes: `/api/auth/login`, `/api/state`,
`/api/fn/:name`, `/api/ai/...`. Business workflows තියෙන්නේ
`backend/src/database/stateSyncService.ts` සහ frontend services එකේ.

## 8. MySQL + SQL — දත්ත ගබඩාව

Database නම: **`fixflow_demo`** — tables 31ක්. එක් එක් record එකක් row එකක් ලෙස
ගබඩා වෙනවා (`database/schema/schema.sql` බලන්න). SQL: `CREATE TABLE`,
`INSERT`, `SELECT`, `UPDATE` පමණයි — destructive SQL (DROP/TRUNCATE) නෑ.
Demo data: `database/demo-data/seedDemoData.ts` (records 343ක්).

**Relationships (සම්බන්ධතා):** customer → devices → repairs → invoices → payments;
products → inventory_balances → stock_movements; sales → invoices → payments.

## 9. Python ML explanation — යන්ත්‍ර ඉගෙනීම

**Algorithm: Random Forest** (decision trees ගොඩක් එකතු කිරීම — "බහුතර ඡන්දය").
Models 3ක්:

1. **Fault classification** (RandomForestClassifier) — symptom එකක් දුන්නාම
   දෝෂ වර්ගය කියනවා (battery, display, motherboard...). Accuracy: 0.592.
2. **Cost prediction** (RandomForestRegressor) — අලුත්වැඩියා පිරිවැය LKR වලින්.
   MAE ≈ 2,570 LKR, R² = 0.94.
3. **Time prediction** (RandomForestRegressor) — අලුත්වැඩියා කාලය පැය වලින්.
   MAE ≈ 0.35 පැය, R² = 0.96.

Training data **synthetic** (generated) — මේක විවාදයේදී අනිවාර්යයෙන් කියන්න:
"Training data එක synthetic වුණත්, real repair history එකෙන් retrain කරන්න පුළුවන්
ආකාරයට pipeline එක හදලා තියෙනවා."

Workflow: `ai/datasets/` (data) → `ai/training/` (train) → `ai/models/` (saved
models) → `ai/*_prediction.py` (predict) → `ai/app.py` (API) → Node.js → React UI.

## 10. AI chatbot — chatbot එක

AI Assistant page එකේ chat කරන්න පුළුවන්. Node.js backend එක Python service එකට
කතා කරලා reply එකක් ගේනවා; chat history එක MySQL එකේ ගබඩා වෙනවා (`ai_chat_messages`).

## 11. Technician allocation — තාක්ෂණ විශේෂඥ පැතිරීම

**English:** `repairTechnicianSuggestions()` in
`frontend/src/services/repairService.ts` scores technicians on: skills &
specialization match, branch, availability, and current workload (open repair
jobs). The manager sees the ranked list and assigns.

**සිංහල:** technician කෙනෙකුගේ නිපුණතා (skills), ශාඛාව (branch), නිදහස් භාවය
(availability), සහ දැනට ඇති වැඩ ප්‍රමාණය (workload) බලලා score කරනවා. ඊට පස්සේ manager
තීරණය කරනවා.

## 12. REST API + JWT — සරලව

**REST API:** frontend එක `fetch()` එකෙන් HTTP request එකක් යවනවා
(උදා: `POST /api/auth/login`). Backend එක JSON response එකක් එවනවා.

**JWT:** login වෙලා token එකක් ගන්නවා (HS256 signature, දින 7ක් වලංගු). ඊට පස්සේ හැම
request එකකම `Authorization: Bearer <token>` දානවා. Passwords bcrypt hash ලෙස
ගබඩා වෙනවා — plain text නෙමෙයි.

## 13. Complete repair workflow — සම්පූර්ණ අලුත්වැඩියා ක්‍රියාවලිය

Customer එනවා → New Repair form එකේ ලියනවා → AI diagnosis බලනවා → estimate
එකක් හදනවා → customer approve කරනවා (portal එකෙන්) → technician වැඩ කරනවා →
invoice එකක් හදනවා → payment එක ගන්නවා → device භාර දෙනවා. හැම පියවරක්ම MySQL එකේ
save වෙනවා.

---

## Potential viva questions & short answers — විවාද ප්‍රශ්න

**Q: Why React.js?**
A: Component-based UI, fast state updates, and it is the required frontend
technology in the proposal. Our UI is React 19 with TypeScript.

**Q: Why MySQL and not MongoDB?**
A: The proposal requires MySQL, and repair-shop data is relational (customers →
repairs → invoices). We use the `mysql2` driver with 31 tables
(`database/schema/schema.sql`).

**Q: What machine learning algorithm did you use?**
A: Random Forest (scikit-learn) for three tasks — fault classification
(accuracy 0.592), cost regression (R² 0.94) and time regression (R² 0.96),
measured on the synthetic test split. Training pipeline in `ai/training/`.

**Q: Is your training data real?**
A: No — it is synthetic, generated by `ai/datasets/generate_datasets.py`, and we
say so openly. The pipeline supports retraining on real repair history later.

**Q: How does JWT work here?**
A: Login returns a signed JWT (HS256, 7-day expiry). Every protected request
sends it as a Bearer token; `verifyToken()` in
`backend/src/authentication/authService.ts` checks the signature and expiry.
Passwords are bcrypt-hashed.

**Q: Explain the three-layer architecture.**
A: Presentation (React) → Business (Node.js REST API + Python ML) → Data (MySQL).
The frontend never accesses the database directly.

**Q: How is data secured?**
A: JWT authentication, bcrypt password hashes, role/branch permissions
(`frontend/src/domain/permissions.ts`), no secrets in the code
(`backend/.env` holds configuration), and audit logs for user actions.

**Q: How does technician allocation work?**
A: `repairTechnicianSuggestions()` scores technicians on skill/specialization
match, branch, availability and workload; the manager makes the final choice.

**Q: What happens if the AI service is down?**
A: The rule engine and API degrade gracefully — the backend returns an error
message for AI features, but all other modules (POS, inventory, billing) work
normally.

**Q: What is idempotent seeding?**
A: Running the demo-data seeder any number of times inserts only missing rows —
it never duplicates or deletes data (`npm run seed` → second run `inserted=0`).

---

## Working / incomplete / future — තත්ත්වය සත්‍ය ලෙස

**Working now (සම්පූර්ණ):** all modules above — login/JWT, dashboard, repairs,
technician suggestions, AI diagnosis + ML predictions, POS, inventory,
purchasing, customers, invoices, payments, refunds, finance, expenses,
warranties, claims, reports, notifications, portal, audit logs, settings,
persistent MySQL storage, demo data.

**Incomplete (අසම්පූර්ණ):** real cloud file storage (adapter implemented, cloud
credentials BLOCKED — local fallback active); ML trained on synthetic data only.

**Future enhancements (අනාගත):** retrain ML on real repair history; real cloud
bucket (S3) credentials; barcode scanning at POS; SMS/email notifications;
mobile app for technicians.

## Files to open during the presentation

| What to show | File |
|--------------|------|
| Login + JWT | `backend/src/authentication/authService.ts` |
| Data model | `frontend/src/domain/types.ts` |
| Repair workflow | `frontend/src/services/repairService.ts` |
| Technician allocation | `repairTechnicianSuggestions()` (same file) |
| POS sale | `frontend/src/services/salesService.ts` → `completeSale()` |
| Database schema | `database/schema/schema.sql` |
| Demo data | `database/demo-data/seedDemoData.ts` |
| ML training | `ai/training/train_fault_model.py` |
| ML results | `ai/evaluation/evaluation_report.md` |
| AI API | `ai/app.py` |
| Test evidence | `docs/REGRESSION_TEST_REPORT.md` |
