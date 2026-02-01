## Server development plan

### Phased rollout order (recommended)

1. **Auth Service** (authentication only: login, tokens, refresh)
2. **User Service** (profiles, preferences, KYC status)
3. **Catalog Service** (boxes, items, odds snapshots)
4. **Inventory Service** (inventory + wallet ledger + reservations)
5. **Unboxing Service** (provably fair + reserve/capture + grant)
6. **Payments Service** (provider orchestration, top-ups/withdrawals)
7. **Notification Service** (email/push)
8. **Shipping Service** (addresses, shipments, tracking)
9. **Admin Service** (admin UI/API for catalog, users, ops)

### Shared backend standards (apply to all services)

- **Repo structure**
  - Server runs as a **monorepo** (separate from client), with one package per service.
  - Shared packages allowed for logging, auth guards, and OpenAPI types (no shared DB schema).

- **NestJS**
  - `@nestjs/config` for env validation (zod/joi).
  - OpenAPI via `@nestjs/swagger`.
  - `pino` logging.
- **Schema validation**
  - Use Zod (or class-validator) for request/response validation on all endpoints.
  - Example: unbox request requires `boxId` UUID, `Idempotency-Key` UUID, optional `clientSeed` (1–64 chars).
- **Prisma**
  - One Prisma schema per service.
  - Each service runs its own migrations against its own DB (no shared schemas).
- **REST**
  - JSON, versioned paths `/v1/...`
  - **User JWT strategy**: asymmetric keys; Auth publishes JWKS at `/.well-known/jwks.json` and rotates by `kid`.
  - Service-to-service auth required (internal JWT/HMAC in `X-Service-Auth` header).
  - Standard service auth env vars: `SERVICE_JWT_ISSUER`, `SERVICE_JWT_AUDIENCE`, `SERVICE_JWT_SECRET`.
  - Internal endpoints must enforce `X-Service-Auth` via a NestJS guard on `InternalModule` routes.
  - Internal JWTs are short-lived (e.g., 5 minutes) and signed with `SERVICE_JWT_SECRET` provisioned via Kubernetes Secret; rotate by updating the secret and rolling deployments.
  - Use timeouts + retries with jitter and **circuit breakers** for inter-service calls to prevent cascading failures.
- **WebSockets (client updates)**
  - Notification service exposes a WSS endpoint for real-time updates (unboxing status, inventory changes, shipping updates).
  - Authenticate via user JWT on connection; reuse event stream from RabbitMQ/outbox.
- **RabbitMQ**
  - Use topic exchange named `events` with routing keys like `events.unboxing.*`, `events.payments.*`.
  - Events are **non-authoritative**; authoritative operations are REST.
  - Use outbox pattern where needed (Inventory, Unboxing, Payments, Shipping) to avoid lost events.
  - Each outbox-enabled service runs a relay worker/cron to publish pending events and mark them SENT.
  - **DLQ handling**: configure per-consumer dead-letter exchanges/queues with retry TTL backoff; consumers must be idempotent; alert on DLQ growth and provide replay tooling after fixes.
- **Idempotency**
  - For money-moving and grants: `Idempotency-Key` header + DB unique constraints.
- **Soft delete policy**
  - No hard deletes in production databases.
  - Use `deletedAt DateTime?` (and optional `deletedBy`) on mutable domain tables (users, boxes, items, shipments, payments).
  - Append-only tables (ledger, outbox, audit logs) are never deleted; use retention/archival jobs instead.
- **Money representation**
  - All currency amounts are stored and computed in **integer cents** across services.
  - Convert to float with **two decimals only at presentation time**.
- **Time representation**
  - All timestamps are stored in **UTC** across services.
  - Convert to user locale/timezone only in the UI layer if displayed.
- **CI/CD**
  - Lint, unit tests, Prisma migrate diff check, build Docker image, scan, deploy via Helm/Kustomize.
- **Testing**
  - Unit tests (Jest)
  - Contract tests for inter-service REST (OpenAPI + schemathesis/dredd)
  - Integration tests with Testcontainers (Postgres, RabbitMQ, Redis)
  - Health/readiness endpoints + OpenTelemetry metrics/tracing on all services.
  - **Observability**: Prometheus scraping + Grafana dashboards, centralized logs (GCP Cloud Logging), trace sampling (e.g., 10% prod, 100% staging), and alerting rules (latency, error rate, queue depth).
