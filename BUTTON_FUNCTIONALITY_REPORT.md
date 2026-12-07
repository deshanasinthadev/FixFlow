# FixFlow button and workflow verification

Verified on 7 December 2026 against the running React application, Node REST API, MySQL 8.0.45 and loopback Python service. Chrome used fresh profiles. Connected browser writes went to `fixflow_demo_rehearsal`, and REST tests used `fixflow_test_demo`. The presentation schema `fixflow_demo` kept its existing repair and account records during the business-data upgrade.

## Findings

- The workspace entry point selected either a connected repair workspace or a broader IndexedDB workspace. The presentation now opens a connected navigation shell using the existing branding and dark styling. Connected inventory, sales, stock movements, purchases, expenses, cash register and audit views reuse the existing React screens through REST. Repairs, customer records, quotations, invoices, warranties, and financial reports use the same MySQL data.
- The connected revenue chart and Copilot reports now read the same financial calculation. Accounting uses recorded retail and repair receipts less refunds. Profit deducts inventory costs captured on sales and repair movements plus posted operating expenses. Restocked refunds reverse the corresponding retail cost. Inventory purchases enter the stock ledger and supplier balance at receipt.
- The approved quote conversion checks the fitted-parts total and completed status before issuing the invoice. The transaction records the invoice, customer alert and quotation state together. The historical document remains traceable.
- Stock is shared by repair consumption, POS checkout, purchase receipts, returns and adjustments. Checkout and deliveries use request keys. Duplicate refunds and overpayments are rejected. Expense corrections write a reversal and replacement.
- Customer-facing identity comes from the authenticated account. The API checks repair and document ownership before serving records, and the connected frontend excludes administrator routes from customer navigation.

## Tests and outcomes

`PASS` means the stated behavior was observed. `FIXED AND RETESTED` marks behavior changed during this audit and exercised afterward. `NOT TESTED` is used for discovered controls or behaviors that lacked a direct test. `BLOCKED` identifies a missing integration, device, or environment dependency. The measured browser inventory below counts mounted controls, so repeated table actions and repair rows can appear several times.

| Page or control | Intended and observed behavior | API and persistence evidence | Status |
| --- | --- | --- | --- |
| Sign in, sign out, session reload | Three connected roles signed in. A sale and an expense were still visible after navigating and reloading. Invalid login and prototype logout were exercised separately. | JWT login and role-scoped MySQL reads. All 40 seeded account hashes verified. | PASS |
| Navigation, collapse, expand, mobile menu | Connected role destinations and all five prototype roles opened. The connected mobile menu opened and closed at 390 pixels. | Browser role route checks and unauthorized directory response. | FIXED AND RETESTED |
| Global search | An authorized customer result opened its profile. A product result was present for the administrator and absent for a customer. Repair and invoice results use the job scope. | `GET /api/search`, `GET /api/customers/:id`. | FIXED AND RETESTED |
| Quick actions and theme | The menu and theme control were clicked. Connected Copilot and POS were independently exercised from their normal controls. | Local display state, authorized REST operations in the target screens. | FIXED AND RETESTED |
| Revenue Analytics and financial range controls | Today, This Week, This Month and This Year displayed actual plotted points. The REST test confirmed profit arithmetic. | `GET /api/financial-report` over receipts, refunds, inventory cost and expenses. | FIXED AND RETESTED |
| Repair intake and assignment | Existing device selected, repair submitted, diagnosis requested, technician automatically selected, and the repair appeared in that technician’s list. | `/api/repairs`, `/assignment`, and `/diagnosis` with live Python. | PASS |
| Stage changes, parts, review and testing | The technician advanced the job, fitted a part, saved a diagnosis review and recorded a passing check. Completion and customer-visible history passed. Collection was checked over REST. | Repair events, checks, reviews, movements and notifications reconciled. | FIXED AND RETESTED |
| Repair edit, cancellation and job-sheet print | Connected routes and controls were inspected. Cancellation is limited to administrators and repairs without consumed parts. The new print and download controls were not clicked in the final browser journeys. | `POST /api/repairs/:id/details`, `POST /api/repairs/:id/history`. | NOT TESTED |
| Inventory category tabs, sort, Previous and Next | All ten categories, two price-sort clicks and both pagination controls were exercised. | `GET /api/catalog` returned the 66 seeded catalogue records before rehearsal writes. | FIXED AND RETESTED |
| Add product, barcode search, overselling | Chrome added a product and found it by barcode. The API blocked a negative-stock adjustment. | `POST /api/catalog`, `POST /api/catalog/:id/adjust` and subsequent MySQL reads. | FIXED AND RETESTED |
| Product edits, CSV import and undo, archival | Controls and REST wiring were inspected. These branches were not all exercised in Chrome. | Catalogue and import endpoints, transaction and archive guards. | NOT TESTED |
| POS checkout and receipt history | A typed barcode added an item, Card checkout issued the receipt, and the matching invoice and stock quantity persisted on reload. Repeated request keys returned the original sale in the API test. | `POST /api/sales` writes sale, lines, movements, invoice and payment together. | FIXED AND RETESTED |
| Holds, cart variations, POS print | SKU entry and checkout exercised in both modes. The browser audit did not cover every hold, resume, tender or print variant. | `/api/held-sales` and the reused POS page. | NOT TESTED |
| Returns and refunds | REST verified full stock restoration, duplicate-key replay, and refusal when the refund would exceed the remaining amount. The browser suite verified the Sales route and existing receipt. | `POST /api/sales/:id/refund`, `GET /api/refunds`, MySQL stock ledger. | FIXED AND RETESTED |
| Supplier and purchasing forms | Chrome searched for a supplier and opened a partial delivery and its balance. REST created and sent the purchase, received a partial delivery twice with one request key, checked the resulting stock, rejected excess payment, and recorded a partial supplier payment. | `/api/suppliers`, `/api/purchases`, stock history and received balance. | FIXED AND RETESTED |
| Expense add, list, Spending by category | Chrome recorded and filtered an expense, saw the chart, and found the record after reload. REST verified correction, duplicate reversal refusal and arithmetic. | `/api/expenses` and financial report. | FIXED AND RETESTED |
| Invoice issue and partial payment | Chrome issued a repair invoice and recorded a simulated partial payment. The customer could see the balance and could not record payments. Outstanding filter was exercised. | `/api/invoices` and repair invoice/payment routes. | PASS |
| Quotations and claims | Chrome searched and approved a sent quotation and opened an invoice-linked warranty and claim. REST checked quotation visibility, customer scope, warranty issue, claim submission and claim approval. | `/api/quotes`, `/api/warranties`, `/api/warranty-claims`. | FIXED AND RETESTED |
| Cash register opening and closing | Chrome opened the drawer, displayed the expected total, entered the matching physical count, and displayed Balanced. The stored counted and expected amounts matched the browser. | `/api/cash-sessions` and expected balance and close endpoints. | FIXED AND RETESTED |
| Movement ledger search and type | Chrome selected a product and the Sold type and displayed the corresponding stock movement. | `/api/stock-movements` and persisted checkout ledger. | FIXED AND RETESTED |
| Customer directory, profile and technician team | The administrator opened a customer through global search. Technician and customer roles were denied the directory or financial access. Staff listing returned actual workload counts. Add, edit, archive and password branches require more browser coverage. | `/api/customers`, `/api/session`, `/api/staff`. | FIXED AND RETESTED |
| Customer notifications and support | Receipt, stage, invoice and support messages were displayed. Mark as read and the scope of the customer invoice were exercised during repair rehearsal. | Recipient-specific notifications, scoped support threads, persisted read state. | PASS |
| AI assistant | Connected sales ranking, overdue repairs, restocking, live ML prediction, technician recommendation, history, and typed English, Sinhala, and Singlish passed. | Scoped Copilot REST, MySQL and Python inference. | FIXED AND RETESTED |
| Prototype-only routes | Sidebar sweeps passed for Admin, Manager, Cashier, Technician and Customer. Repair detail, global lookup, POS checkout with reload, local diagnosis and customer route guard were exercised. | Prototype IndexedDB and browser routes. | PASS |
| Camera barcode/QR, device images and voice | Manual barcode entry passed. Hardware scanning, generated QR labels, connected image storage and voice dictation were outside the browser verification. | Camera, microphone and authenticated cloud-storage integration were unavailable for this rehearsal. | BLOCKED |
| Remaining feature boundaries | Manager and Cashier remain prototype roles. The connected store uses one branch. Per-line return selection, arbitrary edits to issued invoices, and additional intermediate repair stages beyond those listed in the guide are outside the connected implementation. | Existing connected role and state models. | BLOCKED |

The final test runs included 709 frontend tests, 10 server tests with live MySQL, two Python tests, TypeScript checking and the production build. The build emitted a chunk-size advisory. The connected business browser audit recorded zero app console exceptions and unexpected API 404 or 500 responses. Coverage is limited to the named representative actions and case data.

## Captured browser inventory

| Workspace | Distinct sidebar pages | Role and page visits | Visible control instances |
| --- | ---: | ---: | ---: |
| Connected MySQL | 19 | 28 | 828 |
| IndexedDB prototype | 29 | 68 | 458 |

The sweeps captured **1,286** visible control instances, grouped into **1,069** role, page and label entries below. **44** captured label groups match a directly exercised control. There were **33** explicit connected interaction evidence groups, all passed, plus **28** successful connected sidebar visits. **16** workflow areas were fixed and retested. The separate repair and prototype smoke tests exercised additional controls listed in the verification table.

Counts include repeated controls, labeled form fields and visible disabled controls. The capture covers the mounted page body on each sidebar visit. The interaction table also covers global controls, modals opened during the journeys and side effects. A direct status of **NOT TESTED** below means the captured control has no exact verified label mapping in this inventory. It is not a failure. Controls with identical labels share a row, and a **PASS** records a representative exercised control.

### Connected interaction evidence

| Page | Browser assertion | Status |
| --- | --- | --- |
| Dashboard | Today financial chart | PASS |
| Dashboard | This Week financial chart | PASS |
| Dashboard | This Month financial chart | PASS |
| Dashboard | This Year financial chart | PASS |
| Global header | Switch theme | PASS |
| Global header | Collapse sidebar | PASS |
| Global header | Expand sidebar | PASS |
| Global header | Quick actions | PASS |
| Global search | Authorized customer result opens database profile | PASS |
| Inventory | Accessories category | PASS |
| Inventory | Spare Parts category | PASS |
| Inventory | RAM category | PASS |
| Inventory | Storage category | PASS |
| Inventory | Chargers category | PASS |
| Inventory | Displays category | PASS |
| Inventory | Batteries category | PASS |
| Inventory | Cables category | PASS |
| Inventory | Services category | PASS |
| Inventory | All category | PASS |
| Inventory | Pagination and price ordering | PASS |
| Inventory | Add product and barcode search with saved MySQL row | PASS |
| POS and sales | Barcode checkout, linked invoice and payment, decrement, reload persistence | PASS |
| Stock Adjustments | Filter persisted sale movement by product and type | PASS |
| Cash Register | Open, expected amount and balanced close in MySQL | PASS |
| Expenses | Record, category chart, filter and MySQL persistence on reload | PASS |
| Purchases and suppliers | Search, view a partial delivery and its supplier-payment form | PASS |
| Quotations | Search and approve a sent quotation in MySQL | PASS |
| Warranty | Filter and open invoice-linked warranty with matching claim | PASS |
| Invoices | Outstanding filter | PASS |
| Copilot | Sales ranking, overdue repair and reorder prompts | PASS |
| Permissions | Technician denied business expenses and purchase costs | PASS |
| Permissions | Customer denied directory route and API | PASS |
| Responsive header | Mobile navigation open and close at 390 pixels | PASS |

### Controls by role and page

