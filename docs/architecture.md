#  Architecture

### High-level system architecture

- **Clients**
  - **Web**: Next.js/React (SSR for SEO on catalog pages; CSR for app flows)
  - **Android**: Kotlin (Jetpack Compose)
  - **iOS**: Swift (SwiftUI)
- **Backend (NestJS microservices, REST + events)**
  - **Auth Service**: users, sessions, JWT, device tokens
  - **Catalog Service**: boxes, items, odds, pricing, availability, odds snapshots
  - **Unboxing Service**: provably-fair engine, nonce management, outcome selection
  - **Asset Service**: authoritative user assets + **wallet ledger/reservations**; sell/ship/upgrade actions
  - **Payments Service**: fiat/crypto providers, top-ups/withdrawals orchestration; calls Asset ledger for internal balance
  - **Shipping Service**: addresses, shipments, labels, tracking, customs info
  - **Notification Service**: email/SMS/push, templates, delivery logs
- **Data stores**
  - **PostgreSQL database-per-service** (preferred separate DBs; if using schemas, enforce strict isolation and separate DB users; **no cross-schema access**)
  - **Redis**: caching, rate limits, idempotency locks, short-lived sessions/OTP, job dedupe
  - **RabbitMQ**: async events (notifications, shipping updates, analytics, audit fan-out)
- **Deployment**
  - Docker images per service
  - Kubernetes Deployments + Services
  - Nginx Ingress Controller (TLS termination, routing)
  - Optional: **API Gateway/BFF** (thin layer) for routing/versioning, auth enforcement, client-specific aggregation (kept minimal to avoid “mini-monolith”). If used, keep it REST-only (no GraphQL), and decide whether clients call only the BFF or services directly to keep auth/rate-limit policies consistent.

### Mermaid diagram (services, data, messaging)

```mermaid
flowchart TB
  subgraph Clients
    W[Web (Next.js)]
    A[Android]
    I[iOS]
  end

  subgraph Edge
    ING[Nginx Ingress]
    BFF[Optional API Gateway / BFF]
  end

  subgraph K8s[Kubernetes Cluster]
    AUTH[Auth Service]
    CAT[Catalog Service]
    UNB[Unboxing Service]
    INV[Asset Service]
    PAY[Payments Service]
    SHIP[Shipping Service]
    NOTIF[Notification Service]

    subgraph DataStores
      RDS[(Redis)]
      MQ[(RabbitMQ)]
      DBA[(Postgres Auth)]
      DBC[(Postgres Catalog)]
      DBU[(Postgres Unboxing)]
      DBI[(Postgres Asset)]
      DBP[(Postgres Payments)]
      DBS[(Postgres Shipping)]
      DBN[(Postgres Notification)]
    end
  end

  W --> ING
  A --> ING
  I --> ING
  ING --> BFF
  BFF --> AUTH
  BFF --> CAT
  BFF --> UNB
  BFF --> INV
  BFF --> PAY
  BFF --> SHIP
  BFF --> NOTIF

  AUTH --- DBA
  CAT --- DBC
  UNB --- DBU
  INV --- DBI
  PAY --- DBP
  SHIP --- DBS
  NOTIF --- DBN

  AUTH <--> RDS
  UNB <--> RDS
  PAY <--> RDS
  NOTIF <--> RDS

  UNB -- REST --> PAY
  UNB -- REST --> CAT
  UNB -- REST --> INV
  INV -- REST --> PAY
  SHIP -- REST --> INV

  UNB -- events --> MQ
  PAY -- events --> MQ
  INV -- events --> MQ
  SHIP -- events --> MQ
  MQ -- events --> NOTIF
```

### Data isolation & inter-service communication rules (explicit)

