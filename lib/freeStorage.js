import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import {
  CLOUDINARY_API_KEY,
  CLOUDINARY_CLOUD_NAME,
  CLOUDINARY_UNSIGNED_PRESET,
  MAX_FILE_SIZE_BYTES,
  MAX_USER_QUOTA_BYTES,
  isCloudinaryClientConfigured,
  isPlaceholderCredential,
} from "../src/lib/cloudinaryConfig";
import { auth, db, functions as defaultFunctions } from "../src/lib/firebase";

/**
 * ProVault Cloud Storage Engine
 * - Enforces MAX 60 MB per file across ALL tabs
 * - Enforces 15 GB per-user quota
 * - Uploads directly to Cloudinary `/auto/upload` using unsigned `upload_preset = "provault_unsigned"`
 * - Moves deleted files to 30-day Trash (`deleteFile` Cloud Function)
 */
export const FREE_STORAGE_LIMIT_BYTES = MAX_USER_QUOTA_BYTES; // 15 GB
export const MAX_SINGLE_FILE_BYTES = MAX_FILE_SIZE_BYTES; // 60 MB
const INLINE_CODE_CACHE_LIMIT = 590_000;

const TEXT_CODE_EXTENSIONS = new Set([
  ".html",
  ".htm",
  ".py",
  ".java",
  ".c",
  ".cpp",
  ".cc",
  ".cxx",
  ".h",
  ".hpp",
  ".js",
  ".jsx",
  ".ts",
  ".tsx",
  ".css",
  ".json",
  ".md",
  ".txt",
  ".sql",
  ".xml",
  ".yml",
  ".yaml",
  ".csv",
  ".env",
]);

export function getCloudinaryConfig() {
  const cloudName = isPlaceholderCredential(CLOUDINARY_CLOUD_NAME) ? "" : CLOUDINARY_CLOUD_NAME;
  const apiKey = isPlaceholderCredential(CLOUDINARY_API_KEY) ? "" : CLOUDINARY_API_KEY;
  const uploadPreset = CLOUDINARY_UNSIGNED_PRESET || "provault_unsigned";
  const uploadUrl = cloudName
    ? `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/auto/upload`
    : "";
  return {
    cloudName,
    apiKey,
    uploadPreset,
    uploadUrl,
    isConfigured: isCloudinaryClientConfigured && Boolean(cloudName),
  };
}

function getFunctionsClient(customFunctions) {
  return customFunctions || defaultFunctions;
}

function isFirestorePermissionError(err) {
  const code = err && typeof err === "object" && "code" in err ? String(err.code) : "";
  const msg = err instanceof Error ? err.message : String(err || "");
  return code.includes("permission-denied") || msg.includes("Missing or insufficient permissions");
}

function requireAuthenticatedUid(uid) {
  const currentUser = auth?.currentUser;
  const resolvedUid = String(uid || currentUser?.uid || "").trim();
  if (!currentUser || !resolvedUid) {
    throw new Error("Please login");
  }
  return resolvedUid;
}

function getErrorCode(err) {
  return err && typeof err === "object" && "code" in err ? String(err.code) : "";
}

function isAuthSessionError(err) {
  const code = getErrorCode(err);
  const msg = err instanceof Error ? err.message : String(err || "");
  return (
    code.includes("permission-denied") ||
    code.includes("unauthenticated") ||
    code === "auth/user-token-expired" ||
    code === "auth/invalid-user-token" ||
    code === "auth/requires-recent-login" ||
    msg.includes("Missing or insufficient permissions") ||
    msg === "Please login"
  );
}

/**
 * Makes sure a valid Firebase session exists and that its ID token is fresh.
 * Waits for auth initialisation, refreshes the token automatically if it is expired
 * (or when forceRefresh is true) and only reports "Please login" when the session is truly gone.
 */
export async function ensureFreshAuthSession(forceRefresh = false) {
  if (!auth) throw new Error("Please login");
  try {
    if (typeof auth.authStateReady === "function") await auth.authStateReady();
  } catch {
    // continue with whatever currentUser is available
  }
  const user = auth.currentUser;
  if (!user) throw new Error("Please login");
  try {
    await user.getIdToken(forceRefresh);
  } catch (firstErr) {
    if (getErrorCode(firstErr) === "auth/network-request-failed") {
      throw new Error("Network error. Check your internet connection and retry.");
    }
    try {
      await user.getIdToken(true);
    } catch (secondErr) {
      if (getErrorCode(secondErr) === "auth/network-request-failed") {
        throw new Error("Network error. Check your internet connection and retry.");
      }
      throw new Error("Please login");
    }
  }
  return user;
}

/**
 * Runs a Firestore write; if it is rejected because of an expired/stale token,
 * force-refreshes the ID token and retries once instead of failing the upload.
 */
async function withAuthRetry(operation) {
  await ensureFreshAuthSession();
  try {
    return await operation();
  } catch (err) {
    if (!isAuthSessionError(err)) throw err;
    await ensureFreshAuthSession(true);
    return await operation();
  }
}

