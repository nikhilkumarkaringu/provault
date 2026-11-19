# ProVault Zero-Trust Security Specification (P0 Hardened)

## 1. Data Invariants & Access Control

1. **Verified Owner Isolation (`/users/{uid}`)**:
   - All authenticated operations require both `request.auth.uid == uid` AND `request.auth.token.email_verified == true`.
   - `list` on `/users` is unconditionally denied (`false`) to prevent user enumeration and PII scraping.
2. **Server-Side Only 15 GB Quota & 60 MB File Limit**:
   - Clients CANNOT create or delete `/users/{uid}/files/{fileId}` directly (`allow create, delete: if false`).
   - Clients CANNOT modify `storageUsedBytes` on `/users/{uid}` (`incoming().storageUsedBytes == existing().storageUsedBytes` on update, `== 0` on create).
   - All uploads, size verification (`MAX_FILE_SIZE_BYTES = 62,914,560`), 15 GB quota accounting, and 30-day Trash/Restore/Permanent deletion execute exclusively inside Firebase Cloud Functions (`requestUpload`, `confirmUpload`, `getDownloadUrl`, `deleteFile`, `getUserQuota`, `cleanupOrphanFiles`).
3. **Cloudinary Private Assets & 5-Minute Signed URLs**:
   - Every Cloudinary upload uses server-signed `type: "private"` (`access_mode: "authenticated"`).
   - `downloadUrl` in Firestore remains `""` for Cloudinary files; previews and downloads request a 5-minute (`300s`) signed URL via `getDownloadUrl`.
4. **30-Day Trash Retention**:
   - Deleting a file invokes `deleteFile({ fileId, action: "trash" })`, marking `status: "trashed"`, `isDeleted: true`, `deletedAt`, and `purgeAt = deletedAt + 30 days`.
   - `cleanupOrphanFiles` runs daily via Cloud Scheduler to purge abandoned `pendingUploads` (>15 min) and Trash items past `purgeAt`, freeing Cloudinary assets and reclaiming server quota.
5. **Server-Only Internal Collections**:
   - `/users/{uid}/pendingUploads/*`, `/rateLimits/*`, `/admins/*` deny all direct client reads and writes (`if false`).
   - `/users/{uid}/activityLogs/*` is owner read-only (`write: if false`).
   - `/users/{uid}/notifications/*` allows verified owners to read and toggle `read` only (`create, delete: if false`).