- **Request tracing**
  - Generate a trace ID at ingress and propagate via `X-Trace-Id`.
  - Include the trace ID in all logs and outbox events.
  - Store `traceId` on `UnboxAttempt` for debugging.

### Deployment plan (GitLab CI + GitOps + Argo CD on GKE)

- **CI platform**: GitLab CI.
- **Registry**: Google Artifact Registry (Docker images).
- **Cluster**: GKE on GCP.
- **GitOps**: Argo CD pulls from a GitOps repo (Kustomize/Helm overlays per env).
- **Web hosting**: Firebase Hosting for the Next.js web app.
- **Infrastructure as Code**: Terraform provisions the entire environment (GCP projects, GKE, Artifact Registry, Firebase, Secret Manager, VPC, IAM).
- **Backup/restore**: automated Postgres backups per service (daily full + 15‑min WAL/PITR), 30‑day retention, quarterly restore drills.

#### Environments
- `dev`, `staging`, `prod` with separate namespaces and Argo CD apps.
- Separate GCP projects or dedicated clusters per environment.

#### GitLab CI pipeline (server)
1. **Lint/Test**: run unit/integration tests.
2. **Build**: build Docker images per service.
3. **Push**: push images to Artifact Registry with `:sha` and `:env` tags.
4. **GitOps update**: update image tags in GitOps repo (Kustomize images/Helm values).
5. **Argo CD sync**: Argo CD detects changes and deploys to GKE.

#### GitLab CI pipeline (web)
1. **Build**: Next.js build.
2. **Deploy**: Firebase Hosting deploy per environment.

#### Argo CD setup
- One Argo CD Application per environment.
- Sync policy: manual approval for `dev`, manual approval for `staging/prod`.
- Health checks: Deployment, HPA, Ingress, and Pod readiness.

#### GKE/GCP specifics
- Use Workload Identity for service accounts.
- Store secrets in GCP Secret Manager; sync via External Secrets.
- Use Cloud Armor/WAF on Ingress, optional for rate limiting.

#### Local development (Minikube)
- Run the full stack locally via **Minikube** with Docker images built locally.
- Use local Postgres instances (Docker or native install) per service DB.
- Provide a `dev` overlay (Kustomize) or Helm values for local endpoints and credentials.
- Example flow:
  1. `minikube start --driver=docker`
  2. `eval $(minikube docker-env)` (build images locally)
  3. `kubectl apply -k k8s/overlays/dev`
  4. `kubectl port-forward svc/auth-service 3001:3001` (repeat per service)

### Ingress & routing conventions

- **No BFF**: clients call services directly via public path-based routes: `/v1/auth`, `/v1/users`, `/v1/catalog`, `/v1/unboxing`, `/v1/inventory`, `/v1/payments`, `/v1/shipping`, `/v1/notifications`.
- Internal-only endpoints live under `/internal/*` and are **ClusterIP-only** (not exposed via Ingress).

---

### Auth Service

#### Environment variables (Kubernetes)

Required:
- `PORT` (e.g. `3001`)
- `NODE_ENV` (`production|staging|development`)
- `DATABASE_URL`
- `JWT_PRIVATE_KEY` (PEM)
- `JWT_PUBLIC_KEY` (PEM)
- `JWT_KEY_ID` (for JWKS `kid`)
- `JWT_ACCESS_TTL_SECONDS` (e.g. `900`)
- `JWT_REFRESH_TTL_SECONDS` (e.g. `2592000`)
- `PASSWORD_HASH_COST` (e.g. `12`)
- `CORS_ORIGINS` (comma-separated)
- `LOG_LEVEL` (`debug|info|warn|error`)
- `SERVICE_JWT_ISSUER`
- `SERVICE_JWT_AUDIENCE`
- `SERVICE_JWT_SECRET`

Optional:
- `REDIS_URL` (rate limiting / token denylist)
- `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`
- `APPLE_OAUTH_CLIENT_ID`, `APPLE_OAUTH_TEAM_ID`, `APPLE_OAUTH_KEY_ID`, `APPLE_OAUTH_PRIVATE_KEY`
- `PRISMA_LOG_LEVEL`

#### Main schema tables (Prisma)

- `Credential`
  - `id UUID @id @default(uuid())`
  - `email String @unique`
  - `passwordHash String?`
  - `status AuthStatus` // ACTIVE, BANNED
  - `createdAt DateTime @default(now())`
  - `deletedAt DateTime?`
