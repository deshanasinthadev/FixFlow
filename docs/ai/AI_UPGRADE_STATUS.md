# Copilot upgrade status

> Earlier project notes. [Current AI implementation guide](./AI_IMPLEMENTATION_GUIDE.md).

Copilot is implemented in the connected workspace. The original local browser workflow remains available when the connected API origin is unset.

| Capability | Status |
|---|---|
| Supported intent recognition, multilingual inputs and diagnostic stages | PASS for unit cases |
| Python model HTTP, timeouts, abstention and response validation | PASS for test fixtures. BLOCKED for real-data evaluation. |
| Scoped records, persistent chat and transactional confirmations | See [Copilot tests](../../server/tests/copilot.test.mjs). |
| Approved guide retrieval | Implemented. Requires an approved guide catalogue for operational use. |
| Image upload, visual analysis and configurable language model | BLOCKED by missing implementation and configured services. |
| Standalone Copilot assignment recommendations, prediction feedback and automated retraining | FAIL. Existing technician allocation and reviewed diagnoses are still available in the repair workflow. |
| Browser dictation | NOT TESTED against a microphone. |

Source changes include the React Copilot and styles, connected workspace, MySQL schema, routing and language modules, shared repair workflow functions, Python model and service, and test suites. See the [architecture](./AI_ARCHITECTURE.md) and [setup guide](./AI_SETUP_GUIDE.md).
