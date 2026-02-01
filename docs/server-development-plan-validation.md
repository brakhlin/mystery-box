## 1) Assessment

### Coverage per service (env vars, Prisma tables, dev steps)
- **Auth**: Has clear env vars (incl. JWT keys/JWKS + optional Redis), main Prisma tables, and concrete dev steps/endpoints. Good alignment with NestJS/Prisma/K8s.
- **Catalog**: Env vars + Prisma tables + steps are present. Includes odds snapshot hashing/immutability and Redis caching. Good.
- **Inventory**: Env vars + Prisma tables + steps are present. Wallet ledger/reservations and inventory item lifecycle are explicitly modeled; idempotency and invariants are called out. Good.
- **Unboxing**: Env vars + Prisma tables + steps are present. Provably-fair seed lifecycle, nonce/client seed, odds snapshot verification, and reserve→grant→capture choreography are described. Good.
- **Payments**: Env vars + Prisma tables + steps are present. Webhook verification + idempotent ledger credit/debit are included. Good.
- **Notification**: Env vars + Prisma tables + steps are present. Uses RabbitMQ consumption + dedupe table. Good.
- **Shipping**: Env vars + Prisma tables + steps are present. Includes inventory lock/mark-shipped calls and outbox events. Good.

### Architecture/spec alignment checks
- **Database-per-service**: Explicitly stated (“one Prisma schema per service; own migrations; no shared schemas”). Pass.
- **REST-only inter-service access**: Explicitly stated; events are “non-authoritative”; internal endpoints under `/internal/*` and ClusterIP-only. Pass.
- **Redis/RabbitMQ usage**: Redis optional per service; RabbitMQ topic exchange + routing keys + outbox pattern described. Pass (with a few missing operational details noted below).
- **Provably fair**: Strong coverage: server seed hash + encrypted seed storage, reveal/rotate, nonce, client seed preference, verification endpoint, odds snapshot hash binding in roll input. Pass.
- **Inventory/wallet flows**: Strong coverage: append-only ledger, reservations, capture/cancel, negative-balance prevention, idempotency keys, shipping locks, sell flow. Pass.
- **Phased rollout**: Provided and sensible (Auth→Catalog→Inventory→Unboxing→Payments→Notification→Shipping). Pass.
- **API design**: Versioned `/v1`, endpoint lists per service; internal endpoints separation described. Pass.
- **CI/CD & testing**: Global section includes lint/unit/integration/contract tests, docker build, helm/kustomize, health/readiness, OTel. Pass.

## 2) Gaps or issues (missing/vague/corrections)

1. **Inter-service auth is underspecified/inconsistent**
   - Plan mentions `X-Service-Auth` with internal JWT/HMAC and env vars `SERVICE_JWT_*`, but services also rely on `AUTH_JWKS_URL` for user JWT verification.
   - Missing: a clear rule for **how services validate internal tokens** (shared secret HMAC vs internal JWKS), token format, and how callers mint them (which service issues internal JWTs, or do all services share the same secret?).
   - Correction: define one approach (e.g., shared HMAC secret for internal JWT across services, or a dedicated internal issuer with JWKS) and document required headers/claims (`iss/aud/sub/service`, expiry, rotation process).

2. **BFF is presented as an option but not treated as an 8th service**
   - Spec prompt emphasizes “seven services”; the plan is consistent with seven, but Option B introduces a BFF without env vars/schema/steps.
   - Correction: either (a) remove BFF option from this server plan, or (b) explicitly state BFF is out-of-scope/not part of the seven services and provide a minimal integration note.

3. **Wallet ledger model: `referenceId` uniqueness may be too strict**
   - `WalletLedgerEntry.referenceId UUID @unique` conflicts with the stated need to create multiple ledger entries for the same reservation lifecycle (RESERVE + CAPTURE/CANCEL) if you reuse the same idempotency key.
   - You also mention “unique constraint on `reservationId` + action” but the schema doesn’t show it.
   - Correction: change ledger uniqueness to something like:
     - `@@unique([referenceId, type])` or `@@unique([referenceId, reservationId, type])`
     - and/or `@@unique([reservationId, type])` for reserve/capture/cancel entries
     - keep `referenceId` as idempotency key per operation, not globally unique across all entry types.

4. **Unboxing transactionality / failure handling needs more concrete guarantees**
   - Flow is described, but the authoritative consistency between:
     - reservation creation,
     - outcome persistence,
     - inventory credit,
     - reservation capture/cancel
     is not fully specified (e.g., what happens if credit succeeds but capture fails; or outcome persisted but credit fails).
   - Correction: document a clear saga/reconciliation strategy (e.g., “COMPLETED only after credit+capture succeed; otherwise mark FAILED and cancel; periodic reconciler checks PENDING attempts and resolves”).

5. **Outbox/event envelope not standardized**
   - Multiple services have `OutboxEvent`, but there’s no common event schema fields (eventId, aggregateId, occurredAt, version, routingKey, dedupe key).
   - Notification service assumes `eventId UUID` exists in MQ message.
   - Correction: define a standard event envelope (at least `id`, `type`, `occurredAt`, `payload`, `producer`, `version`) and ensure outbox rows include `eventId` used for MQ dedupe.

6. **Kubernetes/Ingress details are high-level**
   - Mentions Nginx Ingress conventions, ClusterIP-only internal endpoints, Helm/Kustomize—good—but lacks specifics expected by the prompt (“seven services with env vars, schema tables, development steps”) is met; however:
   - Missing: per-service readiness/liveness endpoints convention, resource limits, secret management notes (esp. seed encryption key), and network policies for internal-only routes.
   - Correction: add a short “K8s baseline per service” section (probes, HPA, secrets, NetworkPolicy).

7. **Catalog odds snapshot usage: integrity is good, but versioning rules could be clearer**
   - You store `OddsSnapshot.version` and `snapshotHash` and fetch/verify—good.
   - Missing: explicit guarantee that Unboxing binds to a snapshot **id** and **hash** returned at time of purchase, and that Catalog won’t delete snapshots.
   - Correction: state retention policy (snapshots immutable and retained indefinitely or for X years).

## 3) Verdict

**Conditional pass**

Meets the required structure (env vars + Prisma tables + dev steps for all seven services) and aligns well with database-per-service and REST-only authoritative operations, with solid provably-fair and wallet/inventory coverage. The main blockers to a full pass are the wallet ledger uniqueness/idempotency constraint inconsistency, and the underspecified internal service-auth and event envelope/dedupe contract.