- `RefreshToken`
  - `id UUID @id @default(uuid())`
  - `credentialId UUID @index`
  - `tokenHash String @unique`
  - `expiresAt DateTime`
  - `revokedAt DateTime?`
  - `createdAt DateTime @default(now())`
- `AuditLog`
  - `id UUID @id @default(uuid())`
  - `credentialId UUID?`
  - `action String`
  - `ip String?`
  - `userAgent String?`
  - `createdAt DateTime @default(now())`

#### Development steps

1. Scaffold NestJS app `auth-service`; add Swagger, ConfigModule with env validation.
2. Add Prisma + Postgres; define schema above; run migrations.
3. Implement auth flows:
   - `POST /v1/auth/register`
   - `POST /v1/auth/login`
   - `POST /v1/auth/refresh`
   - `POST /v1/auth/logout`
   - `GET /v1/auth/me`
   - `GET /.well-known/jwks.json` (public keys for JWT verification)
4. Auth stores only credentials and tokens; user profile/kyc/preferences live in **User Service**.
5. Client seed preference is **owned by Unboxing**; Auth does not store it.
6. Password hashing (bcrypt/argon2) with `PASSWORD_HASH_COST`.
7. JWT issuance (access + refresh). Store refresh token hashes in DB; publish JWKS with `kid` and rotate keys by adding new `kid` and retiring old.
8. Add optional Redis rate limiting for login/register endpoints.
9. Add middleware for request id + pino logging.
10. Unit tests; integration tests for login/refresh.
11. Dockerfile + Helm chart (Ingress route `/auth` if no BFF).
12. Publish OpenAPI spec for client generation.

---

### User Service

#### Environment variables (Kubernetes)

Required:
- `PORT` (e.g. `3008`)
- `NODE_ENV`
- `DATABASE_URL`
- `LOG_LEVEL`
- `AUTH_JWKS_URL`
- `SERVICE_JWT_ISSUER`
- `SERVICE_JWT_AUDIENCE`
- `SERVICE_JWT_SECRET`

Optional:
- `PRISMA_LOG_LEVEL`
- `AVATAR_CDN_BASE_URL`

#### Main schema tables (Prisma)

- `User`
  - `id UUID @id @default(uuid())`
  - `authCredentialId UUID @unique`
  - `email String @unique`
  - `name String`
  - `avatarUrl String?`
  - `preferences Json?`
  - `kycStatus KycStatus` // PENDING, VERIFIED, REJECTED
  - `createdAt DateTime @default(now())`
  - `updatedAt DateTime @updatedAt`
  - `deletedAt DateTime?`
- `UserPreference`
  - `id UUID @id @default(uuid())`
  - `userId UUID @index`
  - `key String`
  - `value String`
  - `updatedAt DateTime @updatedAt`

#### Development steps

1. Scaffold `user-service`; add Swagger + env validation.
2. Prisma schema + migrations.
3. Implement profile endpoints:
   - `GET /v1/users/me`
   - `PATCH /v1/users/me` (name, avatarUrl, preferences)
4. Implement KYC status endpoints (admin/internal):
   - `GET /internal/users/:id/kyc`
   - `PATCH /internal/users/:id/kyc`
5. Integrate with Auth by `authCredentialId` and JWT subject.
6. Tests: profile updates, KYC status transitions.
7. Docker/K8s manifests.

---

### Catalog Service

#### Environment variables (Kubernetes)

Required:
- `PORT` (e.g. `3002`)
  - `deletedAt DateTime?`
- `NODE_ENV`
- `DATABASE_URL`
- `LOG_LEVEL`
- `AUTH_JWKS_URL`
- `SERVICE_JWT_ISSUER`
- `SERVICE_JWT_AUDIENCE`
- `SERVICE_JWT_SECRET`

Optional:
- `REDIS_URL` (catalog caching)
- `CACHE_TTL_SECONDS` (e.g. `60`)
- `ADMIN_API_KEY`
- `PRISMA_LOG_LEVEL`

#### Main schema tables (Prisma)

- `Box`
  - `id UUID @id @default(uuid())`
  - `slug String @unique`
  - `name String`
  - `description String`
  - `priceCents Int`
  - `currency String`
  - `status BoxStatus` // ACTIVE, HIDDEN
  - `createdAt DateTime @default(now())`
  - `updatedAt DateTime @updatedAt`
  - `deletedAt DateTime?`
