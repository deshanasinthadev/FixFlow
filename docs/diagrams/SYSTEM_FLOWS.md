# System Execution Flows

Actual step-by-step flows with the real file names at each stage.

## 1. Login

```
LoginPage.tsx (form)
  → lib/auth.tsx signIn()
  → POST /api/auth/login                      [routes/authRoutes.ts]
  → login(email, password)                    [authentication/authService.ts]
  → SELECT users WHERE email = ?              [database/connection.ts → MySQL]
  → bcrypt.compare(password, password_hash)
  → jwt.sign({userId}, HS256, 7d)             [jsonwebtoken]
  → { session: { token, role, branchId … } }
  → store token in localStorage               [lib/auth.tsx]
  → AppShell.tsx renders the role's sidebar   [app/navigation.ts]
```

## 2. Customer registration

```
CustomersPage.tsx (New customer form)
  → createCustomer(db, input, actor)          [services/salesService.ts]
  → validate name/phone, build Customer record (domain/types.ts)
  → run(): apply to state                     [app/store.tsx]
  → POST /api/state { db }                    [routes/stateRoutes.ts]
  → syncState(db) diff → INSERT customers     [database/stateSyncService.ts → MySQL]
  → customers table row (id, branch_id, data)
```

## 3. Repair request creation

```
RepairIntakePage.tsx (step form)
  → createRepair(db, input, actor)            [services/repairService.ts]
  → findOrCreateCustomer() + findOrCreateDevice()
  → build RepairJob (status: intake)          [domain/workflows.ts]
  → repairTechnicianSuggestions()             [services/repairService.ts]
  → audit() + notify()                        [repairService.ts]
  → POST /api/state → MySQL                   [database/stateSyncService.ts]
  → repairs / repair_events / devices rows
```

## 4. AI diagnosis

```
AIDiagnosisPage.tsx (device + complaint form)
  → callFunction("runAiDiagnosis", …)         [services/api.ts]
  → POST /api/fn/runAiDiagnosis               [routes/businessRoutes.ts]
  → runDiagnosis()                            [services/aiService.ts]
  → POST /diagnose                            [ai/app.py]
      ├─ analyse() rule engine → causes, inspection, safety, parts
      └─ predict_fault() / predict_cost() / predict_time()   [ML models]
  → { diagnosis: {...}, ml: { fault, estimated_cost_lkr, estimated_hours } }
  → shown in the UI; can be attached to the repair (confirmAiDiagnosis → MySQL)
```

## 5. AI cost prediction

```
AIDiagnosisPage / POST /api/ai/predict/cost   [routes/aiRoutes.ts]
  → predictCost()                             [services/aiService.ts]
  → POST /predict/cost                        [ai/app.py → cost_prediction.py]
  → encode_single(sample, columns)            [training/data_preprocessing.py]
  → cost_model.joblib.predict()               [RandomForestRegressor]
  → { estimated_cost_lkr: 13900, currency: "LKR" }
```

## 6. AI time prediction

```
POST /api/ai/predict/time                     [routes/aiRoutes.ts]
  → predictTime()                             [services/aiService.ts]
  → POST /predict/time                        [ai/app.py → time_prediction.py]
  → time_model.joblib.predict()               [RandomForestRegressor]
  → { estimated_hours: 7.4 }
```

## 7. Technician allocation

```
RepairIntakePage.tsx / RepairDetailPage.tsx
  → repairTechnicianSuggestions(db, repair)   [services/repairService.ts]
  → filter users (role technician, active, branch match)
  → score: skills/specialization match + workload (open repairs) + availability
  → ranked suggestions shown to the manager
  → manager assigns technicianId → POST /api/state → MySQL
```

## 8. POS checkout

```
POSPage.tsx (product grid + cart)
  → Complete sale button
  → completeSale(db, {branchId, lines, method}, actor)   [services/salesService.ts]
  → one state transaction:
      sales + invoices + payments rows
      inventory_balances decrement + stock_movements rows
      audit_logs + notifications row
  → POST /api/state → MySQL                   [database/stateSyncService.ts]
  → receipt Modal (POSPage.tsx)
```

## 9. Inventory updates

```
Any stock change (POS sale, purchase receipt, adjustment)
  → domain/calculations.ts onHandFor()/lowStockProducts()
  → stock_movements + inventory_balances rows via POST /api/state
  → MySQL (stock_movements, inventory_balances)
InventoryPage.tsx / MovementsPage.tsx read the updated state.
```

## 10. Invoice generation

```
completeSale() / createRepair() estimates
  → build Invoice (domain/types.ts, documentNumbering in domain/workflows.ts)
  → invoices row via POST /api/state → MySQL
InvoicesPage.tsx shows invoice + balance (domain/calculations.ts invoiceBalance)
```

## 11. Payment recording

```
POSPage.tsx / InvoicesPage.tsx (record payment)
  → build Payment record (method: cash/card/transfer)
  → payments row + invoice balance update
  → POST /api/state → MySQL
```

## 12. Customer tracking (portal)

```
customer1@fixflow.com logs in → PortalPage.tsx
  → useDataScope() scopes state to customerId   [components/RecordsView.tsx]
  → domain/permissions.ts portal.* permissions
  → shows own repairs, estimates (approve/reject), invoices, warranties
  → approvals row via POST /api/state → MySQL
```

## 13. AI chatbot queries

```
AIAssistantPage.tsx (chat input)
  → callFunction("runAiChat", { prompt })      [services/api.ts]
  → POST /api/fn/runAiChat                     [routes/businessRoutes.ts]
  → runChat() → POST /chat                     [ai/app.py]
  → rule-based reply (greeting/pricing/warranty/diagnosis summary)
  → saveAiChatMessage() → ai_chat_messages     [services/aiService.ts → MySQL]
  → history reloaded from MySQL (getAiChatHistory)
```
