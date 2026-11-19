import JSZip from "jszip";
import {
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User as FirebaseUser,
} from "firebase/auth";
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type Unsubscribe,
} from "firebase/firestore";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  backfillFileOwnership,
  calculateQuotaSummary,
  deleteAllUserDataFromVault,
  deleteFileFromVault,
  ensureFreshAuthSession,
  fetchUserQuotaFromServer,
  getSignedFileUrl,
  importGithubUrlToVault,
  loadCodeFileContent,
  logVaultActivity,
  moveFileToFolderInVault,
  renameFileInVault,
  resolveVaultFileDownload,
  resolveVaultFilePreview,
  sanitizeVaultFileName,
  saveCodeFileToVault,
  saveProfileMediaPermanent,
  toggleFileStarInVault,
  uploadDeviceFileToVault,
} from "../../lib/freeStorage";
import {
  OperationType,
  auth,
  db,
  functions,
  getFirebaseErrorMessage,
  googleProvider,
  handleFirestoreError,
  isFirebaseConfigured,
  sanitizeUserErrorMessage,
} from "../lib/firebase";
import {
  compressImageToCover,
  dataUrlToBlob,
  downloadBlob,
  downloadDataUrl,
  openExternalLinkSafe,
} from "../lib/utils";
import {
  ALL_VAULT_FORMATS,
  inferCategoryFromExtension,
  type ActivityLogItem,
  type Gender,
  type NotificationItem,
  type QuotaSummary,
  type StorageProviderType,
  type UserProfile,
  type VaultCategoryId,
  type VaultFile,
  type VaultFolder,
} from "../types";

interface AppContextValue {
  user: FirebaseUser | null;
  emailVerified: boolean;
  authReady: boolean;
  filesLoading: boolean;
  profile: UserProfile;
  files: VaultFile[];
  trashedFiles: VaultFile[];
  folders: VaultFolder[];
  activityLogs: ActivityLogItem[];
  notifications: NotificationItem[];
  quota: QuotaSummary;
  mediaUploadingField: "photoURL" | "bannerURL" | null;
  mediaUploadProgress: number;
  statusMessage: string | null;
  setStatusMessage: (message: string | null) => void;
  previewFile: VaultFile | null;
  setPreviewFile: (file: VaultFile | null) => void;
  resolvePreviewData: (file: VaultFile) => Promise<{
    publicUrl: string;
    dataUrl: string;
    textContent: string;
  }>;
  register: (email: string, password: string) => Promise<{ emailVerified: boolean }>;
  signIn: (email: string, password: string) => Promise<{ emailVerified: boolean }>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccountPermanently: (options?: { password?: string }) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshEmailVerification: () => Promise<boolean>;
  updateProfile: (updates: Partial<UserProfile>) => void;
  saveProfileImmediate: (updates?: Partial<UserProfile>) => Promise<void>;
  uploadProfileImageFile: (field: "photoURL" | "bannerURL", file: File) => Promise<void>;
  saveCroppedBanner: (blob: Blob, dataUrl: string) => Promise<void>;
  addSkill: (skill: string) => void;
  removeSkill: (skill: string) => void;
  createFolder: (name: string, colorHex: string) => Promise<VaultFolder | null>;
  renameFolder: (folderId: string, name: string, colorHex: string) => Promise<void>;
  deleteFolder: (folderId: string) => Promise<void>;
  uploadDeviceFile: (params: {
    file: File;
    customName?: string;
    category: VaultCategoryId;
    folderId?: string;
    onProgress?: (pct: number) => void;
  }) => Promise<void>;
  importGithubUrl: (params: {
    githubUrl: string;
    customName?: string;
    category?: VaultCategoryId;
    folderId?: string;
    onProgress?: (pct: number) => void;
  }) => Promise<void>;
  loadCodeContent: (file: VaultFile) => Promise<string>;
  saveCodeFile: (params: {
    existingFile?: VaultFile | null;
    fileName: string;
    extension: string;
    code: string;
    folderId?: string;
    onProgress?: (pct: number) => void;
  }) => Promise<{ id: string; name: string; extension: string }>;
  renameFile: (file: VaultFile, newName: string) => Promise<void>;
  moveFileToFolder: (file: VaultFile, folderId: string) => Promise<void>;
  toggleStarFile: (file: VaultFile) => Promise<void>;
  downloadFile: (file: VaultFile) => Promise<void>;
  downloadFilesAsZip: (targetFiles: VaultFile[], zipName?: string) => Promise<void>;
  getTemporaryShareLink: (file: VaultFile) => Promise<string>;
  deleteFile: (file: VaultFile) => Promise<void>;
  restoreFile: (file: VaultFile) => Promise<void>;
  permanentlyDeleteFile: (file: VaultFile) => Promise<void>;
  emptyTrash: () => Promise<void>;
  markNotificationRead: (notificationId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  refreshQuotaFromServer: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

const EMPTY_PROFILE: UserProfile = {
  uid: "",
  email: "",
  username: "",
  fullName: "",
  gender: "",
  collegeName: "",
  branch: "",
  yearSemester: "",
  dob: "",
  linkedInUrl: "",
  githubUrl: "",
  skills: [],
  photoURL: "",
  bannerURL: "",
  isProfileCompleted: false,
  storageUsedBytes: 0,
};

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (val && typeof val === "object" && "seconds" in val) {
    return Number((val as { seconds: number }).seconds) * 1000;
  }
  return Date.now();
}

function toOptionalMillis(val: unknown): number | null {
  if (val === null || val === undefined) return null;
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (val && typeof val === "object" && "seconds" in val) {
    return Number((val as { seconds: number }).seconds) * 1000;
  }
  return null;
}

function sanitizeClientEditableProfile(input: UserProfile) {
  const validGenders: Gender[] = ["", "Male", "Female", "Others"];
  const gender: Gender = validGenders.includes(input.gender) ? input.gender : "";
  const cleanSkills = Array.isArray(input.skills)
    ? input.skills
        .map((s) => String(s || "").trim().slice(0, 80))
        .filter(Boolean)
        .slice(0, 50)
    : [];

  return {
    email: String(input.email || "").trim().slice(0, 254),
    username: String(input.username || "").replace(/\s+/g, "").slice(0, 64),
    fullName: String(input.fullName || "").trim().slice(0, 120),
    gender,
    collegeName: String(input.collegeName || "").trim().slice(0, 200),
    branch: String(input.branch || "").trim().slice(0, 120),
    yearSemester: String(input.yearSemester || "").trim().slice(0, 64),
    dob: String(input.dob || "").trim().slice(0, 32),
    linkedInUrl: String(input.linkedInUrl || "").trim().slice(0, 500),
    githubUrl: String(input.githubUrl || "").trim().slice(0, 500),
    skills: cleanSkills,
    isProfileCompleted: Boolean(input.isProfileCompleted),
  };
}

function parseFormattedSizeToBytes(formatted: string): number {
  const match = formatted.trim().match(/^([\d.]+)\s*(B|KB|MB|GB)$/i);
  if (!match) return 0;
  const num = parseFloat(match[1] ?? "0");
  if (!Number.isFinite(num) || num <= 0) return 0;
  const unit = (match[2] ?? "B").toUpperCase();
  if (unit === "KB") return Math.round(num * 1024);
  if (unit === "MB") return Math.round(num * 1024 * 1024);
  if (unit === "GB") return Math.round(num * 1024 * 1024 * 1024);
  return Math.round(num);
}

function toVaultFile(
  id: string,
  data: DocumentData,
  collectionSource: "subcollection" | "root_files" | "legacy_root" = "subcollection",
): VaultFile {
  const rawFormatted = String(data.sizeFormatted ?? "0 B");
  const sizeBytes =
    typeof data.sizeBytes === "number" && Number.isFinite(data.sizeBytes)
      ? Math.max(0, data.sizeBytes)
      : parseFormattedSizeToBytes(rawFormatted);
  const contentVal = String(data.content ?? data.contentOrUrl ?? "");
  const downloadVal =
    String(data.downloadUrl ?? "") ||
    (/^https?:\/\//i.test(contentVal) ? contentVal : "");
  const isDeleted = data.isDeleted === true || data.status === "trashed";
  const resolvedCategory = (data.categoryId as VaultCategoryId) || (data.category as VaultCategoryId) || "documents";

  return {
    id,
    ownerId: String(data.ownerId ?? data.userId ?? ""),
    userId: String(data.userId ?? data.ownerId ?? ""),
    name: String(data.name ?? "Untitled"),
    category: resolvedCategory,
    categoryId: resolvedCategory,
    extension: String(data.extension ?? ".txt"),
    sizeBytes,
    sizeFormatted: rawFormatted,
    mimeType: String(data.mimeType ?? "application/octet-stream"),
    folderId: String(data.folderId ?? ""),
    storageProvider: (data.storageProvider as StorageProviderType) || "cloudinary",
    storagePath: String(data.storagePath ?? ""),
    downloadUrl: downloadVal,
    content: /^https?:\/\//i.test(contentVal) && resolvedCategory === "links" ? "" : contentVal,
    chunkCount: Math.max(0, Number(data.chunkCount ?? 0)),
    status: isDeleted ? "trashed" : "active",
    isDeleted,
    deletedAtMs: toOptionalMillis(data.deletedAt),
    purgeAtMs: toOptionalMillis(data.purgeAt),
    isStarred: Boolean(data.isStarred),
    cloudinaryResourceType:
      data.cloudinaryResourceType === "image" ||
      data.cloudinaryResourceType === "video" ||
      data.cloudinaryResourceType === "raw"
        ? data.cloudinaryResourceType
        : undefined,
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt ?? data.createdAt),
    collectionSource,
  };
}

function toVaultFolder(
  id: string,
  data: DocumentData,
  collectionSource: "subcollection" | "legacy_root" = "subcollection",
): VaultFolder {
  const rawColor = String(data.colorHex ?? "#2563EB");
  const colorHex = rawColor.toUpperCase() === "#00FF88" ? "#2563EB" : rawColor;
  return {
    id,
    userId: String(data.userId ?? ""),
    name: String(data.name ?? "Folder"),
    colorHex,
    createdAtMs: toMillis(data.createdAt),
    allowedFormats: Array.isArray(data.allowedFormats)
      ? (data.allowedFormats as string[]).slice(0, 60)
      : [...ALL_VAULT_FORMATS],
    collectionSource,
  };
}

function toActivityLog(id: string, data: DocumentData): ActivityLogItem {
  return {
    id,
    userId: String(data.userId ?? ""),
    action: String(data.action ?? ""),
    targetId: String(data.targetId ?? ""),
    targetName: String(data.targetName ?? ""),
    details: String(data.details ?? ""),
    createdAtMs: toMillis(data.createdAt),
  };
}

function toNotificationItem(id: string, data: DocumentData): NotificationItem {
  const rawType = String(data.type ?? "info");
  const type =
    rawType === "success" || rawType === "warning" || rawType === "security" ? rawType : "info";
  return {
    id,
    userId: String(data.userId ?? ""),
    title: String(data.title ?? ""),
    message: String(data.message ?? ""),
    type,
    read: Boolean(data.read),
    createdAtMs: toMillis(data.createdAt),
  };
}

function isPermissionDeniedError(error: unknown): boolean {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code: unknown }).code)
      : "";
  const msg = error instanceof Error ? error.message : String(error);
  return code.includes("permission-denied") || msg.includes("Missing or insufficient permissions");
}