<details>
<summary>Connected MySQL ? admin ? Dashboard</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Today | button | 1 | 0 | PASS |
| This Week | button | 1 | 0 | PASS |
| This Month | button | 1 | 0 | PASS |
| This Year | button | 1 | 0 | PASS |
| Sales receipts (7) | button | 1 | 0 | NOT TESTED |
| Operating expenses | button | 1 | 0 | NOT TESTED |
| Outstanding repair payments | button | 1 | 0 | NOT TESTED |
| Export financial CSV | button | 1 | 0 | NOT TESTED |
| Print financial report | button | 1 | 0 | NOT TESTED |
| Refresh financial report | button | 1 | 0 | NOT TESTED |
| New repair | button | 1 | 0 | NOT TESTED |
| Search repairs | input | 1 | 0 | NOT TESTED |
| Repair status | select | 1 | 0 | NOT TESTED |
| Dell Inspiron 15 (live intake) · completed | button | 1 | 0 | NOT TESTED |
| Custom Ryzen 5 Gaming PC · received | button | 1 | 0 | NOT TESTED |
| Lenovo ThinkPad E14 · received | button | 1 | 0 | NOT TESTED |
| HP Victus 15 · completed | button | 3 | 0 | NOT TESTED |
| Acer Aspire A315 · testing | button | 2 | 0 | NOT TESTED |
| Dell Inspiron 15 · completed | button | 3 | 0 | NOT TESTED |
| Dell Inspiron 15 · diagnosing | button | 1 | 0 | NOT TESTED |
| ASUS VivoBook X515 · completed | button | 3 | 0 | NOT TESTED |
| Samsung Galaxy Tab A8 · received | button | 1 | 0 | NOT TESTED |
| Apple MacBook Pro 13 A2338 · received | button | 1 | 0 | NOT TESTED |
| Samsung Galaxy A54 · diagnosing | button | 2 | 0 | NOT TESTED |
| ASUS VivoBook X515 · repairing | button | 1 | 0 | NOT TESTED |
| HP ProBook 440 G8 · received | button | 1 | 0 | NOT TESTED |
| Acer Aspire A315 · received | button | 1 | 0 | NOT TESTED |
| Apple iPhone 12 · repairing | button | 2 | 0 | NOT TESTED |
| HP Victus 15 · testing | button | 1 | 0 | NOT TESTED |
| Xiaomi Redmi Note 12 · received | button | 1 | 0 | NOT TESTED |
| Samsung Galaxy A54 · received | button | 1 | 0 | NOT TESTED |
| Lenovo IdeaPad 3 · testing | button | 2 | 0 | NOT TESTED |
| Lenovo ThinkPad E14 · diagnosing | button | 1 | 0 | NOT TESTED |
| Lenovo ThinkPad E14 · completed | button | 3 | 0 | NOT TESTED |
| Apple iPhone 12 · received | button | 1 | 0 | NOT TESTED |
| Dell Latitude 5420 · diagnosing | button | 2 | 0 | NOT TESTED |
| Apple MacBook Pro 13 A2338 · repairing | button | 1 | 0 | NOT TESTED |
| Dell OptiPlex 7090 · received | button | 1 | 0 | NOT TESTED |
| Lenovo IdeaPad 3 · received | button | 1 | 0 | NOT TESTED |
| Custom Ryzen 5 Gaming PC · repairing | button | 1 | 0 | NOT TESTED |
| Dell Inspiron 15 · received | button | 1 | 0 | NOT TESTED |
| Dell Latitude 5420 · received | button | 1 | 0 | NOT TESTED |
| Samsung Galaxy Tab A8 · testing | button | 1 | 0 | NOT TESTED |
| ASUS VivoBook X515 · received | button | 1 | 0 | NOT TESTED |
| Apple MacBook Pro 13 A2338 · completed | button | 3 | 0 | NOT TESTED |
| HP ProBook 440 G8 · diagnosing | button | 1 | 0 | NOT TESTED |
| HP Victus 15 · received | button | 1 | 0 | NOT TESTED |
| Xiaomi Redmi Note 12 · repairing | button | 1 | 0 | NOT TESTED |
| Acer Aspire A315 · completed | button | 2 | 0 | NOT TESTED |
| Dell OptiPlex 7090 · testing | button | 1 | 0 | NOT TESTED |
| Samsung Galaxy A54 · completed | button | 2 | 0 | NOT TESTED |
| Apple iPhone 12 · completed | button | 2 | 0 | NOT TESTED |
| Lenovo IdeaPad 3 · completed | button | 2 | 0 | NOT TESTED |
| Dell Latitude 5420 · completed | button | 2 | 0 | NOT TESTED |
| Custom Ryzen 5 Gaming PC · completed | button | 2 | 0 | NOT TESTED |
| Samsung Galaxy Tab A8 · completed | button | 2 | 0 | NOT TESTED |
| HP ProBook 440 G8 · completed | button | 2 | 0 | NOT TESTED |
| Xiaomi Redmi Note 12 · completed | button | 2 | 0 | NOT TESTED |
| Dell OptiPlex 7090 · completed | button | 2 | 0 | NOT TESTED |
| Report period | select | 1 | 0 | NOT TESTED |
| Parts at or below reorder level | button | 1 | 0 | NOT TESTED |
| Export report | button | 1 | 0 | PASS |
| SKU | input | 1 | 0 | NOT TESTED |
| Name | input | 1 | 0 | NOT TESTED |
| Unit price (LKR cents) | input | 1 | 0 | NOT TESTED |
| Reorder level | input | 1 | 0 | NOT TESTED |
| Add spare part | button | 1 | 0 | NOT TESTED |
| Search inventory | input | 1 | 0 | PASS |
| Part to replenish | select | 1 | 0 | NOT TESTED |
| Units received | input | 1 | 0 | NOT TESTED |
| Add stock | button | 1 | 1 | NOT TESTED |

</details>

<details>
<summary>Connected MySQL ? admin ? Repairs</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| New repair | button | 1 | 0 | NOT TESTED |
| Search repairs | input | 1 | 0 | PASS |
| Repair status | select | 1 | 0 | NOT TESTED |
| Dell Inspiron 15 (live intake) · completed | button | 1 | 0 | NOT TESTED |
| Custom Ryzen 5 Gaming PC · received | button | 1 | 0 | NOT TESTED |
| Lenovo ThinkPad E14 · received | button | 1 | 0 | NOT TESTED |
| HP Victus 15 · completed | button | 3 | 0 | NOT TESTED |
| Acer Aspire A315 · testing | button | 2 | 0 | NOT TESTED |
| Dell Inspiron 15 · completed | button | 3 | 0 | NOT TESTED |
| Dell Inspiron 15 · diagnosing | button | 1 | 0 | NOT TESTED |
| ASUS VivoBook X515 · completed | button | 3 | 0 | NOT TESTED |
| Samsung Galaxy Tab A8 · received | button | 1 | 0 | NOT TESTED |
| Apple MacBook Pro 13 A2338 · received | button | 1 | 0 | NOT TESTED |
| Samsung Galaxy A54 · diagnosing | button | 2 | 0 | NOT TESTED |
| ASUS VivoBook X515 · repairing | button | 1 | 0 | NOT TESTED |
| HP ProBook 440 G8 · received | button | 1 | 0 | NOT TESTED |
| Acer Aspire A315 · received | button | 1 | 0 | NOT TESTED |
| Apple iPhone 12 · repairing | button | 2 | 0 | NOT TESTED |
| HP Victus 15 · testing | button | 1 | 0 | NOT TESTED |
| Xiaomi Redmi Note 12 · received | button | 1 | 0 | NOT TESTED |
| Samsung Galaxy A54 · received | button | 1 | 0 | NOT TESTED |
| Lenovo IdeaPad 3 · testing | button | 2 | 0 | NOT TESTED |
| Lenovo ThinkPad E14 · diagnosing | button | 1 | 0 | NOT TESTED |
| Lenovo ThinkPad E14 · completed | button | 3 | 0 | NOT TESTED |
| Apple iPhone 12 · received | button | 1 | 0 | NOT TESTED |
| Dell Latitude 5420 · diagnosing | button | 2 | 0 | NOT TESTED |
| Apple MacBook Pro 13 A2338 · repairing | button | 1 | 0 | NOT TESTED |
| Dell OptiPlex 7090 · received | button | 1 | 0 | NOT TESTED |
| Lenovo IdeaPad 3 · received | button | 1 | 0 | NOT TESTED |
| Custom Ryzen 5 Gaming PC · repairing | button | 1 | 0 | NOT TESTED |
| Dell Inspiron 15 · received | button | 1 | 0 | NOT TESTED |
| Dell Latitude 5420 · received | button | 1 | 0 | NOT TESTED |
| Samsung Galaxy Tab A8 · testing | button | 1 | 0 | NOT TESTED |
| ASUS VivoBook X515 · received | button | 1 | 0 | NOT TESTED |
| Apple MacBook Pro 13 A2338 · completed | button | 3 | 0 | NOT TESTED |
| HP ProBook 440 G8 · diagnosing | button | 1 | 0 | NOT TESTED |
| HP Victus 15 · received | button | 1 | 0 | NOT TESTED |
| Xiaomi Redmi Note 12 · repairing | button | 1 | 0 | NOT TESTED |
| Acer Aspire A315 · completed | button | 2 | 0 | NOT TESTED |
| Dell OptiPlex 7090 · testing | button | 1 | 0 | NOT TESTED |
| Samsung Galaxy A54 · completed | button | 2 | 0 | NOT TESTED |
| Apple iPhone 12 · completed | button | 2 | 0 | NOT TESTED |
| Lenovo IdeaPad 3 · completed | button | 2 | 0 | NOT TESTED |
| Dell Latitude 5420 · completed | button | 2 | 0 | NOT TESTED |
| Custom Ryzen 5 Gaming PC · completed | button | 2 | 0 | NOT TESTED |
| Samsung Galaxy Tab A8 · completed | button | 2 | 0 | NOT TESTED |
| HP ProBook 440 G8 · completed | button | 2 | 0 | NOT TESTED |
| Xiaomi Redmi Note 12 · completed | button | 2 | 0 | NOT TESTED |
| Dell OptiPlex 7090 · completed | button | 2 | 0 | NOT TESTED |
| Report period | select | 1 | 0 | NOT TESTED |
| Parts at or below reorder level | button | 1 | 0 | NOT TESTED |
| Export report | button | 1 | 0 | NOT TESTED |
| SKU | input | 1 | 0 | NOT TESTED |
| Name | input | 1 | 0 | NOT TESTED |
| Unit price (LKR cents) | input | 1 | 0 | NOT TESTED |
| Reorder level | input | 1 | 0 | NOT TESTED |
| Add spare part | button | 1 | 0 | NOT TESTED |
| Search inventory | input | 1 | 0 | NOT TESTED |
| Part to replenish | select | 1 | 0 | NOT TESTED |
| Units received | input | 1 | 0 | NOT TESTED |
| Add stock | button | 1 | 1 | NOT TESTED |

</details>

