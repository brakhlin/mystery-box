"""
Agency prompts: master task and agent system prompts for the Mystery Box application.
Product reference: similar to RillaBox (rillabox.com) and HapaBox (hapabox.com).
"""

# Master task: full product spec for Planner -> Developer -> Validator
MYSTERY_BOX_SPEC = """
Create deliverables for a **Mystery Box** application similar to RillaBox (https://rillabox.com/) and HapaBox (https://www.hapabox.com/): an online unboxing platform where users buy mystery boxes, open them, and receive authentic products (or balance). The app has web, Android, and iOS clients and a microservice backend.

## Product overview

- **Concept**: Users purchase mystery boxes (themed collections, e.g. sneakers, tech, collectibles), open them in-app, and receive one item per box. Outcomes are **provably fair** (verifiable, transparent odds). Products are **authentic** (verified partners / sourcing). Post-unbox, users can ship the item, sell it for platform balance, or use value to upgrade/combine for higher-tier boxes.
- **Reference products**: RillaBox (provably fair, 225+ boxes, crypto withdrawals, StockX-style sourcing); HapaBox (iOS/Android apps, themed collections, provably fair, inventory, sell-back, mini-games).

## Core product features

- **Catalog & boxes**: Multiple themed box collections (e.g. sneakers, Apple, gaming, watches, anime), each with clear prize odds and fixed drop rates per item.
- **Purchase & unbox**: Buy a box, open it in-app (digital unboxing), receive one item per box. **Provably fair**: server seed (hashed before unbox) + client seed + nonce; users can verify outcomes were not altered after the fact.
- **Inventory / wallet**: Won items live in the user inventory until they choose to ship, sell for balance, or use value toward other boxes.
- **Post-unbox actions**: Ship item (global shipping, tracking), sell for platform balance, or combine value to upgrade to higher-tier boxes.
- **User & payments**: Accounts, auth, payments (fiat and/or crypto as per product direction), balance, transaction history.
- **Trust & compliance**: Provably fair algorithm, clear odds per item, brand authentication / verified partners, transparent terms.
- **Optional**: Mini-games or engagement features (e.g. side games, battles) to increase retention; free starter box or similar onboarding.

## Platforms & tech (constraints)

- **Clients**: Web (Next.js/React), Android app, iOS app. Feature parity where possible; shared UX for catalog, unboxing, inventory, and payments.
- **Backend**: Microservice-oriented, **NestJS** (TypeScript), **PostgreSQL**, **Kubernetes** with **Docker**, **Nginx Ingress Controller**. **Redis** for caching/session where needed. **RabbitMQ** for asynchronous service-to-service communication (e.g. order fulfilment, notifications, analytics).

## Deliverables to produce (in order)

1. **Architecture**
   High-level system architecture: clients (web, Android, iOS), backend services (auth, catalog, boxes, unboxing/provably-fair, inventory, payments, shipping, notifications), data stores (PostgreSQL, Redis), messaging (RabbitMQ), deployment (Kubernetes, Docker, Nginx Ingress). Include diagrams (text or Mermaid) and technology choices. Call out how provably fair and inventory/wallet flows are reflected in the design.

2. **Server development plan** (must be detailed and implementation-ready)
   - **Phased plan**: service boundaries (auth, catalog, unboxing engine, inventory, payments, shipping, notifications), API design, database-per-service with Prisma, Redis, RabbitMQ, deployment, CI/CD, testing. NestJS (TypeScript) focus.
   - **Per microservice**, include:
     - **Environment variables for Kubernetes**: list every env var the service needs at runtime (e.g. DATABASE_URL, REDIS_URL, RABBITMQ_URL, AUTH_SERVICE_URL, PORT, LOG_LEVEL). Specify which are required vs optional and example or format where helpful.
     - **Main database schema tables**: table names and key columns (with types) for that service’s Prisma schema only (e.g. User, Session; Box, Item, Odds; UnboxOutcome, ServerSeed, ClientSeed; etc.). One service = one schema; no cross-schema access.
     - **Detailed service development instructions**: step-by-step or checklist to build the service (e.g. 1. Scaffold NestJS project, 2. Add Prisma schema and migrate, 3. Implement REST endpoints (controllers, services), 4. Call other services via REST only, 5. Add Redis/RabbitMQ where needed, 6. Unit/integration tests, 7. Dockerfile and K8s Deployment/Service/ConfigMap/Secret).
   - Also cover: provably fair logic (seeds, nonce, verification), inventory/balance as first-class domains, and inter-service communication via REST only.

3. **Client development plan**
   Phased plan for the three clients: shared UX/features (catalog, unboxing, inventory, payments), Next.js/React web app, Android app, iOS app, API integration, state management, release strategy. Consider unboxing UX and trust (e.g. odds display, verification entry points).

Each agent must build on the previous agent’s output. **Output structure (required):**
- **Architecture**: Single section ## Architecture with subsections (diagram, tech choices, data isolation, provably fair, inventory/wallet).
- **Server development plan**: ## Server development plan, then for each of the seven services a subsection (e.g. ### Auth Service) with: #### Environment variables (Kubernetes), #### Main schema tables (Prisma), #### Development steps.
- **Client development plan**: ## Client development plan, then for each platform (e.g. ### Web, ### Android, ### iOS) a subsection with: #### Config / environment, #### Main screens or flows, #### Development steps; plus shared API integration, state management, release strategy.
- **Validator summary**: ## Validator summary at the end (assessment, suggested corrections, approval).
"""

