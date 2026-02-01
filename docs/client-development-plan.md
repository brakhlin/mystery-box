## Client development plan

### Web (Next.js/React)
#### Config / environment
Required:
- `NEXT_PUBLIC_API_BASE_URL` (points to `/v1` routes)
- `NEXT_PUBLIC_ENV` (`production|staging|development`)

Optional:
- `NEXT_PUBLIC_SENTRY_DSN`
- `NEXT_PUBLIC_CDN_BASE_URL`
- `NEXT_PUBLIC_ANALYTICS_KEY`

#### Main screens or flows
- Auth: login/register/reset, session refresh
- Catalog: box list + filters, box detail with odds table
- Unboxing: animation, result, verify fairness
- Inventory: items, sell, upgrade, ship
- Wallet: balance, deposits/withdrawals, history
- Profile: user profile (name/avatar/preferences), client seed management, verification history

#### UI screens (reference-based)
- **Home/Catalog**: featured boxes carousel, categories, “provably fair” badge, search, odds CTA.
- **Box Detail**: hero media, price, “Open Box” CTA, odds table by item, expected value disclosure.
- **Unboxing Experience**: full-screen animation, skip option, reveal card, “Verify fairness” deep link.
- **Result/Receipt**: item details, value, actions (sell/ship/upgrade), fairness payload.
- **Inventory**: filters by status (owned/locked/shipping), item detail with actions.
- **Wallet**: balance, deposit/withdraw CTA, transaction ledger, pending states.
- **Upgrade/Trade‑up**: select items, target box, value gap, confirm flow.
- **Shipping**: address book, shipment timeline, tracking link.

#### Component breakdown (web)
- **Catalog**: BoxCard, CategoryPills, OddsBadge, SearchBar, SortMenu.
- **Box Detail**: MediaHero, PricePanel, OddsTable, OpenCTA, FairnessInfo.
- **Unboxing**: UnboxAnimation, RevealCard, VerifyLink, HapticsToggle.
- **Receipt**: ItemSummary, ActionButtons, FairnessPayload, ShareCTA.
- **Inventory**: StatusTabs, ItemGrid, ItemDetailDrawer, ActionPanel.
- **Wallet**: BalanceHeader, DepositModal, WithdrawModal, LedgerTable.
- **Upgrade**: ItemPicker, TargetBoxPicker, ValueDiffBar, ConfirmDialog.
- **Shipping**: AddressForm, ShipmentTimeline, TrackingLink.

#### Development steps
1. Scaffold Next.js app (TypeScript), add API client with JWT refresh.
2. Implement auth flows + protected routes.
2. Add user profile integration (`/v1/users/me`) for name/avatar/preferences.
3. Build catalog + box detail + odds display.
4. Implement unboxing UX + verification screen.
5. Build inventory + wallet flows (sell/upgrade/ship).
6. Add profile + client seed management.
7. Add monitoring + E2E tests.

---

### Admin Web App (Next.js/React)
#### Config / environment
Required:
- `NEXT_PUBLIC_ADMIN_API_BASE_URL` (points to `/v1/admin` routes)
- `NEXT_PUBLIC_ENV` (`production|staging|development`)

Optional:
- `NEXT_PUBLIC_SENTRY_DSN`
- `NEXT_PUBLIC_ANALYTICS_KEY`

#### Main screens or flows
- Admin auth + role-based access
- User search + KYC status updates
- Catalog CRUD (boxes, odds snapshots)
- Audit logs + operational dashboard

#### Development steps
1. Scaffold Next.js admin app (TypeScript) with role-based routing.
2. Admin auth with JWT + role claims.
3. Build user search/KYC workflows.
4. Build catalog management (boxes/odds snapshots).
5. Build audit log views + ops dashboard.
6. Add monitoring + E2E tests.

---

### Android (React Native)
#### Config / environment
Required:
- `API_BASE_URL` (points to `/v1` routes)
- `ENV` (`production|staging|development`)

Optional:
- `SENTRY_DSN`
- `ANALYTICS_KEY`

#### Main screens or flows
- Auth flow
- Catalog + box detail (odds table)
- Unboxing + verification
- Inventory + wallet
- Profile + client seed + user preferences

#### UI screens (reference-based)
- **Home/Catalog**: featured boxes, categories, search, odds CTA.
- **Box Detail**: media, odds list, open CTA, fairness note.
- **Unboxing**: animation + haptics, reveal, verify link.
- **Result/Receipt**: item card, sell/ship/upgrade actions.
- **Inventory**: tabs for owned/locked/shipping; item detail actions.
- **Wallet**: balance, deposits/withdrawals, ledger.
- **Upgrade**: select items, target box, confirm.
- **Shipping**: addresses, shipment status, tracking.