<details>
<summary>Connected MySQL ? admin ? Customers</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Add customer | button | 1 | 0 | NOT TESTED |
| Search customers | input | 1 | 0 | NOT TESTED |
| Ama Silva | button | 1 | 0 | NOT TESTED |
| Anjali Kanagaratnam | button | 1 | 0 | NOT TESTED |
| Arjun Tharmalingam | button | 1 | 0 | NOT TESTED |
| Ashen Perera | button | 1 | 0 | NOT TESTED |
| Ayesha Nizam | button | 1 | 0 | NOT TESTED |
| Darshana Hettiarachchi | button | 1 | 0 | NOT TESTED |
| Dilshan Fernando | button | 1 | 0 | NOT TESTED |
| Faris Mohamed | button | 1 | 0 | NOT TESTED |
| Fathima Rizna | button | 1 | 0 | NOT TESTED |
| Hasini Madushika | button | 1 | 0 | NOT TESTED |
| Hiruni Bandara | button | 1 | 0 | NOT TESTED |
| Isuri Weerasinghe | button | 1 | 0 | NOT TESTED |
| Kasun Senanayake | button | 1 | 0 | NOT TESTED |
| Kavindu Jayasinghe | button | 1 | 0 | NOT TESTED |
| Kavisha Samarakoon | button | 1 | 0 | NOT TESTED |
| Keshan Dias | button | 1 | 0 | NOT TESTED |
| Malith Herath | button | 1 | 0 | NOT TESTED |
| Meera Sivarajah | button | 1 | 0 | NOT TESTED |
| Naveen Wickramasinghe | button | 1 | 0 | NOT TESTED |
| Nethmi Wijesinghe | button | 1 | 0 | NOT TESTED |
| Nimesha Karunaratne | button | 1 | 0 | NOT TESTED |
| Piumi Gunasekara | button | 1 | 0 | NOT TESTED |
| Ravindu Ekanayake | button | 1 | 0 | NOT TESTED |
| Sachini Amarasinghe | button | 1 | 0 | NOT TESTED |
| Safna Haniffa | button | 1 | 0 | NOT TESTED |
| Sahan Dissanayake | button | 1 | 0 | NOT TESTED |
| Shalini Rajendran | button | 1 | 0 | NOT TESTED |
| Tharindu Abeyratne | button | 1 | 0 | NOT TESTED |
| Thivya Selvakumar | button | 1 | 0 | NOT TESTED |
| Zahra Ishaq | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>Connected MySQL ? admin ? Team</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Add technician | button | 1 | 0 | NOT TESTED |
| View or edit | button | 8 | 0 | NOT TESTED |

</details>

<details>
<summary>Connected MySQL ? admin ? POS</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Search products, SKU or scan barcode... | input | 1 | 0 | PASS |
| All products | button | 1 | 0 | NOT TESTED |
| Spare Parts | button | 1 | 0 | NOT TESTED |
| Storage | button | 1 | 0 | NOT TESTED |
| Accessories | button | 1 | 0 | NOT TESTED |
| RAM | button | 1 | 0 | NOT TESTED |
| Chargers | button | 1 | 0 | NOT TESTED |
| Batteries | button | 1 | 0 | NOT TESTED |
| Services | button | 1 | 0 | NOT TESTED |
| Cables | button | 1 | 0 | NOT TESTED |
| Displays | button | 1 | 0 | NOT TESTED |
| Add 1 mm thermal pad sheet | button | 1 | 0 | NOT TESTED |
| Add 1 TB NVMe Gen 4 SSD | button | 1 | 0 | NOT TESTED |
| Add 1 TB portable SSD | button | 1 | 0 | NOT TESTED |
| Add 1 TB SATA SSD | button | 1 | 0 | NOT TESTED |
| Add 120 mm PWM desktop fan | button | 1 | 0 | NOT TESTED |
| Add 14-inch padded laptop sleeve | button | 1 | 0 | NOT TESTED |
| Add 16 GB DDR4 desktop DIMM | button | 1 | 0 | NOT TESTED |
| Add 16 GB DDR4 desktop memory | button | 1 | 0 | NOT TESTED |
| Add 16 GB DDR4 SO-DIMM | button | 1 | 0 | NOT TESTED |
| Add 16 GB DDR5 SO-DIMM | button | 1 | 0 | NOT TESTED |
| Add 2 TB NVMe Gen 4 SSD | button | 1 | 0 | NOT TESTED |
| Add 20 W USB-C phone adapter | button | 1 | 0 | NOT TESTED |
| Add 256 GB SATA SSD | button | 1 | 0 | NOT TESTED |
| Add 30 V input MOSFET pair | button | 1 | 0 | NOT TESTED |
| Add 32 GB DDR5 desktop DIMM kit | button | 1 | 0 | NOT TESTED |
| Add 4 GB DDR3L SO-DIMM | button | 1 | 0 | NOT TESTED |
| Add 512 GB NVMe Gen 3 SSD | button | 1 | 0 | NOT TESTED |
| Add 512 GB SATA SSD | button | 1 | 0 | NOT TESTED |
| Add 550 W Bronze desktop power supply | button | 1 | 0 | NOT TESTED |
| Add 65 W USB-C PD adapter | button | 1 | 0 | NOT TESTED |
| Add 750 W Gold modular power supply | button | 1 | 0 | NOT TESTED |
| Add 8 GB DDR3L SO-DIMM | button | 1 | 0 | NOT TESTED |
| Add 8 GB DDR4 SO-DIMM | button | 1 | 1 | NOT TESTED |
| Add Acer Aspire A315 keyboard | button | 1 | 0 | NOT TESTED |
| Add Acer Nitro 5 GPU cooling fan | button | 1 | 0 | NOT TESTED |
| Add ASUS VivoBook X515 battery pack | button | 1 | 0 | NOT TESTED |
| Add ASUS VivoBook X515 keyboard | button | 1 | 0 | NOT TESTED |
| Add Audit USB adapter 615450218 | button | 1 | 0 | NOT TESTED |
| Add Audit USB adapter 615496733 | button | 1 | 0 | NOT TESTED |
| Add Audit USB adapter 617148653 | button | 1 | 0 | NOT TESTED |
| Add Bench diagnostic service | button | 1 | 0 | NOT TESTED |
| Add CR2032 CMOS battery with lead | button | 1 | 0 | NOT TESTED |
| Add Data backup and verification | button | 1 | 0 | NOT TESTED |
| Add Dell 65 W barrel charger | button | 1 | 0 | NOT TESTED |
| Add Dell Inspiron 15 DC-in jack | button | 1 | 0 | NOT TESTED |
| Add Dell Latitude 5420 battery pack | button | 1 | 0 | NOT TESTED |
| Add Electronics cleaning supplies kit | button | 1 | 0 | NOT TESTED |
| Add Five metre CAT6 network cable | button | 1 | 0 | NOT TESTED |
| Add Galaxy A54 AMOLED display assembly | button | 1 | 0 | NOT TESTED |
| Add Galaxy A54 battery | button | 1 | 0 | NOT TESTED |
| Add Galaxy Tab A8 display assembly | button | 1 | 0 | NOT TESTED |
| Add HP 65 W smart-pin charger | button | 1 | 0 | NOT TESTED |
| Add HP Victus 15 cooling fan | button | 1 | 0 | NOT TESTED |
| Add Input fuse assortment | button | 1 | 0 | NOT TESTED |
| Add iPhone 11 replacement battery | button | 1 | 0 | NOT TESTED |
| Add iPhone 12 battery | button | 1 | 0 | NOT TESTED |
| Add iPhone 13 battery | button | 1 | 0 | NOT TESTED |
| Add iPhone 13 OLED display assembly | button | 1 | 0 | NOT TESTED |
| Add iPhone 15 USB-C flex cable | button | 1 | 0 | NOT TESTED |
| Add Latitude E5570 FHD panel | button | 1 | 0 | NOT TESTED |
| Add Locking SATA data cable | button | 1 | 0 | NOT TESTED |
| Add MacBook Pro A2338 battery pack | button | 1 | 0 | NOT TESTED |
| Add Operating system setup | button | 1 | 0 | NOT TESTED |
| Add Redmi Note 12 battery | button | 1 | 0 | NOT TESTED |
| Add Redmi Note 12 charging board | button | 1 | 0 | NOT TESTED |
| Add Redmi Note 12 display assembly | button | 1 | 0 | NOT TESTED |
| Add Samsung Galaxy A54 USB-C sub-board | button | 1 | 1 | NOT TESTED |
| Add Screen cleaning kit | button | 1 | 0 | NOT TESTED |
| Add Thermal compound 4 g | button | 1 | 0 | NOT TESTED |
| Add ThinkPad E14 14-inch IPS panel | button | 1 | 1 | NOT TESTED |
| Add ThinkPad E14 battery pack | button | 1 | 0 | NOT TESTED |
| Add ThinkPad T480 14-inch panel | button | 1 | 0 | NOT TESTED |
| Add ThinkPad T480 backlit keyboard | button | 1 | 0 | NOT TESTED |
| Add Two metre HDMI cable | button | 1 | 0 | NOT TESTED |
| Add Two metre USB-C charging cable | button | 1 | 0 | NOT TESTED |
| Add USB ESD protection diode pack | button | 1 | 0 | NOT TESTED |
| Add USB-A to Ethernet adapter | button | 1 | 0 | NOT TESTED |
| Add USB-C 7-in-1 hub | button | 1 | 0 | NOT TESTED |
| Add Wireless optical mouse | button | 1 | 0 | NOT TESTED |
| Clear the cart | button | 1 | 0 | NOT TESTED |
| Add customerOptional for walk-in sales | button | 1 | 0 | NOT TESTED |
| 0 | input | 1 | 0 | NOT TESTED |
| Cash | button | 1 | 0 | NOT TESTED |
| Card | button | 1 | 0 | PASS |
| Bank | button | 1 | 0 | NOT TESTED |
| Complete sale · Rs. 0 | button | 1 | 1 | PASS |
| Hold sale | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>Connected MySQL ? admin ? Sales</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Search sales | input | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>Connected MySQL ? admin ? Cash Register</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Opening float (Rs.) | input | 1 | 0 | PASS |
| Note (optional) | input | 1 | 0 | NOT TESTED |
| Open register | button | 1 | 1 | PASS |

</details>

<details>
<summary>Connected MySQL ? admin ? Inventory</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Search products | input | 1 | 0 | PASS |
| Filter by category | select | 1 | 0 | NOT TESTED |
| (unnamed control) | input | 1 | 0 | NOT TESTED |
| Import CSV | button | 1 | 0 | NOT TESTED |
| Export 69 | button | 1 | 0 | NOT TESTED |
| Add product | button | 1 | 0 | PASS |
| All | button | 1 | 0 | PASS |
| Accessories | button | 1 | 0 | PASS |
| Batteries | button | 1 | 0 | PASS |
| Cables | button | 1 | 0 | PASS |
| Chargers | button | 1 | 0 | PASS |
| Displays | button | 1 | 0 | PASS |
| RAM | button | 1 | 0 | PASS |
| Services | button | 1 | 0 | PASS |
| Spare Parts | button | 1 | 0 | PASS |
| Storage | button | 1 | 0 | PASS |
| Product▲ | button | 1 | 0 | NOT TESTED |
| Category | button | 1 | 0 | NOT TESTED |
| On hand | button | 1 | 0 | NOT TESTED |
| Cost | button | 1 | 0 | NOT TESTED |
| Price | button | 1 | 0 | PASS |
| Edit 1 mm thermal pad sheet | button | 1 | 0 | NOT TESTED |
| Archive 1 mm thermal pad sheet | button | 1 | 0 | NOT TESTED |
| Edit 1 TB NVMe Gen 4 SSD | button | 1 | 0 | NOT TESTED |
| Archive 1 TB NVMe Gen 4 SSD | button | 1 | 0 | NOT TESTED |
| Edit 1 TB portable SSD | button | 1 | 0 | NOT TESTED |
| Archive 1 TB portable SSD | button | 1 | 0 | NOT TESTED |
| Edit 1 TB SATA SSD | button | 1 | 0 | NOT TESTED |
| Archive 1 TB SATA SSD | button | 1 | 0 | NOT TESTED |
| Edit 120 mm PWM desktop fan | button | 1 | 0 | NOT TESTED |
| Archive 120 mm PWM desktop fan | button | 1 | 0 | NOT TESTED |
| Edit 14-inch padded laptop sleeve | button | 1 | 0 | NOT TESTED |
| Archive 14-inch padded laptop sleeve | button | 1 | 0 | NOT TESTED |
| Edit 16 GB DDR4 desktop DIMM | button | 1 | 0 | NOT TESTED |
| Archive 16 GB DDR4 desktop DIMM | button | 1 | 0 | NOT TESTED |
| Edit 16 GB DDR4 desktop memory | button | 1 | 0 | NOT TESTED |
| Archive 16 GB DDR4 desktop memory | button | 1 | 0 | NOT TESTED |
| Edit 16 GB DDR4 SO-DIMM | button | 1 | 0 | NOT TESTED |
| Archive 16 GB DDR4 SO-DIMM | button | 1 | 0 | NOT TESTED |
| Edit 16 GB DDR5 SO-DIMM | button | 1 | 0 | NOT TESTED |
| Archive 16 GB DDR5 SO-DIMM | button | 1 | 0 | NOT TESTED |
| Previous | button | 1 | 1 | PASS |
| 1 | button | 1 | 0 | NOT TESTED |
| 2 | button | 1 | 0 | NOT TESTED |
| 7 | button | 1 | 0 | NOT TESTED |
| Next | button | 1 | 0 | PASS |