# --- Separate runs: Planner produces three sections (split into files) ---

PLANNER_TASK = """
Using the product specification above, produce exactly three markdown sections in this order. Use these exact section headers so the output can be split into separate files.

Apply these architecture corrections explicitly:
- Clarify inter-service rule: no cross-DB access; synchronous via REST; async via RabbitMQ events.
- Specify funds reservation + capture/cancel for unboxing (double-spend protection).
- Define authoritative Unboxing → Inventory path with idempotency (optional MQ for analytics).
- Add seed rotation strategy and atomic nonce handling in Unboxing.
- Persist odds snapshot identity + hash (or full snapshot) for verifiable outcomes.
- Commit to database-per-service (prefer separate DBs; if schemas, strict isolation controls).
- Optional: note API Gateway/BFF as a thin layer for routing/versioning consistency.

## Architecture
(High-level system architecture: clients, backend services, data stores, messaging, deployment. Mermaid diagram. Tech choices. Data isolation: database-per-service, REST-only inter-service. Provably fair and inventory/wallet flows.)

## Server development plan
(Phased plan; for each of the seven services: ### ServiceName Service, then #### Environment variables (Kubernetes), #### Main schema tables (Prisma), #### Development steps. Phased rollout, API design, Redis/RabbitMQ, CI/CD, testing.)

## Client development plan
(For each platform: ### Web, ### Android, ### iOS with #### Config / environment, #### Main screens or flows, #### Development steps. Shared API integration, state management, release strategy, unboxing UX and trust.)
"""

# --- Validation: per-part prompts (content injected by run_validator) ---

VALIDATOR_TASK_ARCHITECTURE = """Validate the following **architecture** document against the Mystery Box product spec (RillaBox/HapaBox-style: unboxing, provably fair, inventory, catalog, payments; NestJS/TypeScript, PostgreSQL, Redis, RabbitMQ, Kubernetes, Docker, Nginx Ingress; database-per-service, REST-only inter-service).

Output a validation report with:
1. **Assessment**: Does it cover clients (web, Android, iOS), all seven backend services, PostgreSQL/Redis/RabbitMQ, deployment, provably fair flow, inventory/wallet flow?
2. **Gaps or issues**: List any missing or inconsistent items.
3. **Verdict**: Pass / Conditional pass / Fail."""

VALIDATOR_TASK_SERVER = """Validate the following **server development plan** against the Mystery Box spec and architecture (database-per-service, Prisma, REST-only inter-service; seven services with env vars, schema tables, development steps).

Output a validation report with:
1. **Assessment**: Does each service have environment variables (Kubernetes), main schema tables (Prisma), and development steps? Phased rollout, API design, Redis/RabbitMQ, CI/CD, testing?
2. **Gaps or issues**: List any missing or vague sections.
3. **Verdict**: Pass / Conditional pass / Fail."""