- `Item`
  - `id UUID @id @default(uuid())`
  - `sku String @unique`
  - `name String`
  - `brand String?`
  - `imageUrl String?`
  - `marketValueCents Int`
  - `createdAt DateTime @default(now())`
  - `updatedAt DateTime @updatedAt`
  - `deletedAt DateTime?`
- `BoxItemOdds`
  - `id UUID @id @default(uuid())`
  - `boxId UUID @index`
  - `itemId UUID @index`
  - `weight Int`
  - `tier String?`
  - `deletedAt DateTime?`
- `OddsSnapshot`
  - `id UUID @id @default(uuid())`
  - `boxId UUID @index`
  - `version Int`
  - `snapshotJson Json` // canonical items + weights + price + currency
  - `snapshotHash String @unique`
  - `createdAt DateTime @default(now())`

#### Development steps

1. Scaffold `catalog-service`; add Swagger + env validation.
2. Prisma schema + migrations.
3. Implement public endpoints:
   - `GET /v1/boxes`
   - `GET /v1/boxes/:boxId`
   - `GET /v1/boxes/:boxId/odds` (current odds + snapshotHash)
   - `GET /v1/odds-snapshots/:id` (immutable snapshot for verification)
   - `GET /v1/items/:itemId`
4. Implement admin endpoints (protected by `ADMIN_API_KEY` initially):
   - `POST /v1/admin/boxes`
   - `POST /v1/admin/boxes/:boxId/items`
   - `POST /v1/admin/boxes/:boxId/odds-snapshots`
5. Canonicalize snapshot JSON before hashing (stable key order) and compute SHA-256.
6. Enforce snapshot immutability: disallow updates to `OddsSnapshot` (create new versions only).
7. Redis caching with TTL; invalidate on admin updates.
8. Tests: snapshot hashing determinism; odds endpoints.
9. Docker/K8s manifests.

---

### Inventory Service

#### Environment variables (Kubernetes)

Required:
- `PORT` (e.g. `3004`)
  - `deletedAt DateTime?`
- `NODE_ENV`
- `DATABASE_URL`
- `LOG_LEVEL`
- `AUTH_JWKS_URL`
- `SERVICE_JWT_ISSUER`
- `SERVICE_JWT_AUDIENCE`
- `SERVICE_JWT_SECRET`

Optional:
- `REDIS_URL` (idempotency locks)
- `RABBITMQ_URL` (events)
- `RESERVATION_TTL_SECONDS` (e.g. `900`)
- `PRISMA_LOG_LEVEL`

#### Main schema tables (Prisma)

- `InventoryItem`
  - `id UUID @id @default(uuid())`
  - `userId UUID @index`
  - `itemId UUID`
  - `status InventoryStatus` // OWNED, PENDING_CAPTURE, LOCKED, SOLD, SHIPPED, REVOKED
  - `sellValueCents Int` // snapshot at grant time (fixed)
  - `currency String`
  - `source String` // UNBOX, UPGRADE, ADMIN
  - `sourceRefId UUID?` // unboxAttemptId
  - `createdAt DateTime @default(now())`
- `WalletLedgerEntry` (append-only)
  - `id UUID @id @default(uuid())`
  - `userId UUID @index`
  - `type LedgerType` // CREDIT, DEBIT, RESERVE, CAPTURE, CANCEL
  - `amountCents Int`
  - `currency String`
  - `reservationId UUID?` // link reserve/capture/cancel entries
  - `referenceId UUID @unique` // idempotency key
  - @@index([userId, currency])
  - `createdAt DateTime @default(now())`
  - `deletedAt DateTime?`
- `WalletReservation`
  - `id UUID @id @default(uuid())`
  - `userId UUID @index`
  - `amountCents Int`
  - `currency String`
  - `status ReservationStatus` // RESERVED, CAPTURED, CANCELED, EXPIRED
  - `referenceId UUID @unique`
  - @@index([userId, currency])
  - `expiresAt DateTime`
  - `createdAt DateTime @default(now())`
  - `deletedAt DateTime?`
- `InventoryAction`
  - `id UUID @id @default(uuid())`
  - `userId UUID @index`
  - `type ActionType` // CREDIT_ITEM, SELL, SHIP, UPGRADE
  - `metadata Json?`
  - `createdAt DateTime @default(now())`
- `UpgradeAttempt`
  - `id UUID @id @default(uuid())`
  - `userId UUID @index`
  - `targetBoxId UUID`
  - `status UpgradeStatus` // PENDING, COMPLETED, FAILED
  - `referenceId UUID @unique`
  - `createdAt DateTime @default(now())`
  - `deletedAt DateTime?`
