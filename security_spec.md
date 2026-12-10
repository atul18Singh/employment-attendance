# Security Specification & Payload-First Verification

## 1. Data Invariants
1. **Identity & Role Integrity**: Non-admin users cannot self-assign `role: "admin"` or `role: "hr_manager"` on user profile creation or profile update; only a verified admin can elevate roles.
2. **PII Isolation**: Private employee contact fields (`email`, `phone`) in `/employees/{employeeId}` are readable only by Admin, HR Manager, or the owning employee. Non-PII directory projections reside in `/employeePublic/{employeeId}`.
3. **Deterministic Attendance Uniqueness**: Every `/attendance/{attendanceId}` document must satisfy `attendanceId == employeeId + "_" + date` (e.g., `EMP-1001_2026-12-04`) to prevent duplicate attendance records per employee per day.
4. **Temporal Integrity**: Client-supplied `createdAt`, `updatedAt`, `clockInAt`, `clockOutAt`, and `timestamp` fields are strictly validated against `request.time` (Firestore server timestamp).
5. **Immutable Audit Trail**: `/attendanceAudits/{auditId}` records are append-only; updates and deletes are unconditionally denied for all users including admins.
6. **Terminal State Locking**: Leave requests in `approved`, `rejected`, or `cancelled` states cannot be modified by employees; employees may only create `pending` requests or cancel their own `pending` requests.
7. **Path Variable & Payload Boundaries**: All document IDs match `^[a-zA-Z0-9_-]{1,128}$` and every string/list field enforces explicit `.size()` boundaries.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Privilege Escalation on Signup**: User creates `/users/{uid}` with `{ role: "admin" }`. -> `PERMISSION_DENIED`.
2. **Shadow Field Injection on Profile Update**: User updates `/users/{uid}` adding `{ isVerifiedAdmin: true }`. -> `PERMISSION_DENIED`.
3. **Spoofed Email Admin Bypass**: Unverified token (`email_verified: false`) with admin email attempts to read `/employees/{id}`. -> `PERMISSION_DENIED`.
4. **Cross-Employee PII Read**: Standard employee attempts `get` on another employee's `/employees/{otherId}`. -> `PERMISSION_DENIED`.
5. **Blanket Unfiltered Attendance List**: Standard employee queries `/attendance` without filtering to `userId == request.auth.uid`. -> `PERMISSION_DENIED`.
6. **Duplicate / Non-Deterministic Attendance ID**: Employee attempts to create `/attendance/random-id-123` instead of `employeeId_date`. -> `PERMISSION_DENIED`.
7. **Forged Client Timestamp on Clock-In**: Employee sets `clockInAt` to a backdated timestamp instead of `request.time`. -> `PERMISSION_DENIED`.
8. **Double Clock-Out Tampering**: Employee attempts to overwrite `clockOutAt` after already clocking out (`existing().clockOutAt != null`). -> `PERMISSION_DENIED`.
9. **Audit Log Tampering**: User or Admin attempts to `update` or `delete` `/attendanceAudits/{auditId}`. -> `PERMISSION_DENIED`.
10. **Self-Approval of Leave Request**: Employee creates `/leaveRequests/{id}` with `status: "approved"` or updates own pending request to `"approved"`. -> `PERMISSION_DENIED`.
11. **Terminal Leave Re-Opening**: Employee updates an already `rejected` leave request back to `pending`. -> `PERMISSION_DENIED`.
12. **Resource Poisoning / Oversized ID**: Caller attempts write to `/departments/aaa...` (>128 chars) or invalid characters (`../hack`). -> `PERMISSION_DENIED`.