</details>

<details>
<summary>Connected MySQL ? admin ? Stock Adjustments</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Product | select | 1 | 0 | NOT TESTED |
| Direction | select | 1 | 0 | NOT TESTED |
| Units | input | 1 | 0 | NOT TESTED |
| Reason | input | 1 | 0 | NOT TESTED |
| Record | button | 1 | 0 | NOT TESTED |
| Search movements | input | 1 | 0 | PASS |
| Movement type | select | 1 | 0 | PASS |
| Export movements | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>Connected MySQL ? admin ? Purchases</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Purchase orders | button | 1 | 0 | NOT TESTED |
| Suppliers | button | 1 | 0 | PASS |
| Export CSV | button | 1 | 0 | NOT TESTED |
| Supplier | select | 1 | 0 | NOT TESTED |
| Part | select | 1 | 0 | NOT TESTED |
| Quantity | input | 1 | 0 | NOT TESTED |
| Unit cost | input | 1 | 0 | NOT TESTED |
| Add line | button | 1 | 0 | NOT TESTED |
| Raise and send order | button | 1 | 1 | NOT TESTED |
| Search purchases | input | 1 | 0 | PASS |
| Purchase status | select | 1 | 0 | NOT TESTED |
| PO-00000001 | button | 1 | 0 | NOT TESTED |
| Record delivery | button | 6 | 0 | NOT TESTED |
| PO-00000002 | button | 1 | 0 | NOT TESTED |
| PO-00000003 | button | 1 | 0 | NOT TESTED |
| PO-00000004 | button | 1 | 0 | NOT TESTED |
| PO-00000005 | button | 1 | 0 | NOT TESTED |
| PO-00000006 | button | 1 | 0 | NOT TESTED |
| Mark sent | button | 4 | 0 | NOT TESTED |
| Cancel | button | 4 | 0 | NOT TESTED |
| PO-00000007 | button | 1 | 0 | NOT TESTED |
| PO-00000008 | button | 1 | 0 | NOT TESTED |
| PO-00000009 | button | 1 | 0 | NOT TESTED |
| PO-00000010 | button | 1 | 0 | NOT TESTED |
| PO-00000011 | button | 1 | 0 | NOT TESTED |
| PO-00000012 | button | 1 | 0 | NOT TESTED |
| PO-00000013 | button | 1 | 0 | NOT TESTED |
| PO-00000014 | button | 1 | 0 | NOT TESTED |
| PO-00000015 | button | 1 | 0 | NOT TESTED |
| PO-00000016 | button | 1 | 0 | NOT TESTED |
| PO-00000017 | button | 1 | 0 | NOT TESTED |
| PO-00000018 | button | 1 | 0 | NOT TESTED |
| PO-00000019 | button | 1 | 0 | NOT TESTED |
| PO-00000020 | button | 1 | 0 | NOT TESTED |
| PO-00000021 | button | 1 | 0 | NOT TESTED |
| PO-00000022 | button | 1 | 0 | NOT TESTED |
| PO-00000023 | button | 1 | 0 | NOT TESTED |
| PO-00000024 | button | 1 | 0 | NOT TESTED |
| PO-00000025 | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>Connected MySQL ? admin ? Quotations</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| New quotation | button | 1 | 0 | NOT TESTED |
| Search quotations | input | 1 | 0 | PASS |
| Quotation status | select | 1 | 0 | NOT TESTED |
| QT-00000003 · HP Victus 15 · invoiced | button | 1 | 0 | NOT TESTED |
| QT-00000031 · Acer Aspire A315 · rejected | button | 1 | 0 | NOT TESTED |
| QT-00000001 · Dell Inspiron 15 · invoiced | button | 1 | 0 | NOT TESTED |
| QT-00000002 · ASUS VivoBook X515 · invoiced | button | 1 | 0 | NOT TESTED |
| QT-00000032 · Samsung Galaxy A54 · draft | button | 1 | 0 | NOT TESTED |
| QT-00000033 · Apple iPhone 12 · approved | button | 1 | 0 | NOT TESTED |
| QT-00000034 · Lenovo IdeaPad 3 · approved | button | 1 | 0 | NOT TESTED |
| QT-00000004 · Lenovo ThinkPad E14 · invoiced | button | 1 | 0 | NOT TESTED |
| QT-00000035 · Dell Latitude 5420 · rejected | button | 1 | 0 | NOT TESTED |
| QT-00000036 · Custom Ryzen 5 Gaming PC · draft | button | 1 | 0 | NOT TESTED |
| QT-00000037 · Samsung Galaxy Tab A8 · sent | button | 1 | 0 | NOT TESTED |
| QT-00000005 · Apple MacBook Pro 13 A2338 · invoiced | button | 1 | 0 | NOT TESTED |
| QT-00000038 · HP ProBook 440 G8 · approved | button | 1 | 0 | NOT TESTED |
| QT-00000039 · Xiaomi Redmi Note 12 · rejected | button | 1 | 0 | NOT TESTED |
| QT-00000006 · Acer Aspire A315 · invoiced | button | 1 | 0 | NOT TESTED |
| QT-00000040 · Dell OptiPlex 7090 · draft | button | 1 | 0 | NOT TESTED |
| QT-00000007 · Samsung Galaxy A54 · invoiced | button | 1 | 0 | NOT TESTED |
| QT-00000008 · Apple iPhone 12 · invoiced | button | 1 | 0 | NOT TESTED |
| QT-00000009 · Lenovo IdeaPad 3 · invoiced | button | 1 | 0 | NOT TESTED |
| QT-00000010 · Dell Latitude 5420 · invoiced | button | 1 | 0 | NOT TESTED |
| QT-00000011 · Custom Ryzen 5 Gaming PC · invoiced | button | 1 | 0 | NOT TESTED |
| QT-00000012 · Samsung Galaxy Tab A8 · invoiced | button | 1 | 0 | NOT TESTED |
| QT-00000013 · HP ProBook 440 G8 · invoiced | button | 1 | 0 | NOT TESTED |
| QT-00000014 · Xiaomi Redmi Note 12 · invoiced | button | 1 | 0 | NOT TESTED |
| QT-00000015 · Dell OptiPlex 7090 · invoiced | button | 1 | 0 | NOT TESTED |
| QT-00000016 · Dell Inspiron 15 · invoiced | button | 1 | 0 | NOT TESTED |
| QT-00000017 · ASUS VivoBook X515 · invoiced | button | 1 | 0 | NOT TESTED |
| QT-00000018 · HP Victus 15 · invoiced | button | 1 | 0 | NOT TESTED |
| QT-00000019 · Lenovo ThinkPad E14 · invoiced | button | 1 | 0 | NOT TESTED |
| QT-00000020 · Apple MacBook Pro 13 A2338 · invoiced | button | 1 | 0 | NOT TESTED |
| QT-00000021 · Acer Aspire A315 · invoiced | button | 1 | 0 | NOT TESTED |
| QT-00000022 · Samsung Galaxy A54 · invoiced | button | 1 | 0 | NOT TESTED |
| QT-00000023 · Apple iPhone 12 · invoiced | button | 1 | 0 | NOT TESTED |
| QT-00000024 · Lenovo IdeaPad 3 · invoiced | button | 1 | 0 | NOT TESTED |
| QT-00000025 · Dell Latitude 5420 · invoiced | button | 1 | 0 | NOT TESTED |
| QT-00000026 · Custom Ryzen 5 Gaming PC · invoiced | button | 1 | 0 | NOT TESTED |
| QT-00000027 · Samsung Galaxy Tab A8 · invoiced | button | 1 | 0 | NOT TESTED |
| QT-00000028 · HP Victus 15 · invoiced | button | 1 | 0 | NOT TESTED |
| QT-00000029 · Lenovo ThinkPad E14 · invoiced | button | 1 | 0 | NOT TESTED |
| QT-00000030 · Apple MacBook Pro 13 A2338 · invoiced | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>Connected MySQL ? admin ? Invoices</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Search invoices | input | 1 | 0 | NOT TESTED |
| Payment status | select | 1 | 0 | PASS |
| Refresh invoices | button | 1 | 0 | NOT TESTED |
| INV-C1DB7604 | button | 1 | 0 | NOT TESTED |
| INV-179 | button | 1 | 0 | NOT TESTED |
| INV-973DD707 | button | 1 | 0 | NOT TESTED |
| INV-6A51550E | button | 1 | 0 | NOT TESTED |
| INV-00000004 | button | 1 | 0 | NOT TESTED |
| INV-146 | button | 1 | 0 | NOT TESTED |
| INV-00000003 | button | 1 | 0 | NOT TESTED |
| INV-145 | button | 1 | 0 | NOT TESTED |
| INV-00000002 | button | 1 | 0 | NOT TESTED |
| INV-144 | button | 1 | 0 | NOT TESTED |
| INV-00000001 | button | 1 | 0 | NOT TESTED |
| INV-147 | button | 1 | 0 | NOT TESTED |
| INV-00000006 | button | 1 | 0 | NOT TESTED |
| INV-00000005 | button | 1 | 0 | NOT TESTED |
| INV-148 | button | 1 | 0 | NOT TESTED |
| INV-00000007 | button | 1 | 0 | NOT TESTED |
| INV-149 | button | 1 | 0 | NOT TESTED |
| INV-00000008 | button | 1 | 0 | NOT TESTED |
| INV-150 | button | 1 | 0 | NOT TESTED |
| INV-00000009 | button | 1 | 0 | NOT TESTED |
| INV-00000011 | button | 1 | 0 | NOT TESTED |
| INV-151 | button | 1 | 0 | NOT TESTED |
| INV-00000010 | button | 1 | 0 | NOT TESTED |
| INV-00000012 | button | 1 | 0 | NOT TESTED |
| INV-152 | button | 1 | 0 | NOT TESTED |
| INV-00000013 | button | 1 | 0 | NOT TESTED |
| INV-153 | button | 1 | 0 | NOT TESTED |
| INV-00000014 | button | 1 | 0 | NOT TESTED |
| INV-154 | button | 1 | 0 | NOT TESTED |
| INV-00000016 | button | 1 | 0 | NOT TESTED |
| INV-00000015 | button | 1 | 0 | NOT TESTED |
| INV-155 | button | 1 | 0 | NOT TESTED |
| INV-00000017 | button | 1 | 0 | NOT TESTED |
| INV-156 | button | 1 | 0 | NOT TESTED |
| INV-00000018 | button | 1 | 0 | NOT TESTED |
| INV-157 | button | 1 | 0 | NOT TESTED |
| INV-00000019 | button | 1 | 0 | NOT TESTED |
| INV-00000021 | button | 1 | 0 | NOT TESTED |
| INV-00000020 | button | 1 | 0 | NOT TESTED |
| INV-158 | button | 1 | 0 | NOT TESTED |
| INV-00000022 | button | 1 | 0 | NOT TESTED |
| INV-159 | button | 1 | 0 | NOT TESTED |
| INV-00000023 | button | 1 | 0 | NOT TESTED |
| INV-160 | button | 1 | 0 | NOT TESTED |
| INV-00000024 | button | 1 | 0 | NOT TESTED |
| INV-00000026 | button | 1 | 0 | NOT TESTED |
| INV-161 | button | 1 | 0 | NOT TESTED |
| INV-00000025 | button | 1 | 0 | NOT TESTED |
| INV-00000027 | button | 1 | 0 | NOT TESTED |
| INV-162 | button | 1 | 0 | NOT TESTED |
| INV-00000028 | button | 1 | 0 | NOT TESTED |
| INV-163 | button | 1 | 0 | NOT TESTED |
| INV-00000029 | button | 1 | 0 | NOT TESTED |
| INV-164 | button | 1 | 0 | NOT TESTED |
| INV-00000031 | button | 1 | 0 | NOT TESTED |
| INV-00000030 | button | 1 | 0 | NOT TESTED |
| INV-165 | button | 1 | 0 | NOT TESTED |
| INV-00000032 | button | 1 | 0 | NOT TESTED |
| INV-166 | button | 1 | 0 | NOT TESTED |
| INV-00000033 | button | 1 | 0 | NOT TESTED |
| INV-167 | button | 1 | 0 | NOT TESTED |
| INV-00000034 | button | 1 | 0 | NOT TESTED |
| INV-00000036 | button | 1 | 0 | NOT TESTED |
| INV-168 | button | 1 | 0 | NOT TESTED |
| INV-00000035 | button | 1 | 0 | NOT TESTED |
| INV-00000037 | button | 1 | 0 | NOT TESTED |
| INV-169 | button | 1 | 0 | NOT TESTED |
| INV-00000038 | button | 1 | 0 | NOT TESTED |
| INV-170 | button | 1 | 0 | NOT TESTED |
| INV-00000039 | button | 1 | 0 | NOT TESTED |
| INV-171 | button | 1 | 0 | NOT TESTED |
| INV-00000040 | button | 1 | 0 | NOT TESTED |
| INV-172 | button | 1 | 0 | NOT TESTED |
| INV-173 | button | 1 | 0 | NOT TESTED |
| INV-174 | button | 1 | 0 | NOT TESTED |
| INV-175 | button | 1 | 0 | NOT TESTED |
| INV-176 | button | 1 | 0 | NOT TESTED |
| INV-177 | button | 1 | 0 | NOT TESTED |
| INV-178 | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>Connected MySQL ? admin ? Expenses</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Category | select | 2 | 0 | PASS |
| Amount | input | 1 | 0 | PASS |
| Description | input | 1 | 0 | PASS |
| Method | select | 1 | 0 | NOT TESTED |
| Date spent | input | 1 | 0 | NOT TESTED |
| Record | button | 1 | 0 | PASS |
| Export CSV | button | 1 | 0 | NOT TESTED |
| From | input | 1 | 0 | NOT TESTED |
| To | input | 1 | 0 | NOT TESTED |
| Edit expense | button | 55 | 0 | NOT TESTED |
| Reverse | button | 55 | 0 | NOT TESTED |

