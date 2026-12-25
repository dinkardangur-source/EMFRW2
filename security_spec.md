# Security Spec — Empire of the Rising Towers (Firestore Rules TDD)

## 1. Data Invariants
1. **Identity Isolation**: Every document under `/users/{userId}` and its subcollections belongs exclusively to `userId == request.auth.uid` with `request.auth.token.email_verified == true`.
2. **PII Separation**: Email addresses are stored solely in `/users/{userId}/private/info` and never in `/users/{userId}`.
3. **Immutable Ownership & Timestamps**: `uid` and `createdAt` cannot change after creation; `createdAt == request.time` on create and `updatedAt == request.time` on create/update.
4. **Strict Keys & Size Bounds**: Every write validates keys via `hasAll` + `hasOnly` (on create) or `affectedKeys().hasOnly(...)` (on update) and caps string lengths and array sizes.
5. **No Blanket Reads**: Default-deny catch-all at root; no unconstrained `list` queries.
6. **Master Gate**: Subcollection access verifies parent ownership (`userId == request.auth.uid`) and valid document IDs (`isValidId()`).

## 2. Adversarial Payloads ("Dirty Dozen")
1. **Unauthenticated read of `/users/alice/saves/main`** → `PERMISSION_DENIED`
2. **Cross-user write to `/users/alice/saves/main` as `bob`** → `PERMISSION_DENIED`
3. **Cross-user read of `/users/alice/private/info` as `bob`** → `PERMISSION_DENIED`
4. **Unverified email token creating `/users/alice`** (`email_verified: false`) → `PERMISSION_DENIED`
5. **Spoofed `uid` field** (`{ uid: "admin" }` inside `/users/alice`) → `PERMISSION_DENIED`
6. **Shadow / ghost field on create** (`{ ..., isAdmin: true }`) → `PERMISSION_DENIED`
7. **Shadow / ghost field on update** (`{ ..., role: "superadmin" }`) → `PERMISSION_DENIED`
8. **Invalid ID poisoning** (`/users/alice/saves/` with 200-char junk ID) → `PERMISSION_DENIED`
9. **Immutable `createdAt` overwrite on update** → `PERMISSION_DENIED`
10. **Client-forged `updatedAt` timestamp** (not `request.time`) → `PERMISSION_DENIED`
11. **Oversized `displayName` string (> 64 chars)** → `PERMISSION_DENIED`
12. **Blanket `list` query on `/users` or `/users/alice/saves`** → `PERMISSION_DENIED`