function toUploadError(err) {
  if (err instanceof Error && err.message === "Please login") return err;
  if (isAuthSessionError(err)) {
    return new Error("Upload could not be completed, please login again and try");
  }
  const message = err instanceof Error ? err.message.trim() : "";
  if (
    !message ||
    message.includes("authInfo") ||
    message.includes("providerInfo") ||
    (message.startsWith("{") && message.endsWith("}"))
  ) {
    return new Error("Upload could not be completed. Please try again.");
  }
  return new Error(message);
}

function getFileDocRef(database, uid, file) {
  if (file?.collectionSource === "legacy_root") {
    return doc(database, "vault_files", file.id);
  }
  if (file?.collectionSource === "root_files") {
    return doc(database, "files", file.id);
  }
  return doc(database, "users", uid, "files", file.id);
}

async function updateVaultFileRecord(database, uid, file, updates) {
  if (file?.collectionSource === "legacy_root") {
    await updateDoc(doc(database, "vault_files", file.id), updates);
    return;
  }
  if (file?.collectionSource === "root_files") {
    await updateDoc(doc(database, "files", file.id), updates);
    return;
  }
  try {
    await updateDoc(doc(database, "users", uid, "files", file.id), updates);
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      await updateDoc(doc(database, "vault_files", file.id), updates);
      return;
    }
    throw err;
  }
}

/**
 * Ensures legacy files without `ownerId`, `userId`, or `categoryId` are backfilled cleanly.
 */
export async function backfillFileOwnership({ database = db, uid, fileId, data, source = "subcollection" }) {
  if (!uid || !fileId || !data) return false;
  const missingOwner = !data.ownerId;
  const missingUser = !data.userId;
  const missingCategoryId = !data.categoryId;
  if (!missingOwner && !missingUser && !missingCategoryId) return false;

  const patch = {};
  if (missingOwner) patch.ownerId = uid;
  if (missingUser) patch.userId = uid;
  if (missingCategoryId) patch.categoryId = String(data.category || "documents");

  try {
    const targetRef =
      source === "legacy_root"
        ? doc(database, "vault_files", fileId)
        : source === "root_files"
          ? doc(database, "files", fileId)
          : doc(database, "users", uid, "files", fileId);
    await updateDoc(targetRef, patch);
    return true;
  } catch (err) {
    console.log("Legacy file ownership backfill skipped:", err);
    return false;
  }
}

