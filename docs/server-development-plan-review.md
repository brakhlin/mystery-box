# Server Development Plan Review Report

## Executive Summary

This is a comprehensive and well-architected server development plan for what appears to be a mystery box/unboxing platform with provably fair mechanics. The plan demonstrates strong engineering practices and thoughtful consideration of distributed systems challenges. However, several gaps and risks require attention before implementation.

---

## 1. Strengths

### Architecture & Design
- **Clean service boundaries**: Each service has a well-defined domain with minimal overlap. The separation of Auth (credentials) from User (profiles) is particularly well-considered.
- **Provably fair implementation**: The cryptographic approach (HMAC with server seed, client seed, nonce, and odds snapshot hash) is industry-standard and auditable.
- **Idempotency-first design**: Consistent use of `Idempotency-Key` headers and `referenceId` unique constraints across money-moving operations prevents double-processing.
- **Outbox pattern adoption**: Correctly applied to services with critical state changes (Inventory, Unboxing, Payments, Shipping), preventing lost events during failures.

### Data Integrity
- **Append-only ledger design**: The `WalletLedgerEntry` table correctly uses append-only semantics with explicit entry types for reserve/capture/cancel operations.
- **Soft delete policy**: Comprehensive approach with `deletedAt` fields and explicit prohibition of hard deletes in production.
- **Immutable snapshots**: `OddsSnapshot` immutability with hash verification ensures audit trail integrity for provably fair verification.
- **Integer cents for money**: Eliminates floating-point precision issues in financial calculations.

### Operational Excellence
- **Comprehensive observability stack**: OpenTelemetry, Prometheus, Grafana, centralized logging, and trace propagation provide full visibility.
- **GitOps deployment model**: Argo CD with environment-specific overlays enables reliable, auditable deployments.
- **Infrastructure as Code**: Terraform for all GCP resources ensures reproducibility.
- **Backup strategy**: Daily full + 15-min WAL/PITR with quarterly restore drills is production-grade.

### Security
- **Asymmetric JWT with JWKS rotation**: Industry best practice for token verification across services.
- **Service-to-service authentication**: Dedicated internal JWT/HMAC prevents unauthorized internal access.
- **Webhook signature verification**: Explicit requirement for payment provider callbacks.
- **Secrets management**: GCP Secret Manager with External Secrets operator is a solid approach.

### Testing Strategy
- **Multi-layer testing**: Unit, contract (OpenAPI + schemathesis), and integration tests with Testcontainers provide comprehensive coverage.
- **Contract testing**: Prevents breaking changes between services.

---

## 2. Risks / Gaps

### Critical Risks

#### 2.1 No API Gateway / Rate Limiting at Edge
**Risk Level: HIGH**

The plan states "No BFF: clients call services directly via public path-based routes." While Cloud Armor is mentioned as "optional for rate limiting," this creates several issues:

- **DDoS vulnerability**: Each service must implement its own rate limiting, creating inconsistent protection.
- **Authentication overhead**: Every service must validate JWTs independently.
- **No centralized request throttling**: Malicious actors can overwhelm individual services.
- **Cross-cutting concerns scattered**: Logging, tracing injection, and request validation duplicated across services.

#### 2.2 Saga Compensation Incomplete
**Risk Level: HIGH**

The Unboxing Service describes a saga state machine but lacks:
- **Explicit compensation for inventory credit reversal**: If capture fails permanently after credit succeeds, how is the granted item revoked?
- **No `InventoryItem` status for pending captures**: Items could be sold/shipped while capture is retrying.
- **Missing timeout handling**: What happens if Inventory service is down during the entire reservation TTL?

#### 2.3 Multi-Currency Wallet Complexity Underspecified
**Risk Level: MEDIUM-HIGH**

The plan mentions "Multi-currency is supported per user (fiat like USD/EUR and internal like VIP/VPT)" but:
- **No exchange rate handling**: How are conversions between currencies managed?
- **No currency validation on box purchase**: Can a user with only EUR balance buy a USD-priced box?
- **Ledger queries scoped by currency**: But reservation capture doesn't specify currency matching validation.

#### 2.4 Server Seed Security
**Risk Level: MEDIUM-HIGH**

