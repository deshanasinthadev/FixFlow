# FixFlow functional audit checklist

- [x] Read the brief, repository instructions and existing demo changes.
- [x] Inventory both React entry points, route guards, repository operations and MySQL endpoints. Capture rendered controls during Chrome sweeps.
- [x] Trace the disconnected dashboard, catalogue and expenses to two persistence paths. Verify customer scope at the REST boundary.
- [x] Connect priority business workflows to MySQL and seed the isolated presentation and rehearsal schemas.
- [x] Verify authorization, transactions, reporting and persistence with integration tests. Verify the existing demo accounts and reconcile seeded ledgers.
- [x] Run the connected business audit and the live three-role repair journey in Chrome. Sweep every visible sidebar destination under the five prototype roles.
- [x] Update the demo guide, generate the per-role control inventory and verify the restarted presentation API.
- [ ] Exercise every conditional control and native print dialog. Representative controls and unverified branches are listed in the verification report.
- [ ] Verify connected device-image storage, camera/QR and dictation, and migrate any remaining prototype-only branch or role workflows.

## Starting state

The repository originally had a MySQL-connected repair workspace and a separate IndexedDB workspace with the fuller business navigation. The connected workspace now reuses the catalogue, stock, POS, sales, purchasing, expenses, cash register and audit views with a REST repository. Connected customer, staff, invoicing, quotation, warranty and finance views use the same MySQL data. The IndexedDB prototype remains available on its original entry point.

The existing `fixflow_demo` schema was upgraded additively. Browser mutations belong in `fixflow_demo_rehearsal` on ports `4178` and `4192`. The presentation uses ports `4179` and `4190`, with MySQL on `13316` and Python on `4191`.