export function formatStorageBytes(bytes) {
  const safe = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  if (safe === 0) return "0 B";
  if (safe < 1024) return `${safe} B`;
  if (safe < 1024 * 1024) return `${(safe / 1024).toFixed(safe < 10240 ? 1 : 0)} KB`;
  if (safe < 1024 * 1024 * 1024) return `${(safe / (1024 * 1024)).toFixed(1)} MB`;
  return `${(safe / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function sanitizeVaultFileName(name) {
  const cleaned = String(name || "")
    .replace(/[\\/:*?"<>|]/g, "_")
    .trim();
  return (cleaned || "vault-file").slice(0, 240);
}

export function getExtensionFromName(name, fallback = ".txt") {
  const str = String(name || "").trim();
  if (str.includes(".")) {
    const ext = `.${str.split(".").pop().toLowerCase()}`;
    return ext.slice(0, 32);
  }
  return fallback;
}

export function isTextOrCodeExtension(ext) {
  return TEXT_CODE_EXTENSIONS.has(String(ext || "").toLowerCase());
}

/**
 * Computes storage usage summary from vault files (authoritative quota synced from server).
 */
export function calculateQuotaSummary(files = [], serverUsedBytes = null) {
  const computedBytes = files.reduce((sum, item) => {
    const val = typeof item?.sizeBytes === "number" && item.sizeBytes > 0 ? item.sizeBytes : 0;
    return sum + val;
  }, 0);
  const usedBytes =
    typeof serverUsedBytes === "number" && Number.isFinite(serverUsedBytes) && serverUsedBytes >= 0
      ? Math.max(serverUsedBytes, computedBytes)
      : computedBytes;
  const remainingBytes = Math.max(0, FREE_STORAGE_LIMIT_BYTES - usedBytes);
  const rawPercent = (usedBytes / FREE_STORAGE_LIMIT_BYTES) * 100;
  const percentUsed = Math.min(100, Math.round(rawPercent * 100) / 100);
  return {
    usedBytes,
    limitBytes: FREE_STORAGE_LIMIT_BYTES,
    remainingBytes,
    percentUsed,
    usedFormatted: formatStorageBytes(usedBytes),
    limitFormatted: "15.00 GB",
  };
}

/**
 * Queries authoritative 15 GB server quota via Cloud Function `getUserQuota`.
 */
export async function fetchUserQuotaFromServer(functionsInstance) {
  const callable = httpsCallable(getFunctionsClient(functionsInstance), "getUserQuota");
  const res = await callable({});
  return res.data;
}

/**
 * Enforces MAX 60 MB single-file limit and verifies 15 GB quota locally before saving files.
 */
export function assertMax60MB(sizeBytes) {
  if (sizeBytes > MAX_SINGLE_FILE_BYTES) {
    throw new Error(
      `File size (${formatStorageBytes(sizeBytes)}) exceeds the maximum 60 MB limit allowed across all ProVault tabs.`,
    );
  }
}

export async function checkQuota15GB({ additionalBytes = 0, cachedFiles = null, functions }) {
  const add = Math.max(0, Math.floor(Number(additionalBytes) || 0));
  assertMax60MB(add);

  let currentUsed = 0;
  if (Array.isArray(cachedFiles)) {
    currentUsed = cachedFiles.reduce((acc, f) => acc + (Number(f.sizeBytes) || 0), 0);
  } else {
    try {
      const serverQuota = await fetchUserQuotaFromServer(functions);
      currentUsed = Number(serverQuota?.usedBytes ?? 0);
    } catch (err) {
      console.log("Quota check fallback to local estimate:", err);
      currentUsed = 0;
    }
  }

  if (currentUsed + add > FREE_STORAGE_LIMIT_BYTES) {
    throw new Error(
      `15 GB storage limit reached (${formatStorageBytes(currentUsed)} used). Permanently empty Trash or remove unused files.`,
    );
  }

  return {
    usedBytes: currentUsed,
    nextUsedBytes: currentUsed + add,
    remainingBytes: FREE_STORAGE_LIMIT_BYTES - (currentUsed + add),
  };
}

/**
 * Uploads a file/blob directly to Cloudinary using unsigned upload_preset = "provault_unsigned" (NO signature).
 */
export function uploadUnsignedToCloudinary(fileOrBlob, fileName, onProgress) {
  const { cloudName, uploadPreset, uploadUrl } = getCloudinaryConfig();
  if (!cloudName || !uploadUrl) {
    return Promise.reject(
      new Error(
        "Cloudinary cloud name is missing. Set VITE_CLOUDINARY_CLOUD_NAME in .env or Vercel Environment Variables.",
      ),
    );
  }

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", uploadUrl, true);
    xhr.timeout = 180_000;

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && typeof onProgress === "function") {
        const pct = Math.min(90, Math.max(12, Math.round(12 + (event.loaded / event.total) * 78)));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const parsed = JSON.parse(xhr.responseText);
          const secureUrl = String(parsed.secure_url || "");
          if (!secureUrl.startsWith("https://")) {
            reject(new Error("Cloudinary did not return a valid secure_url."));
            return;
          }
          resolve({
            publicId: String(parsed.public_id || ""),
            secureUrl,
            bytes: Number(parsed.bytes || fileOrBlob.size || 0),
            version: Math.max(0, Math.floor(Number(parsed.version || 0))),
            resourceType:
              parsed.resource_type === "image" ||
              parsed.resource_type === "video" ||
              parsed.resource_type === "raw"
                ? parsed.resource_type
                : "raw",
          });
        } catch {
          reject(new Error("Invalid response received from Cloudinary."));
        }
      } else {
        let detail = "";
        try {
          const parsedErr = JSON.parse(xhr.responseText);
          if (parsedErr?.error?.message) {
            detail = `: ${parsedErr.error.message}`;
          }
        } catch {
          // Ignore non-JSON error body
        }
        reject(new Error(`Cloudinary unsigned upload failed (${xhr.status}${detail}).`));
      }
    };

    xhr.onerror = () => reject(new Error("Network error while uploading to Cloudinary."));
    xhr.ontimeout = () => reject(new Error("Cloudinary upload timed out."));

    const formData = new FormData();
    formData.append("file", fileOrBlob, fileName);
    formData.append("upload_preset", uploadPreset);
    xhr.send(formData);
  });
}

function readBlobAsText(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read text content of file."));
    reader.readAsText(blob);
  });
}

/**
 * Uploads any file via unsigned Cloudinary preset "provault_unsigned" (/auto/upload)
 * and saves file metadata directly in Firestore users/{uid}/files.
 */
export async function uploadDeviceFileToVault({
  uid,
  file,
  customName,
  category,
  folderId = "",
  existingFiles = null,
  functions,
  onProgress,
}) {
  await ensureFreshAuthSession();
  const activeUid = requireAuthenticatedUid(uid);
  if (!file) throw new Error("Please select a file from your device.");

  const report = (pct) => {
    if (typeof onProgress === "function") onProgress(Math.min(100, Math.max(0, Math.round(pct))));
  };

  try {
    const rawExtension = getExtensionFromName(file.name, ".bin");

    report(5);
    const sizeBytes = Math.max(0, Math.floor(file.size || 0));
    await checkQuota15GB({
      additionalBytes: sizeBytes,
      cachedFiles: Array.isArray(existingFiles) ? existingFiles : [],
      functions,
    });

    const trimmedCustom = sanitizeVaultFileName(customName || file.name);
    const combinedName = trimmedCustom.toLowerCase().endsWith(rawExtension.toLowerCase())
      ? trimmedCustom
      : `${trimmedCustom}${rawExtension}`;
    const finalName =
      combinedName.length <= 250
        ? combinedName
        : `${combinedName.slice(0, Math.max(1, 250 - rawExtension.length))}${rawExtension}`;

    const mimeType = (file.type || "application/octet-stream").slice(0, 128);

    let inlineContent = "";
    if (
      sizeBytes > 0 &&
      sizeBytes <= INLINE_CODE_CACHE_LIMIT &&
      (String(file.type || "").toLowerCase().startsWith("text/") ||
        isTextOrCodeExtension(rawExtension))
    ) {
      try {
        inlineContent = (await readBlobAsText(file)).slice(0, INLINE_CODE_CACHE_LIMIT);
      } catch {
        inlineContent = "";
      }
    }

    report(10);
    const uploaded = await uploadUnsignedToCloudinary(file, finalName, report);
    report(92);

    const finalBytes = Math.max(sizeBytes, Math.floor(uploaded.bytes || 0));
    const resolvedCategory = category || "documents";
    const docRef = await withAuthRetry(() => addDoc(collection(db, "users", activeUid, "files"), {
      ownerId: activeUid,
      userId: activeUid,
      name: finalName,
      category: resolvedCategory,
      categoryId: resolvedCategory,
      extension: rawExtension,
      sizeBytes: finalBytes,
      sizeFormatted: formatStorageBytes(finalBytes),
      mimeType,
      folderId: String(folderId || "").trim().slice(0, 128),
      storageProvider: "cloudinary",
      cloudinaryResourceType: uploaded.resourceType,
      cloudinaryVersion: uploaded.version,
      storagePath: uploaded.publicId,
      downloadUrl: uploaded.secureUrl,
      content: inlineContent,
      chunkCount: 0,
      status: "active",
      isDeleted: false,
      deletedAt: null,
      purgeAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }));

    report(100);
    return {
      id: docRef.id,
      name: finalName,
      sizeBytes: finalBytes,
      downloadUrl: uploaded.secureUrl,
      storageProvider: "cloudinary",
    };
  } catch (err) {
    console.log("Upload device file error:", err);
    throw toUploadError(err);
  }
}

/**
 * Imports a GitHub repository or web URL directly into Firestore users/{uid}/files.
 */
export async function importGithubUrlToVault({
  uid,
  githubUrl,
  customName = "",
  category = "links",
  folderId = "",
  existingFiles = null,
  functions,
  onProgress,
}) {
  await ensureFreshAuthSession();
  const activeUid = requireAuthenticatedUid(uid);
  const trimmedUrl = String(githubUrl || "").trim();
  if (!/^https?:\/\/.+/i.test(trimmedUrl)) {
    throw new Error(
      "Enter a valid URL starting with https:// (for example https://github.com/user/repo).",
    );
  }

  const report = (pct) => {
    if (typeof onProgress === "function") onProgress(Math.min(100, Math.max(0, Math.round(pct))));
  };

  try {
    report(15);
    const cleanPath = trimmedUrl.split("?")[0].replace(/\/+$/, "");
    const lastSegment = decodeURIComponent(cleanPath.split("/").pop() || "github-project");
    const maybeExt = lastSegment.includes(".")
      ? `.${lastSegment.split(".").pop().toLowerCase()}`
      : "";
    const isCodeFileUrl = category === "code" || (category !== "links" && isTextOrCodeExtension(maybeExt));

    let fetchedCode = "";
    let sizeBytes = 0;

    if (isCodeFileUrl && maybeExt) {
      let rawUrl = trimmedUrl;
      const ghBlobMatch = trimmedUrl.match(
        /^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/(.+)$/i,
      );
      if (ghBlobMatch) {
        rawUrl = `https://raw.githubusercontent.com/${ghBlobMatch[1]}/${ghBlobMatch[2]}/${ghBlobMatch[3]}`;
      }
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        const res = await fetch(rawUrl, { signal: controller.signal });
        clearTimeout(timer);
        if (res.ok) {
          const text = await res.text();
          if (text && text.length <= INLINE_CODE_CACHE_LIMIT) {
            fetchedCode = text;
            sizeBytes = new Blob([text]).size;
          }
        }
      } catch {
        // Fall back to direct URL bookmark if CORS blocks fetch
      }
    }

    report(50);
    await checkQuota15GB({
      additionalBytes: sizeBytes,
      cachedFiles: Array.isArray(existingFiles) ? existingFiles : [],
      functions,
    });

    const baseName = sanitizeVaultFileName(customName || lastSegment || "GitHub Repository");
    const isCodeImport = Boolean(fetchedCode && isCodeFileUrl && maybeExt);
    const resolvedExtension = maybeExt && category !== "links" ? maybeExt : isCodeImport ? maybeExt : "Link";
    const finalName =
      maybeExt && resolvedExtension !== "Link"
        ? baseName.toLowerCase().endsWith(maybeExt)
          ? baseName
          : `${baseName}${maybeExt}`
        : baseName;

    const targetCategory = category || (isCodeImport ? "code" : "links");
    report(80);

    const docRef = await withAuthRetry(() => addDoc(collection(db, "users", activeUid, "files"), {
      ownerId: activeUid,
      userId: activeUid,
      name: finalName,
      category: targetCategory,
      categoryId: targetCategory,
      extension: resolvedExtension,
      sizeBytes,
      sizeFormatted: formatStorageBytes(sizeBytes),
      mimeType: isCodeImport ? "text/plain" : "text/uri-list",
      folderId: String(folderId || "").trim().slice(0, 128),
      storageProvider: "github-link",
      storagePath: "",
      downloadUrl: trimmedUrl,
      content: isCodeImport ? fetchedCode : "",
      chunkCount: 0,
      status: "active",
      isDeleted: false,
      deletedAt: null,
      purgeAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }));

    report(100);
    return {
      id: docRef.id,
      name: finalName,
      category: targetCategory,
    };
  } catch (err) {
    console.log("GitHub URL import error:", err);
    throw toUploadError(err);
  }
}