- `OutboxEvent`
  - `id UUID @id @default(uuid())`
  - `eventType String`
  - `payload Json`
  - `status OutboxStatus` // PENDING, SENT, FAILED
  - `createdAt DateTime @default(now())`

#### Development steps

1. Scaffold `inventory-service`; add Swagger + env validation.
2. Prisma schema + migrations.
3. Implement wallet ledger endpoints (authoritative):
   - `POST /v1/wallet/reservations`
   - `POST /v1/wallet/reservations/:id/capture`
   - `POST /v1/wallet/reservations/:id/cancel`
   - `POST /v1/wallet/credit` (for deposits/promo credits; idempotent by `referenceId`)
   - `POST /v1/wallet/debit` (for withdrawals; idempotent by `referenceId`)
4. Enforce ledger invariants in a single DB transaction:
   - Available balance = sum(CREDIT) - sum(DEBIT) - open reservations **per currency**.
   - Create ledger entries for **reserve/capture/cancel** in addition to `WalletReservation` rows.
   - Enforce one capture/cancel per reservation (unique constraint on `reservationId` + action).
  - Prevent race conditions: use **serializable transactions** and **pessimistic locking** (e.g., `SELECT ... FOR UPDATE`) per `(userId, currency)` during reserve/debit.
   - Reject debit/reserve if it would go negative **per currency**.
   - **Multi-currency** is supported per user (fiat like USD/EUR and internal like VIP/VPT); all ledger queries are scoped by `(userId, currency)`.
5. Implement inventory credit endpoint (authoritative):
   - `POST /v1/inventory/credit` with `unboxAttemptId` idempotency.
   - Credit creates item in `PENDING_CAPTURE` until capture succeeds.
6. Implement capture confirmation endpoint (authoritative):
   - `POST /v1/inventory/:id/confirm-capture` (moves `PENDING_CAPTURE` → `OWNED`).
7. Implement revoke endpoint for failed captures:
   - `POST /v1/inventory/:id/revoke` (moves `PENDING_CAPTURE` → `REVOKED`, logs reason).
8. Implement inventory list and item detail:
   - `GET /v1/inventory`
   - `GET /v1/inventory/:id`
9. Implement sell flow:
   - `POST /v1/inventory/:id/sell` (creates ledger CREDIT)
10. Implement shipping lock endpoints:
   - `POST /v1/inventory/:id/lock` (reason=SHIPPING, `referenceId`)
   - `POST /v1/inventory/:id/mark-shipped` (`shipmentId`, `trackingNumber`, `referenceId`)
11. Implement upgrade flow:
   - `POST /v1/upgrades` (lock items, create ledger reservation, call Unboxing upgrade endpoint with `upgradeAttemptId` + `reservationId`).
12. Add reservation TTL cleanup + reconciliation job:
   - If reservation expires and item is `PENDING_CAPTURE`, trigger revoke.
13. Emit non-authoritative events `inventory.*` via outbox.
14. Docker/K8s manifests + tests (idempotency, ledger invariants).

---

### Unboxing Service

#### Environment variables (Kubernetes)

Required:
- `PORT` (e.g. `3003`)
- `NODE_ENV`
- `DATABASE_URL`
- `LOG_LEVEL`
- `INVENTORY_SERVICE_URL`
- `CATALOG_SERVICE_URL`
- `UNBOXING_HMAC_ALGO` (e.g. `HMAC_SHA256`)
- `SERVER_SEED_ENCRYPTION_KEY` (KMS key or symmetric key)
- `SERVICE_JWT_ISSUER`
- `SERVICE_JWT_AUDIENCE`
- `SERVICE_JWT_SECRET`
- `AUTH_JWKS_URL`

Optional:
- `RABBITMQ_URL`
- `RABBITMQ_EXCHANGE` (default `events`)
- `SEED_ROTATION_MAX_UNBOXES` (e.g. `10000`)
- `SEED_ROTATION_MAX_AGE_SECONDS` (e.g. `86400`)
- `REDIS_URL` (optional idempotency cache/locks)
- `PRISMA_LOG_LEVEL`
- `SERVER_SEED_KMS_KEY_ID` (if using envelope encryption)

#### Main schema tables (Prisma)

- `ServerSeed`
  - `id UUID @id @default(uuid())`
  - `seedHash String @unique`
  - `seedCiphertext String`
  - `status SeedStatus` // ACTIVE, REVEALED, RETIRED
  - `activatedAt DateTime @default(now())`
  - `revealedAt DateTime?`
