# Security Specification — DevOps OpenSource

## Data Invariants

1. Public learning content (`sections`, `subsections`, `lessons`) can only be read when `isPublic == true` or by an authorized Admin.
2. Only verified Admins (the bootstrapped verified owner email `mdhussain15203026@gmail.com` or UIDs listed in `/admins/{uid}`) may create, update, or delete `sections`, `subsections`, `lessons`, or `admins`.
3. A `subsection` cannot be created without an existing parent `sectionId` in `/sections`.
4. A `lesson` cannot be created without an existing parent `sectionId` in `/sections`, and if `subsectionId` is non-empty, it must exist in `/subsections`.
5. `users/{userId}` contains email PII and may only be read by `request.auth.uid == userId` or an Admin. Users cannot list the `users` collection or write `role`/`isAdmin` shadow fields.
6. Every document ID matches `^[a-zA-Z0-9_\-]+$` with length <= 128.
7. Every string and array field has strict minimum/maximum size bounds.
8. Timestamps (`createdAt`, `updatedAt`) strictly match `request.time`; `createdAt` and `createdBy` remain immutable after creation.

## Dirty Dozen Adversarial Payloads

1. Unauthenticated user attempts to create a `section`. (Expected: DENIED)
2. Non-admin authenticated user attempts to create a `lesson`. (Expected: DENIED)
3. Non-admin authenticated user attempts to edit or delete an existing `lesson`. (Expected: DENIED)
4. Spoofed unverified admin email (`email_verified: false`) attempts to write to `/sections`. (Expected: DENIED)
5. User attempts to self-promote by creating `/admins/{ownUid}`. (Expected: DENIED)
6. User attempts to inject `isAdmin: true` shadow field into `/users/{ownUid}`. (Expected: DENIED)
7. Non-admin user attempts to `get` another user's `/users/{otherUid}` profile or `list` `/users`. (Expected: DENIED)
8. Admin attempts to create a `subsection` referencing a non-existent `sectionId`. (Expected: DENIED)
9. Admin attempts to create a `lesson` with >10 `attachments`. (Expected: DENIED)
10. Admin attempts to create a `lesson` with a client-forged `createdAt` timestamp. (Expected: DENIED)
11. Attacker attempts to write to a document with a >128-char poisoned document ID. (Expected: DENIED)
12. Admin attempts to update a `lesson` injecting an unexpected ghost field (`isFeatured: true`). (Expected: DENIED)
