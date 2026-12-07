# REST API

The Node service binds to loopback. Send JSON for POST requests. Protected routes take an `Authorization: Bearer <token>` header. Registration creates a customer; staff accounts use the provisioning command.

| Method and path | Purpose |
|---|---|
| GET `/api/health` | Database readiness |
| POST `/api/register` | Customer name, email and password |
| POST `/api/login` | Email and password |
| GET / POST `/api/repairs` | Scoped list / customer intake with category, brand, model, and complaint |
| GET / POST `/api/repairs/{id}/history` | Scoped timeline / staff status update |
| POST `/api/repairs/{id}/diagnosis` | Staff prediction request for an accessible repair |
| GET `/api/technicians` | Administrator technician directory |
| POST `/api/availability` | Technician profile with available, specializations, skills, and capacity |
| POST `/api/repairs/{id}/assignment` | Administrator sets duration and skills. A technician ID selects manual mode. |
| GET `/api/notifications` | Notifications for the authenticated recipient |
| POST `/api/notifications/{id}/read` | Marks a notification owned by the caller |
| GET / POST `/api/repairs/{id}/messages` | Scoped conversation / send message |
| GET / POST `/api/repairs/{id}/checks` | Lists and records testing results. Completion requires the latest result to pass. |
| GET `/api/repairs/{id}/diagnosis` | Reviewed diagnostic history |
| POST `/api/repairs/{id}/diagnosis-review` | Records a staff-reviewed fault and notes |
| GET / POST `/api/inventory` | Staff list / administrator catalogue creation |
| POST `/api/inventory/{id}/stock` | Administrator stock replenishment |
| GET / POST `/api/repairs/{id}/parts` | Used parts / transactional stock consumption |
| GET / POST `/api/repairs/{id}/invoice` | View invoice with balance / administrator issue after completion |
| POST `/api/repairs/{id}/payments` | Record an external or in-person payment reference and amount |
| GET `/api/reports?range=today` | Administrator summary. Also accepts `week` and `all`. |

Validation failures return 400, unauthenticated requests return 401, disallowed actions return 403, missing or inaccessible repair records return 404, workflow conflicts return 409, and unavailable inference returns 503.

```mermaid
sequenceDiagram
  participant R as React
  participant A as Node API
  participant D as MySQL
  R->>A: POST repair with JWT
  A->>D: Create device, repair, history, and notification
  D-->>A: Commit transaction
  A-->>R: Repair identifier
  loop Every five seconds
    R->>A: GET scoped repairs and selected timeline
    A->>D: Read permitted records
    A-->>R: Current history
  end
```
