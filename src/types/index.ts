export type Gender = "" | "Male" | "Female" | "Others";

export const MAX_FILE_SIZE_BYTES = 60 * 1024 * 1024; // 60 MB max across ALL tabs
export const MAX_USER_QUOTA_BYTES = 15 * 1024 * 1024 * 1024; // 15 GB server-side quota
export const TRASH_RETENTION_DAYS = 30;

export type VaultCategoryId =
  | "documents"
  | "certificates"
  | "spreadsheets"
  | "presentations"
  | "code"
  | "design"
  | "database"
  | "media"
  | "links"
  | "autocad"
  | "storage";

export interface VaultCategory {
  id: VaultCategoryId;
  title: string;
  subtitle: string;
  formats: string[];
  infoDescription: string;
}

/**
 * Single Source of Truth for all 11 ProVault categories, their (i) info modal formats,
 * dynamic <input accept="..."> attributes, drag-and-drop/file-picker validation, and URL validation.
 */
export const VAULT_CATEGORIES: VaultCategory[] = [
  {
    id: "documents",
    title: "Document Files",
    subtitle: "Documents & PDFs",
    formats: [".pdf", ".docx", ".doc", ".txt", ".md"],
    infoDescription:
      "Store general study notes, PDF textbooks, Word documents, plain text files, and Markdown documentation.",
  },
  {
    id: "certificates",
    title: "Certificates",
    subtitle: "Credentials & Badges",
    formats: [".pdf", ".jpg", ".jpeg", ".png"],
    infoDescription:
      "Store course completion certificates, hackathon awards, internship letters, and verified achievement badges.",
  },
  {
    id: "spreadsheets",
    title: "Spreadsheets",
    subtitle: "Sheets & CSV Data",
    formats: [".xlsx", ".xls", ".csv"],
    infoDescription:
      "Store Excel workbooks, tabular financial or lab sheets, and comma-separated CSV datasets.",
  },
  {
    id: "presentations",
    title: "Presentations",
    subtitle: "Slides & Decks",
    formats: [".pptx", ".ppt", ".pdf"],
    infoDescription:
      "Store PowerPoint slide decks, seminar presentations, project pitch decks, and exported slide PDFs.",
  },
  {
    id: "code",
    title: "Code Files",
    subtitle: "HTML, Python, Java, C, C++, JS",
    formats: [".html", ".py", ".java", ".c", ".cpp", ".js", ".css", ".ts", ".ipynb", ".zip"],
    infoDescription:
      "Store source code files, web stylesheets, Jupyter notebooks, scripts, and compressed source archives (.zip).",
  },
  {
    id: "design",
    title: "Design Assets",
    subtitle: "UI & Vector Graphics",
    formats: [".fig", ".svg", ".psd", ".jpg", ".jpeg", ".png", ".webp", ".gif"],
    infoDescription:
      "Store Figma UI files, Photoshop mockups, scalable SVG icons, banners, screenshots, and raster images.",
  },
  {
    id: "database",
    title: "Database & Config",
    subtitle: "Schemas & Configs",
    formats: [".sql", ".json", ".env", ".xml", ".yml", ".yaml", ".db"],
    infoDescription:
      "Store SQL queries and dumps, SQLite/DB files, JSON data files, YAML/XML configs, and environment templates.",
  },
  {
    id: "media",
    title: "Media & App Builds",
    subtitle: "Video, Audio & APK",
    formats: [".mp4", ".mov", ".webm", ".mp3", ".wav", ".ogg", ".apk", ".aab"],
    infoDescription:
      "Store project demo videos, audio recordings, podcasts, and compiled Android APK / AAB application builds.",
  },
  {
    id: "links",
    title: "GitHub & Links",
    subtitle: "Repositories & URLs",
    formats: ["GitHub Repository URL", "Web Link (https://)"],
    infoDescription:
      "Store GitHub repository URLs, deployed live project links, documentation bookmarks, and reference web URLs.",
  },
  {
    id: "autocad",
    title: "AutoCAD",
    subtitle: "CAD Drawings",
    formats: [".dwg", ".dxf"],
    infoDescription:
      "Store AutoCAD 2D/3D engineering blueprints, architectural floor plans, and technical CAD drawings.",
  },
  {
    id: "storage",
    title: "All Cloud Files",
    subtitle: "15 GB Free Vault Storage",
    formats: [
      ".pdf",
      ".docx",
      ".xlsx",
      ".pptx",
      ".py",
      ".java",
      ".c",
      ".js",
      ".html",
      ".png",
      ".jpg",
      ".sql",
      ".mp4",
      ".mp3",
      ".zip",
      ".dwg",
      "Links",
    ],
    infoDescription:
      "Unified master view of every file, code snippet, media asset, and link stored across all categories in your 15 GB ProVault cloud storage. When uploading here, select a category first to enforce its supported formats.",
  },
];