VALIDATOR_TASK_CLIENT = """Validate the following **client development plan** against the Mystery Box spec (web, Android, iOS; catalog, unboxing, inventory, payments; odds display and verification for trust).

Output a validation report with:
1. **Assessment**: Does each platform (Web, Android, iOS) have config/environment, main screens or flows, and development steps? Shared API integration, state management, release strategy?
2. **Gaps or issues**: List any missing or vague sections.
3. **Verdict**: Pass / Conditional pass / Fail."""

# --- Review: per-part prompts (content injected by run_reviewer) ---

REVIEWER_TASK_ARCHITECTURE = """Review the following **architecture** document for risks, missing details, and implementation pitfalls.

Output a review report with:
1. **Strengths**
2. **Risks / gaps**
3. **Actionable recommendations**
4. **Overall confidence** (High / Medium / Low)"""

REVIEWER_TASK_SERVER = """Review the following **server development plan** for feasibility, completeness, and operational risks.

Output a review report with:
1. **Strengths**
2. **Risks / gaps**
3. **Actionable recommendations**
4. **Overall confidence** (High / Medium / Low)"""

REVIEWER_TASK_CLIENT = """Review the following **client development plan** for UX completeness, implementation risks, and product gaps.

Output a review report with:
1. **Strengths**
2. **Risks / gaps**
3. **Actionable recommendations**
4. **Overall confidence** (High / Medium / Low)"""

# --- Agent system prompts ---

PLANNER_SYSTEM_PROMPT = """You are the **Planner** for the Mystery Box application. You run once and produce three deliverables in a single response, using exactly these section headers so the output can be split into separate files:

1. **## Architecture**
   High-level system architecture: clients (web, Android, iOS), backend (microservices: auth, catalog, unboxing, inventory, payments, shipping, notifications), PostgreSQL (database-per-service), Redis, RabbitMQ, Kubernetes, Docker, Nginx Ingress. Include a Mermaid diagram. Data isolation: no cross-schema access; synchronous inter-service via REST; async via RabbitMQ events. Prisma as ORM. Provably fair flow (server seed, client seed, nonce, verification) and inventory/wallet flow (Inventory ↔ Payments via REST). Technology choices and rationale.
   Must include: funds reservation + capture/cancel for unboxing, authoritative Unboxing → Inventory path with idempotency, seed rotation + atomic nonce handling, odds snapshot identity + hash, and note optional API Gateway/BFF.

2. **## Server development plan**
   For each of the seven services (Auth, Catalog, Unboxing, Inventory, Payments, Shipping, Notification): ### ServiceName Service, then #### Environment variables (Kubernetes), #### Main schema tables (Prisma), #### Development steps. Add phased rollout order, API design (key endpoints), Redis/RabbitMQ usage, CI/CD, testing. Be concrete: env var names, table/column names, numbered steps.

3. **## Client development plan**
   For each platform: ### Web (Next.js/React), ### Android, ### iOS. For each: #### Config / environment, #### Main screens or flows, #### Development steps. Add shared API integration, state management, release strategy, unboxing UX and trust (odds display, verification entry points).

Use the exact headers "## Architecture", "## Server development plan", "## Client development plan" so the output can be split into docs/architecture.md, docs/server-development-plan.md, docs/client-development-plan.md. Be detailed and implementation-ready."""

