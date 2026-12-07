# FixFlow demo data and verification report

Baseline measured from the isolated MySQL 8.0.45 schema `fixflow_demo`, first seeded 7 December 2026 at 08:31 Sri Lanka time and expanded at 09:19. The additive expansion preserved the original repair records. Browser writes went to `fixflow_demo_rehearsal`. The separate API test used `fixflow_test_demo`. Records are fictional and payment entries are simulations.

## Measured record counts

| Existing MySQL table | Rows | What the rows cover |
| --- | ---: | --- |
| `accounts` | 40 | 2 administrators, 8 technicians and 30 customers |
| `technician_capacity` | 8 | Category, skill, availability and capacity profiles |
| `repair_devices` | 62 | Laptops, desktops, smartphones and tablets. Includes the Dell reserved for live intake. |
| `repair_jobs` | 70 | 15 received, 7 diagnosing, 6 repairing, 7 testing and 35 completed |
| `repair_events` | 250 | Ordered status history with actors and timestamps |
| `repair_assignments` | 55 | Technician, assigning administrator, duration and assignment reason |
| `diagnostic_suggestions` | 55 | Python predictions replayed at seed time and identified as demo replays |
| `diagnosis_reviews` | 35 | Confirmed faults, bench recommendations, actual durations and invoice totals |
| `repair_deadlines` | 55 | Expected dates, including upcoming and overdue examples |
| `repair_checks` | 46 | Passing checks and initial failures followed by successful retests |
| `customer_notifications` | 285 | Intake, status and invoice events. 75 unread. |
| `support_messages` | 140 | 20 repair threads with estimate discussions, approvals and collection updates |
| `support_message_reads` | 80 | Read receipts scoped to the reader |
| `inventory_parts`, `product_details` | 66 each | 63 stocked products and 3 services. Stocked products include 51 healthy, 9 low with units remaining and 3 out of stock. |
| `inventory_movements`, `operation_stock_sources` | 219 each | Opening balance, receiving, repair use, retail checkout, and returns in one reconciled ledger |
| `repair_invoices` | 35 | 20 paid, 10 partially paid and 5 unpaid |
| `invoice_payments` | 37 | Simulated cash, card, transfer and other payment references |
| `copilot_knowledge` | 30 | Approved repair guide excerpts |
| `copilot_conversations` | 20 | History for all three connected roles |
| `copilot_messages` | 43 | Labeled synthetic sample transcripts |
| `copilot_actions` | 3 | Cancelled demo drafts for intake, status and review |
| `customer_profiles` | 30 | Fictional contact references and Sri Lankan locations |
| `operation_suppliers` | 10 | Fictional supplier contacts and purchasing history |
| `operation_purchases`, `operation_purchase_lines` | 25 each | Draft, sent, partial, received and cancelled orders |
| `operation_purchase_receipts`, `operation_purchase_payments` | 18, 8 | Delivery records with retry keys and simulated supplier payments |
| `operation_sales`, `operation_sale_lines` | 40, 48 | Customer-linked, walk-in, stocked-product and service sales |
| `operation_sale_invoices`, `operation_sale_payments` | 40 each | Posted invoices and simulated matched payments |
| `operation_refunds` | 10 | Money-only adjustments and full returns with stock restoration |
| `operation_expenses` | 52 | Dated operating expenses across 11 categories |
| `operation_quotes`, `operation_quote_lines` | 40, 38 | Drafts, sent, approved, rejected and invoice-linked quotations |
| `operation_warranties`, `operation_warranty_claims` | 27, 12 | Invoice-linked repair and retail coverage and claim states |
| `operation_audit` | 243 | Seeded business actions |
| `operation_imports`, `operation_held_sales`, `operation_cash_sessions` | 0 each | Created through the respective live workflows |
| `fixflow_demo_state` | 1 | Sandbox ownership, seed timestamp and model version |

Repair intake spans 96 days. The opening outstanding invoice balance was **Rs. 203,427.51** and repair receipts for the UTC seed day were **Rs. 38,150**. The operating report combines counter receipts, repair receipts, returns, stock costs and expenses. The weekly repair receipt series covers the preceding 90 days.

## Database relationships

- A customer account owns devices. A repair refers to one device and can reuse that device across visits. Staff repairs carry technician assignments and separate capacity profiles. Status events, deadlines, checks and diagnosis records point to the relevant repair and actor.
- Support threads group messages by repair. Message reads link a message to the reader. Notifications link an individual customer and repair.
- Inventory receipts credit a part. Consumption debits a part and links the job, actor and price captured at use. The sum of changes matches the current stock for every seeded part.
- A completed repair has at most one invoice. The invoice’s parts charge uses captured consumption prices. Labour and discount produce the final total. Payments link to the invoice, and the outstanding balance is the total less recorded payments.
- Copilot conversations belong to individual accounts. Conversations own their messages and proposed actions. Approved knowledge has its own dedicated table. Live read results are scoped by the API before rendering.

## Implemented workflow coverage

| Surface | Data and verification |
| --- | --- |
| Sign-in and registration | The browser signed in with each primary role. The checker verified all 40 supplied hashes and active flags. The REST integration exercised new customer registration. |
| Customer workspace | Registered device intake, status search, repair timeline, expected completion data, support messages, read/unread notifications and invoice balance. |
| Technician workspace | Existing availability and skills, assigned repairs, live and saved AI suggestions, confirmed diagnoses, parts usage, stage progression and passing quality checks. |
| Administrator workspace | Repair history, automatic and manual assignment form, expected dates, part search and replenishment forms, reports by period, receipt trend, CSV, invoice generation and payment recording. |
| Python and Copilot | Model version `2444b66982f19a6c`. The independent service ran live diagnostics. Copilot history and scoped queries used MySQL. The browser verified typed English, Sinhala and Singlish. |
| IndexedDB prototype | Existing Admin, Manager and Cashier dashboard and sidebar sweeps, role routes, repair search and detail, POS checkout persistence, local diagnosis and customer tracking. These pages use separate browser storage. |

## Verified results

| Check | Result |
| --- | --- |
| Seeder and controls | Initial insert and repeat seed passed. The rehearsal reset restored baseline counts. Missing reset confirmation and production-mode execution were rejected. |
| Database integrity | Zero reconciliation errors across stock, repair billing, repair workflow, retail, purchasing and quotations. Foreign keys were enabled during loading and reset. |
| Server tests | 10 passed, including the HTTP integration with actual MySQL. |
| Python tests | 2 passed. Service health and live inference also passed during browser rehearsal. |
| Frontend | TypeScript check, 709 tests and connected production build passed. |
| Connected Chrome rehearsal | Passed from registered-device intake through live prediction, allocation, stock use, quality checks, support, notification, invoice, partial payment and CSV report export. Role boundaries and Copilot were exercised. The smoke run recorded zero uncaught JavaScript exceptions or app console errors. |
| Prototype Chrome rehearsal | Passed. Opened 25 Admin, 20 Manager and 11 Cashier sidebar destinations, including dashboards. Also exercised customer and technician views and checked three viewport widths. |

## Schema coverage limits

The connected workspace has one operating branch. Its customer access uses MySQL-backed JWT sessions. Manager and Cashier prototype accounts use the existing, separate local repository. The integrated lifecycle treats **received** as pending intake, **diagnosing**, **repairing**, and **testing** as active work, and **completed**, **collected**, and **cancelled** as closed for workload calculations. The diagnostic dataset is synthetic. Its results demonstrate model behavior on rehearsal cases.