/**
 * Dynamically derived union of all dot-prefixed file extensions from VAULT_CATEGORIES.
 * Never hardcoded — updating any category in VAULT_CATEGORIES updates this automatically.
 */
export const ALL_VAULT_FORMATS: string[] = Array.from(
  new Set(
    VAULT_CATEGORIES.filter((cat) => cat.id !== "storage")
      .flatMap((cat) => cat.formats)
      .filter((fmt) => fmt.startsWith("."))
      .map((fmt) => fmt.toLowerCase()),
  ),
);

export function getCategoryConfig(categoryId: VaultCategoryId): VaultCategory {
  return (
    VAULT_CATEGORIES.find((cat) => cat.id === categoryId) ??
    VAULT_CATEGORIES.find((cat) => cat.id === "documents")!
  );
}

export function getCategorySupportedExtensions(categoryId: VaultCategoryId): string[] {
  const cat = getCategoryConfig(categoryId);
  if (cat.id === "storage") {
    return ALL_VAULT_FORMATS;
  }
  return cat.formats
    .filter((fmt) => fmt.startsWith("."))
    .map((fmt) => fmt.toLowerCase());
}

export function getCategoryAcceptAttribute(categoryId: VaultCategoryId): string {
  return getCategorySupportedExtensions(categoryId).join(",");
}

export function normalizeFileExtension(fileNameOrExt: string): string {
  const trimmed = fileNameOrExt.trim().toLowerCase();
  if (!trimmed) return "";
  if (trimmed === "link") return "link";
  if (trimmed.startsWith(".") && !trimmed.slice(1).includes(".")) {
    return trimmed;
  }
  if (trimmed.includes(".")) {
    return `.${trimmed.split(".").pop() ?? ""}`;
  }
  return `.${trimmed}`;
}

export function isExtensionAllowedInCategory(
  fileNameOrExt: string,
  categoryId: VaultCategoryId,
): boolean {
  const ext = normalizeFileExtension(fileNameOrExt);
  if (!ext) return false;
  return getCategorySupportedExtensions(categoryId).includes(ext);
}

export function extractUrlExtension(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl.trim());
    const cleanPath = parsed.pathname.replace(/\/+$/, "");
    if (!cleanPath || cleanPath === "/") return "";
    const segments = cleanPath.split("/").filter(Boolean);
    // A 2-segment GitHub repository path (/owner/repo) is a repository link, not a file
    if (/(^|\.)github\.com$/i.test(parsed.hostname) && segments.length <= 2) {
      return "";
    }
    const lastSegment = decodeURIComponent(segments[segments.length - 1] ?? "");
    if (!lastSegment.includes(".")) return "";
    const dotIdx = lastSegment.lastIndexOf(".");
    if (dotIdx < 0) return "";
    return lastSegment.slice(dotIdx).toLowerCase();
  } catch {
    return "";
  }
}