- `UserNonce`
  - `userId UUID @id`
  - `nonce BigInt`
  - `updatedAt DateTime @updatedAt`
- `ClientSeedPreference`
  - `userId UUID @id`
  - `clientSeed String`
  - `updatedAt DateTime @updatedAt`
- `UnboxAttempt`
  - `id UUID @id @default(uuid())`
  - `userId UUID @index`
  - `boxId UUID`
  - `priceCents Int`
  - `currency String`
  - `clientSeed String`
  - `nonce BigInt`
  - `serverSeedHash String`
  - `oddsSnapshotId UUID`
  - `oddsSnapshotHash String`
  - `status UnboxStatus` // PENDING, COMPLETED, FAILED
  - `createdAt DateTime @default(now())`
  - `updatedAt DateTime @updatedAt`
- `UnboxOutcome`
  - `id UUID @id @default(uuid())`
  - `unboxAttemptId UUID @unique`
  - `itemId UUID`
  - `rollHash String`
  - `rollFloat Float`
  - `createdAt DateTime @default(now())`
- `OutboxEvent`
  - `id UUID @id @default(uuid())`
  - `eventType String`
  - `payload Json`
  - `status OutboxStatus` // PENDING, SENT, FAILED
  - `createdAt DateTime @default(now())`

#### Development steps

1. Scaffold `unboxing-service`; add Swagger + env validation.
2. Prisma schema + migrations.
3. Implement seed endpoints:
   - `GET /v1/provably-fair/status` (current `serverSeedHash`, `nonce`)
   - `POST /v1/provably-fair/client-seed` (update client seed)
   - `POST /v1/provably-fair/rotate` (rotate seed)
   - `GET /v1/provably-fair/seeds/:hash` (revealed seed lookup for verification)
   - `GET /v1/provably-fair/history` (recent revealed seeds + metadata)
   - Only return **plaintext server seed** for seeds in `REVEALED` status; never for ACTIVE seeds.
4. Implement unbox flow:
   - Create `unboxAttemptId` (UUID) with idempotency.
   - Determine snapshot: call `GET /v1/boxes/:boxId/odds` to get current `oddsSnapshotId` + `snapshotHash`, then fetch `GET /v1/odds-snapshots/:id` and verify hash before using.
   - Reserve funds via Inventory ledger (`POST /v1/wallet/reservations`) with `referenceId=unboxAttemptId`.
   - Compute roll: `HMAC(serverSeed, clientSeed:nonce:boxId:oddsSnapshotHash)`.
   - Persist `UnboxOutcome`.
   - Call Inventory credit (`POST /v1/inventory/credit`) with `referenceId=unboxAttemptId`.
   - Capture reservation with `referenceId=unboxAttemptId`; on failure cancel with same reference and reconcile.
   - **Distributed failure handling**:
     - If credit succeeds but capture fails, do **not** auto-cancel; mark `PENDING_CAPTURE`.
     - A reconciliation worker retries capture idempotently and alerts on repeated failure.
     - Reservations have TTL; auto-cancel only when no credit exists for the attempt.
   - **Saga state machine**:
     - Track explicit states on `UnboxAttempt` (e.g., RESERVED → OUTCOME_COMPUTED → CREDITED → CAPTURED/FAILED).
     - Compensation rules: on outcome failure cancel reservation; on credit failure cancel reservation; on capture failure retry, and only reverse credit if capture is ultimately rejected.
   - **Inventory downtime handling**:
     - If Inventory is unavailable for the entire reservation TTL, cancel reservation and mark attempt FAILED.
5. Implement verification endpoint:
   - `POST /v1/provably-fair/verify` (returns computed roll + item).
6. Add seed rotation job (time/usage based). On rotation, mark old seed as `REVEALED` and keep encrypted seed ciphertext for later verification lookup.
7. Add upgrade endpoint:
   - `POST /v1/unbox/upgrade` with `{ upgradeAttemptId, boxId, reservationId }`, called by Inventory after locking items/reserving funds.
   - Upgrade uses the same provably-fair roll as standard unbox; snapshot selection follows the same rule as box unboxing.
8. Emit non-authoritative event `unboxing.outcome.created` via outbox.
9. Tests: RNG determinism, idempotency, reserve/capture choreography.

---

### Payments Service

#### Environment variables (Kubernetes)

