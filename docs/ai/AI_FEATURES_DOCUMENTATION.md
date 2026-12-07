# Copilot features

- **Customer mode** supports diagnostic follow-ups, scoped repair and outstanding balance queries, and a confirmed repair request. Human support remains in the repair's support conversation.
- **Technician mode** supports diagnostic follow-ups, assigned repairs, inventory availability and sourced guide excerpts. Use `update status <repair UUID> <next stage>` to prepare an update. Quality sign-off and reassignment checks still apply on confirmation.
- **Admin mode** adds UTC daily, weekly and monthly business summaries. Received and completed counts and collected payments use the selected period. Outstanding amounts, pending work, overdue work with a deadline, technician workload and low stock are current snapshots. Add completion dates from the regular repair panel.
- **History** supports new conversations, title search, reopen and delete. Device details and follow-up state persist in MySQL.
- **Knowledge** retrieves administrator-approved excerpts with their source titles. No guides are bundled. Load only approved, de-identified material into `copilot_knowledge`.
- **Interface** provides a floating launcher, expandable and full-window views, role prompts, theme switch, history, loading feedback and copy. Dictation is optional when the browser exposes speech recognition and sends recognized text to the composer for review.

Language detection covers selected English, Sinhala, Singlish and mixed phrases. The manual selector controls diagnostic prompts and standard responses. Data labels, some access errors and source text remain in their original language. Broader natural-language interpretation is outside the current intent vocabulary.
