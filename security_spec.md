# VÉLORA Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants

1. **Default-Deny Baseline**: Every Firestore path is denied by default unless explicitly matched by an allow block.
2. **Verified Identity Gate**: All standard writes and admin checks require `request.auth != null && request.auth.token.email_verified == true`.
3. **Owner & Split-Collection PII Isolation**:
   - Public non-PII display data lives at `/users/{userId}/public/profile`.
   - PII (`email`, `phone`, `fullName`, `preferredCurrency`) lives at `/users/{userId}/private/info` and is strictly readable and writable only by `isOwner(userId)` or `isAdmin()`.
   - Shipping addresses (`/users/{userId}/addresses/{addressId}`) are strictly readable, listable, and writable only by `isOwner(userId)` or `isAdmin()`.
4. **No Self-Assigned Roles**: `/admins/{adminUid}` forbids all client writes (`create`, `update`, `delete`). No user profile entity accepts `role`, `isAdmin`, or permission fields.
5. **Strict Schema & Immutability**:
   - Every `create` validates exact required and allowed keys via `keys().hasAll(...)` and `keys().hasOnly(...)`.
   - Every `update` validates the entity via `isValid[Entity](incoming())`, restricts changed keys via `affectedKeys().hasOnly(...)`, and keeps `ownerId` and `createdAt` immutable.
6. **Temporal Integrity**: All `createdAt`, `savedAt`, and `updatedAt` fields must equal `request.time` (server timestamp). Client-forged timestamps are rejected.
7. **Path Variable & Value Hardening**: Single-document operations validate document IDs via `isValidId()` (`^[a-zA-Z0-9_\-]+$`, `size() <= 128`). Every string and numeric field enforces explicit type and boundary limits.
8. **Secure List Queries**: Every `allow list` rule explicitly evaluates `resource.data.ownerId == request.auth.uid` (or `isAdmin()`) and never trusts client-side filtering.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Vector | Target Path | Payload / Request Summary | Expected Result |
|---|---------------|-------------|---------------------------|-----------------|
| 1 | Shadow Field Injection | `/users/u1/private/info` (create) | Valid profile + `{ "isAdmin": true, "role": "admin" }` | `PERMISSION_DENIED` (blocked by `hasOnly`) |
| 2 | Unverified Email Admin Spoof | `/users/u2/private/info` (get) | Auth `{ email: "smitpatadiya3@gmail.com", email_verified: false }` | `PERMISSION_DENIED` (blocked by `email_verified == true`) |
| 3 | Cross-User PII Read | `/users/u1/private/info` (get) | Auth `{ uid: "u2", email_verified: true }` | `PERMISSION_DENIED` (blocked by `isOwner(userId)`) |
| 4 | Cross-User Address List | `/users/u1/addresses` (list) | Auth `{ uid: "u2", email_verified: true }` | `PERMISSION_DENIED` (blocked by `isOwner` + `resource.data.ownerId`) |
| 5 | OwnerId Hijack on Create | `/users/u1/cart/item_1` (create) | Auth `uid: "u1"` with `{ ownerId: "u2", ... }` | `PERMISSION_DENIED` (blocked by `ownerId == request.auth.uid`) |
| 6 | OwnerId Mutation on Update | `/users/u1/addresses/a1` (update) | Auth `uid: "u1"` updating `{ ownerId: "u2" }` | `PERMISSION_DENIED` (blocked by immutability + `affectedKeys`) |
| 7 | Client Timestamp Forgery | `/users/u1/wishlist/p1` (create) | `{ ownerId: "u1", productId: "p1", savedAt: "2020-01-01T00:00:00Z" }` | `PERMISSION_DENIED` (blocked by `savedAt == request.time`) |
| 8 | Oversized ID Poisoning | `/users/u1/addresses/<1500 chars>` (create) | Valid address body with 1,500-char document ID | `PERMISSION_DENIED` (blocked by `isValidId`) |
| 9 | Value Poisoning (Quantity) | `/users/u1/cart/item_1` (update) | Valid keys with `{ quantity: 99999 }` | `PERMISSION_DENIED` (blocked by `isValidCartItem` range 1..10) |
| 10 | Value Poisoning (Currency) | `/users/u1/private/info` (update) | Valid keys with `{ preferredCurrency: "invalid-currency" }` | `PERMISSION_DENIED` (blocked by `^[A-Z]{3}$`) |
| 11 | Self-Assigned Admin Marker | `/admins/u1` (create) | Auth `uid: "u1"` writing `{ role: "admin", grantedAt: request.time }` | `PERMISSION_DENIED` (all client writes forbidden) |
| 12 | Newsletter Scraping / List | `/newsletter` (list) | Non-admin auth `{ uid: "u1", email_verified: true }` | `PERMISSION_DENIED` (`allow list: if isAdmin()`) |

## 3. Expanded 12-Collection Storefront Architecture

9. **Per-User Notifications (`/users/{userId}/notifications/{notificationId}`)**: Owner/admin readable and deletable; verified owner create only (`createdAt == request.time`); immutable on update.
10. **Product Catalog (`/products/{productId}`)**: Public non-PII reads (`get` validates ID, `list` open); create/update/delete strictly restricted to `isAdmin()` with schema & timestamp validation.
11. **Customer Reviews (`/reviews/{reviewId}`)**: Public non-PII reads; verified-user create with `ownerId == request.auth.uid`, forced `verifiedPurchase == false`, and `createdAt == request.time`; immutable on update; delete by owner or admin.
12. **Client Concierge Inquiries (`/contact_messages/{messageId}`)**: Verified-user create with `status == 'open'`, `ownerId == request.auth.uid`, and server timestamps; read, status-only update (`open` / `resolved`), and delete strictly restricted to `isAdmin()`.