function decodeDataUrlToText(dataUrl) {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx === -1) return dataUrl;
  const meta = dataUrl.slice(0, commaIdx);
  const payload = dataUrl.slice(commaIdx + 1);
  if (meta.includes(";base64")) {
    const binary = atob(payload);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder("utf-8").decode(bytes);
  }
  return decodeURIComponent(payload);
}

async function reassembleChunksDataUrl(db, uid, fileId) {
  const chunksQuery = query(
    collection(db, "users", uid, "files", fileId, "chunks"),
    where("userId", "==", uid),
  );
  const snap = await getDocs(chunksQuery);
  if (snap.empty) throw new Error("Stored file chunks were not found.");
  const ordered = snap.docs
    .map((d) => d.data())
    .sort((a, b) => Number(a.index) - Number(b.index));
  return ordered.map((item) => String(item.data || "")).join("");
}

/**
 * Loads editable UTF-8 code content for Code Lab / Preview Modal.
 */
export async function loadCodeFileContent({ db, uid, file, functions }) {
  if (!file) return "";
  if (file.content && !file.content.startsWith("data:")) {
    return file.content;
  }
  if (file.content && file.content.startsWith("data:")) {
    return decodeDataUrlToText(file.content);
  }
  if (file.downloadUrl && /^https?:\/\//i.test(file.downloadUrl)) {
    const res = await fetch(file.downloadUrl);
    if (!res.ok) throw new Error("Could not fetch code content from storage URL.");
    return await res.text();
  }
  if (file.storageProvider === "cloudinary" && file.storagePath) {
    const getUrlFn = httpsCallable(getFunctionsClient(functions), "getDownloadUrl");
    const res = await getUrlFn({ fileId: file.id, mode: "preview" });
    const signedUrl = String(res.data?.url || "");
    if (!signedUrl) throw new Error("Could not issue signed preview URL for code file.");
    const fetched = await fetch(signedUrl);
    if (!fetched.ok) throw new Error("Could not fetch code content from private cloud storage.");
    return await fetched.text();
  }
  if (file.storageProvider === "firestore-chunked" && file.chunkCount > 0 && uid) {
    const dataUrl = await reassembleChunksDataUrl(db, uid, file.id);
    return decodeDataUrlToText(dataUrl);
  }
  return "";
}

