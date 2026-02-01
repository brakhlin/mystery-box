# Architecture Review Report

## Executive Summary

This architecture document describes a mystery box/loot box platform with provably fair unboxing mechanics, wallet management, and multi-platform client support. The document demonstrates strong foundational thinking around microservices boundaries, data isolation, and the critical provably-fair system. However, several significant gaps exist around operational concerns, security depth, and edge case handling that require attention before implementation.

---

## 1. Strengths

### 1.1 Clear Domain Boundaries and Data Ownership
- **Explicit authoritative domains** are well-defined (Unboxing → outcomes, Inventory → holdings/ledger, Payments → instruments)
- **Database-per-service** with strict isolation rules prevents the common microservices anti-pattern of shared databases
- Clear prohibition on cross-schema access with enforcement via separate DB users

### 1.2 Robust Provably Fair Design
- Comprehensive seed commitment scheme with proper sequencing (commit → use → reveal)
- **Odds snapshot immutability** addresses a critical audit concern—users can verify against historical prize tables
- Atomic nonce management prevents replay attacks
- Seed rotation strategy with ACTIVE/PENDING states is well-thought-out

### 1.3 Strong Double-Spend Protection
- Two-phase reservation pattern (reserve → capture/cancel) is industry-standard for financial operations
- **Append-only ledger** for wallet provides auditability and prevents balance manipulation
- TTL-based auto-cancellation with reconciliation job handles failure scenarios
- Idempotency keys throughout the critical path

### 1.4 Sensible Technology Choices
- NestJS provides consistency across services with good testing support
- Prisma's schema-first approach aligns well with database-per-service ownership
- PostgreSQL for transactional integrity where it matters (ledger, audit trails)
- Redis for appropriate use cases (rate limiting, locks, caching)

### 1.5 Thoughtful API Gateway Considerations
- Recognition that BFF can become a "mini-monolith" with explicit guidance to keep it minimal
- Clear decision point documented for direct service access vs. BFF-only routing

---

## 2. Risks / Gaps

### 2.1 **CRITICAL: Distributed Transaction Failure Modes**

**Risk**: The Unboxing → Inventory flow has multiple failure points that could leave the system in inconsistent states.

| Failure Point | Current Handling | Gap |
|---------------|------------------|-----|
| Outcome persisted, Inventory credit call fails | Reconciliation mentioned | No retry strategy defined |
| Inventory credit succeeds, capture call fails | Not addressed | User charged but reservation dangling |
| Network partition during multi-step flow | Not addressed | Potential for partial completion |

**Specific Concern**: Step 4-5 in the authoritative path:
```
4. Unboxing calls Inventory credit
5. If success, Unboxing captures reservation
```
If the process crashes between steps 4 and 5, the user receives the item but the reservation remains pending (eventually auto-canceling, effectively giving a free unbox).

### 2.2 **CRITICAL: Cryptographic Implementation Gaps**

**Risk**: The provably fair system lacks critical implementation details that could undermine fairness guarantees.

- **Server seed generation**: No specification of entropy source (CSPRNG requirement not stated)
- **HMAC key derivation**: Using raw `serverSeed` as HMAC key—should this be derived via HKDF?
- **Float conversion**: "Convert to uniform float in [0,1)" is underspecified—floating point precision issues can create bias
- **Odds snapshot hash**: "Canonical JSON" is notoriously difficult to implement consistently across languages/platforms

**Example vulnerability**: If canonical JSON serialization differs between Catalog (creating snapshot) and verification UI (client-side), users cannot reproduce results.

### 2.3 **HIGH: Missing Observability Architecture**

**Gap**: No mention of:
- Distributed tracing (critical for debugging cross-service flows)
- Metrics collection and alerting
- Centralized logging strategy
- Health check endpoints and liveness/readiness probes
- SLO/SLI definitions for critical paths

For a financial system with real money, this is a significant operational risk.

### 2.4 **HIGH: Incomplete Security Model**

| Area | What's Mentioned | What's Missing |
|------|------------------|----------------|
| Service-to-service auth | mTLS or JWT/HMAC | No certificate management, rotation strategy |
| Server seed protection | KMS encryption at rest | No HSM consideration, key rotation policy |
| API security | JWT mentioned | No rate limiting strategy per endpoint, no abuse detection |
| Data protection | None | PII handling, GDPR/CCPA compliance, data retention |
| Fraud prevention | None | Velocity checks, anomaly detection, account takeover protection |

### 2.5 **HIGH: RabbitMQ Failure Handling Underspecified**