- **`SERVER_SEED_ENCRYPTION_KEY` as env var**: If compromised, all historical seeds are exposed. Should use KMS envelope encryption exclusively.
- **Seed rotation triggers unclear**: "Time/usage based" but no specific thresholds defined in schema or clear rotation ceremony.
- **No HSM consideration**: For a gambling-adjacent platform, hardware security modules should be evaluated.

### Moderate Risks

#### 2.5 Database Per Service Without Distributed Transaction Strategy
**Risk Level: MEDIUM**

While the outbox pattern helps, there's no discussion of:
- **Cross-service data consistency SLAs**: How long can services be eventually inconsistent?
- **Reconciliation jobs**: Only mentioned for reservations, not for other cross-service state.
- **Orphaned state handling**: What if Unboxing creates an attempt but Inventory credit permanently fails?

#### 2.6 Missing Service: Fraud/Risk Service
**Risk Level: MEDIUM**

For a platform involving real money and valuable items:
- **No velocity checks**: Multiple rapid unboxes, unusual withdrawal patterns.
- **No device fingerprinting**: Account takeover detection.
- **No geographic risk scoring**: High-risk jurisdiction handling.
- **KYC is status-only**: No integration with identity verification providers specified.

#### 2.7 Catalog Service Cache Invalidation
**Risk Level: MEDIUM**

- **"Invalidate on admin updates"**: But no mechanism specified (pub/sub, TTL-based, cache tags).
- **Race condition**: User could fetch stale odds, then unbox with different snapshot than expected.
- **No versioning on Box entity**: Price changes mid-session could cause confusion.

#### 2.8 Notification Service Reliability
**Risk Level: MEDIUM**

- **No delivery guarantees specified**: What if SMTP/FCM is down?
- **No user preference management**: Opt-out handling, channel preferences.
- **`ConsumedEvent` table growth**: No retention policy specified.

#### 2.9 Admin Service Authorization Model
**Risk Level: MEDIUM**

- **Role-based but coarse-grained**: Only SUPERADMIN, OPS, SUPPORT defined.
- **No permission matrix**: Which roles can modify odds? Approve withdrawals? Ban users?
- **Admin JWT source unclear**: Do admins authenticate through Auth Service or separate IdP?

### Lower Priority Gaps

#### 2.10 Missing Operational Runbooks
- No incident response procedures
- No rollback strategies beyond "rolling deployments"
- No chaos engineering or failure injection testing mentioned

#### 2.11 Client SDK / API Versioning Strategy
- `/v1/` paths defined but no deprecation policy
- No client SDK generation strategy beyond "OpenAPI spec for client generation"
- No backward compatibility guarantees

#### 2.12 Data Retention & GDPR Compliance
- Soft deletes preserve data indefinitely
- No data export endpoint for GDPR Article 20
- No right-to-erasure handling (conflicts with append-only ledger)
- Audit logs contain PII (IP, user agent) with no retention limit

#### 2.13 Load Testing & Capacity Planning
- No performance benchmarks or targets
- No auto-scaling policies defined
- No database connection pooling strategy (critical for serverless-style scaling)

#### 2.14 Upgrade Flow Gaps
- Upgrade endpoint in Unboxing but item value calculation for upgrade eligibility not specified
- No minimum/maximum upgrade value rules
- Partial upgrade (some items fail to lock) handling unclear

---

## 3. Actionable Recommendations

### Immediate (Before Development Starts)

| # | Recommendation | Priority | Effort |
|---|----------------|----------|--------|
| 1 | **Add API Gateway layer** (e.g., Kong, Envoy, or GCP API Gateway) for centralized rate limiting, JWT validation, and request routing. Keep services as ClusterIP. | Critical | Medium |
| 2 | **Define saga compensation matrix** for Unboxing flow with explicit states: `RESERVED → ROLLED → CREDITED → CAPTURED` and compensation actions for each failure point. Add `InventoryItem.status = PENDING_CAPTURE` state. | Critical | Low |
| 3 | **Mandate KMS envelope encryption** for server seeds. Remove `SERVER_SEED_ENCRYPTION_KEY` env var option. Document key rotation ceremony. | Critical | Low |
| 4 | **Specify currency handling rules**: Single currency per box, user wallet currency matching, or explicit conversion service. | High | Medium |
| 5 | **Add Fraud/Risk Service** to phased rollout (between Payments and Notification). Define velocity rules, device tracking, and risk scoring. | High | High |

### Before Production Launch

