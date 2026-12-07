# Technician allocation

`src/domain/allocation.ts` is shared by the local repository and the Node application. For automatic assignment, a technician must be active, accepting work, specialized in the device category, and have every required skill and enough capacity. The local workspace also restricts candidates to the repair's branch. The connected database models a single repair shop. Each candidate is ranked by projected workload divided by declared capacity. Ties use lower projected minutes and then stable account ID.

Open jobs count toward workload. Older jobs without a duration contribute a 60-minute default. The algorithm uses the entered duration and does not reserve time on a shift calendar. A technician with no saved profile is ineligible for automatic dispatch. A manager or administrator can use manual assignment in the local workspace. Connected manual assignment is restricted to administrators.

```mermaid
flowchart TD
  A[Enter duration and required skills] --> B[Filter active available technicians]
  B --> C[Match specialization, skills and capacity]
  C --> D{Any eligible candidate?}
  D -->|Yes| E[Rank by projected utilization]
  E --> F[Save assignment and reason together]
  D -->|No| G[Keep repair unassigned and show reason]
```

Local repository integration and scoring tests verify selection, rejected candidates, workload, duration, stable ties, manual reassignment and no-match behavior. MySQL concurrent assignment has implementation support but needs an isolated database test.