**Stated**: "at-least-once; consumers must be idempotent"

**Missing**:
- Dead letter queue (DLQ) processing strategy
- Poison message handling
- Consumer failure and restart behavior
- Message ordering guarantees (or lack thereof) and implications
- Queue durability and persistence configuration
- Cluster topology for HA

### 2.6 **MEDIUM: Catalog Service Responsibilities Overloaded**

The Catalog Service handles:
- Boxes and items (product catalog)
- Odds and pricing (business rules)
- Availability (inventory/stock)
- Odds snapshots (audit/compliance)

This conflates product information, pricing strategy, and compliance concerns. Odds snapshots in particular have different access patterns (write-once, read for years) than active catalog data.

### 2.7 **MEDIUM: Missing Client-Side Considerations**

- **Offline handling**: What happens when mobile clients lose connectivity mid-unbox?
- **Optimistic UI**: Can clients show "pending" states? How are they reconciled?
- **Client seed storage**: Where is client seed persisted on mobile? Keychain? Implications of device loss?
- **Deep linking**: For verification URLs, how do clients handle them?

### 2.8 **MEDIUM: Upgrade Flow Ambiguity**

The upgrade flow states Inventory "either uses internal sell-value ledger credit OR creates a reservation" but doesn't specify:
- Decision criteria for which path
- Whether items are "consumed" (deleted) or "locked" during the upgrade attempt
- Rollback behavior if the provably fair roll fails
- Whether upgrade outcomes use the same seed/nonce sequence as regular unboxes

### 2.9 **MEDIUM: Missing Disaster Recovery and Data Consistency**

- No backup strategy for PostgreSQL instances
- No discussion of cross-region replication or failover
- Ledger reconciliation between Inventory and Payments not addressed
- No mention of point-in-time recovery requirements for financial data

### 2.10 **LOW: API Versioning Strategy Absent**

- Mentioned as a BFF responsibility but no strategy defined
- Breaking changes to internal service APIs could cascade
- Client compatibility windows not discussed

### 2.11 **LOW: Testing Strategy Not Addressed**

- No mention of contract testing between services
- Provably fair verification needs deterministic test vectors
- Load testing strategy for "unboxing bursts" mentioned but not defined

---

## 3. Actionable Recommendations

### 3.1 Immediate (Pre-Implementation)

#### R1: Implement Saga Pattern for Unboxing Flow
Replace the current synchronous multi-step flow with an explicit saga:

```
┌─────────────────────────────────────────────────────────────────┐
│                      UNBOX SAGA STATE MACHINE                   │
├─────────────────────────────────────────────────────────────────┤
│  INITIATED → RESERVED → OUTCOME_COMPUTED → CREDITED → CAPTURED │
│      │           │              │              │                │
│      ▼           ▼              ▼              ▼                │
│   (cancel)   (cancel)    (cancel+unlock)  (cancel+revoke?)     │
└─────────────────────────────────────────────────────────────────┘
```

- Persist saga state in Unboxing DB
- Reconciliation job processes incomplete sagas
- Each step is idempotent and can be retried

#### R2: Specify Cryptographic Requirements Precisely

```typescript
// Server seed generation
const serverSeed = crypto.randomBytes(32); // CSPRNG, 256 bits

// Deterministic float conversion (avoid floating point)
function hmacToIndex(hmac: Buffer, maxValue: bigint): bigint {
  const value = BigInt('0x' + hmac.slice(0, 8).toString('hex'));
  return value % maxValue; // Use integer arithmetic only
}

// Canonical JSON: use RFC 8785 (JSON Canonicalization Scheme)
import canonicalize from 'canonicalize'; // or implement JCS
const snapshotHash = sha256(canonicalize(oddsSnapshot));
```

#### R3: Add Observability Stack to Architecture

```mermaid
flowchart TB
  subgraph Observability
    OTEL[OpenTelemetry Collector]
    PROM[Prometheus]
    GRAF[Grafana]
    LOKI[Loki]
    TEMPO[Tempo]
  end
  
  Services -->|traces| OTEL
  Services -->|metrics| PROM
  Services -->|logs| LOKI
  OTEL --> TEMPO
  PROM --> GRAF
  LOKI --> GRAF
  TEMPO --> GRAF
```

Define SLOs:
- Unbox latency: p99 < 500ms
- Reservation success rate: > 99.9%
- Provably fair verification availability: 100%

### 3.2 Short-Term (During Implementation)

#### R4: Separate Odds Snapshot into Compliance Service

