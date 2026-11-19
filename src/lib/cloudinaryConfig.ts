export const MAX_FILE_SIZE_BYTES = 60 * 1024 * 1024; // 60 MB max across ALL tabs
export const MAX_USER_QUOTA_BYTES = 15 * 1024 * 1024 * 1024; // 15 GB server-side quota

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

export function isPlaceholderCredential(value: string): boolean {
  const trimmed = value.trim();
  return (
    !trimmed ||
    trimmed === "undefined" ||
    trimmed === "null" ||
    trimmed.startsWith("YOUR_NEW_") ||
    trimmed.startsWith("YOUR_")
  );
}

export const CLOUDINARY_UNSIGNED_PRESET =
  clean(import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET) || "provault_unsigned";

export const CLOUDINARY_CLOUD_NAME = clean(import.meta.env.VITE_CLOUDINARY_CLOUD_NAME);
export const CLOUDINARY_API_KEY = clean(import.meta.env.VITE_CLOUDINARY_API_KEY);

export const isCloudinaryClientConfigured = Boolean(CLOUDINARY_CLOUD_NAME);