| # | Recommendation | Priority | Effort |
|---|----------------|----------|--------|
| 6 | **Implement cache invalidation** via Redis pub/sub or dedicated invalidation events. Add `version` field to `Box` for optimistic concurrency. | High | Medium |
| 7 | **Define Admin permission matrix** with granular permissions (e.g., `catalog:write`, `users:ban`, `withdrawals:approve`). Consider RBAC library like CASL. | High | Medium |
| 8 | **Add reconciliation workers** for each service pair (Unboxing↔Inventory, Payments↔Inventory, Shipping↔Inventory) with alerting on drift. | High | Medium |
| 9 | **Document data retention policies** and implement GDPR endpoints (`GET /v1/users/me/export`, `DELETE /v1/users/me` with anonymization). | High | Medium |
| 10 | **Add load testing phase** to CI/CD with k6 or Locust. Define SLOs (e.g., p99 < 200ms for unbox, 99.9% availability). | Medium | Medium |

### Operational Improvements

| # | Recommendation | Priority | Effort |
|---|----------------|----------|--------|
| 11 | **Create runbooks** for common incidents: service degradation, database failover, seed compromise, payment provider outage. | Medium | Low |
| 12 | **Add circuit breaker metrics** to dashboards with alerts on open circuits. | Medium | Low |
| 13 | **Implement feature flags** (e.g., LaunchDarkly, Unleash) for gradual rollouts and kill switches. | Medium | Medium |
| 14 | **Add API deprecation headers** (`Sunset`, `Deprecation`) and document versioning policy. | Low | Low |
| 15 | **Consider read replicas** for Catalog and Inventory services to handle read-heavy workloads. | Low | Medium |

### Schema Corrections

```prisma
// Inventory Service - Add missing status
enum InventoryStatus {
  PENDING_CAPTURE  // NEW: Item granted but payment capture pending
  OWNED
  LOCKED
  SOLD
  SHIPPED
}

// Unboxing Service - Add explicit saga state
enum UnboxStatus {
  PENDING
  RESERVED        // NEW: Funds reserved
  ROLLED          // NEW: Outcome computed
  CREDITED        // NEW: Item granted to inventory
  CAPTURED        // NEW: Funds captured (terminal success)
  FAILED          // Terminal failure
  COMPENSATING    // NEW: Compensation in progress
}

// Add to UnboxAttempt
model UnboxAttempt {
  // ... existing fields
  reservationId     UUID?      // Link to WalletReservation
  inventoryItemId   UUID?      // Link to granted item (for compensation)
  failureReason     String?    // For debugging failed attempts
}
```

---

## 4. Overall Confidence

### **MEDIUM**

**Rationale:**

The plan demonstrates strong foundational architecture and adherence to distributed systems best practices. The provably fair implementation, idempotency patterns, and observability stack are production-ready.

However, the following gaps prevent a "High" confidence rating:

1. **Missing API Gateway** creates security and operational risks that could cause significant issues at scale.
2. **Incomplete saga compensation** could lead to financial discrepancies (items granted without payment captured, or payments captured without items granted).
3. **No fraud prevention** is a critical omission for a platform handling real money and valuable items.
4. **Multi-currency complexity** is acknowledged but not fully designed.

**Path to High Confidence:**
- Address recommendations #1-5 before development begins
- Complete recommendations #6-10 before production launch
- Conduct security audit focusing on payment flows and provably fair implementation

---

## Appendix: Service Dependency Matrix

```
┌─────────────────┬─────────────────────────────────────────────────────────┐
│ Service         │ Depends On (Sync REST)                                  │
├─────────────────┼─────────────────────────────────────────────────────────┤
│ Auth            │ None                                                    │
│ User            │ Auth (JWKS)                                             │
│ Catalog         │ Auth (JWKS)                                             │
│ Inventory       │ Auth (JWKS)                                             │
│ Unboxing        │ Auth (JWKS), Catalog, Inventory                         │
│ Payments        │ Auth (JWKS), Inventory                                  │
│ Notification    │ Auth (JWKS) [via MQ events]                             │
│ Shipping        │ Auth (JWKS), Inventory                                  │
│ Admin           │ Auth (JWKS), User, Catalog, Inventory, Payments         │
└─────────────────┴─────────────────────────────────────────────────────────┘
```

**Critical Path:** Auth → Inventory → Unboxing (any outage in this chain blocks core functionality)