</details>

<details>
<summary>Connected MySQL ? admin ? Reports</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Today | button | 1 | 0 | NOT TESTED |
| This Week | button | 1 | 0 | NOT TESTED |
| This Month | button | 1 | 0 | NOT TESTED |
| This Year | button | 1 | 0 | NOT TESTED |
| Sales receipts (7) | button | 1 | 0 | NOT TESTED |
| Operating expenses | button | 1 | 0 | NOT TESTED |
| Outstanding repair payments | button | 1 | 0 | NOT TESTED |
| Export financial CSV | button | 1 | 0 | NOT TESTED |
| Print financial report | button | 1 | 0 | NOT TESTED |
| Refresh financial report | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>Connected MySQL ? admin ? Warranty</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Issue warranty | button | 1 | 0 | NOT TESTED |
| Search warranty records | input | 1 | 0 | PASS |
| WAR-00000001 · Dell Inspiron 15 · active | button | 1 | 0 | NOT TESTED |
| WAR-00000002 · ASUS VivoBook X515 · active | button | 1 | 0 | NOT TESTED |
| WAR-00000003 · HP Victus 15 · active | button | 1 | 0 | NOT TESTED |
| WAR-00000021 · Counter purchase · active | button | 1 | 0 | NOT TESTED |
| WAR-00000022 · Counter purchase · active | button | 1 | 0 | NOT TESTED |
| WAR-00000023 · Counter purchase · active | button | 1 | 0 | NOT TESTED |
| WAR-00000024 · Counter purchase · active | button | 1 | 0 | NOT TESTED |
| WAR-00000004 · Lenovo ThinkPad E14 · active | button | 1 | 0 | NOT TESTED |
| WAR-00000026 · Counter purchase · active | button | 1 | 0 | NOT TESTED |
| WAR-00000005 · Apple MacBook Pro 13 A2338 · active | button | 1 | 0 | NOT TESTED |
| WAR-00000025 · Counter purchase · active | button | 1 | 0 | NOT TESTED |
| WAR-00000027 · Counter purchase · active | button | 1 | 0 | NOT TESTED |
| WAR-00000006 · Acer Aspire A315 · active | button | 1 | 0 | NOT TESTED |
| WAR-00000007 · Samsung Galaxy A54 · active | button | 1 | 0 | NOT TESTED |
| WAR-00000008 · Apple iPhone 12 · active | button | 1 | 0 | NOT TESTED |
| WAR-00000009 · Lenovo IdeaPad 3 · active | button | 1 | 0 | NOT TESTED |
| WAR-00000010 · Dell Latitude 5420 · active | button | 1 | 0 | NOT TESTED |
| WAR-00000011 · Custom Ryzen 5 Gaming PC · active | button | 1 | 0 | NOT TESTED |
| WAR-00000012 · Samsung Galaxy Tab A8 · active | button | 1 | 0 | NOT TESTED |
| WAR-00000013 · HP ProBook 440 G8 · active | button | 1 | 0 | NOT TESTED |
| WAR-00000015 · Dell OptiPlex 7090 · active | button | 1 | 0 | NOT TESTED |
| WAR-00000017 · ASUS VivoBook X515 · active | button | 1 | 0 | NOT TESTED |
| WAR-00000019 · Lenovo ThinkPad E14 · active | button | 1 | 0 | NOT TESTED |
| WAR-00000014 · Xiaomi Redmi Note 12 · expired | button | 1 | 0 | NOT TESTED |
| WAR-00000016 · Dell Inspiron 15 · expired | button | 1 | 0 | NOT TESTED |
| WAR-00000018 · HP Victus 15 · expired | button | 1 | 0 | NOT TESTED |
| WAR-00000020 · Apple MacBook Pro 13 A2338 · expired | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>Connected MySQL ? admin ? Audit Log</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Export CSV | button | 1 | 0 | NOT TESTED |
| Action | select | 1 | 0 | NOT TESTED |
| Record type | select | 1 | 0 | NOT TESTED |
| Search | input | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>Connected MySQL ? admin ? Profile</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Display name | input | 1 | 0 | NOT TESTED |
| Save profile | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>Connected MySQL ? technician ? Repairs</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| (unnamed control) | input | 1 | 0 | NOT TESTED |
| Specializations (comma separated) | input | 1 | 0 | NOT TESTED |
| Skills (comma separated) | input | 1 | 0 | NOT TESTED |
| Capacity in minutes | input | 1 | 0 | NOT TESTED |
| Save availability | button | 1 | 0 | NOT TESTED |
| Search repairs | input | 1 | 0 | PASS |
| Repair status | select | 1 | 0 | NOT TESTED |
| Dell Inspiron 15 (live intake) · completed | button | 1 | 0 | NOT TESTED |
| Dell Inspiron 15 · completed | button | 3 | 0 | NOT TESTED |
| Dell Inspiron 15 · diagnosing | button | 1 | 0 | NOT TESTED |
| ASUS VivoBook X515 · completed | button | 3 | 0 | NOT TESTED |
| ASUS VivoBook X515 · repairing | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>Connected MySQL ? technician ? Inventory</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Search products | input | 1 | 0 | NOT TESTED |
| Filter by category | select | 1 | 0 | NOT TESTED |
| (unnamed control) | input | 1 | 0 | NOT TESTED |
| All | button | 1 | 0 | NOT TESTED |
| Accessories | button | 1 | 0 | NOT TESTED |
| Batteries | button | 1 | 0 | NOT TESTED |
| Cables | button | 1 | 0 | NOT TESTED |
| Chargers | button | 1 | 0 | NOT TESTED |
| Displays | button | 1 | 0 | NOT TESTED |
| RAM | button | 1 | 0 | NOT TESTED |
| Services | button | 1 | 0 | NOT TESTED |
| Spare Parts | button | 1 | 0 | NOT TESTED |
| Storage | button | 1 | 0 | NOT TESTED |
| Product▲ | button | 1 | 0 | NOT TESTED |
| Category | button | 1 | 0 | NOT TESTED |
| On hand | button | 1 | 0 | NOT TESTED |
| Price | button | 1 | 0 | NOT TESTED |
| Previous | button | 1 | 1 | NOT TESTED |
| 1 | button | 1 | 0 | NOT TESTED |
| 2 | button | 1 | 0 | NOT TESTED |
| 7 | button | 1 | 0 | NOT TESTED |
| Next | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>Connected MySQL ? technician ? Quotations</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Search quotations | input | 1 | 0 | NOT TESTED |
| Quotation status | select | 1 | 0 | NOT TESTED |
| QT-00000001 · Dell Inspiron 15 · invoiced | button | 1 | 0 | NOT TESTED |
| QT-00000002 · ASUS VivoBook X515 · invoiced | button | 1 | 0 | NOT TESTED |
| QT-00000016 · Dell Inspiron 15 · invoiced | button | 1 | 0 | NOT TESTED |
| QT-00000017 · ASUS VivoBook X515 · invoiced | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>Connected MySQL ? technician ? Profile</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Display name | input | 1 | 0 | NOT TESTED |
| Save profile | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>Connected MySQL ? customer ? Repairs</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Registered device | select | 1 | 0 | PASS |
| Device category | select | 1 | 0 | NOT TESTED |
| Brand | input | 1 | 0 | NOT TESTED |
| Model | input | 1 | 0 | NOT TESTED |
| Reported fault | textarea | 1 | 0 | PASS |
| Submit repair | button | 1 | 0 | PASS |
| Search repairs | input | 1 | 0 | PASS |
| Repair status | select | 1 | 0 | NOT TESTED |
| Dell Inspiron 15 (live intake) · completed | button | 1 | 0 | NOT TESTED |
| Dell Inspiron 15 · completed | button | 2 | 0 | NOT TESTED |
| Dell Inspiron 15 · received | button | 1 | 0 | NOT TESTED |
| Mark as read | button | 11 | 0 | PASS |

</details>

