# Technology stack verification

> Earlier project notes. [Current technology compliance report](./TECHNOLOGY_COMPLIANCE_REPORT.md).

Slide 12 names the technologies below. Slide 11 describes the three layers.

| Technology | Implemented usage | Status |
|---|---|---|
| React | `frontend/connected/src/main.tsx` mounts the existing local workspace or the connected React workspace selected by `VITE_FIXFLOW_API`. | PASS for compilation |
| Node.js REST | `server/index.mjs` uses Node HTTP and the MySQL driver. The frontend calls its JSON endpoints. | BLOCKED for connected runtime verification |
| MySQL | `server/config/mysql-connection.mjs` connects through mysql2. `database/migrations/001-core.sql` uses InnoDB tables, foreign keys, and indexes. | BLOCKED for migration and transaction verification |
| Python ML | `ai/repair_prediction_model.py` trains a statistical classifier and derives cost and duration from labeled neighbors. `ai/prediction_api.py` serves a model artifact. | PASS for algorithm unit test. BLOCKED for actual training, evaluation, and deployment. |
| JWT and hashing | `server/authentication/jwt-and-passwords.mjs` signs a short-lived JWT and hashes passwords using Argon2id. | PASS for crypto unit tests. BLOCKED for live account flows. |
| Cloud Storage | Legacy Firebase helpers and rules exist. The connected workspace has no active upload path. | BLOCKED |
| Three layers | The connected workspace is structured as the React client, Node REST and Python predictor, and MySQL storage. End-to-end separation still needs a running database and trained model. | BLOCKED for integration |

```mermaid
flowchart LR
  UI[React connected workspace] -->|REST and bearer token| API[Node API]
  API -->|Parameterized SQL| DB[(MySQL)]
  API -->|Loopback prediction request| ML[Python inference service]
  ML --> F[Trained artifact from labeled repair records]
```
