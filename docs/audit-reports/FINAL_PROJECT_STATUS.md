# FixFlow academic project status

> Earlier project notes. [Current technology compliance report](../architecture/TECHNOLOGY_COMPLIANCE_REPORT.md).

**Partial implementation. Full proposal compliance is unverified.**

The original browser-local workspace is preserved. Local multi-factor assignment is implemented and tested. The connected mode adds a React client and Node routes backed by a MySQL schema, plus a Python training and inference pipeline that requires authorized labeled data.

The connected mode includes scoped tracking, stock and parts usage, quality checks, diagnosis reviews, invoices, recorded payments, notifications, chat and summary reports. The MySQL workflow harness is ready to run against an isolated database. The local MySQL connection was refused. Approved model training and evaluation and configured cloud storage remain blocked. Extended account and device management, upload integration, quotation and invoice refinements, and full-report coverage remain incomplete.

## Implementation checklist

- [x] Review proposal slides and record baseline gaps.
- [x] Implement and test local technician scoring, allocation and reassignment.
- [x] Add connected React, Node REST, MySQL schema and opt-in HTTP integration harness.
- [x] Add Python training, inference and algorithm tests.
- [ ] Run the connected workflow on isolated MySQL.
- [ ] Train and evaluate with authorized labeled data, then verify integrated inference.
- [ ] Complete configured cloud storage and remaining account, quotation and reporting features.

## Documentation

- [Proposal compliance matrix](./PROPOSAL_COMPLIANCE_REPORT.md)
- [Technology stack and architecture](../architecture/TECHNOLOGY_STACK_VERIFICATION.md)
- [Functional tests](../testing/FUNCTIONAL_TEST_REPORT.md)
- [AI and ML](../ai/AI_AND_ML_DOCUMENTATION.md)
- [Technician allocation](../ai/SMART_ALLOCATION_DOCUMENTATION.md)
- [MySQL and entity relationships](../database/DATABASE_DOCUMENTATION.md)
- [REST endpoints and sequence](../api/API_DOCUMENTATION.md)
- [Security](./SECURITY_AUDIT.md)
- [Installation and user guide](../guides/INSTALLATION_GUIDE.md)