<details>
<summary>Connected MySQL ? customer ? Quotations</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Search quotations | input | 1 | 0 | NOT TESTED |
| Quotation status | select | 1 | 0 | NOT TESTED |
| QT-00000001 · Dell Inspiron 15 · invoiced | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>Connected MySQL ? customer ? Invoices</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Search invoices | input | 1 | 0 | NOT TESTED |
| Payment status | select | 1 | 0 | NOT TESTED |
| Refresh invoices | button | 1 | 0 | NOT TESTED |
| INV-179 | button | 1 | 0 | NOT TESTED |
| INV-144 | button | 1 | 0 | NOT TESTED |
| INV-00000001 | button | 1 | 0 | NOT TESTED |
| INV-00000031 | button | 1 | 0 | NOT TESTED |
| INV-174 | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>Connected MySQL ? customer ? Warranty</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Search warranty records | input | 1 | 0 | NOT TESTED |
| WAR-00000001 · Dell Inspiron 15 · active | button | 1 | 0 | NOT TESTED |
| WAR-00000021 · Counter purchase · active | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>Connected MySQL ? customer ? Notifications</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Mark as read | button | 11 | 0 | NOT TESTED |

</details>

<details>
<summary>Connected MySQL ? customer ? Support</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Registered device | select | 1 | 0 | NOT TESTED |
| Device category | select | 1 | 0 | NOT TESTED |
| Brand | input | 1 | 0 | NOT TESTED |
| Model | input | 1 | 0 | NOT TESTED |
| Reported fault | textarea | 1 | 0 | NOT TESTED |
| Submit repair | button | 1 | 0 | NOT TESTED |
| Search repairs | input | 1 | 0 | NOT TESTED |
| Repair status | select | 1 | 0 | NOT TESTED |
| Dell Inspiron 15 (live intake) · completed | button | 1 | 0 | NOT TESTED |
| Dell Inspiron 15 · completed | button | 2 | 0 | NOT TESTED |
| Dell Inspiron 15 · received | button | 1 | 0 | NOT TESTED |
| Mark as read | button | 11 | 0 | NOT TESTED |

</details>

<details>
<summary>Connected MySQL ? customer ? Profile</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Display name | input | 1 | 0 | NOT TESTED |
| Save profile | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Admin ? Dashboard</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Today's SalesRs. 00 sales today | button | 1 | 0 | NOT TESTED |
| Repair IncomeRs. 0collected on repair invoices | button | 1 | 0 | NOT TESTED |
| Today's ExpensesRs. 0recorded against this branch | button | 1 | 0 | NOT TESTED |
| Today's ProfitRs. 0after cost of goods and expenses | button | 1 | 0 | NOT TESTED |
| Active Repairs40 unassigned · 8 overdue | button | 1 | 0 | NOT TESTED |
| Low Stock Items22 critical | button | 1 | 0 | NOT TESTED |
| Week | button | 1 | 0 | NOT TESTED |
| Month | button | 1 | 0 | NOT TESTED |
| Board | button | 1 | 0 | NOT TESTED |
| View all | button | 2 | 0 | NOT TESTED |
| Open repair FX-2026-004815 | button | 1 | 0 | NOT TESTED |
| Open repair FX-2026-004816 | button | 1 | 0 | NOT TESTED |
| Open repair FX-2026-004817 | button | 1 | 0 | NOT TESTED |
| Open repair FX-2026-004821 | button | 1 | 0 | NOT TESTED |
| Stock adjustments | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Admin ? Repairs</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Export | button | 1 | 0 | NOT TESTED |
| New Repair | button | 1 | 0 | NOT TESTED |
| Search repair ID, customer or device... | input | 1 | 0 | NOT TESTED |
| Filter by status | select | 1 | 0 | NOT TESTED |
| Filter by technician | select | 1 | 0 | NOT TESTED |
| Open repair FX-2026-004815 | button | 1 | 0 | NOT TESTED |
| Open repair FX-2026-004816 | button | 1 | 0 | NOT TESTED |
| Open repair FX-2026-004817 | button | 1 | 0 | NOT TESTED |
| Open repair FX-2026-004821 | button | 1 | 0 | NOT TESTED |
| Open repair FX-2026-004820 | button | 1 | 0 | NOT TESTED |
| Open repair FX-2026-004819 | button | 1 | 0 | NOT TESTED |
| Open repair FX-2026-004818 | button | 1 | 0 | NOT TESTED |
| Open repair FX-2026-004814 | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Admin ? Repair Board</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| FX-2026-004815NormalApple iPad AirNimal Perera264d overdueU | button | 1 | 0 | NOT TESTED |
| FX-2026-004817HighAsus VivoBook 15Ruwan Bandara264d overdueKS | button | 1 | 0 | NOT TESTED |
| FX-2026-004816LowLenovo IdeaCentre 3Dilani Wijeratne264d overdueU | button | 1 | 0 | NOT TESTED |
| FX-2026-004819UrgentHP Victus 15Kasun Silva266d overdueJS | button | 1 | 0 | NOT TESTED |
| FX-2026-004821HighDell Latitude 5420Nimal Perera264d overdueJS | button | 1 | 0 | NOT TESTED |
| FX-2026-004820NormalApple iPhone 13Amaya Fernando264d overdueKS | button | 1 | 0 | NOT TESTED |
| FX-2026-004814HighApple MacBook Air M2Amaya Fernando270d overdueJS | button | 1 | 0 | NOT TESTED |
| FX-2026-004818NormalSamsung Galaxy S23Tharindu JayasingheReady nowAP | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Admin ? New Repair</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Existing customer | button | 1 | 0 | NOT TESTED |
| New customer | button | 1 | 0 | NOT TESTED |
| Find customer | input | 1 | 0 | NOT TESTED |
| AFAmaya Fernando+94762345678 · amaya@example.com | button | 1 | 0 | NOT TESTED |
| DWDilani Wijeratne+94775678901 · dilani@example.com | button | 1 | 0 | NOT TESTED |
| KSKasun Silva+94713456789 · kasun@example.com | button | 1 | 0 | NOT TESTED |
| NPNimal Perera+94771234567 · nimal@example.com | button | 1 | 0 | NOT TESTED |
| RBRuwan Bandara+94716789012 · ruwan@example.com | button | 1 | 0 | NOT TESTED |
| Back | button | 1 | 0 | NOT TESTED |
| Continue | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Admin ? Customers</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Add customer | button | 1 | 0 | NOT TESTED |
| Search… | input | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Admin ? POS</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Search products, SKU or scan barcode... | input | 1 | 0 | NOT TESTED |
| All products | button | 1 | 0 | NOT TESTED |
| Accessories | button | 1 | 0 | NOT TESTED |
| Spare Parts | button | 1 | 0 | NOT TESTED |
| Cables | button | 1 | 0 | NOT TESTED |
| Chargers | button | 1 | 0 | NOT TESTED |
| Services | button | 1 | 0 | NOT TESTED |
| Add 14" Laptop Sleeve | button | 1 | 0 | NOT TESTED |
| Add Dell Latitude 5420 Battery | button | 1 | 0 | NOT TESTED |
| Add USB-C Fast Cable | button | 1 | 0 | NOT TESTED |
| Add 65W Laptop Charger | button | 1 | 0 | NOT TESTED |
| Add iPhone 13 Display | button | 1 | 0 | NOT TESTED |
| Add HP Victus 15 Cooling Fan | button | 1 | 0 | NOT TESTED |
| Add USB-C 7-in-1 Hub | button | 1 | 0 | NOT TESTED |
| Add USB Keyboard | button | 1 | 0 | NOT TESTED |
| Add DDR4 8GB RAM | button | 1 | 0 | NOT TESTED |
| Add Full Cooling Service | button | 1 | 0 | NOT TESTED |
| Add Thermal Compound Replacement | button | 1 | 0 | NOT TESTED |
| Add 512GB NVMe SSD | button | 1 | 0 | NOT TESTED |
| Clear the cart | button | 1 | 0 | NOT TESTED |
| Add customerOptional for walk-in sales | button | 1 | 0 | NOT TESTED |
| 0 | input | 1 | 0 | NOT TESTED |
| Cash | button | 1 | 0 | NOT TESTED |
| Card | button | 1 | 0 | NOT TESTED |
| Bank | button | 1 | 0 | NOT TESTED |
| Complete sale · Rs. 0 | button | 1 | 1 | NOT TESTED |
| Hold sale | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Admin ? Sales</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |

</details>

<details>
<summary>IndexedDB prototype ? Admin ? Cash Register</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Opening float (Rs.) | input | 1 | 0 | NOT TESTED |
| Note (optional) | input | 1 | 0 | NOT TESTED |
| Open register | button | 1 | 1 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Admin ? Inventory</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Search products | input | 1 | 0 | NOT TESTED |
| Filter by category | select | 1 | 0 | NOT TESTED |
| (unnamed control) | input | 1 | 0 | NOT TESTED |
| Import CSV | button | 1 | 0 | NOT TESTED |
| Export 12 | button | 1 | 0 | NOT TESTED |
| Add product | button | 1 | 0 | NOT TESTED |
| All | button | 1 | 0 | NOT TESTED |
| Accessories | button | 1 | 0 | NOT TESTED |
| Cables | button | 1 | 0 | NOT TESTED |
| Chargers | button | 1 | 0 | NOT TESTED |
| Services | button | 1 | 0 | NOT TESTED |
| Spare Parts | button | 1 | 0 | NOT TESTED |
| Product▲ | button | 1 | 0 | NOT TESTED |
| Category | button | 1 | 0 | NOT TESTED |
| On hand | button | 1 | 0 | NOT TESTED |
| Cost | button | 1 | 0 | NOT TESTED |
| Price | button | 1 | 0 | NOT TESTED |
| Edit 14" Laptop Sleeve | button | 1 | 0 | NOT TESTED |
| Delete 14" Laptop Sleeve | button | 1 | 0 | NOT TESTED |
| Edit 512GB NVMe SSD | button | 1 | 0 | NOT TESTED |
| Delete 512GB NVMe SSD | button | 1 | 0 | NOT TESTED |
| Edit 65W Laptop Charger | button | 1 | 0 | NOT TESTED |
| Delete 65W Laptop Charger | button | 1 | 0 | NOT TESTED |
| Edit DDR4 8GB RAM | button | 1 | 0 | NOT TESTED |
| Delete DDR4 8GB RAM | button | 1 | 0 | NOT TESTED |
| Edit Dell Latitude 5420 Battery | button | 1 | 0 | NOT TESTED |
| Delete Dell Latitude 5420 Battery | button | 1 | 0 | NOT TESTED |
| Edit Full Cooling Service | button | 1 | 0 | NOT TESTED |
| Delete Full Cooling Service | button | 1 | 0 | NOT TESTED |
| Edit HP Victus 15 Cooling Fan | button | 1 | 0 | NOT TESTED |
| Delete HP Victus 15 Cooling Fan | button | 1 | 0 | NOT TESTED |
| Edit iPhone 13 Display | button | 1 | 0 | NOT TESTED |
| Delete iPhone 13 Display | button | 1 | 0 | NOT TESTED |
| Edit Thermal Compound Replacement | button | 1 | 0 | NOT TESTED |
| Delete Thermal Compound Replacement | button | 1 | 0 | NOT TESTED |
| Edit USB Keyboard | button | 1 | 0 | NOT TESTED |
| Delete USB Keyboard | button | 1 | 0 | NOT TESTED |
| Previous | button | 1 | 1 | NOT TESTED |
| 1 | button | 1 | 0 | NOT TESTED |
| 2 | button | 1 | 0 | NOT TESTED |
| Next | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Admin ? Stock Adjustments</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Product | select | 1 | 0 | NOT TESTED |
| Direction | select | 1 | 0 | NOT TESTED |
| Units | input | 1 | 0 | NOT TESTED |
| Reason | input | 1 | 0 | NOT TESTED |
| Record | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Admin ? Purchase Orders</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Purchase orders | button | 1 | 0 | NOT TESTED |
| Suppliers | button | 1 | 0 | NOT TESTED |
| Export CSV | button | 1 | 1 | NOT TESTED |
| Supplier | select | 1 | 0 | NOT TESTED |
| Part | select | 1 | 0 | NOT TESTED |
| Quantity | input | 1 | 0 | NOT TESTED |
| Unit cost | input | 1 | 0 | NOT TESTED |
| Add line | button | 1 | 0 | NOT TESTED |
| Raise and send order | button | 1 | 1 | NOT TESTED |
| Search purchases | input | 1 | 0 | NOT TESTED |
| Purchase status | select | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Admin ? Suppliers</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Purchase orders | button | 1 | 0 | NOT TESTED |
| Suppliers | button | 1 | 0 | NOT TESTED |
| Export CSV | button | 1 | 1 | NOT TESTED |
| Supplier | select | 1 | 0 | NOT TESTED |
| Part | select | 1 | 0 | NOT TESTED |
| Quantity | input | 1 | 0 | NOT TESTED |
| Unit cost | input | 1 | 0 | NOT TESTED |
| Add line | button | 1 | 0 | NOT TESTED |
| Raise and send order | button | 1 | 1 | NOT TESTED |
| Search purchases | input | 1 | 0 | NOT TESTED |
| Purchase status | select | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Admin ? Estimates</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Compose | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Admin ? Invoices</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Create | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Admin ? Payments</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |

