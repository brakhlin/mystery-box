# Mystery Box — Implementation Plan

Phased delivery plan where **each phase is a working product**, starting with an MVP.

---

## Phase 1: MVP (Working Product)

| Milestone | Scope |
|-----------|--------|
| **Core services** | Auth (credentials/tokens), User (profile/preferences), Catalog, Inventory (wallet ledger + reservations), Unboxing (provably fair) |
| **MVP client** | Web app with catalog → unbox → inventory → wallet, fairness verify, basic profile |
| **Infrastructure** | GCP + GKE, Artifact Registry, Nginx Ingress, Redis, RabbitMQ, Terraform baseline |
| **CI/CD** | GitLab CI + GitOps (Argo CD) + Firebase Hosting for web |
| **MVP scope** | Single currency (e.g., USD), basic deposits, no shipping/notifications yet |

---

## Phase 2: Transactions + Ops (Working Product)

| Milestone | Scope |
|-----------|--------|
| **Payments** | Provider orchestration, deposits/withdrawals, webhooks, idempotency |
| **Notifications** | Inbox + push/email + WS updates |
| **Observability** | Prometheus/Grafana, Cloud Logging, alerts |
| **Ops hardening** | Backups/PITR, DLQ handling, circuit breakers |

---

## Phase 3: Shipping + Admin (Working Product)

| Milestone | Scope |
|-----------|--------|
| **Shipping** | Address book, shipment flow, tracking updates |
| **Admin app** | User search/KYC, catalog CRUD, audit logs |
| **Compliance** | KYC/age/region gating, self‑exclusion messaging |

---

## Phase 4: Mobile (Working Product)

| Milestone | Scope |
|-----------|--------|
| **React Native apps** | Android/iOS apps with feature parity |
| **Release** | Beta → staged rollouts, monitoring and iteration |

---

## Phase 5: Scale & Iterate (Working Product)

| Milestone | Scope |
|-----------|--------|
| **Multi‑currency** | USD/EUR + VIP/VPT, localization |
| **Growth** | Engagement loops, promotions, new box themes |
| **Optimization** | Performance, cost optimization, A/B testing |

---

## References

- [Architecture](architecture.md)
- [Server development plan](server-development-plan.md)
- [Client development plan](client-development-plan.md)