Required:
- `PORT` (e.g. `3005`)
- `NODE_ENV`
- `DATABASE_URL`
- `LOG_LEVEL`
- `INVENTORY_SERVICE_URL` (ledger calls)
- `SERVICE_JWT_ISSUER`
- `SERVICE_JWT_AUDIENCE`
- `SERVICE_JWT_SECRET`
- `AUTH_JWKS_URL`

Optional:
- `RABBITMQ_URL`
- `PROVIDER_STRIPE_KEY`
- `PROVIDER_COINBASE_KEY` (if crypto)
- `STRIPE_WEBHOOK_SECRET` (required if Stripe enabled)
- `COINBASE_WEBHOOK_SECRET` (required if Coinbase enabled)
- `PRISMA_LOG_LEVEL`

#### Main schema tables (Prisma)

- `PaymentProviderAccount`
  - `id UUID @id @default(uuid())`
  - `provider String`
  - `providerCustomerId String`
  - `userId UUID @index`
  - `createdAt DateTime @default(now())`
  - `deletedAt DateTime?`
- `Deposit`
  - `id UUID @id @default(uuid())`
  - `userId UUID @index`
  - `provider String`
  - `amountCents Int`
  - `currency String`
  - `status PaymentStatus` // PENDING, SUCCEEDED, FAILED
  - `providerEventId String? @unique`
  - `referenceId UUID @unique`
  - `createdAt DateTime @default(now())`
  - `updatedAt DateTime @updatedAt`
  - `deletedAt DateTime?`
- `Withdrawal`
  - `id UUID @id @default(uuid())`
  - `userId UUID @index`
  - `amountCents Int`
  - `currency String`
  - `status PaymentStatus` // PENDING, PROCESSING, PAID, FAILED
  - `providerEventId String? @unique`
  - `referenceId UUID @unique`
  - `createdAt DateTime @default(now())`
  - `updatedAt DateTime @updatedAt`
  - `deletedAt DateTime?`
- `OutboxEvent`
  - `id UUID @id @default(uuid())`
  - `eventType String`
  - `payload Json`
  - `status OutboxStatus` // PENDING, SENT, FAILED
  - `createdAt DateTime @default(now())`

#### Development steps

1. Scaffold `payments-service`; add Swagger + env validation.
2. Prisma schema + migrations.
3. Implement deposit endpoints:
   - `POST /v1/payments/deposits` (create provider intent)
   - `POST /v1/payments/deposits/webhook` (provider callback)
4. Verify webhook signatures and enforce replay protection (timestamp + signature).
5. Use provider idempotency keys for create-intent and withdrawal calls.
6. On successful deposit, call Inventory ledger `POST /v1/wallet/credit` (idempotent).
7. Implement withdrawals:
   - `POST /v1/payments/withdrawals`
   - `POST /v1/payments/withdrawals/webhook` (provider callback)
   - Call Inventory ledger `POST /v1/wallet/debit` (idempotent).
8. Emit events `payments.deposit.succeeded`, `payments.withdrawal.completed` via outbox.
9. Tests: webhook idempotency/signature verification; ledger calls.

---

### Notification Service

#### Environment variables (Kubernetes)

Required:
- `PORT` (e.g. `3006`)
- `NODE_ENV`
- `DATABASE_URL`
- `LOG_LEVEL`
- `RABBITMQ_URL`
- `SERVICE_JWT_ISSUER`
- `SERVICE_JWT_AUDIENCE`
- `SERVICE_JWT_SECRET`

Optional:
- `SMTP_URL`
- `TWILIO_API_KEY`
- `FCM_SERVER_KEY`
- `PRISMA_LOG_LEVEL`

#### Main schema tables (Prisma)

- `NotificationTemplate`
  - `id UUID @id @default(uuid())`
  - `type String` // EMAIL, SMS, PUSH
  - `name String @unique`
  - `subject String?`
  - `body String`
  - `createdAt DateTime @default(now())`
  - `deletedAt DateTime?`
- `NotificationDelivery`
  - `id UUID @id @default(uuid())`
  - `userId UUID @index`
  - `templateId UUID`
  - `channel String`
  - `status DeliveryStatus` // SENT, FAILED
  - `createdAt DateTime @default(now())`
  - `deletedAt DateTime?`
- `ConsumedEvent`
  - `eventId UUID @id` // MQ message id / event id for dedupe
  - `consumedAt DateTime @default(now())`

#### Development steps