</details>

<details>
<summary>IndexedDB prototype ? Admin ? Refunds</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |

</details>

<details>
<summary>IndexedDB prototype ? Admin ? Warranty</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Cover | button | 1 | 0 | NOT TESTED |
| Claims | button | 1 | 0 | NOT TESTED |
| Cover terms | button | 1 | 0 | NOT TESTED |
| Export CSV | button | 1 | 1 | NOT TESTED |
| Cover terms | select | 1 | 0 | NOT TESTED |
| Customer | select | 1 | 0 | NOT TESTED |
| Product (optional) | select | 1 | 0 | NOT TESTED |
| Issue | button | 1 | 1 | NOT TESTED |
| Search | input | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Admin ? Warranty Claims</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Cover | button | 1 | 0 | NOT TESTED |
| Claims | button | 1 | 0 | NOT TESTED |
| Cover terms | button | 1 | 0 | NOT TESTED |
| Export CSV | button | 1 | 1 | NOT TESTED |
| Cover terms | select | 1 | 0 | NOT TESTED |
| Customer | select | 1 | 0 | NOT TESTED |
| Product (optional) | select | 1 | 0 | NOT TESTED |
| Issue | button | 1 | 1 | NOT TESTED |
| Search | input | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Admin ? Finance</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Export CSV | button | 1 | 0 | NOT TESTED |
| Today | button | 1 | 0 | NOT TESTED |
| Last 7 days | button | 1 | 0 | NOT TESTED |
| This month | button | 1 | 0 | NOT TESTED |
| Custom range | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Admin ? Expenses</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Category | select | 2 | 0 | NOT TESTED |
| Amount | input | 1 | 0 | NOT TESTED |
| Description | input | 1 | 0 | NOT TESTED |
| Method | select | 1 | 0 | NOT TESTED |
| Date spent | input | 1 | 0 | NOT TESTED |
| Record | button | 1 | 0 | NOT TESTED |
| Export CSV | button | 1 | 1 | NOT TESTED |
| From | input | 1 | 0 | NOT TESTED |
| To | input | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Admin ? Receivables</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Create | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Admin ? Reports</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Export CSV | button | 1 | 0 | NOT TESTED |
| Today | button | 1 | 0 | NOT TESTED |
| Last 7 days | button | 1 | 0 | NOT TESTED |
| This month | button | 1 | 0 | NOT TESTED |
| Custom range | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Admin ? AI Diagnosis</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Device type | select | 1 | 0 | NOT TESTED |
| Brand & model | input | 1 | 0 | NOT TESTED |
| Customer complaint | textarea | 1 | 0 | NOT TESTED |
| Technician observations | textarea | 1 | 0 | NOT TESTED |
| Analyze symptoms | button | 1 | 1 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Admin ? Notifications</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |

</details>

<details>
<summary>IndexedDB prototype ? Admin ? Audit Log</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Export CSV | button | 1 | 1 | NOT TESTED |
| Action | select | 1 | 0 | NOT TESTED |
| Record type | select | 1 | 0 | NOT TESTED |
| Search | input | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Technician ? Dashboard</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| View workspace | button | 1 | 0 | NOT TESTED |
| Open repair FX-2026-004821 | button | 1 | 0 | NOT TESTED |
| Open repair FX-2026-004819 | button | 1 | 0 | NOT TESTED |
| Open repair FX-2026-004814 | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Technician ? My Repairs</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Search repair ID, customer or device... | input | 1 | 0 | NOT TESTED |
| Filter by status | select | 1 | 0 | NOT TESTED |
| Open repair FX-2026-004821 | button | 1 | 0 | NOT TESTED |
| Open repair FX-2026-004819 | button | 1 | 0 | NOT TESTED |
| Open repair FX-2026-004814 | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Technician ? Diagnosis</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Device type | select | 1 | 0 | NOT TESTED |
| Brand & model | input | 1 | 0 | NOT TESTED |
| Customer complaint | textarea | 1 | 0 | NOT TESTED |
| Technician observations | textarea | 1 | 0 | NOT TESTED |
| Analyze symptoms | button | 1 | 1 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Technician ? Notifications</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |

</details>

<details>
<summary>IndexedDB prototype ? Technician ? Profile</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| (unnamed control) | input | 1 | 0 | NOT TESTED |
| Specializations (laptop, desktop, mobile, tablet, other) | input | 1 | 0 | NOT TESTED |
| Skills (comma separated) | input | 1 | 0 | NOT TESTED |
| Capacity in minutes | input | 1 | 0 | NOT TESTED |
| Save availability | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Manager ? Dashboard</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| View all | button | 1 | 0 | NOT TESTED |
| Open repair FX-2026-004815 | button | 1 | 0 | NOT TESTED |
| Open repair FX-2026-004817 | button | 1 | 0 | NOT TESTED |
| Open repair FX-2026-004821 | button | 1 | 0 | NOT TESTED |
| Open repair FX-2026-004820 | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Manager ? Repairs</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Export | button | 1 | 0 | NOT TESTED |
| New Repair | button | 1 | 0 | NOT TESTED |
| Search repair ID, customer or device... | input | 1 | 0 | NOT TESTED |
| Filter by status | select | 1 | 0 | NOT TESTED |
| Filter by technician | select | 1 | 0 | NOT TESTED |
| Open repair FX-2026-004815 | button | 1 | 0 | NOT TESTED |
| Open repair FX-2026-004817 | button | 1 | 0 | NOT TESTED |
| Open repair FX-2026-004821 | button | 1 | 0 | NOT TESTED |
| Open repair FX-2026-004820 | button | 1 | 0 | NOT TESTED |
| Open repair FX-2026-004819 | button | 1 | 0 | NOT TESTED |
| Open repair FX-2026-004814 | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Manager ? Repair Board</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| FX-2026-004815NormalApple iPad AirNimal Perera264d overdueU | button | 1 | 0 | NOT TESTED |
| FX-2026-004817HighAsus VivoBook 15Ruwan Bandara264d overdueKS | button | 1 | 0 | NOT TESTED |
| FX-2026-004819UrgentHP Victus 15Kasun Silva266d overdueJS | button | 1 | 0 | NOT TESTED |
| FX-2026-004821HighDell Latitude 5420Nimal Perera264d overdueJS | button | 1 | 0 | NOT TESTED |
| FX-2026-004820NormalApple iPhone 13Amaya Fernando264d overdueKS | button | 1 | 0 | NOT TESTED |
| FX-2026-004814HighApple MacBook Air M2Amaya Fernando270d overdueJS | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Manager ? Customers</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Add customer | button | 1 | 0 | NOT TESTED |
| Search… | input | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Manager ? POS</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Search products, SKU or scan barcode... | input | 1 | 0 | NOT TESTED |
| All products | button | 1 | 0 | NOT TESTED |
| Accessories | button | 1 | 0 | NOT TESTED |
| Spare Parts | button | 1 | 0 | NOT TESTED |
| Cables | button | 1 | 0 | NOT TESTED |
| Chargers | button | 1 | 0 | NOT TESTED |
| Services | button | 1 | 0 | NOT TESTED |
| Add 14" Laptop Sleeve | button | 1 | 0 | NOT TESTED |
| Add Dell Latitude 5420 Battery | button | 1 | 0 | NOT TESTED |
| Add USB-C Fast Cable | button | 1 | 0 | NOT TESTED |
| Add 65W Laptop Charger | button | 1 | 0 | NOT TESTED |
| Add iPhone 13 Display | button | 1 | 0 | NOT TESTED |
| Add HP Victus 15 Cooling Fan | button | 1 | 0 | NOT TESTED |
| Add USB-C 7-in-1 Hub | button | 1 | 0 | NOT TESTED |
| Add USB Keyboard | button | 1 | 0 | NOT TESTED |
| Add DDR4 8GB RAM | button | 1 | 0 | NOT TESTED |
| Add Full Cooling Service | button | 1 | 0 | NOT TESTED |
| Add Thermal Compound Replacement | button | 1 | 0 | NOT TESTED |
| Add 512GB NVMe SSD | button | 1 | 0 | NOT TESTED |
| Clear the cart | button | 1 | 0 | NOT TESTED |
| Add customerOptional for walk-in sales | button | 1 | 0 | NOT TESTED |
| 0 | input | 1 | 0 | NOT TESTED |
| Cash | button | 1 | 0 | NOT TESTED |
| Card | button | 1 | 0 | NOT TESTED |
| Bank | button | 1 | 0 | NOT TESTED |
| Complete sale · Rs. 0 | button | 1 | 1 | NOT TESTED |
| Hold sale | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Manager ? Sales</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |

</details>

<details>
<summary>IndexedDB prototype ? Manager ? Invoices</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Create | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Manager ? Payments</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |

</details>

<details>
<summary>IndexedDB prototype ? Manager ? Refunds</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |

</details>

