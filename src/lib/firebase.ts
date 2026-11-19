import { getApp, getApps, initializeApp, type FirebaseApp, type FirebaseOptions } from "firebase/app";
import { initializeAppCheck, ReCaptchaV3Provider } from "firebase/app-check";
import { GoogleAuthProvider, getAuth, type Auth } from "firebase/auth";
import { doc, getDocFromServer, getFirestore, type Firestore } from "firebase/firestore";
import { getFunctions, type Functions } from "firebase/functions";
import firebaseAppletConfig from "../../firebase-applet-config.json";

function clean(value: unknown): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (
    !trimmed ||
    trimmed === "undefined" ||
    trimmed === "null" ||
    trimmed.startsWith("YOUR_NEW_") ||
    trimmed.startsWith("YOUR_")
  ) {
    return "";
  }
  return trimmed;
}

const rawProjectId =
  clean(import.meta.env.VITE_FIREBASE_PROJECT_ID) || clean(firebaseAppletConfig.projectId);
const rawApiKey =
  clean(import.meta.env.VITE_FIREBASE_API_KEY) || clean(firebaseAppletConfig.apiKey);
const rawAuthDomain =
  clean(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN) || clean(firebaseAppletConfig.authDomain);
const rawStorageBucket =
  clean(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET) || clean(firebaseAppletConfig.storageBucket);
const rawMessagingSenderId =
  clean(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID) ||
  clean(firebaseAppletConfig.messagingSenderId);
const rawAppId = clean(import.meta.env.VITE_FIREBASE_APP_ID) || clean(firebaseAppletConfig.appId);
const rawDatabaseId =
  clean(import.meta.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID) ||
  clean(import.meta.env.VITE_FIREBASE_DATABASE_ID) ||
  clean(firebaseAppletConfig.firestoreDatabaseId);
const rawFunctionsRegion = clean(import.meta.env.VITE_FIREBASE_FUNCTIONS_REGION) || "us-central1";
const rawAppCheckSiteKey =
  clean(import.meta.env.VITE_FIREBASE_APP_CHECK_SITE_KEY) ||
  clean(firebaseAppletConfig.recaptchaSiteKey);

export const isFirebaseConfigured =
  Boolean(rawProjectId) &&
  Boolean(rawApiKey) &&
  Boolean(rawAuthDomain) &&
  Boolean(rawAppId);

export const FIREBASE_CONFIG = {
  projectId: rawProjectId,
  apiKey: rawApiKey,
  authDomain: rawAuthDomain,
  storageBucket: rawStorageBucket,
  messagingSenderId: rawMessagingSenderId,
  appId: rawAppId,
  firestoreDatabaseId: rawDatabaseId,
  functionsRegion: rawFunctionsRegion,
} as const;

const firebaseConfig: FirebaseOptions = {
  projectId: FIREBASE_CONFIG.projectId,
  apiKey: FIREBASE_CONFIG.apiKey,
  authDomain: FIREBASE_CONFIG.authDomain,
  storageBucket: FIREBASE_CONFIG.storageBucket,
  messagingSenderId: FIREBASE_CONFIG.messagingSenderId,
  appId: FIREBASE_CONFIG.appId,
};

let app: FirebaseApp | null = null;
let dbInstance: Firestore | null = null;
let authInstance: Auth | null = null;
let functionsInstance: Functions | null = null;

if (isFirebaseConfigured) {
  app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

  // TODO: Set ENFORCE_APP_CHECK=true after enabling App Check in Firebase Console before production.
  // Initialize Firebase App Check cleanly when a valid reCAPTCHA v3 site key is configured
  if (typeof window !== "undefined" && rawAppCheckSiteKey) {
    try {
      initializeAppCheck(app, {
        provider: new ReCaptchaV3Provider(rawAppCheckSiteKey),
        isTokenAutoRefreshEnabled: true,
      });
    } catch (err) {
      console.warn("Firebase App Check initialization skipped:", err);
    }
  }

  dbInstance = FIREBASE_CONFIG.firestoreDatabaseId
    ? getFirestore(app, FIREBASE_CONFIG.firestoreDatabaseId)
    : getFirestore(app);
  authInstance = getAuth(app);
  authInstance.useDeviceLanguage();
  functionsInstance = getFunctions(app, FIREBASE_CONFIG.functionsRegion);
}

