# Proposal compliance matrix

> Earlier project notes. [Current technology compliance report](../architecture/TECHNOLOGY_COMPLIANCE_REPORT.md).

Reference reviewed: `Proposal Presentation.pptx` from Downloads. Its title, CINEC Campus degree program and SE2204 module match the brief. The requested filename with the parenthetical suffix was not found.

| Slides | Requirement | Existing implementation and gap | Implementation checklist | Verification status |
|---|---|---|---|---|
| 3–4, 7, 12 | React, responsive prototype | Existing React workspace. Prior audit covered selected browser journeys. | Retest existing UI and preserve its branding. | NOT TESTED in this audit |
| 11–12 | Node REST, MySQL and layered architecture | React originally used Dexie and dormant Firebase helpers. | Added connected mode, MySQL driver and schema in `server/`. Isolated DB verification pending. | BLOCKED |
| 12 | JWT, role checks and password hashing | Demo identities were selected in the browser. | Added JWT and Argon2id in `server/authentication/jwt-and-passwords.mjs`, scoped queries and staff provisioning. Crypto tests passed; connected auth needs MySQL. | BLOCKED |
| 3–5, 7, 12 | Fault, recommendations, cost and time from Python ML | Standalone local rule engine. No verified labeled repair dataset. | Added training, holdout evaluation and inference in `ai/`; Node prediction endpoint and React review display. Algorithm test passed. Train on approved data and verify hosted inference. | BLOCKED |
| 3–5, 7, 11 | Automatic technician allocation | Repairs originally accepted a manually selected technician. | Added shared scorer, profile, history and manual override. Local scoring and repository tests passed. | FIXED AND RETESTED locally. BLOCKED on MySQL |
| 4, 7, 11–12 | Intake, repair stages, history and live tracking | Local records and status history. | Added connected intake, status transactions, and polling. Cross-account and database verification pending. | BLOCKED |
| 4, 7, 11–12 | Inventory, invoicing, payments, reporting | Originally backed by the browser repository. | Added MySQL stock movement, invoice, payment and report routes plus React forms. Shared invoice formula and amount validation tests passed. Isolated transaction workflow remains pending. | BLOCKED |
| 4, 7, 12 | Persistent notifications and chat | Local derived alerts. No prior chat storage. | Added connected recipient checks, transactional notifications, conversation, timestamps and read state. MySQL verification pending. | BLOCKED |
| 12 | Cloud storage and secure uploads | Firebase wrappers and rules exist. Configured provider integration has no observed evidence. | Validate configuration, authorization and upload round trip. | BLOCKED |
| 8, 11 | UML, requirements and evidence | Prior engineering documents and audit. No observed interview or usability evidence. | Document the implemented architecture and results only. | NOT TESTED |

## Software requirements and use cases

- Customers register, authenticate, submit a device fault, track the job, and communicate with authorized staff. Every repair read uses account scope in connected mode.
- Technicians set capacity, view assigned work, request a reviewable diagnostic suggestion, and update permitted stages. Managers and administrators oversee assignments, workload, and reporting.
- Parts, charges, invoice and payment records must remain consistent across the same repair. The connected service implements these transactions and requires an isolated database test.
- Storage, authorization, validation, audit records and monitoring are cross-cutting requirements. Connected transactions and query predicates require live verification.

```mermaid
flowchart LR
  C((Customer)) --> Intake[Submit and track repair]
  C --> Chat[Send support message]
  T((Technician)) --> Chat
  T --> Status[Update assigned job]
  T --> ML[Review diagnostic suggestion]
  A((Administrator)) --> Assign[Allocate or reassign technician]
  A --> Status
```

```mermaid
classDiagram
  Account "1" --> "*" Device : owns
  Device "1" --> "*" RepairJob : has
  RepairJob "1" --> "*" RepairEvent : records
  RepairJob "1" --> "*" Assignment : records
  Account "1" --> "0..1" TechnicianCapacity : configures
  RepairJob "1" --> "*" DiagnosticSuggestion : stores
  RepairJob "1" --> "*" SupportMessage : contains
```
