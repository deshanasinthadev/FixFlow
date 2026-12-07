# Technology compliance and runtime map

The primary academic demonstration is the connected Vite React frontend, standalone Node REST API, MySQL database and Python prediction service. The project also preserves a separate Next.js demo and an offline IndexedDB prototype; they are not alternate names for the primary app.

| Requirement | Verified implementation |
|---|---|
| React.js | The [Vite entry](../../frontend/connected/src/main.tsx) selects the connected React workspace when `VITE_FIXFLOW_API` is set. Without that setting it runs the offline prototype. [Next.js](../../frontend/src/app/page.tsx) is a separate React app. |
| Node.js | The primary [REST API](../../server/index.mjs) routes connected requests and calls the [business services](../../server/services/). Next.js also has its own server-side API handlers under `frontend/src/app/api/`; those support the separate Next demo. |
| MySQL | The connected API uses [mysql2](../../server/config/mysql-connection.mjs), SQL migrations and `fixflow_demo`. Its read-only demo check verified 100 repair jobs, 62 accounts and zero workflow, stock, billing, retail, purchasing or quotation integrity errors. The Next.js demo uses Drizzle and `fixflow_demo_next`; its separate check verified 86 repairs, 14 users and zero stock or invoice mismatches. |
| Python machine learning | [Python prediction service](../../ai/prediction_api.py) loads the generated model and provides fault, cost and duration estimates. [Model training](../../ai/train_demo_model.py) uses the synthetic training fixtures. Python 3.13 is available and the prediction tests pass. |
| REST API | The connected React app makes HTTP requests to the Node API. The Next.js demo has its own route handlers. These are separate application paths, not one shared backend. |
| JWT | The connected Node API signs and verifies tokens in [jwt-and-passwords.mjs](../../server/authentication/jwt-and-passwords.mjs) and authorizes requests against MySQL accounts. The Next.js demo retains its separate local role-picker session. |
| Cloud storage | The connected API has an optional private Google Cloud Storage adapter for expense receipts. It is not enabled by the demo launcher. Firebase SDK helpers and Firestore/Storage rules remain as unwired legacy source; the current startup path does not initialize Firebase. |
| Three-layer architecture | The primary app uses React for presentation, Node REST services for business logic, and MySQL persistence. Node calls Python separately for ML inference. The Next.js demo is an independent full-stack alternative. |

## Database and seed ownership

The [connected seeder](../../server/demo-seed.mjs) consumes fixtures from [database/demo-data/](../../database/demo-data/) and checks the `fixflow_demo` schema. The [Next.js seeder](../../frontend/scripts/seed-demo-database.mjs) checks its own `fixflow_demo_next` schema. Both existing demo databases were present and internally consistent during verification, so no reset or seed run was needed. Their separate records and accounts were preserved.

The single Windows application launcher is [START_DEMO.bat](../../START_DEMO.bat). It refuses occupied application ports rather than terminating processes, verifies MySQL, and starts the Python predictor, Node API and both frontend demos. A local MySQL service must already be running.

See the [startup guide](../guides/STARTUP_GUIDE.md), [project structure](./PROJECT_STRUCTURE.md) and [regression test report](../testing/REGRESSION_TEST_REPORT.md) for run commands and test results.