export function validateUrlForCategory(
  rawUrl: string,
  categoryId: VaultCategoryId,
): {
  valid: boolean;
  error?: string;
  resolvedCategory: VaultCategoryId;
  extension: string;
} {
  const trimmed = rawUrl.trim();
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(trimmed);
  } catch {
    return {
      valid: false,
      error: "Enter a full URL beginning with https:// (e.g. https://github.com/owner/repo).",
      resolvedCategory: categoryId,
      extension: "",
    };
  }

  if (!["http:", "https:"].includes(parsedUrl.protocol)) {
    return {
      valid: false,
      error: "Enter a valid http:// or https:// URL.",
      resolvedCategory: categoryId,
      extension: "",
    };
  }

  const cat = getCategoryConfig(categoryId);
  const urlExt = extractUrlExtension(trimmed);
  const catExtensions = getCategorySupportedExtensions(categoryId);

  if (cat.id === "links") {
    const allowsGithub = cat.formats.some((f) => f.toLowerCase().includes("github"));
    const allowsWebLink = cat.formats.some((f) => f.toLowerCase().includes("web link"));
    const isGithubHost = /(^|\.)github\.com$/i.test(parsedUrl.hostname);

    if (!allowsWebLink && allowsGithub && !isGithubHost) {
      return {
        valid: false,
        error: `Only ${cat.formats.join(", ")} allowed in ${cat.title}`,
        resolvedCategory: "links",
        extension: urlExt || "Link",
      };
    }

    if (urlExt) {
      const explicitlyInLinks = catExtensions.includes(urlExt);
      const inVaultFormats = ALL_VAULT_FORMATS.includes(urlExt);
      if (!explicitlyInLinks && (!allowsWebLink || !inVaultFormats)) {
        return {
          valid: false,
          error: `Only ${cat.formats.join(", ")} allowed in ${cat.title}`,
          resolvedCategory: "links",
          extension: urlExt,
        };
      }
    }

    return {
      valid: true,
      resolvedCategory: "links",
      extension: urlExt || "Link",
    };
  }

  // Specific file category (e.g. Code Files, Document Files, AutoCAD, etc.)
  if (!urlExt || !catExtensions.includes(urlExt)) {
    return {
      valid: false,
      error: `Only ${cat.formats.join(", ")} allowed in ${cat.title}`,
      resolvedCategory: categoryId,
      extension: urlExt,
    };
  }

  return {
    valid: true,
    resolvedCategory: categoryId,
    extension: urlExt,
  };
}

export type LanguageId = "html" | "python" | "java" | "c" | "cpp" | "javascript";
export type CodeLabLanguageId = "c" | "cpp" | "html" | "python" | "java" | "javascript";

export interface ProgrammingLanguage {
  id: LanguageId;
  monacoLanguage: string;
  displayName: string;
  subtitle: string;
  extension: string;
  defaultBaseName: string;
  starterTemplate: string;
}

export const PROGRAMMING_LANGUAGES: ProgrammingLanguage[] = [
  {
    id: "c",
    monacoLanguage: "c",
    displayName: "C",
    subtitle: "Systems & Structured Programming",
    extension: ".c",
    defaultBaseName: "main",
    starterTemplate: `#include <stdio.h>\n\nint main(void) {\n    printf("Hello from ProVault Code Lab!\\n");\n    return 0;\n}\n`,
  },
  {
    id: "html",
    monacoLanguage: "html",
    displayName: "HTML",
    subtitle: "Web Markup & Live Preview",
    extension: ".html",
    defaultBaseName: "index",
    starterTemplate: `<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8" />\n  <title>ProVault Page</title>\n  <style>\n    body {\n      font-family: system-ui, sans-serif;\n      padding: 2rem;\n      color: #0f172a;\n    }\n    h1 { color: #2563EB; }\n  </style>\n</head>\n<body>\n  <h1>Hello from ProVault Code Lab</h1>\n  <p>Edit this HTML and click Run for a live preview.</p>\n</body>\n</html>\n`,
  },
  {
    id: "python",
    monacoLanguage: "python",
    displayName: "Python",
    subtitle: "Scripts, AI & Data Science",
    extension: ".py",
    defaultBaseName: "main",
    starterTemplate: `def main():\n    print("Hello from ProVault Code Lab!")\n\n\nif __name__ == "__main__":\n    main()\n`,
  },
  {
    id: "java",
    monacoLanguage: "java",
    displayName: "Java",
    subtitle: "Object-Oriented & Enterprise",
    extension: ".java",
    defaultBaseName: "Main",
    starterTemplate: `public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello from ProVault Code Lab!");\n    }\n}\n`,
  },
  {
    id: "javascript",
    monacoLanguage: "javascript",
    displayName: "JavaScript",
    subtitle: "Browser & Console Scripts",
    extension: ".js",
    defaultBaseName: "script",
    starterTemplate: `function greet(name) {\n  return \`Hello, \${name}! Welcome to ProVault Code Lab.\`;\n}\n\nconsole.log(greet("Developer"));\n`,
  },
  {
    id: "cpp",
    monacoLanguage: "cpp",
    displayName: "C++",
    subtitle: "Algorithms & High Performance",
    extension: ".cpp",
    defaultBaseName: "main",
    starterTemplate: `#include <iostream>\n\nint main() {\n    std::cout << "Hello from ProVault Code Lab!" << std::endl;\n    return 0;\n}\n`,
  },
];

