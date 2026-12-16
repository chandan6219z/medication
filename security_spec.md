# CareNest Firestore Security Specification

## 1. Data Invariants
1. Every `Resident` document belongs to a single verified `caretaker_id` matching `request.auth.uid`.
2. Every `Medication` document references an existing `Resident` owned by the same `caretaker_id`.
3. Every `DoseLog` document references an existing `Medication` and `Resident` owned by `caretaker_id`, uses server timestamp `request.time` for `confirmed_at`, and is immutable once created with `status: 'Taken'`.
4. `User` PII (`email`, `name`) is strictly private to the document owner (`request.auth.uid == userId`); `list` queries on `/users` are denied.
5. No shadow/extra fields are allowed on any create or update operation (`hasOnly` + `affectedKeys().hasOnly`).
6. All string lengths, numeric ranges, ID regex patterns, and enum values are enforced on both create and update.

## 2. The "Dirty Dozen" Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated read on `/residents/res-1`**: `request.auth == null`.
2. **Identity spoofing on `/residents/res-2` create**: `caretaker_id: "other-caretaker-uid"` != `request.auth.uid`.
3. **Ghost/shadow field injection on `/residents/res-1` create**: valid fields + `"isAdmin": true`.
4. **Oversized document ID poisoning**: `/residents/<150-char-invalid-id$!>` fails `isValidId()`.
5. **Orphaned medication create**: `/medications/med-1` with `resident_id: "nonexistent-res"` fails parent `exists()` + owner check.
6. **Cross-caretaker medication hijacking**: Caretaker B creates a medication pointing to Caretaker A's `resident_id`.
7. **Negative stock poisoning**: `/medications/med-1` update with `available_quantity: -5`.
8. **Invalid unit type poisoning**: `/medications/med-1` create with `unit_type: "Syringes"`.
9. **Client-forged timestamp**: `/dose_logs/log-1` create with `confirmed_at: Timestamp.fromDate(new Date(2020, 0, 1))` != `request.time`.
10. **Terminal audit tampering**: `/dose_logs/log-1` update attempting to flip `status: "Pending"` or alter `quantity_deducted`.
11. **PII scraping / list on `/users`**: Authenticated user attempting `list` on `/users` or `get` on `/users/other-uid`.
12. **Unverified email write**: Authenticated user with `email_verified: false` attempting to create a resident or medication.