export const db = dbInstance as Firestore;
export const auth = authInstance as Auth;
export const functions = functionsInstance as Functions;

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

// Connectivity check when valid Firebase environment variables are present
async function testConnection() {
  if (!isFirebaseConfigured || !dbInstance) return;
  try {
    await getDocFromServer(doc(dbInstance, "test", "connection"));
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.error("Please check your Firebase configuration.");
    }
  }
}
void testConnection();

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: authInstance?.currentUser?.uid,
      email: authInstance?.currentUser?.email,
      emailVerified: authInstance?.currentUser?.emailVerified,
      isAnonymous: authInstance?.currentUser?.isAnonymous,
      tenantId: authInstance?.currentUser?.tenantId,
      providerInfo:
        authInstance?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error:", errInfo);
  if (!authInstance?.currentUser) {
    throw new Error("Please login");
  }
  throw new Error("Upload could not be completed, please login again and try");
}

export function sanitizeUserErrorMessage(
  error: unknown,
  fallback = "Upload could not be completed, please login again and try",
): string {
  const raw = error instanceof Error ? error.message : String(error ?? "");
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  if (trimmed === "Please login") return "Please login";
  if (
    trimmed.includes("authInfo") ||
    trimmed.includes("userId") ||
    trimmed.includes("providerInfo") ||
    trimmed.includes("Missing or insufficient permissions") ||
    trimmed.includes("permission-denied") ||
    (trimmed.startsWith("{") && trimmed.endsWith("}"))
  ) {
    return fallback;
  }
  return trimmed;
}

export function getFirebaseErrorMessage(error: unknown): string {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code: unknown }).code)
      : "";

  const messages: Record<string, string> = {
    "auth/invalid-api-key":
      "Firebase environment variables are not configured yet. Add your keys to .env or Vercel Environment Variables.",
    "auth/invalid-email": "Please enter a valid email address.",
    "auth/missing-email": "Enter your account email address first.",
    "auth/invalid-credential": "Incorrect email or password. Please verify and try again.",
    "auth/user-not-found": "No ProVault account exists with this email address.",
    "auth/wrong-password": "Incorrect password. Use Forgot Password if you need to reset it.",
    "auth/email-already-in-use": "An account already exists with this email. Sign in instead.",
    "auth/weak-password": "Password must be at least 6 characters long.",
    "auth/too-many-requests": "Too many attempts. Please wait a minute before trying again.",
    "auth/network-request-failed": "Network error. Check your internet connection and retry.",
    "auth/popup-closed-by-user": "Sign-in window was closed before completing authentication.",
    "auth/operation-not-allowed":
      "Email/Password sign-in is not enabled yet in Firebase Console (Authentication -> Sign-in method -> Enable Email/Password), or use Continue with Google below.",
    "auth/unauthorized-domain":
      "This domain is not yet authorized in Firebase Console (Authentication -> Settings -> Authorized domains).",
    "functions/unauthenticated": "Please login",
    "functions/permission-denied": "Upload could not be completed, please login again and try",
    "functions/resource-exhausted":
      "Storage quota or rate limit exceeded. Please wait or free up space in Trash.",
    "functions/failed-precondition":
      "Request could not be completed. Please try again later.",
  };

  if (messages[code]) return messages[code];
  if (error instanceof Error && error.message) {
    return sanitizeUserErrorMessage(error, "Request could not be completed. Please try again.");
  }
  return "Request could not be completed. Please try again.";
}
