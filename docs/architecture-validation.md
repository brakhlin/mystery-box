## 1) Assessment

- **Clients covered**: Yes — Web (Next.js/React), Android (Kotlin/Compose), iOS (Swift/SwiftUI).
- **Backend services (7) covered**: Yes — Auth, Catalog, Unboxing, Inventory, Payments, Shipping, Notification.
- **Core infrastructure covered**: Yes — PostgreSQL (DB-per-service), Redis, RabbitMQ, Docker, Kubernetes, Nginx Ingress.
- **Deployment covered**: Yes at a high level — container-per-service, K8s Deployments/Services, Ingress/TLS; optional BFF noted.
- **Provably fair flow covered**: Yes — server seed commitment/hash, client seed, atomic nonce, HMAC derivation, odds snapshot hashing, seed rotation/reveal, verification UI data.
- **Inventory/wallet flow covered**: Yes — authoritative Inventory ledger, reservations (reserve/capture/cancel), idempotency keys, reconciliation, and crediting inventory via Inventory only.

Overall, the document aligns well with the required stack and the key product mechanics (unboxing + provably fair + wallet/inventory).

## 2) Gaps or issues (missing/inconsistent items)

1. **Inter-service communication rule conflict (REST-only vs events)**
   - Spec requirement: **“REST-only inter-service access.”**
   - Document states “REST + events” and uses RabbitMQ for domain events between services (e.g., MQ → Notification).
   - Correction options:
     - If the spec truly forbids MQ for inter-service communication, restrict RabbitMQ to **internal background jobs within a service** only (or remove it).
     - If MQ is allowed for async workflows, clarify that **authoritative cross-service actions remain REST**, and MQ is only for non-authoritative fan-out (your text already implies this, but the spec wording is stricter).

2. **BFF/API Gateway ambiguity**
   - You note an optional BFF and also show all traffic going through it in the diagram.
   - Spec doesn’t mention a gateway; not necessarily disallowed, but it can violate “REST-only inter-service” if it becomes a composition layer that hides service boundaries or introduces non-REST aggregation patterns.
   - Correction: explicitly choose one:
     - **Clients → BFF → services** (and enforce that BFF is stateless/thin), or
     - **Clients → services directly** (recommended for strict microservice purity), with shared auth/rate-limit handled at ingress.

3. **Payments ↔ Inventory authority boundary needs one hard rule**
   - You say Payments “calls Inventory ledger for internal balance” (good), but also list Inventory ↔ Payments REST both ways in the diagram.
   - Correction: define whether Inventory ever calls Payments (usually it shouldn’t). Commonly:
     - Payments orchestrates provider callbacks and then **credits/debits Inventory ledger**.
     - Inventory should not depend on Payments for core ledger operations.

4. **Catalog odds snapshot creation timing/API not fully pinned**
   - You state Catalog is authoritative for snapshots, but Unboxing needs a deterministic snapshot at unbox time.
   - Correction: specify the exact REST contract, e.g.:
     - `POST /v1/boxes/{boxId}/odds-snapshots` (create immutable snapshot) or
     - `GET /v1/boxes/{boxId}/odds-snapshot?version=active` (retrieve current immutable snapshot id+hash)
   - Also clarify whether snapshot is created “on publish” (preferred) vs “on unbox” (higher load, more edge cases).

5. **Missing explicit “no shared Redis” boundary**
   - DB-per-service is explicit, but Redis usage is described globally. In microservices, shared Redis can become a hidden coupling point.
   - Correction: clarify whether Redis is logically partitioned (separate DB index/key prefixes/ACLs per service) and that no service reads another service’s Redis keys.

6. **Shipping/inventory flow lacks key state transitions**
   - You mention sell/ship/upgrade actions but not the canonical inventory state machine (e.g., AVAILABLE → RESERVED_FOR_SHIPMENT → SHIPPED).
   - Correction: add minimal inventory item states and how Shipping requests reservation/consumption of items via Inventory REST.

## 3) Verdict

**Conditional pass**

It meets the stack requirements, includes all seven services, and covers provably fair plus wallet/inventory reservation flows well. The main condition is resolving the **spec tension around “REST-only inter-service access” vs RabbitMQ events**, and tightening a couple of boundary/authority ambiguities (Payments↔Inventory, BFF routing, odds snapshot contract).