#### Component breakdown (android)
- **Catalog**: BoxCard, CategoryChips, OddsBadge, SearchField.
- **Box Detail**: MediaCarousel, OddsList, OpenCTA, FairnessNote.
- **Unboxing**: AnimationView, RevealCard, VerifyLink, HapticsToggle.
- **Receipt**: ItemCard, ActionRow, FairnessPayload.
- **Inventory**: StatusTabs, ItemGrid, DetailSheet, ActionPanel.
- **Wallet**: BalanceHeader, DepositSheet, WithdrawSheet, LedgerList.
- **Upgrade**: ItemSelector, TargetBoxSelector, ValueDiff, ConfirmSheet.
- **Shipping**: AddressForm, ShipmentTimeline, TrackingLink.

#### Development steps
1. Scaffold React Native app (TypeScript) with React Navigation.
2. API client with auth interceptor + refresh.
3. Build auth + session persistence.
4. Add user profile integration (`/v1/users/me`) for name/avatar/preferences.
4. Build catalog + unboxing UX.
5. Build inventory + wallet flows.
6. Add profile + client seed.
7. Add tests + release pipeline.

---

### iOS (React Native)
#### Config / environment
Required:
- `API_BASE_URL` (points to `/v1` routes)
- `ENV` (`production|staging|development`)

Optional:
- `SENTRY_DSN`
- `ANALYTICS_KEY`

#### Main screens or flows
- Auth flow
- Catalog + box detail (odds table)
- Unboxing + verification
- Inventory + wallet
- Profile + client seed + user preferences

#### UI screens (reference-based)
- **Home/Catalog**: featured boxes, categories, search.
- **Box Detail**: media, odds table, open CTA.
- **Unboxing**: animation, reveal, verify.
- **Result/Receipt**: item details + actions.
- **Inventory**: tabs by status, item actions.
- **Wallet**: balance, deposit/withdraw, ledger.
- **Upgrade**: pick items, target box, confirm.
- **Shipping**: address book, shipment timeline.

#### Component breakdown (iOS)
- **Catalog**: BoxCardView, CategoryChips, OddsBadge, SearchBar.
- **Box Detail**: MediaCarousel, OddsTable, OpenCTA, FairnessNote.
- **Unboxing**: AnimationView, RevealCard, VerifyLink.
- **Receipt**: ItemSummary, ActionButtons, FairnessPayload.
- **Inventory**: StatusTabs, ItemGrid, DetailSheet, ActionPanel.
- **Wallet**: BalanceHeader, DepositSheet, WithdrawSheet, LedgerList.
- **Upgrade**: ItemPicker, TargetBoxPicker, ValueDiff, ConfirmSheet.
- **Shipping**: AddressForm, ShipmentTimeline, TrackingLink.

#### Development steps
1. Scaffold React Native app (TypeScript) with React Navigation.
2. API layer with token refresh + secure storage.
3. Build auth + catalog + unboxing UX.
3. Add user profile integration (`/v1/users/me`) for name/avatar/preferences.
4. Build inventory + wallet flows.
5. Add profile + client seed.
6. Add tests + release pipeline.

---

### Shared API integration
- Clients call a **single public domain** (Nginx Ingress) that routes to services; no direct service hosts.
- Direct client → service routes via Ingress: `/v1/auth`, `/v1/users`, `/v1/catalog`, `/v1/unboxing`, `/v1/inventory`, `/v1/payments`, `/v1/shipping`, `/v1/notifications`.
- User profile service: `/v1/users/me` for profile/preferences.
- JWT auth with refresh flow; **web uses httpOnly cookies + CSRF token**; mobile uses Authorization header + secure storage (Keychain/Keystore).
- Standard error handling + retries on network failures; use **WebSockets** for frequent updates via `/v1/notifications/ws` and fallback to polling on reconnect.
- Versioning: keep `/v1` stable; introduce `/v2` for breaking changes with dual‑stack period.

### Provably‑fair verification UX
- Show **serverSeedHash** pre‑commit on box detail and unboxing start.
- After reveal, show **serverSeed**, **clientSeed**, **nonce**, **oddsSnapshotHash**, and the HMAC algorithm used.
- Provide “Verify” screen with step‑by‑step recomputation and copyable payload.
- Store verification history tied to unbox receipt IDs.
- Canonicalization: UTF‑8, `clientSeed:nonce:boxId:oddsSnapshotHash` concatenation; HMAC‑SHA256; use hex digest; map to float in [0,1) from first 13 bytes.
- Odds snapshot source: call `GET /v1/boxes/:boxId/odds` to get `oddsSnapshotId + snapshotHash`, then fetch `/v1/odds-snapshots/:id`.

