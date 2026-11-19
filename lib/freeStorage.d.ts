import type { Auth } from "firebase/auth";
import type { Firestore } from "firebase/firestore";
import type { Functions } from "firebase/functions";
import type {
  QuotaSummary,
  StorageProviderType,
  VaultCategoryId,
  VaultFile,
} from "../src/types";

export const FREE_STORAGE_LIMIT_BYTES: number;
export const MAX_SINGLE_FILE_BYTES: number;

export function getCloudinaryConfig(): {
  cloudName: string;
  apiKey: string;
  uploadPreset: string;
  uploadUrl: string;
  isConfigured: boolean;
};

export function formatStorageBytes(bytes: number): string;
export function sanitizeVaultFileName(name: string): string;
export function getExtensionFromName(name: string, fallback?: string): string;
export function isTextOrCodeExtension(ext: string): boolean;

export function calculateQuotaSummary(
  files?: VaultFile[],
  serverUsedBytes?: number | null,
): QuotaSummary;

export function assertMax60MB(sizeBytes: number): void;

export function fetchUserQuotaFromServer(functionsInstance?: Functions): Promise<{
  usedBytes: number;
  limitBytes: number;
  remainingBytes: number;
  percentUsed: number;
  usedFormatted: string;
  limitFormatted: string;
  maxFileSizeBytes: number;
  activeCount: number;
  trashedCount: number;
}>;

export function checkQuota15GB(params: {
  additionalBytes?: number;
  cachedFiles?: VaultFile[] | null;
  functions?: Functions;
}): Promise<{
  usedBytes: number;
  nextUsedBytes: number;
  remainingBytes: number;
}>;

export function ensureFreshAuthSession(forceRefresh?: boolean): Promise<import("firebase/auth").User>;

export function uploadDeviceFileToVault(params: {
  uid: string;
  file: File;
  customName?: string;
  category: VaultCategoryId;
  folderId?: string;
  existingFiles?: VaultFile[] | null;
  functions?: Functions;
  onProgress?: (percent: number) => void;
}): Promise<{
  id: string;
  name: string;
  sizeBytes: number;
  downloadUrl: string;
  storageProvider: StorageProviderType;
}>;

export function importGithubUrlToVault(params: {
  uid: string;
  githubUrl: string;
  customName?: string;
  category?: VaultCategoryId;
  folderId?: string;
  existingFiles?: VaultFile[] | null;
  functions?: Functions;
  onProgress?: (percent: number) => void;
}): Promise<{
  id: string;
  name: string;
  category: VaultCategoryId;
}>;

export function loadCodeFileContent(params: {
  db: Firestore;
  uid: string;
  file: VaultFile;
  functions?: Functions;
}): Promise<string>;

export function saveCodeFileToVault(params: {
  uid: string;
  existingFile?: VaultFile | null;
  fileName: string;
  extension: string;
  code: string;
  folderId?: string;
  existingFiles?: VaultFile[];
  functions?: Functions;
  onProgress?: (percent: number) => void;
}): Promise<{
  id: string;
  name: string;
  extension: string;
}>;

export function renameFileInVault(params: {
  db: Firestore;
  uid: string;
  file: VaultFile;
  newName: string;
  inferCategory?: (ext: string, fileName?: string) => VaultCategoryId;
}): Promise<{
  name: string;
  extension: string;
  category: VaultCategoryId;
}>;

export function moveFileToFolderInVault(params: {
  db: Firestore;
  uid: string;
  file: VaultFile;
  folderId?: string;
}): Promise<{ folderId: string }>;

export function toggleFileStarInVault(params: {
  db: Firestore;
  uid: string;
  file: VaultFile;
  isStarred: boolean;
}): Promise<{ isStarred: boolean }>;

export function getSignedFileUrl(params: {
  file: VaultFile;
  mode?: "preview" | "download";
  functions?: Functions;
}): Promise<string>;

export function resolveVaultFileDownload(params: {
  db: Firestore;
  uid: string;
  file: VaultFile;
  functions?: Functions;
}): Promise<
  | { type: "external-url"; url: string }
  | { type: "data-url"; dataUrl: string; fileName: string }
  | { type: "blob"; blob: Blob; fileName: string }
>;

export function resolveVaultFilePreview(params: {
  db: Firestore;
  uid: string;
  file: VaultFile;
  functions?: Functions;
}): Promise<{
  publicUrl: string;
  dataUrl: string;
  textContent: string;
}>;

export function backfillFileOwnership(params: {
  database?: Firestore;
  uid: string;
  fileId: string;
  data: Record<string, unknown>;
  source?: "subcollection" | "root_files" | "legacy_root";
}): Promise<boolean>;

export function deleteFileFromVault(params: {
  uid: string;
  file: VaultFile;
  action?: "trash" | "restore" | "permanent";
  functions?: Functions;
}): Promise<{ status?: string; purgeAtMs?: number; freedBytes?: number } | null>;

export function logVaultActivity(params: {
  action: string;
  targetId?: string;
  targetName?: string;
  details?: string;
  functions?: Functions;
}): Promise<{ id: string; recorded: boolean }>;

export function sendVaultNotification(params: {
  title: string;
  message: string;
  type?: "info" | "success" | "warning" | "security";
  functions?: Functions;
}): Promise<{ id: string; sent: boolean }>;

export function saveProfileMediaPermanent(params: {
  auth: Auth;
  uid: string;
  field: "photoURL" | "bannerURL";
  blob: Blob;
  functions?: Functions;
  onProgress?: (percent: number) => void;
}): Promise<string>;

export function deleteAllUserDataFromVault(params: {
  db?: Firestore;
  uid: string;
}): Promise<void>;