1. Scaffold `notification-service`; add env validation.
2. Subscribe to MQ events (`unboxing.outcome.created`, `shipping.updated`, `payments.deposit.succeeded`).
3. Implement dedupe using `ConsumedEvent` (ignore already-processed `eventId`).
4. Implement user-facing endpoints:
   - `GET /v1/notifications` (paginated inbox)
   - `PATCH /v1/notifications/:id` (mark read)
5. Add WebSocket gateway (WSS) for real-time updates:
   - `GET /v1/notifications/ws` (authenticated, pushes updates)
6. Implement internal template management endpoints (ClusterIP-only):
   - `GET /internal/templates`
   - `POST /internal/templates`
7. Implement email/SMS/push providers.
8. Persist delivery logs; retry failed sends with backoff.
9. Tests: idempotent event handling + WS auth.

---

### Shipping Service

#### Environment variables (Kubernetes)

Required:
- `PORT` (e.g. `3007`)
- `NODE_ENV`
- `DATABASE_URL`
- `LOG_LEVEL`
- `INVENTORY_SERVICE_URL`
- `SERVICE_JWT_ISSUER`
- `SERVICE_JWT_AUDIENCE`
- `SERVICE_JWT_SECRET`
- `AUTH_JWKS_URL`

Optional:
- `RABBITMQ_URL`
- `SHIPPO_API_KEY` (or other carrier API)
- `PRISMA_LOG_LEVEL`

#### Main schema tables (Prisma)

- `Shipment`
  - `id UUID @id @default(uuid())`
  - `userId UUID @index`
  - `inventoryItemId UUID`
  - `status ShipmentStatus` // CREATED, LABEL_PURCHASED, IN_TRANSIT, DELIVERED
  - `trackingNumber String?`
  - `carrier String?`
  - `createdAt DateTime @default(now())`
  - `updatedAt DateTime @updatedAt`
  - `deletedAt DateTime?`
- `Address`
  - `id UUID @id @default(uuid())`
  - `userId UUID @index`
  - `line1 String`
  - `line2 String?`
  - `city String`
  - `state String`
  - `postalCode String`
  - `country String`
  - `createdAt DateTime @default(now())`
  - `deletedAt DateTime?`
- `OutboxEvent`
  - `id UUID @id @default(uuid())`
  - `eventType String`
  - `payload Json`
  - `status OutboxStatus` // PENDING, SENT, FAILED
  - `createdAt DateTime @default(now())`

#### Development steps

1. Scaffold `shipping-service`; add env validation.
2. Implement address CRUD:
   - `GET /v1/addresses`
   - `POST /v1/addresses`
3. Implement shipment creation:
   - `POST /v1/shipments` (calls Inventory `POST /v1/inventory/:id/lock` with `referenceId`)
4. Integrate carrier API for label purchase and tracking updates.
5. On shipment updates, call Inventory `POST /v1/inventory/:id/mark-shipped` (idempotent).
6. Emit `shipping.updated` events via outbox; update delivery status.
7. Tests: idempotent shipment creation.

---

### Admin Service

#### Environment variables (Kubernetes)

Required:
- `PORT` (e.g. `3009`)
- `NODE_ENV`
- `DATABASE_URL`
- `LOG_LEVEL`
- `AUTH_JWKS_URL`
- `SERVICE_JWT_ISSUER`
- `SERVICE_JWT_AUDIENCE`
- `SERVICE_JWT_SECRET`

Optional:
- `PRISMA_LOG_LEVEL`

#### Main schema tables (Prisma)

- `AdminUser`
  - `id UUID @id @default(uuid())`
  - `email String @unique`
  - `role AdminRole` // SUPERADMIN, OPS, SUPPORT
  - `createdAt DateTime @default(now())`
  - `deletedAt DateTime?`
- `AdminAuditLog`
  - `id UUID @id @default(uuid())`
  - `adminUserId UUID`
  - `action String`
  - `entityType String`
  - `entityId UUID?`
  - `createdAt DateTime @default(now())`

#### Development steps

1. Scaffold `admin-service`; add Swagger + env validation.
2. Prisma schema + migrations.
3. Implement admin endpoints:
   - `GET /v1/admin/users` (search, KYC status)
   - `PATCH /v1/admin/users/:id/kyc`
   - `GET /v1/admin/catalog/boxes` + CRUD
4. Require admin JWT with role claims.
5. Write admin audit logs for all actions.
6. Docker/K8s manifests + tests.