- **Database-per-service**: each service owns its schema and migrations; only that service can read/write its DB.
- **No cross-DB / cross-schema access**: services never query another service’s tables directly.
- **Synchronous inter-service**: **REST only** (internal service DNS in cluster, mTLS or internal JWT/HMAC required).
- **Asynchronous inter-service**: **RabbitMQ events** for fan-out and eventual workflows (notifications, analytics, shipping status updates). Events must be treated as **non-authoritative** unless explicitly designed otherwise.
- **Eventing boundary**: MQ is **at-least-once**; consumers must be idempotent and tolerate duplicates.
- **Authoritative domain boundaries**
  - **Unboxing** is authoritative for *unbox execution and outcome selection*.
  - **Asset service** is authoritative for *user holdings and wallet ledger (including reservations/holds)*.
  - **Payments** is authoritative for *payment instruments and provider state*; it orchestrates deposits/withdrawals by calling Asset ledger endpoints.

### Technology choices & rationale

- **NestJS (TypeScript)**: consistent patterns (modules/controllers/providers), strong DI/testing story, good for microservices.
- **Prisma ORM**: schema-first migrations, type-safe DB access, fast iteration; each service owns its Prisma schema/models and runs its own migrations against its own DB.
- **PostgreSQL**: transactional integrity for wallet ledger, reservations, idempotency keys, and provably-fair audit trails.
- **Redis**: rate limiting, idempotency locks, short-lived seed reveal caching, session/token blacklists, nonces/locks.
- **RabbitMQ**: reliable event delivery, routing keys per domain (`inventory.*`, `payments.*`), dead-letter queues for retries.
- **Kubernetes + Docker + Nginx Ingress**: standard cloud-native deployment, horizontal scaling for unboxing bursts.

---

### Provably fair design (server seed, client seed, nonce, verification)

**Core goal**: user can verify the outcome was determined by pre-committed server seed + their client seed + nonce + published odds snapshot.

**Entities**
- **Server seed**: secret random value generated by Unboxing service.
- **Server seed hash**: `sha256(serverSeed)` published/committed *before* unboxing.
- **Client seed**: user-provided (or auto-generated) value stored per user (can be rotated by user).
- **Nonce**: integer incremented **atomically per user** per unbox to prevent replay and ensure deterministic uniqueness.
- **Odds snapshot**: immutable snapshot of the box’s prize table at unbox time; persisted with an **identity + hash**.

**Flow**
1. **Seed commitment**
   - Unboxing generates an **active server seed** per user (or per “seed session”) and stores:
     - `serverSeed` (encrypted at rest or KMS)
     - `serverSeedHash` (public)
     - `status=ACTIVE`
   - Client can view `serverSeedHash` at any time.
2. **Client seed**
   - User sets `clientSeed` (string) or uses default.
3. **Atomic nonce**
   - On each unbox, Unboxing increments nonce **atomically** (DB transaction with `SELECT ... FOR UPDATE` or `UPDATE ... RETURNING`).
4. **Randomness derivation**
   - Example: `hmac = HMAC_SHA256(serverSeed, clientSeed + ":" + nonce + ":" + boxId + ":" + oddsSnapshotHash)`
   - Convert to uniform float in [0,1) and map to prize ranges using the **odds snapshot**.
5. **Outcome persistence**
   - Store: `serverSeedHash`, `clientSeed`, `nonce`, `oddsSnapshotId`, `oddsSnapshotHash`, `rngHash`/`roll`, selected `prizeId`.
6. **Seed rotation & reveal**
   - User can rotate server seed:
     - Unboxing creates `nextServerSeed` (ACTIVE_NEXT) and publishes its hash.
    - When rotation is confirmed (or after N unboxes), Unboxing **reveals old serverSeed** only after it is retired (status=REVEALED) so user can verify past unboxes.
   - **Seed rotation strategy**:
     - Keep exactly one ACTIVE seed and one PENDING/NEXT seed per user.
     - Reveal old seed only after it’s no longer used.
  - Provide endpoints to view current `serverSeedHash` + `nonce`, and to update/rotate `clientSeed`.
7. **Verification UI**
   - Clients show: `serverSeedHash`, (revealed) `serverSeed`, `clientSeed`, `nonce`, `oddsSnapshotHash`, and instructions to recompute.

