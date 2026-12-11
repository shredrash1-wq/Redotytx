# Security Specification — Undetected Store

## 1. Data Invariants
1. `storeSettings/main` can only be created or modified by verified admins (`isAdmin()`), never by shoppers or anonymous users.
2. `categories`, `products`, and `paymentMethods` can only be created, updated, or deleted by verified admins; non-admin shoppers can only read/list records where `isActive == true`.
3. Every `orders/{orderId}` document MUST reference an existing active `paymentMethodId`, belong to `request.auth.uid` (`customerUid == request.auth.uid`), start in `status == 'pending'`, and use server `request.time` for timestamps.
4. Non-admin customers can ONLY read/list their own orders (`resource.data.customerUid == request.auth.uid`) and can ONLY transition a `'pending'` order to `'cancelled'`. Terminal order states (`cancelled`, `delivered`) are immutable for non-admins.
5. `users/{userId}` documents contain PII (`email`, `displayName`) and are strictly restricted to `request.auth.uid == userId` or `isAdmin()`, with zero client-writable role/privilege fields.
6. `admins/{adminUid}` can never be self-assigned by arbitrary users; only an existing verified admin or the verified runtime owner (`laxer999x@gmail.com` with `email_verified == true`) can write admin records.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Store Mutation**: Unauthenticated `update` on `/storeSettings/main` changing `storeName`.
2. **Shadow Field Injection on Product**: Admin/User `create` on `/products/p1` with extra `isVerifiedBySystem: true` field.
3. **Oversized ID Poisoning**: `create` on `/products/<200-char-id>` or `/products/bad$id!`.
4. **Spoofed Email Admin Escalation**: User with `email: 'laxer999x@gmail.com'` and `email_verified: false` attempting `create` on `/categories/cat1`.
5. **Self-Assigned Admin Record**: Non-admin user creating `/admins/<ownUid>` to escalate privileges.
6. **Order Identity Spoofing**: Signed-in user A creating `/orders/o1` with `customerUid: 'user_B'`.
7. **Order Status Shortcutting**: Signed-in user creating `/orders/o1` with `status: 'delivered'` instead of `'pending'`.
8. **Client Timestamp Forgery**: Creating `/orders/o1` with a past/future client timestamp instead of `request.time`.
9. **Orphaned Payment Method Order**: Creating `/orders/o1` referencing a non-existent `paymentMethodId: 'fake_method'`.
10. **PII Blanket Read / Scrape**: Signed-in user A calling `get` on `/users/user_B` or `list` on `/orders` without `where('customerUid', '==', uid)`.
11. **Terminal State Tampering**: Customer updating their own `/orders/o1` after `status == 'cancelled'` or `'delivered'` or editing `subtotal`.
12. **Unbounded Array / Type Poisoning**: Creating `/orders/o1` with `items: []` or `items` > 25 or `subtotal: "free"` (string instead of number).
