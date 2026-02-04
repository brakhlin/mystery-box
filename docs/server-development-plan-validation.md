## 1) Assessment

### Architecture/stack alignment
- **NestJS/TypeScript + Prisma + PostgreSQL**: Consistently specified; “one Prisma schema per service” and “migrations per service” matches **database-per-service**.
- **Kubernetes/Docker/GitOps CI/CD**: Strong coverage (GitLab CI → Artifact Registry → Argo CD; External Secrets; GKE).
- **Redis/RabbitMQ**: Covered as optional per service with clear patterns (topic exchange, outbox, DLQ, idempotent consumers). Good that events are non-authoritative and REST remains authoritative.
- **REST-only inter-service**: Explicitly stated and generally followed (Inventory/Unboxing/Payments/Shipping calls are REST). WebSockets are positioned as client-facing (acceptable).
- **Provably fair + wallet/inventory flows**: Unboxing flow includes server seed hashing/encryption, client seed + nonce, odds snapshot hashing/verification, reserve→credit→capture choreography and reconciliation concepts. Inventory includes ledger + reservations and idempotency concepts.

### Per-service completeness (env vars + schema + dev steps)
- **Auth, User, Catalog, Inventory, Unboxing, Payments, Notification, Shipping, Admin**: Each has env vars, “main schema tables”, and development steps.
- **Phased rollout** is present, but it lists **9 services**, not the requested **7**.

### Testing/observability
- Solid baseline: unit tests, integration with Testcontainers, contract tests, health/readiness, OpenTelemetry/Prometheus/Grafana guidance.

## 2) Gaps or issues (missing, vague, or inconsistent)

### Spec/architecture mismatches
1. **Service count mismatch**: The plan defines **9 services** (adds Shipping + Admin) while the requirement says **seven services**. If Shipping/Admin are in-scope, the spec/architecture section must be updated accordingly; otherwise this plan does not match the requested architecture.
2. **Ingress path inconsistency**:
   - Global routing says `/v1/auth`, `/v1/users`, etc.
   - Auth steps mention “Ingress route `/auth` if no BFF”.
   - Needs one consistent convention (and ensure it matches Nginx Ingress routing rules).

### Data model / invariants issues (high risk)
3. **WalletLedgerEntry violates “append-only” + soft-delete policy**:
   - Ledger is described as append-only, but `WalletLedgerEntry` includes `deletedAt DateTime?`.
   - Fix: remove soft delete from ledger and other immutable/audit tables (ledger/outbox/audit).
4. **Idempotency/reference uniqueness conflicts in Inventory**:
   - `WalletLedgerEntry.referenceId UUID @unique` conflicts with the described flow where the same `unboxAttemptId` is reused as `referenceId` for **reserve + capture (+ cancel)** and possibly other actions. That would prevent multiple ledger entries for one unbox attempt.
   - Fix options:
     - Use distinct idempotency keys per action (e.g., `attemptId:reserve`, `attemptId:capture`) **or**
     - Change constraint to something like `@@unique([referenceId, type])` (or `@@unique([referenceId, reservationId, type])`) depending on intended semantics.
5. **Serializable + SELECT FOR UPDATE with Prisma**:
   - The plan calls for “serializable transactions” and “pessimistic locking (`SELECT ... FOR UPDATE`)”. Prisma does not support full-featured row locking in a first-class way across all patterns; you may need raw SQL or a different locking strategy (advisory locks, per-user balance table, etc.). This needs a concrete implementation approach to avoid “hand-wavy” concurrency control.

### Functional/API coverage gaps
6. **Notification “inbox” schema doesn’t support the API**:
   - Endpoints include `PATCH /v1/notifications/:id (mark read)` but no field like `readAt/readStatus` exists on `NotificationDelivery` (and `NotificationDelivery` is more of a delivery log than a user inbox message).
   - Fix: add an actual `Notification` table (title/body/data/readAt) or extend `NotificationDelivery` with `readAt` and message payload.
7. **Provably fair selection algorithm details incomplete**:
   - You define HMAC input and store `rollFloat`, but don’t define the canonical mapping from hash → integer → weighted item selection (handling boundaries, float precision avoidance, reproducibility rules).
   - Fix: specify deterministic algorithm using integer space (e.g., 0..2^32-1) and weight cumulative distribution; avoid floating point dependence for provable fairness.
8. **Auth/User duplication**:
   - User Service `User` table includes `email String @unique` while Auth also stores `email`. If email changes, you need an authoritative owner and sync strategy (REST command + event) and constraints on updates.
9. **Catalog Service env vars section contains a stray schema line**:
   - Under Catalog required env vars: a dangling `- deletedAt DateTime?` appears (copy/paste error). Same issue appears in Inventory env vars. Needs cleanup.

### Inter-service security/ops clarifications
10. **Internal auth scheme is mixed/vague**:
   - It says “internal JWT/HMAC in `X-Service-Auth` header” but then lists JWT issuer/audience/secret. Pick one and define verification (JWT vs HMAC), key rotation, and per-service identities/claims.
11. **Admin auth lifecycle not defined**:
   - Admin service expects “admin JWT with role claims” but there’s no issuance flow (separate admin auth in Auth service? separate identity provider?).

## 3) Verdict: **Fail**

Reason: The plan does not conform to the requested “**seven services**” constraint, and it contains **critical ledger/idempotency schema conflicts** that would break the core reserve/capture/unbox flow. If you (a) reconcile the service list to exactly seven or update the spec to include Shipping/Admin, and (b) fix the wallet ledger append-only + idempotency uniqueness model, this could become a **Conditional pass**.