### Payments / deposits / withdrawals
- UI states: pending/processing/failed/succeeded for deposits and withdrawals.
- Support provider redirects/3DS on web; deep‑links/SDK callbacks on mobile.
- Optional KYC/AML gating flow before withdrawals; show status and required docs.
- Wallet history screen shows ledger entries + receipts (deposit, withdraw, unbox, sell).
- Client includes `Idempotency-Key` for create‑deposit, withdraw, sell, and upgrade requests; persist keys locally for retries.
- Client polls transaction status endpoints with backoff (webhook‑driven server updates).
- All amounts are **integer cents** from APIs; format as currency with **two decimals** only in UI.

### Inventory + shipping edge cases
- Item state machine: OWNED → LOCKED (upgrade/shipping) → SOLD/SHIPPED.
- Ensure “exactly once” item display after unbox (WebSocket updates; reconcile on refresh).
- Shipping flows: address book, shipment status timeline, tracking link.

### Security & trust UX
- Web: httpOnly cookies + CSRF token for mutating calls.
- Display risk/fraud holds with friendly messaging.
- Show “Fairness proof” and “Transaction receipt” per unbox.
- Add eligibility checks: age/region gating and self‑exclusion messaging where required.

### Error state UX (required)
- **Payment decline**: show reason (if safe), retry CTA, alternate method CTA.
- **Insufficient balance**: show shortfall + quick deposit CTA.
- **Fairness verification mismatch**: show mismatch details + “Report issue” CTA.
- **Rate limit/fraud block**: show cooldown timer + support contact.
- **Network errors**: offline banner + retry queue indicator.

### Loading & skeleton states
- Add skeletons for **BoxCard**, **OddsTable**, **LedgerTable**, **ItemGrid**.
- Use shimmer placeholders for media-heavy sections (Box Detail, Unboxing).

### Non‑functional requirements
- Optimize unboxing animations and media (lazy load, prefetch, CDN).
- Offline/poor network handling: queue retries, show pending states.
- Accessibility (WCAG), localization readiness (strings, currency/number formats).
- Display times in user locale/timezone; all server timestamps are UTC.

### Analytics
- Event taxonomy: view_box → start_unbox → unbox_result → sell/upgrade → withdraw.
- Capture drop‑offs and failure reasons for funnels.

### Notifications
- Push notifications: APNs/FCM setup, permissions prompt, deep links to receipt/shipping.
- In-app inbox: `GET /v1/notifications` + mark read.
- Notification settings screen (opt‑in/out) stored in user preferences (`/v1/users/me`).

### State management
- Web: React Query + Zustand/Redux Toolkit.
- Mobile (React Native): React Query + Zustand/Redux Toolkit.

### Release strategy
- Web: feature flags + staged rollout.
- Android: internal → closed beta → staged rollout.
- iOS: TestFlight → phased release.

### Repo structure
- Client runs as a **monorepo** (separate from server) with packages/apps for web and mobile.
- Shared packages for UI components, API clients, and types.

---

### User flows (cross‑platform)

#### 1) Browse → Open box → Verify fairness
1. User lands on **Catalog** → filters/selects a box.
2. Opens **Box Detail** → reviews odds table + serverSeedHash.
3. Taps **Open Box** → unboxing animation plays.
4. **Result/Receipt** shown → item details + actions.
5. Taps **Verify Fairness** → sees serverSeed, clientSeed, nonce, oddsSnapshotHash → recompute check.

#### 2) Deposit → Open box → Item appears once
1. User opens **Wallet** → starts deposit.
2. Completes provider flow (3DS/redirect/SDK) → pending state.
3. On confirmation, balance updates.
4. User opens box → result appears → inventory updates once (no duplicates).

#### 3) Sell item → Balance credit
1. User opens **Inventory** → selects item → **Sell**.
2. Confirmation shows credit amount + idempotency status.
3. **Wallet** updates with ledger entry.

#### 4) Upgrade/trade‑up
1. User opens **Upgrade** → selects items.
2. Chooses target box → sees value gap → confirms.
3. Items lock → unboxing result → inventory updates.

#### 5) Ship item
1. User opens **Inventory** → selects item → **Ship**.
2. Chooses address (saved/new) → confirms.
3. Shipment status visible in **Shipping** timeline.

#### 6) Withdraw
1. User opens **Wallet** → **Withdraw**.
2. Completes provider flow → pending state.
3. Ledger updates with status and receipt.