<details>
<summary>IndexedDB prototype ? Manager ? Inventory</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Search products | input | 1 | 0 | NOT TESTED |
| Filter by category | select | 1 | 0 | NOT TESTED |
| (unnamed control) | input | 1 | 0 | NOT TESTED |
| Import CSV | button | 1 | 0 | NOT TESTED |
| Export 12 | button | 1 | 0 | NOT TESTED |
| Add product | button | 1 | 0 | NOT TESTED |
| All | button | 1 | 0 | NOT TESTED |
| Accessories | button | 1 | 0 | NOT TESTED |
| Cables | button | 1 | 0 | NOT TESTED |
| Chargers | button | 1 | 0 | NOT TESTED |
| Services | button | 1 | 0 | NOT TESTED |
| Spare Parts | button | 1 | 0 | NOT TESTED |
| Product▲ | button | 1 | 0 | NOT TESTED |
| Category | button | 1 | 0 | NOT TESTED |
| On hand | button | 1 | 0 | NOT TESTED |
| Cost | button | 1 | 0 | NOT TESTED |
| Price | button | 1 | 0 | NOT TESTED |
| Edit 14" Laptop Sleeve | button | 1 | 0 | NOT TESTED |
| Delete 14" Laptop Sleeve | button | 1 | 0 | NOT TESTED |
| Edit 512GB NVMe SSD | button | 1 | 0 | NOT TESTED |
| Delete 512GB NVMe SSD | button | 1 | 0 | NOT TESTED |
| Edit 65W Laptop Charger | button | 1 | 0 | NOT TESTED |
| Delete 65W Laptop Charger | button | 1 | 0 | NOT TESTED |
| Edit DDR4 8GB RAM | button | 1 | 0 | NOT TESTED |
| Delete DDR4 8GB RAM | button | 1 | 0 | NOT TESTED |
| Edit Dell Latitude 5420 Battery | button | 1 | 0 | NOT TESTED |
| Delete Dell Latitude 5420 Battery | button | 1 | 0 | NOT TESTED |
| Edit Full Cooling Service | button | 1 | 0 | NOT TESTED |
| Delete Full Cooling Service | button | 1 | 0 | NOT TESTED |
| Edit HP Victus 15 Cooling Fan | button | 1 | 0 | NOT TESTED |
| Delete HP Victus 15 Cooling Fan | button | 1 | 0 | NOT TESTED |
| Edit iPhone 13 Display | button | 1 | 0 | NOT TESTED |
| Delete iPhone 13 Display | button | 1 | 0 | NOT TESTED |
| Edit Thermal Compound Replacement | button | 1 | 0 | NOT TESTED |
| Delete Thermal Compound Replacement | button | 1 | 0 | NOT TESTED |
| Edit USB Keyboard | button | 1 | 0 | NOT TESTED |
| Delete USB Keyboard | button | 1 | 0 | NOT TESTED |
| Previous | button | 1 | 1 | NOT TESTED |
| 1 | button | 1 | 0 | NOT TESTED |
| 2 | button | 1 | 0 | NOT TESTED |
| Next | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Manager ? Stock Adjustments</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Product | select | 1 | 0 | NOT TESTED |
| Direction | select | 1 | 0 | NOT TESTED |
| Units | input | 1 | 0 | NOT TESTED |
| Reason | input | 1 | 0 | NOT TESTED |
| Record | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Manager ? Purchase Orders</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Purchase orders | button | 1 | 0 | NOT TESTED |
| Suppliers | button | 1 | 0 | NOT TESTED |
| Export CSV | button | 1 | 1 | NOT TESTED |
| Supplier | select | 1 | 0 | NOT TESTED |
| Part | select | 1 | 0 | NOT TESTED |
| Quantity | input | 1 | 0 | NOT TESTED |
| Unit cost | input | 1 | 0 | NOT TESTED |
| Add line | button | 1 | 0 | NOT TESTED |
| Raise and send order | button | 1 | 1 | NOT TESTED |
| Search purchases | input | 1 | 0 | NOT TESTED |
| Purchase status | select | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Manager ? Suppliers</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Purchase orders | button | 1 | 0 | NOT TESTED |
| Suppliers | button | 1 | 0 | NOT TESTED |
| Export CSV | button | 1 | 1 | NOT TESTED |
| Supplier | select | 1 | 0 | NOT TESTED |
| Part | select | 1 | 0 | NOT TESTED |
| Quantity | input | 1 | 0 | NOT TESTED |
| Unit cost | input | 1 | 0 | NOT TESTED |
| Add line | button | 1 | 0 | NOT TESTED |
| Raise and send order | button | 1 | 1 | NOT TESTED |
| Search purchases | input | 1 | 0 | NOT TESTED |
| Purchase status | select | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Manager ? Estimates</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Compose | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Manager ? Warranty</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Cover | button | 1 | 0 | NOT TESTED |
| Claims | button | 1 | 0 | NOT TESTED |
| Cover terms | button | 1 | 0 | NOT TESTED |
| Export CSV | button | 1 | 1 | NOT TESTED |
| Cover terms | select | 1 | 0 | NOT TESTED |
| Customer | select | 1 | 0 | NOT TESTED |
| Product (optional) | select | 1 | 0 | NOT TESTED |
| Issue | button | 1 | 1 | NOT TESTED |
| Search | input | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Manager ? Warranty Claims</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Cover | button | 1 | 0 | NOT TESTED |
| Claims | button | 1 | 0 | NOT TESTED |
| Cover terms | button | 1 | 0 | NOT TESTED |
| Export CSV | button | 1 | 1 | NOT TESTED |
| Cover terms | select | 1 | 0 | NOT TESTED |
| Customer | select | 1 | 0 | NOT TESTED |
| Product (optional) | select | 1 | 0 | NOT TESTED |
| Issue | button | 1 | 1 | NOT TESTED |
| Search | input | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Manager ? Expenses</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Category | select | 2 | 0 | NOT TESTED |
| Amount | input | 1 | 0 | NOT TESTED |
| Description | input | 1 | 0 | NOT TESTED |
| Method | select | 1 | 0 | NOT TESTED |
| Date spent | input | 1 | 0 | NOT TESTED |
| Record | button | 1 | 0 | NOT TESTED |
| Export CSV | button | 1 | 1 | NOT TESTED |
| From | input | 1 | 0 | NOT TESTED |
| To | input | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Manager ? Receivables</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Create | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Manager ? Reports</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Export CSV | button | 1 | 0 | NOT TESTED |
| Today | button | 1 | 0 | NOT TESTED |
| Last 7 days | button | 1 | 0 | NOT TESTED |
| This month | button | 1 | 0 | NOT TESTED |
| Custom range | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Manager ? Notifications</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |

</details>

<details>
<summary>IndexedDB prototype ? Cashier ? Dashboard</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Open POS | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Cashier ? POS</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Search products, SKU or scan barcode... | input | 1 | 0 | NOT TESTED |
| All products | button | 1 | 0 | NOT TESTED |
| Accessories | button | 1 | 0 | NOT TESTED |
| Spare Parts | button | 1 | 0 | NOT TESTED |
| Cables | button | 1 | 0 | NOT TESTED |
| Chargers | button | 1 | 0 | NOT TESTED |
| Services | button | 1 | 0 | NOT TESTED |
| Add 14" Laptop Sleeve | button | 1 | 0 | NOT TESTED |
| Add Dell Latitude 5420 Battery | button | 1 | 0 | NOT TESTED |
| Add USB-C Fast Cable | button | 1 | 0 | NOT TESTED |
| Add 65W Laptop Charger | button | 1 | 0 | NOT TESTED |
| Add iPhone 13 Display | button | 1 | 0 | NOT TESTED |
| Add HP Victus 15 Cooling Fan | button | 1 | 0 | NOT TESTED |
| Add USB-C 7-in-1 Hub | button | 1 | 0 | NOT TESTED |
| Add USB Keyboard | button | 1 | 0 | NOT TESTED |
| Add DDR4 8GB RAM | button | 1 | 0 | NOT TESTED |
| Add Full Cooling Service | button | 1 | 0 | NOT TESTED |
| Add Thermal Compound Replacement | button | 1 | 0 | NOT TESTED |
| Add 512GB NVMe SSD | button | 1 | 0 | NOT TESTED |
| Clear the cart | button | 1 | 0 | NOT TESTED |
| Add customerOptional for walk-in sales | button | 1 | 0 | NOT TESTED |
| 0 | input | 1 | 0 | NOT TESTED |
| Cash | button | 1 | 0 | NOT TESTED |
| Card | button | 1 | 0 | NOT TESTED |
| Bank | button | 1 | 0 | NOT TESTED |
| Complete sale · Rs. 0 | button | 1 | 1 | NOT TESTED |
| Hold sale | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Cashier ? Customers</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Add customer | button | 1 | 0 | NOT TESTED |
| Search… | input | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Cashier ? Products</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Search products | input | 1 | 0 | NOT TESTED |
| Filter by category | select | 1 | 0 | NOT TESTED |
| (unnamed control) | input | 1 | 0 | NOT TESTED |
| Import CSV | button | 1 | 0 | NOT TESTED |
| Export 12 | button | 1 | 0 | NOT TESTED |
| Add product | button | 1 | 0 | NOT TESTED |
| All | button | 1 | 0 | NOT TESTED |
| Accessories | button | 1 | 0 | NOT TESTED |
| Cables | button | 1 | 0 | NOT TESTED |
| Chargers | button | 1 | 0 | NOT TESTED |
| Services | button | 1 | 0 | NOT TESTED |
| Spare Parts | button | 1 | 0 | NOT TESTED |
| Product▲ | button | 1 | 0 | NOT TESTED |
| Category | button | 1 | 0 | NOT TESTED |
| On hand | button | 1 | 0 | NOT TESTED |
| Cost | button | 1 | 0 | NOT TESTED |
| Price | button | 1 | 0 | NOT TESTED |
| Edit 14" Laptop Sleeve | button | 1 | 0 | NOT TESTED |
| Delete 14" Laptop Sleeve | button | 1 | 0 | NOT TESTED |
| Edit 512GB NVMe SSD | button | 1 | 0 | NOT TESTED |
| Delete 512GB NVMe SSD | button | 1 | 0 | NOT TESTED |
| Edit 65W Laptop Charger | button | 1 | 0 | NOT TESTED |
| Delete 65W Laptop Charger | button | 1 | 0 | NOT TESTED |
| Edit DDR4 8GB RAM | button | 1 | 0 | NOT TESTED |
| Delete DDR4 8GB RAM | button | 1 | 0 | NOT TESTED |
| Edit Dell Latitude 5420 Battery | button | 1 | 0 | NOT TESTED |
| Delete Dell Latitude 5420 Battery | button | 1 | 0 | NOT TESTED |
| Edit Full Cooling Service | button | 1 | 0 | NOT TESTED |
| Delete Full Cooling Service | button | 1 | 0 | NOT TESTED |
| Edit HP Victus 15 Cooling Fan | button | 1 | 0 | NOT TESTED |
| Delete HP Victus 15 Cooling Fan | button | 1 | 0 | NOT TESTED |
| Edit iPhone 13 Display | button | 1 | 0 | NOT TESTED |
| Delete iPhone 13 Display | button | 1 | 0 | NOT TESTED |
| Edit Thermal Compound Replacement | button | 1 | 0 | NOT TESTED |
| Delete Thermal Compound Replacement | button | 1 | 0 | NOT TESTED |
| Edit USB Keyboard | button | 1 | 0 | NOT TESTED |
| Delete USB Keyboard | button | 1 | 0 | NOT TESTED |
| Previous | button | 1 | 1 | NOT TESTED |
| 1 | button | 1 | 0 | NOT TESTED |
| 2 | button | 1 | 0 | NOT TESTED |
| Next | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Cashier ? Sales</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |

</details>

<details>
<summary>IndexedDB prototype ? Cashier ? Invoices</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Create | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Cashier ? Payments</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |

</details>

<details>
<summary>IndexedDB prototype ? Cashier ? Cash Register</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Opening float (Rs.) | input | 1 | 0 | NOT TESTED |
| Note (optional) | input | 1 | 0 | NOT TESTED |
| Open register | button | 1 | 1 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Cashier ? Warranty</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Cover | button | 1 | 0 | NOT TESTED |
| Claims | button | 1 | 0 | NOT TESTED |
| Cover terms | button | 1 | 0 | NOT TESTED |
| Export CSV | button | 1 | 1 | NOT TESTED |
| Cover terms | select | 1 | 0 | NOT TESTED |
| Customer | select | 1 | 0 | NOT TESTED |
| Product (optional) | select | 1 | 0 | NOT TESTED |
| Issue | button | 1 | 1 | NOT TESTED |
| Search | input | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Cashier ? Notifications</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |

</details>

<details>
<summary>IndexedDB prototype ? Cashier ? Profile</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |

</details>

<details>
<summary>IndexedDB prototype ? Customer ? Dashboard</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| View repair details | button | 1 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Customer ? My Repairs</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |
| Track repair | button | 2 | 0 | NOT TESTED |

</details>

<details>
<summary>IndexedDB prototype ? Customer ? Estimates</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |

</details>

<details>
<summary>IndexedDB prototype ? Customer ? Invoices</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |

</details>

<details>
<summary>IndexedDB prototype ? Customer ? Payments</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |

</details>

<details>
<summary>IndexedDB prototype ? Customer ? Notifications</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |

</details>

<details>
<summary>IndexedDB prototype ? Customer ? Profile</summary>

| Control | Kind | Visible instances | Disabled instances | Direct browser evidence |
| --- | --- | ---: | ---: | --- |

</details>