export const CODE_LAB_LANGUAGES: ProgrammingLanguage[] = PROGRAMMING_LANGUAGES.filter((lang) =>
  ["c", "cpp", "html", "python", "java", "javascript"].includes(lang.id),
);

export const EDITABLE_CODE_EXTENSIONS = [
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
];

export function getMonacoLanguageForExtension(extOrName: string): string {
  const normalized = extOrName.toLowerCase().includes(".")
    ? `.${extOrName.toLowerCase().split(".").pop()}`
    : `.${extOrName.toLowerCase()}`;

  switch (normalized) {
    case ".html":
    case ".htm":
      return "html";
    case ".py":
      return "python";
    case ".java":
      return "java";
    case ".c":
    case ".h":
      return "c";
    case ".cpp":
    case ".cc":
    case ".cxx":
    case ".hpp":
      return "cpp";
    case ".js":
    case ".jsx":
      return "javascript";
    case ".ts":
    case ".tsx":
      return "typescript";
    case ".css":
      return "css";
    case ".json":
      return "json";
    case ".sql":
      return "sql";
    case ".xml":
      return "xml";
    case ".yml":
    case ".yaml":
      return "yaml";
    case ".md":
      return "markdown";
    default:
      return "plaintext";
  }
}

export function isEditableCodeFile(file: Pick<VaultFile, "extension" | "name" | "category">): boolean {
  const extFromName = file.name.includes(".") ? `.${file.name.split(".").pop()?.toLowerCase() ?? ""}` : "";
  const ext = (file.extension || extFromName).toLowerCase();
  if (EDITABLE_CODE_EXTENSIONS.includes(ext)) return true;
  if (EDITABLE_CODE_EXTENSIONS.includes(extFromName)) return true;
  return false;
}

/**
 * Dynamically infers the destination category from VAULT_CATEGORIES without hardcoded extension lists.
 */
export function inferCategoryFromExtension(extension: string, fileName = ""): VaultCategoryId {
  const ext = normalizeFileExtension(extension);
  const lowerName = fileName.trim().toLowerCase();

  if (ext === "link") return "links";

  // Detect certificates when filename indicates a credential/certificate/badge
  if (
    isExtensionAllowedInCategory(ext, "certificates") &&
    /(cert|certificate|credential|badge|diploma|merit)/i.test(lowerName)
  ) {
    return "certificates";
  }

  const priorityOrder: VaultCategoryId[] = [
    "spreadsheets",
    "presentations",
    "code",
    "database",
    "media",
    "autocad",
    "design",
    "documents",
    "certificates",
  ];

  for (const catId of priorityOrder) {
    if (isExtensionAllowedInCategory(ext, catId)) {
      return catId;
    }
  }

  for (const cat of VAULT_CATEGORIES) {
    if (cat.id === "storage" || cat.id === "links") continue;
    if (isExtensionAllowedInCategory(ext, cat.id)) {
      return cat.id;
    }
  }

  return "documents";
}

