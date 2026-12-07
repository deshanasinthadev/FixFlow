# FixFlow Copilot architecture

```mermaid
flowchart LR
  React[Connected React workspace] -->|JWT and JSON| API[Node REST]
  API --> Auth[Active account and role]
  Auth --> Router[Bounded Copilot intents and diagnostic state]
  Router --> DB[(MySQL conversations and permitted records)]
  Router --> Python[Optional loopback Python predictor]
  Router --> Confirm[Expiring action proposal]
  Confirm -->|User confirmation| Transactions[Shared intake and progress transactions]
  Transactions --> DB
```

`server/services/copilot-language.mjs` detects supported phrases and collects device information. `server/services/copilot.mjs` routes the turn after the authenticated role and record scope are known. It uses parameterized, predefined queries and passes only category, brand, model and symptoms to Python. The React component renders structured content and sends confirmations. Existing local diagnosis and staff support chat remain separate workflows.

| Endpoint | Purpose |
|---|---|
| GET / POST `/api/copilot/conversations` | List and search owned titles, or create a conversation |
| GET `/api/copilot/conversations/{id}` | Read owned transcript |
| POST `/api/copilot/conversations/{id}/messages` | Send a message with optional `en`, `si` or `singlish` language |
| POST `/api/copilot/conversations/{id}/action` | Confirm or cancel an owned, expiring proposal by ID |
| POST `/api/copilot/conversations/{id}/delete` | Delete the owned conversation and its assistant records |

Live database cards are returned on the current turn. Transcript persistence stores the conversation text without those snapshots, so opening an old chat does not resurface stale scoped records.