**Why odds snapshot matters**
- If odds/prize tables change later, verification must still reproduce the original mapping. Therefore:
  - **Catalog is authoritative** for snapshot creation and storage; snapshots are immutable and retrievable by ID.
  - Persist **oddsSnapshotId + oddsSnapshotHash** (hash of canonical JSON of prize list + weights + item ids + sell values) in Unboxing outcomes.
  - Optionally store full snapshot payload for convenience and long-term audit.

---

### Funds reservation + capture/cancel (double-spend protection)

**Requirement**: prevent users from unboxing without sufficient funds or spending the same balance twice.

**Pattern**: Asset ledger exposes a 2-phase flow:
1. **Reserve** funds for a specific unbox attempt (`reservationId`, amount, currency).
2. **Capture** reservation if unbox succeeds (outcome committed and inventory credited).
3. **Cancel** reservation if unbox fails/timeouts.
4. **Ledger auditability**: wallet balance is derived from an **append-only ledger** of credits/debits/reservations.

**Unboxing orchestration (authoritative)**
- Unboxing calls Asset ledger via REST:
  - `POST /v1/assets/wallet/reservations` (reserve)
  - `POST /v1/assets/wallet/reservations/{id}/capture`
  - `POST /v1/assets/wallet/reservations/{id}/cancel`
- Reservation is tied to an **idempotency key** (e.g., `unboxAttemptId`) to avoid duplicate reserves/captures on retries.
- **Reconciliation/compensation**:
  - Reservations have a TTL and auto-cancel if not captured.
  - A reconciliation job scans `PENDING` reservations and failed unbox attempts by `unboxAttemptId` and cancels or retries safely.

---

### Authoritative Unboxing → Asset path with idempotency

**Rule**: Asset service is the only service that can credit items/balance to a user. Unboxing decides the prize, then requests Asset service to apply it.

**Flow (synchronous, REST)**
1. Unboxing creates `unboxAttemptId` (UUID).
2. Unboxing reserves funds in Asset ledger (idempotent).
3. Unboxing computes outcome and persists outcome record (transaction).
4. Unboxing calls Asset service:
   - `POST /v1/assets/credit` with `{ unboxAttemptId, userId, prizeType, itemId, sellValue, metadata }`
   - Asset service enforces **idempotency** on `unboxAttemptId` (unique constraint).
5. If Asset credit succeeds, Unboxing captures reservation in Asset ledger.
6. If Asset credit fails, Unboxing cancels reservation (or schedules reconciliation).
7. **Crash safety**: if the process fails between steps 4–5, a reconciliation worker must:
   - Detect `unboxAttemptId` with credited item but uncaptured reservation.
   - Retry capture idempotently (do **not** auto-cancel in this state).
   - Mark reservation as `CAPTURED` or alert for manual review.

**Optional MQ**
- After success, Unboxing publishes `unboxing.outcome.created` event for analytics/notifications. This event is **non-authoritative**.

---

### Upgrade / trade-up flow (multi-item consume → new item)

**Goal**: allow users to combine multiple items (or their sell value) to open a higher-tier box.

- Asset service exposes `POST /v1/upgrades` with `itemIds[]`, `targetBoxId`.
- Asset service validates ownership/state, locks items, and creates an **UpgradeAttempt** with idempotency key.
- Asset service either:
  - Uses internal sell-value ledger credit to fund the upgrade, or
  - Creates a reservation in the wallet ledger for the upgrade amount.
- Unboxing runs a provably fair roll for the target box; outcome is credited back via Asset service.
- On failure, Asset service unlocks items and cancels the reservation.

---

### Security & compliance basics

- **Service-to-service auth** is mandatory (mTLS or internal JWT/HMAC), especially for Auth/Payments/Asset/Unboxing.
- **KMS or equivalent** for server seed encryption at rest.
- **Audit logs** for wallet ledger changes and unboxing outcomes.