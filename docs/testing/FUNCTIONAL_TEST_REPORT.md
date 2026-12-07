# Functional testing

> Earlier project notes. [Current regression test report](./REGRESSION_TEST_REPORT.md).

Run the commands in [Installation guide](../guides/INSTALLATION_GUIDE.md). Final execution results are recorded below. Fixture-based tests establish behavior of the tested code with controlled inputs.

| Check | Status | Scope |
|---|---|---|
| Local business and allocation suites | PASS | Scoring factors, deterministic ties, capacity rejection, persisted reason, no-match rollback and manual reassignment. |
| Password and JWT units | PASS | Password verification and distinct salts, signed token validation, expiry, malformed and altered token rejection. |
| Python algorithm and HTTP | PASS | Two tests covered fault-conditioned recommendations, cost and duration values, abstention, and real loopback health and prediction requests using a test-only model. |
| Connected frontend and Node/MySQL transaction workflows | BLOCKED | No isolated MySQL instance was listening locally. |
| ML evaluation and integrated inference | BLOCKED | No supplied labeled repair dataset or evaluated model artifact. |
| Cloud storage, external messaging and payment gateways | BLOCKED | No configured test providers. |
| Finance validation and formula | PASS for units | Checked minor-unit validation and the shared invoice calculation. |
| Full proposal workflow and connected performance | BLOCKED | The Node HTTP harness covers the repair-to-payment flow and was skipped because there was no isolated MySQL database. The ML request in that harness checks the unavailable-service response. |

TypeScript and both production builds passed. The app suite passed 709 tests across 23 files. Node passed four unit tests and skipped one MySQL-dependent integration test. The final Chrome smoke covered the local workspace and reported 1.32 seconds to the sign-in screen and 123 milliseconds from checkout to receipt in one sample run. It did not exercise connected work. The database driver installed successfully, but an actual attempt to start the Node service returned `ECONNREFUSED 127.0.0.1:3306` during schema setup.