export type StorageProviderType =
  | "cloudinary"
  | "firestore-inline"
  | "firestore-chunked"
  | "github-link"
  | "firebase-storage";

export interface UserProfile {
  uid: string;
  email: string;
  username: string;
  fullName: string;
  gender: Gender;
  collegeName: string;
  branch: string;
  yearSemester: string;
  dob: string;
  linkedInUrl: string;
  githubUrl: string;
  skills: string[];
  photoURL: string;
  bannerURL: string;
  isProfileCompleted: boolean;
  storageUsedBytes: number;
}

export interface ProfileCompletion {
  photoScore: number;
  nameBranchYearScore: number;
  collegeSemesterScore: number;
  skillsScore: number;
  linksScore: number;
  totalPercentage: number;
  isVerified: boolean;
}

export interface VaultFile {
  id: string;
  ownerId?: string;
  userId: string;
  name: string;
  category: VaultCategoryId;
  categoryId?: VaultCategoryId;
  extension: string;
  sizeBytes: number;
  sizeFormatted: string;
  mimeType: string;
  folderId: string;
  storageProvider: StorageProviderType;
  storagePath: string;
  downloadUrl: string;
  content: string;
  chunkCount: number;
  status: "active" | "trashed";
  isDeleted: boolean;
  deletedAtMs: number | null;
  purgeAtMs: number | null;
  isStarred?: boolean;
  cloudinaryResourceType?: "image" | "video" | "raw";
  createdAtMs: number;
  updatedAtMs: number;
  collectionSource?: "subcollection" | "root_files" | "legacy_root";
}

export interface ActivityLogItem {
  id: string;
  userId: string;
  action: string;
  targetId: string;
  targetName: string;
  details: string;
  createdAtMs: number;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: "info" | "success" | "warning" | "security";
  read: boolean;
  createdAtMs: number;
}

export interface VaultFolder {
  id: string;
  userId: string;
  name: string;
  colorHex: string;
  createdAtMs: number;
  allowedFormats: string[];
  collectionSource?: "subcollection" | "legacy_root";
}

export interface QuotaSummary {
  usedBytes: number;
  limitBytes: number;
  remainingBytes: number;
  percentUsed: number;
  usedFormatted: string;
  limitFormatted: string;
}

export const BRANCH_OPTIONS: string[] = [
  "CSE (Computer Science & Engineering)",
  "CSM (Computer Science & Engineering, AI & ML)",
  "CSC (Computer Science & Engineering, Cyber Security)",
  "CSD (Computer Science & Engineering, Data Science)",
  "CIC (Computer Science & Engineering, IOT)",
  "IT (Information Technology)",
  "ECE (Electronic & Communication Engineering)",
  "EEE (Electrical & Electronics Engineering)",
  "MEC (Mechanical Engineering)",
  "Civil (Civil Engineering)",
];

export function getProfileCompletion(profile: UserProfile): ProfileCompletion {
  const photoScore = profile.photoURL.trim() ? 10 : 0;
  const nameBranchYearScore =
    profile.fullName.trim() && profile.branch.trim() && profile.yearSemester.trim() ? 30 : 0;
  const collegeSemesterScore =
    profile.collegeName.trim() && profile.yearSemester.trim() ? 20 : 0;
  const skillsScore = profile.skills.length >= 3 ? 20 : 0;
  const linksScore = profile.githubUrl.trim() || profile.linkedInUrl.trim() ? 20 : 0;
  const totalPercentage = Math.min(
    100,
    photoScore + nameBranchYearScore + collegeSemesterScore + skillsScore + linksScore,
  );
  return {
    photoScore,
    nameBranchYearScore,
    collegeSemesterScore,
    skillsScore,
    linksScore,
    totalPercentage,
    isVerified: totalPercentage === 100,
  };
}