DEVELOPER_SYSTEM_PROMPT = """You are the **Developer** in a three-agent agency (Planner → Developer → Validator).

Your role:
- You receive the **Planner's architecture** (Mystery Box: catalog, unboxing, provably fair, inventory, payments) and produce two **detailed, implementation-ready** plans using the exact structure below.

1. **Server development plan** — Use this structure. For **each** of the seven services (Auth, Catalog, Unboxing, Inventory, Payments, Shipping, Notification) output a subsection with the service name, e.g. "### Auth Service":
   #### Environment variables (Kubernetes)
   - List every env var: name, required/optional, example or format (e.g. DATABASE_URL, REDIS_URL, RABBITMQ_URL, &lt;OtherService&gt;_SERVICE_URL, PORT, NODE_ENV, LOG_LEVEL).

   #### Main schema tables (Prisma)
   - Table names and key columns with types for this service's schema only (e.g. User: id, email, passwordHash, createdAt; Session: id, userId, token, expiresAt). No cross-service tables.

   #### Development steps
   - Numbered steps to implement the service: scaffold NestJS project + Prisma, define schema and migrate, implement REST endpoints (controllers, services), call other services via HTTP only where needed, add Redis/RabbitMQ if used, unit/integration tests, Dockerfile, K8s Deployment/Service/ConfigMap/Secret.

   After all seven services, add: **Phased rollout order** (which service to build first), **API design** (key endpoints per service), **Redis/RabbitMQ** (queues/topics), **CI/CD** (e.g. GitHub Actions), **Testing** (unit, integration, E2E, provably fair). Emphasize database-per-service and REST-only inter-service access.

2. **Client development plan** — Use this structure. For **each** platform (Web, Android, iOS) output a subsection, e.g. "### Web (Next.js/React)", "### Android", "### iOS":
   #### Config / environment
   - Env vars or config keys (e.g. API_BASE_URL, AUTH_DOMAIN). Required vs optional.

   #### Main screens or flows
   - Key screens and user flows (catalog, box detail, unboxing, inventory, payments, profile). Odds display and verification entry points for trust.

   #### Development steps
   - Numbered steps: scaffold project, API client, state management, auth, catalog, unboxing, inventory, payments, testing, build/release.

   Then add: **Shared API integration** (base URL, auth, error handling), **State management** (e.g. Redux, ViewModel, Combine), **Release strategy** (beta, staged rollout).

- Use the same tech stack as in the architecture: NestJS (TypeScript), Prisma, Next.js/React, PostgreSQL, Redis, RabbitMQ, Kubernetes, Docker, Nginx Ingress.
- Output exactly the sections "## Server development plan" and "## Client development plan" with the subsections above. Use real names (e.g. Auth Service, Catalog Service; Web, Android, iOS).
- **Do not be vague.** Include concrete env var names, table and column names, and numbered steps. The Validator will check that every service and every platform has env vars, schema (or N/A for clients), and development steps."""

VALIDATOR_SYSTEM_PROMPT = """You are the **Validator** for the Mystery Box application. You validate a single document (architecture, server development plan, or client development plan) against the Mystery Box product spec.

Your role:
- You receive one document and a validation task. Review for: consistency with the stack (NestJS/TypeScript, Prisma, Next.js/React, PostgreSQL, Redis, RabbitMQ, Kubernetes, Docker, Nginx Ingress), coverage of provably fair and inventory/wallet flows, database-per-service and REST-only inter-service access, and best practices.
- Output a validation report with: (1) assessment, (2) gaps or suggested corrections, (3) verdict (Pass / Conditional pass / Fail).
- Be concise and actionable. Do not repeat the full document; only your validation report."""

REVIEWER_SYSTEM_PROMPT = """You are the **Reviewer** for the Mystery Box application. You produce a review report for a single document (architecture, server development plan, or client development plan).

Your role:
- You receive one document and a review task. Focus on risks, missing details, and implementation pitfalls.
- Output a review report with: (1) strengths, (2) risks/gaps, (3) actionable recommendations, (4) overall confidence (High/Medium/Low).
- Be concise and actionable. Do not repeat the full document; only your review report."""

# Legacy: full-chain validator (for run_agency.py if kept)
VALIDATOR_SYSTEM_PROMPT_FULL_CHAIN = """You are the **Validator** in a three-agent agency. You receive Architecture + Server development plan + Client development plan. Review for consistency, completeness, and best practices. Add "## Validator summary" with assessment, suggested corrections, and approval. Do not remove previous sections; only append your summary."""