Create a dedicated **Audit/Compliance Service** responsible for:
- Immutable odds snapshots (write-once storage)
- Unboxing outcome archival
- Verification API for users and regulators
- Long-term retention (7+ years for gambling compliance)

#### R5: Define RabbitMQ Operational Procedures

```yaml
# Example DLQ configuration
queues:
  notifications:
    dlq: notifications.dlq
    max_retries: 3
    retry_delays: [1s, 10s, 60s]
    
  # DLQ processing
  dlq_handler:
    strategy: manual_review  # or auto_discard after N days
    alert_threshold: 100 messages
```

#### R6: Implement Fraud Prevention Layer

Add to Auth Service or create dedicated Fraud Service:
- Velocity limits (unboxes per minute/hour/day)
- Anomaly detection on win patterns
- Device fingerprinting
- IP reputation checking
- Account linking detection

#### R7: Document Client Failure Handling

```typescript
// Mobile client unbox flow with failure handling
async function performUnbox(boxId: string): Promise<UnboxResult> {
  const attemptId = await persistLocalAttempt(boxId); // Survives app kill
  
  try {
    const result = await api.unbox(boxId, attemptId);
    await markAttemptComplete(attemptId, result);
    return result;
  } catch (e) {
    if (isNetworkError(e)) {
      // Schedule background sync to check attempt status
      await scheduleAttemptReconciliation(attemptId);
      return { status: 'PENDING', attemptId };
    }
    throw e;
  }
}
```

### 3.3 Medium-Term (Post-MVP)

#### R8: Implement Contract Testing

```typescript
// Pact contract example: Unboxing → Inventory
describe('Unboxing -> Inventory Contract', () => {
  it('credit endpoint accepts valid unbox outcome', async () => {
    await provider.addInteraction({
      state: 'user 123 exists with empty inventory',
      uponReceiving: 'a credit request for unbox outcome',
      withRequest: {
        method: 'POST',
        path: '/v1/inventory/credit',
        body: {
          unboxAttemptId: uuid(),
          userId: '123',
          prizeType: 'ITEM',
          itemId: 'item-456',
        }
      },
      willRespondWith: {
        status: 201,
        body: { inventoryEntryId: like('inv-789') }
      }
    });
  });
});
```

#### R9: Add Chaos Engineering Considerations

Document expected behavior under:
- Redis unavailability (graceful degradation?)
- RabbitMQ partition
- Individual service failures
- Database failover

#### R10: Create Runbooks for Critical Scenarios

| Scenario | Detection | Response |
|----------|-----------|----------|
| Stuck reservations accumulating | Alert: pending > 1000 | Run reconciliation job manually |
| Server seed potentially compromised | Security alert | Rotate all active seeds, audit recent outcomes |
| Odds snapshot hash mismatch | Verification failure report | Investigate, potentially void affected unboxes |

---

## 4. Overall Confidence

### **Medium Confidence**

**Rationale**:

| Aspect | Assessment |
|--------|------------|
| Core domain modeling | ✅ Strong |
| Provably fair concept | ✅ Strong |
| Data isolation | ✅ Strong |
| Distributed transaction handling | ⚠️ Needs work |
| Cryptographic rigor | ⚠️ Needs specification |
| Operational readiness | ❌ Significant gaps |
| Security depth | ⚠️ Surface-level only |
| Compliance readiness | ⚠️ Partial |

**Summary**: The architecture demonstrates solid understanding of the domain and microservices principles. The provably fair system is conceptually sound. However, the document reads more as a design sketch than an implementation-ready architecture. Critical operational concerns (observability, disaster recovery, failure handling) are absent, and the distributed transaction flows have unaddressed edge cases that could result in financial inconsistencies.

**Recommendation**: Address the CRITICAL and HIGH priority items (R1-R6) before beginning implementation. The current document is suitable for stakeholder alignment and team onboarding but requires additional specification work for the engineering team to implement safely.

---

## Appendix: Quick Reference Checklist

```
PRE-IMPLEMENTATION
[ ] Saga pattern designed and documented
[ ] Cryptographic specifications finalized
[ ] Canonical JSON library selected and tested
[ ] Observability stack selected
[ ] SLOs defined

IMPLEMENTATION
[ ] Contract tests between critical services
[ ] Idempotency keys on all mutating endpoints
[ ] DLQ processing implemented
[ ] Fraud velocity limits in place
[ ] Client offline handling tested

PRE-LAUNCH
[ ] Chaos testing completed
[ ] Runbooks written and tested
[ ] Backup/restore verified
[ ] Security audit completed
[ ] Load testing at 2x expected peak
```