async function sendVerificationSafely(targetUser: FirebaseUser): Promise<void> {
  try {
    await sendEmailVerification(targetUser, {
      url: `${window.location.origin}/verify-email`,
      handleCodeInApp: false,
    });
  } catch (err: unknown) {
    const code =
      typeof err === "object" && err !== null && "code" in err
        ? String((err as { code: unknown }).code)
        : "";
    if (
      code === "auth/unauthorized-continue-uri" ||
      code === "auth/invalid-continue-uri" ||
      code === "auth/missing-continue-uri"
    ) {
      await sendEmailVerification(targetUser);
    } else {
      throw err;
    }
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [filesLoading, setFilesLoading] = useState(false);
  const [profile, setProfile] = useState<UserProfile>(EMPTY_PROFILE);
  const [allFiles, setAllFiles] = useState<VaultFile[]>([]);
  const [folders, setFolders] = useState<VaultFolder[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [mediaUploadingField, setMediaUploadingField] = useState<"photoURL" | "bannerURL" | null>(
    null,
  );
  const [mediaUploadProgress, setMediaUploadProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<VaultFile | null>(null);

  const authOperationInProgress = useRef(false);
  const sessionToken = useRef(0);
  const uidRef = useRef<string | null>(null);
  const unsubsRef = useRef<Unsubscribe[]>([]);
  const profileRef = useRef<UserProfile>(EMPTY_PROFILE);
  const allFilesRef = useRef<VaultFile[]>([]);
  const profileTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingMediaUploads = useRef<Set<Promise<unknown>>>(new Set());
  const migratedFileIdsRef = useRef<Set<string>>(new Set());

  const files = useMemo(
    () => allFiles.filter((f) => !f.isDeleted && f.status !== "trashed"),
    [allFiles],
  );
  const trashedFiles = useMemo(
    () => allFiles.filter((f) => f.isDeleted || f.status === "trashed"),
    [allFiles],
  );
  const quota = useMemo(
    () => calculateQuotaSummary(allFiles, profile.storageUsedBytes),
    [allFiles, profile.storageUsedBytes],
  );

  const stopSession = useCallback(() => {
    unsubsRef.current.forEach((unsub) => unsub());
    unsubsRef.current = [];
    if (profileTimer.current) {
      clearTimeout(profileTimer.current);
      profileTimer.current = null;
    }
  }, []);

  const resetState = useCallback(() => {
    uidRef.current = null;
    profileRef.current = EMPTY_PROFILE;
    allFilesRef.current = [];
    migratedFileIdsRef.current.clear();
    setEmailVerified(false);
    setProfile(EMPTY_PROFILE);
    setAllFiles([]);
    setFolders([]);
    setActivityLogs([]);
    setNotifications([]);
    setPreviewFile(null);
    setFilesLoading(false);
  }, []);

  const persistProfileNow = useCallback(async (overrideProfile?: UserProfile) => {
    if (profileTimer.current) {
      clearTimeout(profileTimer.current);
      profileTimer.current = null;
    }
    const uid = uidRef.current;
    if (!uid || !auth.currentUser) return;
    const target = overrideProfile ?? profileRef.current;
    const editable = sanitizeClientEditableProfile(target);
    const userPath = `users/${uid}`;
    try {
      await updateDoc(doc(db, "users", uid), {
        ...editable,
        updatedAt: serverTimestamp(),
      });
    } catch (error: unknown) {
      if (isPermissionDeniedError(error)) {
        handleFirestoreError(error, OperationType.UPDATE, userPath);
      }
      try {
        await setDoc(doc(db, "users", uid), {
          uid,
          ...editable,
          photoURL: "",
          bannerURL: "",
          storageUsedBytes: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (createErr: unknown) {
        if (isPermissionDeniedError(createErr)) {
          handleFirestoreError(createErr, OperationType.CREATE, userPath);
        }
        setStatusMessage("Profile changes could not be synced. Check your connection.");
      }
    }
  }, []);

  const refreshQuotaFromServer = useCallback(async () => {
    if (!isFirebaseConfigured || !auth.currentUser?.emailVerified) return;
    try {
      const serverData = await fetchUserQuotaFromServer(functions);
      if (typeof serverData?.usedBytes === "number") {
        const next = { ...profileRef.current, storageUsedBytes: serverData.usedBytes };
        profileRef.current = next;
        setProfile(next);
      }
    } catch {
      // Non-fatal if Cloud Functions are still being deployed locally
    }
  }, []);

  const startSession = useCallback(
    async (firebaseUser: FirebaseUser): Promise<boolean> => {
      stopSession();
      const token = ++sessionToken.current;
      const uid = firebaseUser.uid;
      uidRef.current = uid;

      // Require email verification before creating profile or opening protected Firestore listeners
      if (!firebaseUser.emailVerified) {
        setFilesLoading(false);
        setAllFiles([]);
        setFolders([]);
        setActivityLogs([]);
        setNotifications([]);
        const pendingProfile: UserProfile = {
          ...EMPTY_PROFILE,
          uid,
          email: firebaseUser.email ?? "",
          fullName: firebaseUser.displayName ?? "",
          photoURL: firebaseUser.photoURL ?? "",
        };
        profileRef.current = pendingProfile;
        setProfile(pendingProfile);
        return token === sessionToken.current;
      }

      setFilesLoading(true);

      let nextProfile: UserProfile = {
        ...EMPTY_PROFILE,
        uid,
        email: firebaseUser.email ?? "",
        fullName: firebaseUser.displayName ?? "",
        photoURL: firebaseUser.photoURL ?? "",
      };

      const userPath = `users/${uid}`;
      try {
        const snap = await getDoc(doc(db, "users", uid));
        if (snap.exists()) {
          const stored = snap.data();
          const loadedPhoto = String(
            stored.photoURL || stored.photoUri || firebaseUser.photoURL || "",
          );
          const loadedBanner = String(stored.bannerURL || stored.bannerUri || "");
          nextProfile = {
            uid,
            email: String(stored.email || firebaseUser.email || ""),
            username: String(stored.username ?? ""),
            fullName: String(stored.fullName ?? firebaseUser.displayName ?? ""),
            gender: (["", "Male", "Female", "Others"].includes(stored.gender)
              ? stored.gender
              : "") as Gender,
            collegeName: String(stored.collegeName ?? ""),
            branch: String(stored.branch ?? ""),
            yearSemester: String(stored.yearSemester ?? ""),
            dob: String(stored.dob ?? ""),
            linkedInUrl: String(stored.linkedInUrl ?? ""),
            githubUrl: String(stored.githubUrl ?? ""),
            skills: Array.isArray(stored.skills)
              ? (stored.skills as string[]).map((s) => String(s)).slice(0, 50)
              : [],
            photoURL: loadedPhoto,
            bannerURL: loadedBanner,
            isProfileCompleted: Boolean(stored.isProfileCompleted),
            storageUsedBytes: Math.max(0, Number(stored.storageUsedBytes ?? 0)),
          };
        } else {
          const editableInitial = sanitizeClientEditableProfile(nextProfile);
          await setDoc(doc(db, "users", uid), {
            uid,
            ...editableInitial,
            photoURL: String(nextProfile.photoURL || "").slice(0, 250000),
            bannerURL: "",
            storageUsedBytes: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error: unknown) {
        if (isPermissionDeniedError(error)) {
          handleFirestoreError(error, OperationType.GET, userPath);
        }
        setStatusMessage("Could not load profile from Firestore.");
      }

      if (token !== sessionToken.current) return false;
      profileRef.current = nextProfile;
      setProfile(nextProfile);

      // Listen for server-side updates on users/{uid} (quota & refreshed 5-min signed media URLs)
      const userDocUnsub = onSnapshot(doc(db, "users", uid), (docSnap) => {
        if (!docSnap.exists()) return;
        const stored = docSnap.data();
        const synced: UserProfile = {
          ...profileRef.current,
          storageUsedBytes: Math.max(0, Number(stored.storageUsedBytes ?? 0)),
          photoURL: String(stored.photoURL || profileRef.current.photoURL || ""),
          bannerURL: String(stored.bannerURL || profileRef.current.bannerURL || ""),
        };
        profileRef.current = synced;
        setProfile(synced);
      });

      // Sync authoritative quota + refresh 5-min signed profile URLs from Cloud Functions
      void fetchUserQuotaFromServer(functions).catch(() => undefined);

      // Attach live listeners on users/{uid}/files + root files + legacy vault_files collection
      let subFilesList: VaultFile[] = [];
      let rootFilesList: VaultFile[] = [];
      let legacyFilesList: VaultFile[] = [];
      let subFilesDenied = false;
      let rootFilesDenied = false;
      let legacyFilesDenied = false;

      const migrateMissingOwnership = (
        docId: string,
        data: DocumentData,
        source: "subcollection" | "root_files" | "legacy_root",
      ) => {
        if (migratedFileIdsRef.current.has(`${source}:${docId}`)) return;
        if (!data.ownerId || !data.userId || !data.categoryId) {
          migratedFileIdsRef.current.add(`${source}:${docId}`);
          void backfillFileOwnership({
            database: db,
            uid,
            fileId: docId,
            data,
            source,
          });
        }
      };

      const publishMergedFiles = () => {
        const merged = new Map<string, VaultFile>();
        legacyFilesList.forEach((f) => merged.set(f.id, f));
        rootFilesList.forEach((f) => merged.set(f.id, f));
        subFilesList.forEach((f) => merged.set(f.id, f));
        const combined = Array.from(merged.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
        allFilesRef.current = combined;
        setAllFiles(combined);
        setFilesLoading(false);
      };

      const filesPath = `users/${uid}/files`;
      const filesUnsub = onSnapshot(
        collection(db, "users", uid, "files"),
        (snapshot) => {
          subFilesDenied = false;
          subFilesList = snapshot.docs.map((d) => {
            const raw = d.data();
            migrateMissingOwnership(d.id, raw, "subcollection");
            return toVaultFile(d.id, raw, "subcollection");
          });
          publishMergedFiles();
        },
        (error) => {
          console.log("Files listener warning:", error);
          subFilesDenied = isPermissionDeniedError(error);
          setFilesLoading(false);
          if (subFilesDenied && rootFilesDenied && legacyFilesDenied) {
            handleFirestoreError(error, OperationType.LIST, filesPath);
          }
        },
      );

      const rootFilesUnsub = onSnapshot(
        query(collection(db, "files"), where("ownerId", "==", uid)),
        (snapshot) => {
          rootFilesDenied = false;
          rootFilesList = snapshot.docs.map((d) => {
            const raw = d.data();
            migrateMissingOwnership(d.id, raw, "root_files");
            return toVaultFile(d.id, raw, "root_files");
          });
          publishMergedFiles();
        },
        (error) => {
          console.log("Root files listener warning:", error);
          rootFilesDenied = isPermissionDeniedError(error);
          setFilesLoading(false);
        },
      );

      const legacyFilesUnsub = onSnapshot(
        query(collection(db, "vault_files"), where("userId", "==", uid)),
        (snapshot) => {
          legacyFilesDenied = false;
          legacyFilesList = snapshot.docs.map((d) => {
            const raw = d.data();
            migrateMissingOwnership(d.id, raw, "legacy_root");
            return toVaultFile(d.id, raw, "legacy_root");
          });
          publishMergedFiles();
        },
        (error) => {
          console.log("Legacy files listener warning:", error);
          legacyFilesDenied = isPermissionDeniedError(error);
          setFilesLoading(false);
          if (subFilesDenied && rootFilesDenied && legacyFilesDenied) {
            handleFirestoreError(error, OperationType.LIST, "vault_files");
          }
        },
      );

      let subFoldersList: VaultFolder[] = [];
      let legacyFoldersList: VaultFolder[] = [];
      let subFoldersDenied = false;
      let legacyFoldersDenied = false;

      const publishMergedFolders = () => {
        const merged = new Map<string, VaultFolder>();
        legacyFoldersList.forEach((f) => merged.set(f.id, f));
        subFoldersList.forEach((f) => merged.set(f.id, f));
        const combined = Array.from(merged.values()).sort((a, b) => a.createdAtMs - b.createdAtMs);
        setFolders(combined);
      };

      const foldersPath = `users/${uid}/folders`;
      const foldersUnsub = onSnapshot(
        query(collection(db, "users", uid, "folders"), where("userId", "==", uid)),
        (snapshot) => {
          subFoldersDenied = false;
          subFoldersList = snapshot.docs.map((d) => toVaultFolder(d.id, d.data(), "subcollection"));
          publishMergedFolders();
        },
        (error) => {
          subFoldersDenied = isPermissionDeniedError(error);
          if (subFoldersDenied && legacyFoldersDenied) {
            handleFirestoreError(error, OperationType.LIST, foldersPath);
          }
        },
      );

      const legacyFoldersUnsub = onSnapshot(
        query(collection(db, "vault_folders"), where("userId", "==", uid)),
        (snapshot) => {
          legacyFoldersDenied = false;
          legacyFoldersList = snapshot.docs.map((d) =>
            toVaultFolder(d.id, d.data(), "legacy_root"),
          );
          publishMergedFolders();
        },
        (error) => {
          legacyFoldersDenied = isPermissionDeniedError(error);
          if (subFoldersDenied && legacyFoldersDenied) {
            handleFirestoreError(error, OperationType.LIST, "vault_folders");
          }
        },
      );

      // Listen to recent activityLogs & notifications
      const logsUnsub = onSnapshot(
        query(
          collection(db, "users", uid, "activityLogs"),
          where("userId", "==", uid),
          orderBy("createdAt", "desc"),
          limit(25),
        ),
        (snapshot) => {
          setActivityLogs(snapshot.docs.map((d) => toActivityLog(d.id, d.data())));
        },
        () => undefined,
      );

      const notifsUnsub = onSnapshot(
        query(
          collection(db, "users", uid, "notifications"),
          where("userId", "==", uid),
          orderBy("createdAt", "desc"),
          limit(25),
        ),
        (snapshot) => {
          setNotifications(snapshot.docs.map((d) => toNotificationItem(d.id, d.data())));
        },
        () => undefined,
      );

      unsubsRef.current.push(
        userDocUnsub,
        filesUnsub,
        rootFilesUnsub,
        legacyFilesUnsub,
        foldersUnsub,
        legacyFoldersUnsub,
        logsUnsub,
        notifsUnsub,
      );
      return token === sessionToken.current;
    },
    [stopSession],
  );

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setAuthReady(true);
      return undefined;
    }
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (authOperationInProgress.current) return;
      if (nextUser) {
        setAuthReady(false);
        const verified = Boolean(nextUser.emailVerified);
        const ok = await startSession(nextUser);
        if (!ok) return;
        setEmailVerified(verified);
        setUser(nextUser);
        setAuthReady(true);
      } else {
        sessionToken.current++;
        stopSession();
        resetState();
        setUser(null);
        setAuthReady(true);
      }
    });
    return () => {
      unsubscribe();
      stopSession();
    };
  }, [resetState, startSession, stopSession]);

  // ---------- Authentication ----------
  const register = useCallback(
    async (email: string, password: string): Promise<{ emailVerified: boolean }> => {
      if (!isFirebaseConfigured) {
        throw new Error(
          "Firebase environment variables are not configured yet. Set VITE_FIREBASE_* in .env.",
        );
      }
      authOperationInProgress.current = true;
      try {
        const cleanEmail = email.trim().toLowerCase();
        const credential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        await sendVerificationSafely(credential.user);
        const verified = Boolean(credential.user.emailVerified);
        await startSession(credential.user);
        setEmailVerified(verified);
        setUser(credential.user);
        setAuthReady(true);
        return { emailVerified: verified };
      } catch (error: unknown) {
        throw new Error(getFirebaseErrorMessage(error));
      } finally {
        authOperationInProgress.current = false;
      }
    },
    [startSession],
  );

  const signIn = useCallback(
    async (email: string, password: string): Promise<{ emailVerified: boolean }> => {
      if (!isFirebaseConfigured) {
        throw new Error(
          "Firebase environment variables are not configured yet. Set VITE_FIREBASE_* in .env.",
        );
      }
      authOperationInProgress.current = true;
      try {
        const cleanEmail = email.trim().toLowerCase();
        const credential = await signInWithEmailAndPassword(auth, cleanEmail, password);
        const verified = Boolean(credential.user.emailVerified);
        await startSession(credential.user);
        setEmailVerified(verified);
        setUser(credential.user);
        setAuthReady(true);
        if (verified) {
          void logVaultActivity({
            action: "login",
            details: "Signed in with Email & Password",
            functions,
          }).catch(() => undefined);
        }
        return { emailVerified: verified };
      } catch (error: unknown) {
        throw new Error(getFirebaseErrorMessage(error));
      } finally {
        authOperationInProgress.current = false;
      }
    },
    [startSession],
  );

  const signInWithGoogle = useCallback(async () => {
    if (!isFirebaseConfigured) {
      throw new Error(
        "Firebase environment variables are not configured yet. Set VITE_FIREBASE_* in .env.",
      );
    }
    authOperationInProgress.current = true;
    try {
      const credential = await signInWithPopup(auth, googleProvider);
      const verified = Boolean(credential.user.emailVerified);
      await startSession(credential.user);
      setEmailVerified(verified);
      setUser(credential.user);
      setAuthReady(true);
      if (verified) {
        void logVaultActivity({
          action: "login",
          details: "Signed in with Google",
          functions,
        }).catch(() => undefined);
      }
    } catch (error: unknown) {
      throw new Error(getFirebaseErrorMessage(error));
    } finally {
      authOperationInProgress.current = false;
    }
  }, [startSession]);

  const resendVerificationEmail = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) throw new Error("Sign in required before requesting verification email.");
    try {
      await sendVerificationSafely(current);
    } catch (error: unknown) {
      throw new Error(getFirebaseErrorMessage(error));
    }
  }, []);

  const refreshEmailVerification = useCallback(async (): Promise<boolean> => {
    const current = auth.currentUser;
    if (!current) {
      setEmailVerified(false);
      return false;
    }
    authOperationInProgress.current = true;
    try {
      await current.reload();
      const freshUser = auth.currentUser ?? current;
      const verified = Boolean(freshUser.emailVerified);
      setEmailVerified(verified);
      if (verified) {
        await freshUser.getIdToken(true);
        await startSession(freshUser);
        setUser(freshUser);
        setAuthReady(true);
        void logVaultActivity({
          action: "email_verified",
          details: "Email address verified",
          functions,
        }).catch(() => undefined);
        return true;
      }
      return false;
    } finally {
      authOperationInProgress.current = false;
    }
  }, [startSession]);

  const signOut = useCallback(async () => {
    authOperationInProgress.current = true;
    try {
      if (pendingMediaUploads.current.size > 0) {
        await Promise.allSettled(Array.from(pendingMediaUploads.current));
      }
      await persistProfileNow();
      sessionToken.current++;
      stopSession();
      if (isFirebaseConfigured) {
        await firebaseSignOut(auth);
      }
      resetState();
      setUser(null);
    } catch (error: unknown) {
      throw new Error(getFirebaseErrorMessage(error));
    } finally {
      authOperationInProgress.current = false;
    }
  }, [persistProfileNow, resetState, stopSession]);

  const deleteAccountPermanently = useCallback(
    async (options?: { password?: string }) => {
      const currentUser = auth.currentUser;
      const uid = currentUser?.uid || uidRef.current;
      if (!currentUser || !uid) {
        throw new Error("Please login");
      }

      authOperationInProgress.current = true;
      try {
        if (profileTimer.current) {
          clearTimeout(profileTimer.current);
          profileTimer.current = null;
        }
        if (pendingMediaUploads.current.size > 0) {
          await Promise.allSettled(Array.from(pendingMediaUploads.current));
        }

        const hasGoogle = currentUser.providerData.some((p) => p.providerId === "google.com");
        const hasPassword = currentUser.providerData.some((p) => p.providerId === "password");
        const lastSignInMs = currentUser.metadata?.lastSignInTime
          ? Date.parse(currentUser.metadata.lastSignInTime)
          : NaN;
        const isStaleSession =
          Number.isFinite(lastSignInMs) && Date.now() - lastSignInMs > 5 * 60 * 1000;

        if (options?.password && currentUser.email) {
          const cred = EmailAuthProvider.credential(currentUser.email, options.password);
          await reauthenticateWithCredential(currentUser, cred);
        } else if (isStaleSession) {
          if (hasGoogle && !hasPassword) {
            await reauthenticateWithPopup(currentUser, googleProvider);
          } else if (hasPassword && !hasGoogle) {
            throw new Error("REAUTH_REQUIRED_PASSWORD");
          }
        }

        sessionToken.current++;
        stopSession();

        await deleteAllUserDataFromVault({ db, uid });

        try {
          localStorage.removeItem("provault_code");
          localStorage.removeItem("provault_lang");
          localStorage.removeItem("provault_editor_meta");
          localStorage.removeItem("provault_terminal_cleared");
        } catch {
          // Ignore storage errors
        }

        try {
          await deleteUser(currentUser);
        } catch (delErr: unknown) {
          const code =
            typeof delErr === "object" && delErr !== null && "code" in delErr
              ? String((delErr as { code: unknown }).code)
              : "";
          if (code === "auth/requires-recent-login") {
            if (hasGoogle) {
              await reauthenticateWithPopup(currentUser, googleProvider);
              await deleteUser(currentUser);
            } else {
              throw new Error("REAUTH_REQUIRED_PASSWORD");
            }
          } else {
            throw delErr;
          }
        }

        await firebaseSignOut(auth).catch(() => undefined);
        resetState();
        setUser(null);
        setAuthReady(true);
      } catch (error: unknown) {
        if (error instanceof Error && error.message === "REAUTH_REQUIRED_PASSWORD") {
          throw error;
        }
        const code =
          typeof error === "object" && error !== null && "code" in error
            ? String((error as { code: unknown }).code)
            : "";
        if (code === "auth/wrong-password" || code === "auth/invalid-credential") {
          throw new Error("Incorrect password. Please enter your account password to finish deletion.");
        }
        throw new Error(getFirebaseErrorMessage(error));
      } finally {
        authOperationInProgress.current = false;
      }
    },
    [resetState, stopSession],
  );

  const resetPassword = useCallback(async (email: string) => {
    if (!isFirebaseConfigured) {
      throw new Error("Firebase environment variables are not configured yet.");
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error("Please enter a valid email address to receive a password reset link.");
    }
    try {
      auth.useDeviceLanguage();
      try {
        await sendPasswordResetEmail(auth, cleanEmail, {
          url: window.location.origin,
          handleCodeInApp: false,
        });
      } catch (continueErr: unknown) {
        const code =
          typeof continueErr === "object" && continueErr !== null && "code" in continueErr
            ? String((continueErr as { code: unknown }).code)
            : "";
        if (
          code === "auth/unauthorized-continue-uri" ||
          code === "auth/invalid-continue-uri" ||
          code === "auth/missing-continue-uri"
        ) {
          await sendPasswordResetEmail(auth, cleanEmail);
        } else {
          throw continueErr;
        }
      }
    } catch (error: unknown) {
      throw new Error(getFirebaseErrorMessage(error));
    }
  }, []);

  // ---------- Profile & Private Photo/Banner Media ----------
  const updateProfile = useCallback(
    (updates: Partial<UserProfile>) => {
      const next: UserProfile = { ...profileRef.current, ...updates };
      profileRef.current = next;
      setProfile(next);

      if (updates.isProfileCompleted !== undefined) {
        void persistProfileNow(next);
      } else {
        if (profileTimer.current) clearTimeout(profileTimer.current);
        profileTimer.current = setTimeout(() => void persistProfileNow(), 500);
      }
    },
    [persistProfileNow],
  );

  const saveProfileImmediate = useCallback(
    async (updates?: Partial<UserProfile>) => {
      const next: UserProfile = updates
        ? { ...profileRef.current, ...updates }
        : profileRef.current;
      profileRef.current = next;
      setProfile(next);
      await persistProfileNow(next);
    },
    [persistProfileNow],
  );

  const uploadProfileImageFile = useCallback(
    async (field: "photoURL" | "bannerURL", file: File) => {
      const uid = uidRef.current;
      if (!uid || !auth.currentUser?.emailVerified) {
        throw new Error("Verified sign-in is required to update profile images.");
      }

      setMediaUploadingField(field);
      setMediaUploadProgress(10);

      const task = (async () => {
        try {
          const { dataUrl, blob } =
            field === "photoURL"
              ? await compressImageToCover(file, 400, 400, 0.84)
              : await compressImageToCover(file, 1584, 396, 0.84);

          const optimistic = { ...profileRef.current, [field]: dataUrl };
          profileRef.current = optimistic;
          setProfile(optimistic);

          const savedUrl = await saveProfileMediaPermanent({
            auth,
            uid,
            field,
            blob,
            functions,
            onProgress: (pct) => setMediaUploadProgress(pct),
          });

          if (uidRef.current === uid) {
            const finalized = { ...profileRef.current, [field]: savedUrl };
            profileRef.current = finalized;
            setProfile(finalized);
          }
        } finally {
          setMediaUploadingField(null);
          setMediaUploadProgress(0);
        }
      })();

      pendingMediaUploads.current.add(task);
      try {
        await task;
      } finally {
        pendingMediaUploads.current.delete(task);
      }
    },
    [],
  );

  const saveCroppedBanner = useCallback(async (blob: Blob, dataUrl: string) => {
    const uid = uidRef.current;
    if (!uid || !auth.currentUser?.emailVerified) {
      throw new Error("Verified sign-in is required to update profile banner.");
    }

    setMediaUploadingField("bannerURL");
    setMediaUploadProgress(15);

    const task = (async () => {
      try {
        const optimistic = { ...profileRef.current, bannerURL: dataUrl };
        profileRef.current = optimistic;
        setProfile(optimistic);

        const savedUrl = await saveProfileMediaPermanent({
          auth,
          uid,
          field: "bannerURL",
          blob,
          functions,
          onProgress: (pct) => setMediaUploadProgress(pct),
        });

        if (uidRef.current === uid) {
          const finalized = { ...profileRef.current, bannerURL: savedUrl };
          profileRef.current = finalized;
          setProfile(finalized);
        }
      } finally {
        setMediaUploadingField(null);
        setMediaUploadProgress(0);
      }
    })();

    pendingMediaUploads.current.add(task);
    try {
      await task;
    } finally {
      pendingMediaUploads.current.delete(task);
    }
  }, []);

  const addSkill = useCallback(
    (skill: string) => {
      const trimmed = skill.trim().slice(0, 80);
      if (!trimmed) return;
      const current = profileRef.current;
      if (current.skills.length >= 50) return;
      if (current.skills.some((item) => item.toLowerCase() === trimmed.toLowerCase())) return;
      updateProfile({ skills: [...current.skills, trimmed] });
    },
    [updateProfile],
  );

  const removeSkill = useCallback(
    (skill: string) => {
      updateProfile({ skills: profileRef.current.skills.filter((item) => item !== skill) });
    },
    [updateProfile],
  );

  // ---------- Custom Folders (users/{uid}/folders) ----------
  const createFolder = useCallback(
    async (name: string, colorHex: string): Promise<VaultFolder | null> => {
      const uid = uidRef.current;
      const trimmed = name.trim().slice(0, 100);
      if (!uid || !trimmed) return null;
      const validHex = /^#[0-9a-fA-F]{3,8}$/.test(colorHex) ? colorHex : "#2563EB";
      const folderRef = doc(collection(db, "users", uid, "folders"));
      const folderPath = `users/${uid}/folders/${folderRef.id}`;
      const payload = {
        userId: uid,
        name: trimmed,
        colorHex: validHex,
        allowedFormats: [...ALL_VAULT_FORMATS],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      try {
        await setDoc(folderRef, payload);
        return {
          id: folderRef.id,
          userId: uid,
          name: trimmed,
          colorHex: validHex,
          createdAtMs: Date.now(),
          allowedFormats: [...ALL_VAULT_FORMATS],
          collectionSource: "subcollection",
        };
      } catch (error: unknown) {
        if (isPermissionDeniedError(error)) {
          handleFirestoreError(error, OperationType.CREATE, folderPath);
        }
        throw error;
      }
    },
    [],
  );

  const renameFolder = useCallback(
    async (folderId: string, name: string, colorHex: string) => {
      const uid = uidRef.current;
      const trimmed = name.trim().slice(0, 100);
      if (!uid || !folderId || !trimmed) {
        throw new Error("Enter a valid folder name.");
      }
      const validHex = /^#[0-9a-fA-F]{3,8}$/.test(colorHex) ? colorHex : "#2563EB";
      const targetFolder = folders.find((f) => f.id === folderId);
      const isLegacyFolder = targetFolder?.collectionSource === "legacy_root";
      const folderPath = isLegacyFolder
        ? `vault_folders/${folderId}`
        : `users/${uid}/folders/${folderId}`;
      const ref = isLegacyFolder
        ? doc(db, "vault_folders", folderId)
        : doc(db, "users", uid, "folders", folderId);
      try {
        await updateDoc(ref, {
          name: trimmed,
          colorHex: validHex,
          updatedAt: serverTimestamp(),
        });
      } catch (error: unknown) {
        if (isPermissionDeniedError(error)) {
          handleFirestoreError(error, OperationType.UPDATE, folderPath);
        }
        throw error;
      }
    },
    [folders],
  );

  const deleteFolder = useCallback(
    async (folderId: string) => {
      const uid = uidRef.current;
      if (!uid) return;
      const targetFolder = folders.find((f) => f.id === folderId);
      const isLegacyFolder = targetFolder?.collectionSource === "legacy_root";
      const folderPath = isLegacyFolder
        ? `vault_folders/${folderId}`
        : `users/${uid}/folders/${folderId}`;
      try {
        const batch = writeBatch(db);
        if (isLegacyFolder) {
          batch.delete(doc(db, "vault_folders", folderId));
        } else {
          batch.delete(doc(db, "users", uid, "folders", folderId));
        }
        allFilesRef.current
          .filter((file) => file.folderId === folderId)
          .forEach((file) => {
            const fDoc =
              file.collectionSource === "legacy_root"
                ? doc(db, "vault_files", file.id)
                : doc(db, "users", uid, "files", file.id);
            batch.update(fDoc, {
              folderId: "",
              updatedAt: serverTimestamp(),
            });
          });
        await batch.commit();
      } catch (error: unknown) {
        if (isPermissionDeniedError(error)) {
          handleFirestoreError(error, OperationType.DELETE, folderPath);
        }
        throw error;
      }
    },
    [folders],
  );

  // ---------- Vault Files (Direct Firestore Owner-Scoped Storage + Cloudinary) ----------
  const uploadDeviceFile = useCallback(
    async ({
      file,
      customName,
      category,
      folderId = "",
      onProgress,
    }: {
      file: File;
      customName?: string;
      category: VaultCategoryId;
      folderId?: string;
      onProgress?: (pct: number) => void;
    }) => {
      let currentUser;
      try {
        currentUser = await ensureFreshAuthSession();
      } catch (authErr: unknown) {
        throw new Error(sanitizeUserErrorMessage(authErr, "Please login"));
      }
      const uid = uidRef.current || currentUser?.uid;
      if (!uid || !currentUser) {
        throw new Error("Please login");
      }
      try {
        await uploadDeviceFileToVault({
          uid,
          file,
          customName,
          category,
          folderId,
          existingFiles: allFilesRef.current,
          functions,
          onProgress,
        });
      } catch (error: unknown) {
        console.log("Upload device file failed:", error);
        throw new Error(sanitizeUserErrorMessage(error, "Upload could not be completed. Please try again."));
      }
    },
    [],
  );

  const importGithubUrl = useCallback(
    async ({
      githubUrl,
      customName,
      category = "links",
      folderId = "",
      onProgress,
    }: {
      githubUrl: string;
      customName?: string;
      category?: VaultCategoryId;
      folderId?: string;
      onProgress?: (pct: number) => void;
    }) => {
      let currentUser;
      try {
        currentUser = await ensureFreshAuthSession();
      } catch (authErr: unknown) {
        throw new Error(sanitizeUserErrorMessage(authErr, "Please login"));
      }
      const uid = uidRef.current || currentUser?.uid;
      if (!uid || !currentUser) {
        throw new Error("Please login");
      }
      try {
        await importGithubUrlToVault({
          uid,
          githubUrl,
          customName,
          category,
          folderId,
          existingFiles: allFilesRef.current,
          functions,
          onProgress,
        });
      } catch (error: unknown) {
        console.log("GitHub import failed:", error);
        throw new Error(sanitizeUserErrorMessage(error, "Upload could not be completed. Please try again."));
      }
    },
    [],
  );

  const loadCodeContent = useCallback(async (file: VaultFile): Promise<string> => {
    const uid = uidRef.current || auth.currentUser?.uid;
    if (!uid) throw new Error("Please login");
    return await loadCodeFileContent({ db, uid, file, functions });
  }, []);

  const saveCodeFile = useCallback(
    async ({
      existingFile = null,
      fileName,
      extension,
      code,
      folderId = "",
      onProgress,
    }: {
      existingFile?: VaultFile | null;
      fileName: string;
      extension: string;
      code: string;
      folderId?: string;
      onProgress?: (pct: number) => void;
    }) => {
      const currentUser = auth.currentUser;
      const uid = uidRef.current || currentUser?.uid;
      if (!uid || !currentUser) {
        throw new Error("Please login");
      }
      try {
        return await saveCodeFileToVault({
          uid,
          existingFile,
          fileName,
          extension,
          code,
          folderId,
          existingFiles: allFilesRef.current,
          functions,
          onProgress,
        });
      } catch (error: unknown) {
        console.log("Save code file failed:", error);
        throw new Error(sanitizeUserErrorMessage(error, "Upload could not be completed. Please try again."));
      }
    },
    [],
  );

  const renameFile = useCallback(async (file: VaultFile, newName: string) => {
    const uid = uidRef.current;
    if (!uid) throw new Error("Sign in required.");
    try {
      await renameFileInVault({
        db,
        uid,
        file,
        newName,
        inferCategory: inferCategoryFromExtension,
      });
      void logVaultActivity({
        action: "rename_file",
        targetId: file.id,
        targetName: newName,
        details: `Renamed from ${file.name}`,
        functions,
      }).catch(() => undefined);
    } catch (error: unknown) {
      if (isPermissionDeniedError(error)) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/files/${file.id}`);
      }
      throw error;
    }
  }, []);

  const moveFileToFolder = useCallback(
    async (file: VaultFile, folderId: string) => {
      const uid = uidRef.current;
      if (!uid) throw new Error("Sign in required.");
      try {
        await moveFileToFolderInVault({ db, uid, file, folderId });
        const folderName = folders.find((f) => f.id === folderId)?.name || "Unfiled";
        void logVaultActivity({
          action: "move_file",
          targetId: file.id,
          targetName: file.name,
          details: `Moved to ${folderId ? folderName : "Unfiled"}`,
          functions,
        }).catch(() => undefined);
      } catch (error: unknown) {
        if (isPermissionDeniedError(error)) {
          handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/files/${file.id}`);
        }
        throw error;
      }
    },
    [folders],
  );

  const toggleStarFile = useCallback(async (file: VaultFile) => {
    const uid = uidRef.current;
    if (!uid) throw new Error("Sign in required.");
    try {
      await toggleFileStarInVault({
        db,
        uid,
        file,
        isStarred: !file.isStarred,
      });
    } catch (error: unknown) {
      if (isPermissionDeniedError(error)) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/files/${file.id}`);
      }
      throw error;
    }
  }, []);

  const downloadFile = useCallback(async (file: VaultFile) => {
    const uid = uidRef.current;
    if (!uid) throw new Error("Sign in required.");
    const result = await resolveVaultFileDownload({ db, uid, file, functions });
    if (result.type === "external-url") {
      openExternalLinkSafe(result.url);
    } else if (result.type === "data-url") {
      downloadDataUrl(result.dataUrl, result.fileName);
    } else {
      downloadBlob(result.blob, result.fileName);
    }
  }, []);

  const downloadFilesAsZip = useCallback(
    async (targetFiles: VaultFile[], zipName = "provault-files.zip") => {
      const uid = uidRef.current;
      if (!uid) throw new Error("Sign in required.");
      if (!targetFiles.length) throw new Error("Select at least one file to download.");

      const MAX_ZIP_BYTES = 250 * 1024 * 1024;
      const totalBytes = targetFiles.reduce(
        (sum, file) => sum + Math.max(0, Number(file.sizeBytes) || 0),
        0,
      );
      if (totalBytes > MAX_ZIP_BYTES) {
        throw new Error(
          "Selected files exceed the 250 MB ZIP download limit. Please select fewer files and download in smaller batches.",
        );
      }

      const zip = new JSZip();
      const usedNames = new Map<string, number>();

      const uniqueName = (rawName: string) => {
        const clean = sanitizeVaultFileName(rawName);
        const count = usedNames.get(clean) ?? 0;
        usedNames.set(clean, count + 1);
        if (count === 0) return clean;
        const dotIdx = clean.lastIndexOf(".");
        if (dotIdx > 0) {
          return `${clean.slice(0, dotIdx)} (${count})${clean.slice(dotIdx)}`;
        }
        return `${clean} (${count})`;
      };

      for (const file of targetFiles) {
        if (file.category === "links" || file.extension.toLowerCase() === "link") {
          const entryName = uniqueName(`${file.name}.url.txt`);
          zip.file(entryName, `${file.name}\n${file.downloadUrl || ""}\n`);
          continue;
        }
        const resolved = await resolveVaultFileDownload({ db, uid, file, functions });
        const entryName = uniqueName(file.name);
        if (resolved.type === "external-url") {
          const res = await fetch(resolved.url);
          if (!res.ok) throw new Error(`Could not fetch "${file.name}" for ZIP archive.`);
          zip.file(entryName, await res.arrayBuffer());
        } else if (resolved.type === "data-url") {
          const blob = dataUrlToBlob(resolved.dataUrl, file.mimeType || "application/octet-stream");
          zip.file(entryName, await blob.arrayBuffer());
        } else {
          zip.file(entryName, await resolved.blob.arrayBuffer());
        }
      }

      const finalZipName = zipName.toLowerCase().endsWith(".zip") ? zipName : `${zipName}.zip`;
      const zipBlob = await zip.generateAsync({ type: "blob" });
      downloadBlob(zipBlob, sanitizeVaultFileName(finalZipName));
    },
    [],
  );

  const getTemporaryShareLink = useCallback(async (file: VaultFile): Promise<string> => {
    const uid = uidRef.current;
    if (!uid) throw new Error("Sign in required.");
    return await getSignedFileUrl({ file, mode: "preview", functions });
  }, []);

  const resolvePreviewData = useCallback(async (file: VaultFile) => {
    const uid = uidRef.current;
    if (!uid) throw new Error("Sign in required.");
    return await resolveVaultFilePreview({ db, uid, file, functions });
  }, []);

  // Moves to 30-day Trash via Cloud Function `deleteFile`
  const deleteFile = useCallback(async (file: VaultFile) => {
    const uid = uidRef.current;
    if (!uid) return;
    await deleteFileFromVault({ uid, file, action: "trash", functions });
  }, []);

  const restoreFile = useCallback(async (file: VaultFile) => {
    const uid = uidRef.current;
    if (!uid) return;
    await deleteFileFromVault({ uid, file, action: "restore", functions });
  }, []);

  const permanentlyDeleteFile = useCallback(async (file: VaultFile) => {
    const uid = uidRef.current;
    if (!uid) return;
    await deleteFileFromVault({ uid, file, action: "permanent", functions });
  }, []);

  const emptyTrash = useCallback(async () => {
    const uid = uidRef.current;
    if (!uid) return;
    const targets = allFilesRef.current.filter((f) => f.isDeleted || f.status === "trashed");
    for (const file of targets) {
      await deleteFileFromVault({ uid, file, action: "permanent", functions });
    }
  }, []);

  const markNotificationRead = useCallback(async (notificationId: string) => {
    const uid = uidRef.current;
    if (!uid || !notificationId) return;
    await updateDoc(doc(db, "users", uid, "notifications", notificationId), {
      read: true,
    });
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    const uid = uidRef.current;
    if (!uid) return;
    const unread = notifications.filter((n) => !n.read);
    if (unread.length === 0) return;
    const batch = writeBatch(db);
    unread.forEach((n) => {
      batch.update(doc(db, "users", uid, "notifications", n.id), { read: true });
    });
    await batch.commit();
  }, [notifications]);

  const value = useMemo<AppContextValue>(
    () => ({
      user,
      emailVerified,
      authReady,
      filesLoading,
      profile,
      files,
      trashedFiles,
      folders,
      activityLogs,
      notifications,
      quota,
      mediaUploadingField,
      mediaUploadProgress,
      statusMessage,
      setStatusMessage,
      previewFile,
      setPreviewFile,
      resolvePreviewData,
      register,
      signIn,
      signInWithGoogle,
      signOut,
      deleteAccountPermanently,
      resetPassword,
      resendVerificationEmail,
      refreshEmailVerification,
      updateProfile,
      saveProfileImmediate,
      uploadProfileImageFile,
      saveCroppedBanner,
      addSkill,
      removeSkill,
      createFolder,
      renameFolder,
      deleteFolder,
      uploadDeviceFile,
      importGithubUrl,
      loadCodeContent,
      saveCodeFile,
      renameFile,
      moveFileToFolder,
      toggleStarFile,
      downloadFile,
      downloadFilesAsZip,
      getTemporaryShareLink,
      deleteFile,
      restoreFile,
      permanentlyDeleteFile,
      emptyTrash,
      markNotificationRead,
      markAllNotificationsRead,
      refreshQuotaFromServer,
    }),
    [
      user,
      emailVerified,
      authReady,
      filesLoading,
      profile,
      files,
      trashedFiles,
      folders,
      activityLogs,
      notifications,
      quota,
      mediaUploadingField,
      mediaUploadProgress,
      statusMessage,
      previewFile,
      resolvePreviewData,
      register,
      signIn,
      signInWithGoogle,
      signOut,
      deleteAccountPermanently,
      resetPassword,
      resendVerificationEmail,
      refreshEmailVerification,
      updateProfile,
      saveProfileImmediate,
      uploadProfileImageFile,
      saveCroppedBanner,
      addSkill,
      removeSkill,
      createFolder,
      renameFolder,
      deleteFolder,
      uploadDeviceFile,
      importGithubUrl,
      loadCodeContent,
      saveCodeFile,
      renameFile,
      moveFileToFolder,
      toggleStarFile,
      downloadFile,
      downloadFilesAsZip,
      getTemporaryShareLink,
      deleteFile,
      restoreFile,
      permanentlyDeleteFile,
      emptyTrash,
      markNotificationRead,
      markAllNotificationsRead,
      refreshQuotaFromServer,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error("useApp must be used inside AppProvider.");
  return context;
}