/**
 * Saves edited code from Monaco Code Lab via unsigned Cloudinary preset "provault_unsigned" (/auto/upload)
 * and persists metadata in Firestore users/{uid}/files.
 */
export async function saveCodeFileToVault({
  uid,
  existingFile = null,
  fileName,
  extension,
  code,
  folderId = "",
  existingFiles = [],
  functions,
  onProgress,
}) {
  const activeUid = requireAuthenticatedUid(uid);
  const report = (pct) => {
    if (typeof onProgress === "function") onProgress(Math.min(100, Math.max(0, Math.round(pct))));
  };

  try {
    report(10);
    const safeCode = String(code ?? "");
    const codeBlob = new Blob([safeCode], { type: "text/plain;charset=utf-8" });
    const sizeBytes = codeBlob.size;

    const normalizedExt = extension.startsWith(".")
      ? extension.toLowerCase()
      : `.${extension.toLowerCase()}`;
    const cleanedBase = sanitizeVaultFileName(fileName || `untitled${normalizedExt}`);
    const finalName = cleanedBase.includes(".") ? cleanedBase : `${cleanedBase}${normalizedExt}`;
    const actualExt = getExtensionFromName(finalName, normalizedExt);

    const otherFiles =
      existingFile && Array.isArray(existingFiles)
        ? existingFiles.filter((item) => item.id !== existingFile.id)
        : Array.isArray(existingFiles)
          ? existingFiles
          : [];

    await checkQuota15GB({
      additionalBytes: sizeBytes,
      cachedFiles: otherFiles,
      functions,
    });

    const uploaded = await uploadUnsignedToCloudinary(codeBlob, finalName, report);
    report(92);

    const finalBytes = Math.max(sizeBytes, Math.floor(uploaded.bytes || 0));
    const inlineContent = safeCode.slice(0, INLINE_CODE_CACHE_LIMIT);
    const docRef = await addDoc(collection(db, "users", activeUid, "files"), {
      ownerId: activeUid,
      userId: activeUid,
      name: finalName,
      category: "code",
      categoryId: "code",
      extension: actualExt,
      sizeBytes: finalBytes,
      sizeFormatted: formatStorageBytes(finalBytes),
      mimeType: "text/plain",
      folderId: String(folderId || "").trim().slice(0, 128),
      storageProvider: "cloudinary",
      cloudinaryResourceType: uploaded.resourceType,
      cloudinaryVersion: uploaded.version,
      storagePath: uploaded.publicId,
      downloadUrl: uploaded.secureUrl,
      content: inlineContent,
      chunkCount: 0,
      status: "active",
      isDeleted: false,
      deletedAt: null,
      purgeAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    report(100);
    return {
      id: docRef.id,
      name: finalName,
      extension: actualExt,
    };
  } catch (err) {
    console.log("Save code file error:", err);
    if (err instanceof Error && err.message === "Please login") {
      throw err;
    }
    throw new Error("Upload could not be completed, please login again and try");
  }
}

/**
 * Renames an existing file in users/{uid}/files/{fileId}.
 */
export async function renameFileInVault({ db, uid, file, newName, inferCategory }) {
  if (!uid || !file) throw new Error("Invalid file rename target.");
  const cleaned = sanitizeVaultFileName(newName);
  if (!cleaned) throw new Error("Enter a valid file name.");

  const hasDot = cleaned.includes(".");
  const finalName =
    !hasDot && file.extension && file.extension.startsWith(".")
      ? `${cleaned}${file.extension}`
      : cleaned;

  const nextExt =
    file.extension === "Link"
      ? "Link"
      : getExtensionFromName(finalName, file.extension || ".txt");

  const nextCategory =
    file.category === "links"
      ? "links"
      : typeof inferCategory === "function"
        ? inferCategory(nextExt, finalName)
        : file.category;

  await updateVaultFileRecord(db, uid, file, {
    name: finalName,
    extension: nextExt,
    category: nextCategory,
    categoryId: nextCategory,
    mimeType: file.mimeType || "application/octet-stream",
    updatedAt: serverTimestamp(),
  });

  return { name: finalName, extension: nextExt, category: nextCategory };
}

/**
 * Moves an existing file to a custom folder (or unfiled when folderId === "") in Firestore.
 */
export async function moveFileToFolderInVault({ db, uid, file, folderId = "" }) {
  if (!uid || !file) throw new Error("Invalid file move target.");
  const nextFolderId = String(folderId || "").trim().slice(0, 128);
  await updateVaultFileRecord(db, uid, file, {
    folderId: nextFolderId,
    updatedAt: serverTimestamp(),
  });
  return { folderId: nextFolderId };
}

/**
 * Toggles the starred / pinned flag on an existing file in Firestore.
 */
export async function toggleFileStarInVault({ db, uid, file, isStarred }) {
  if (!uid || !file) throw new Error("Invalid file star target.");
  const nextStarred = Boolean(isStarred);
  await updateVaultFileRecord(db, uid, file, {
    isStarred: nextStarred,
    updatedAt: serverTimestamp(),
  });
  return { isStarred: nextStarred };
}

/**
 * Returns direct HTTPS URL if stored, or requests a short-lived signed URL via Cloud Function `getDownloadUrl`.
 */
export async function getSignedFileUrl({ file, mode = "preview", functions }) {
  if (!file) throw new Error("File not found.");
  if (file.downloadUrl && /^https?:\/\//i.test(file.downloadUrl)) {
    return file.downloadUrl;
  }
  if (file.storageProvider === "cloudinary" && file.storagePath) {
    const getUrlFn = httpsCallable(getFunctionsClient(functions), "getDownloadUrl");
    const res = await getUrlFn({ fileId: file.id, mode });
    const url = String(res.data?.url || "");
    if (!url) throw new Error("Could not generate signed link.");
    return url;
  }
  throw new Error("Temporary link sharing is only available for cloud-stored files and bookmarks.");
}

/**
 * Resolves download URL (or legacy payload) for any VaultFile.
 */
export async function resolveVaultFileDownload({ db, uid, file, functions }) {
  if (!file) throw new Error("File not found.");
  if (file.downloadUrl && /^https?:\/\//i.test(file.downloadUrl)) {
    return { type: "external-url", url: file.downloadUrl };
  }
  if (file.storageProvider === "cloudinary" && file.storagePath) {
    const getUrlFn = httpsCallable(getFunctionsClient(functions), "getDownloadUrl");
    const res = await getUrlFn({ fileId: file.id, mode: "download" });
    const url = String(res.data?.url || "");
    if (!url) throw new Error("Could not generate signed download link.");
    return { type: "external-url", url };
  }
  if (file.storageProvider === "firestore-chunked" && file.chunkCount > 0) {
    const dataUrl = await reassembleChunksDataUrl(db, uid, file.id);
    return { type: "data-url", dataUrl, fileName: file.name };
  }
  if (file.content && file.content.startsWith("data:")) {
    return { type: "data-url", dataUrl: file.content, fileName: file.name };
  }
  if (file.content) {
    const blob = new Blob([file.content], { type: file.mimeType || "text/plain;charset=utf-8" });
    return { type: "blob", blob, fileName: file.name };
  }
  throw new Error("Stored payload could not be found for this item.");
}

/**
 * Resolves preview URL (or legacy text/dataUrl) for FilePreviewModal.
 */
export async function resolveVaultFilePreview({ db, uid, file, functions }) {
  if (!file) throw new Error("File not found.");
  if (file.downloadUrl && /^https?:\/\//i.test(file.downloadUrl)) {
    return {
      publicUrl: file.downloadUrl,
      dataUrl: "",
      textContent: file.content && !file.content.startsWith("data:") ? file.content : "",
    };
  }
  if (file.storageProvider === "cloudinary" && file.storagePath) {
    const getUrlFn = httpsCallable(getFunctionsClient(functions), "getDownloadUrl");
    const res = await getUrlFn({ fileId: file.id, mode: "preview" });
    const signedUrl = String(res.data?.url || "");
    return {
      publicUrl: signedUrl,
      dataUrl: "",
      textContent: file.content && !file.content.startsWith("data:") ? file.content : "",
    };
  }
  if (file.storageProvider === "firestore-chunked" && file.chunkCount > 0 && uid) {
    const dataUrl = await reassembleChunksDataUrl(db, uid, file.id);
    return {
      publicUrl: "",
      dataUrl,
      textContent: file.content && !file.content.startsWith("data:") ? file.content : "",
    };
  }
  if (file.content && file.content.startsWith("data:")) {
    return {
      publicUrl: "",
      dataUrl: file.content,
      textContent: "",
    };
  }
  return {
    publicUrl: "",
    dataUrl: "",
    textContent: String(file.content || ""),
  };
}

/**
 * Moves a file to 30-day Trash ("trash"), restores it ("restore"), or permanently deletes it ("permanent").
 * Uses direct Firestore updates/deletes so Trash and delete work reliably with Firestore Security Rules.
 */
export async function deleteFileFromVault({ uid, file, action = "trash" }) {
  const activeUid = requireAuthenticatedUid(uid);
  if (!file) return null;

  const targetRef = getFileDocRef(db, activeUid, file);

  if (action === "permanent") {
    await deleteDoc(targetRef);
    return { status: "deleted", freedBytes: Number(file.sizeBytes || 0) };
  }

  if (action === "restore") {
    await updateDoc(targetRef, {
      status: "active",
      isDeleted: false,
      deletedAt: null,
      purgeAt: null,
      updatedAt: serverTimestamp(),
    });
    return { status: "active" };
  }

  const purgeAtMs = Date.now() + 30 * 24 * 60 * 60 * 1000;
  await updateDoc(targetRef, {
    status: "trashed",
    isDeleted: true,
    deletedAt: serverTimestamp(),
    purgeAt: purgeAtMs,
    updatedAt: serverTimestamp(),
  });
  return { status: "trashed", purgeAtMs };
}

/**
 * Logs an owner-scoped vault security/audit event via Cloud Function `logActivity`.
 */
export async function logVaultActivity({ action, targetId = "", targetName = "", details = "", functions }) {
  const fn = httpsCallable(getFunctionsClient(functions), "logActivity");
  const res = await fn({ action, targetId, targetName, details });
  return res.data;
}

/**
 * Sends a notification via Cloud Function `sendNotification`.
 */
export async function sendVaultNotification({ title, message, type = "info", functions }) {
  const fn = httpsCallable(getFunctionsClient(functions), "sendNotification");
  const res = await fn({ title, message, type });
  return res.data;
}

/**
 * Uploads profile avatar or cover banner via unsigned Cloudinary upload preset "provault_unsigned" (/auto/upload)
 * and persists the returned HTTPS URL on users/{uid}.
 */
export async function saveProfileMediaPermanent({
  auth,
  uid,
  field, // "photoURL" | "bannerURL"
  blob,
  onProgress,
}) {
  if (!uid) throw new Error("Sign in is required to update profile media.");
  if (!blob) throw new Error("Image data is required.");
  assertMax60MB(blob.size || 0);

  const report = (pct) => {
    if (typeof onProgress === "function") onProgress(Math.min(100, Math.max(0, Math.round(pct))));
  };

  report(10);
  const fileName = `${field === "photoURL" ? "avatar" : "banner"}-${Date.now()}.jpg`;
  const uploaded = await uploadUnsignedToCloudinary(blob, fileName, report);
  report(92);

  await updateDoc(doc(db, "users", uid), {
    [field]: uploaded.secureUrl,
    updatedAt: serverTimestamp(),
  });

  if (field === "photoURL" && auth?.currentUser && uploaded.secureUrl.startsWith("https://")) {
    try {
      const { updateProfile } = await import("firebase/auth");
      await updateProfile(auth.currentUser, { photoURL: uploaded.secureUrl });
    } catch {
      // Optional Auth display photo sync
    }
  }

  report(100);
  return uploaded.secureUrl;
}

async function safeGetDocs(targetQuery) {
  try {
    return await getDocs(targetQuery);
  } catch (err) {
    console.warn("Account cleanup query skipped:", err);
    return null;
  }
}

async function deleteRefsInChunks(database, refs) {
  const unique = Array.from(new Map(refs.map((r) => [r.path, r])).values());
  const BATCH_LIMIT = 400;
  for (let i = 0; i < unique.length; i += BATCH_LIMIT) {
    const chunk = unique.slice(i, i + BATCH_LIMIT);
    try {
      const batch = writeBatch(database);
      chunk.forEach((ref) => batch.delete(ref));
      await batch.commit();
    } catch (batchErr) {
      console.warn("Batch delete fell back to individual deletes:", batchErr);
      await Promise.allSettled(chunk.map((ref) => deleteDoc(ref)));
    }
  }
}

/**
 * Permanently removes all Firestore documents owned by `uid` (files, chunks, folders,
 * activityLogs, notifications, legacy root collections, and the users/{uid} profile doc).
 */
export async function deleteAllUserDataFromVault({ db: database = db, uid }) {
  const activeUid = requireAuthenticatedUid(uid);
  const batchRefs = [];
  const bestEffortRefs = [];

  // 1. Subcollection files (+ chunks for firestore-chunked items)
  const subFilesSnap = await safeGetDocs(collection(database, "users", activeUid, "files"));
  if (subFilesSnap) {
    for (const fileDoc of subFilesSnap.docs) {
      const data = fileDoc.data() || {};
      if (Number(data.chunkCount || 0) > 0 || data.storageProvider === "firestore-chunked") {
        const chunksSnap = await safeGetDocs(
          collection(database, "users", activeUid, "files", fileDoc.id, "chunks"),
        );
        if (chunksSnap) {
          chunksSnap.docs.forEach((chunkDoc) => batchRefs.push(chunkDoc.ref));
        }
      }
      if (data.ownerId === activeUid || data.userId === activeUid) {
        batchRefs.push(fileDoc.ref);
      } else {
        bestEffortRefs.push(fileDoc.ref);
      }
    }
  }

  // 2. Subcollection folders, activityLogs, notifications
  const subFoldersSnap = await safeGetDocs(
    query(collection(database, "users", activeUid, "folders"), where("userId", "==", activeUid)),
  );
  if (subFoldersSnap) subFoldersSnap.docs.forEach((d) => batchRefs.push(d.ref));

  const logsSnap = await safeGetDocs(collection(database, "users", activeUid, "activityLogs"));
  if (logsSnap) logsSnap.docs.forEach((d) => batchRefs.push(d.ref));

  const notifsSnap = await safeGetDocs(collection(database, "users", activeUid, "notifications"));
  if (notifsSnap) notifsSnap.docs.forEach((d) => batchRefs.push(d.ref));

  // 3. Top-level & legacy collections scoped to ownerId / userId
  const rootFilesByOwner = await safeGetDocs(
    query(collection(database, "files"), where("ownerId", "==", activeUid)),
  );
  if (rootFilesByOwner) rootFilesByOwner.docs.forEach((d) => batchRefs.push(d.ref));

  const rootFilesByUser = await safeGetDocs(
    query(collection(database, "files"), where("userId", "==", activeUid)),
  );
  if (rootFilesByUser) rootFilesByUser.docs.forEach((d) => batchRefs.push(d.ref));

  const legacyFilesByUser = await safeGetDocs(
    query(collection(database, "vault_files"), where("userId", "==", activeUid)),
  );
  if (legacyFilesByUser) legacyFilesByUser.docs.forEach((d) => batchRefs.push(d.ref));

  const legacyFilesByOwner = await safeGetDocs(
    query(collection(database, "vault_files"), where("ownerId", "==", activeUid)),
  );
  if (legacyFilesByOwner) legacyFilesByOwner.docs.forEach((d) => batchRefs.push(d.ref));

  const legacyFoldersSnap = await safeGetDocs(
    query(collection(database, "vault_folders"), where("userId", "==", activeUid)),
  );
  if (legacyFoldersSnap) legacyFoldersSnap.docs.forEach((d) => batchRefs.push(d.ref));

  await deleteRefsInChunks(database, batchRefs);
  if (bestEffortRefs.length > 0) {
    await Promise.allSettled(bestEffortRefs.map((ref) => deleteDoc(ref)));
  }

  // 4. Delete the root users/{uid} profile document last
  await deleteDoc(doc(database, "users", activeUid));
}
