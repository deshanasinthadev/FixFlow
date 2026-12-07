# Security audit

The connected service validates JSON types and sizes, uses parameterized SQL, checks active accounts, limits authentication requests by IP, and applies ownership predicates to repair data. Customer registration cannot set the staff role. Passwords use Argon2id. JWT signature and expiration checks passed unit tests. The connected React UI holds the token in memory. Sign-out removes it from the client; issued tokens expire after 15 minutes. There is no server-side token revocation. The localhost API checks browser origins and does not use ambient cookies.

| Control | Status |
|---|---|
| Password hashing and token verification | PASS for unit tests |
| SQL transaction and account authorization behavior | BLOCKED for live verification |
| TLS termination, trusted network configuration, and persistent abuse controls | NOT TESTED |
| Cloud uploads and attachment access | BLOCKED |
| Financial controls | PASS for amount and formula unit tests. BLOCKED for live transactions and duplicate payment checks. |
| Payment gateways and complete audit trail | FAIL for the connected workspace. Payment entries record a method and reference without card details or payment processing. |
| Legacy dependency advisories | FAIL. See the previous system audit. |

The local workspace is for sample data. Its browser-local roles cannot protect records from someone with browser access. Production requires an isolated staging audit, strict hosting and secret management, and verified data protection. Keep service credentials in ignored environment files and never expose them in Vite variables.
