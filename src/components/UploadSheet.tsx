import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  File as FileIcon,
  Github,
  HardDrive,
  Laptop,
  UploadCloud,
  X,
  type LucideIcon,
} from "lucide-react";
import React, { useMemo, useRef, useState } from "react";
import { useApp } from "../context/AppContext";
import { formatBytes } from "../lib/utils";
import {
  ALL_VAULT_FORMATS,
  MAX_FILE_SIZE_BYTES,
  VAULT_CATEGORIES,
  extractUrlExtension,
  getCategoryAcceptAttribute,
  getCategoryConfig,
  getCategorySupportedExtensions,
  inferCategoryFromExtension,
  normalizeFileExtension,
  validateUrlForCategory,
  type VaultCategoryId,
} from "../types";
import { useDialog } from "./Dialogs";
import { CATEGORY_ICONS } from "./icons";
import { Button, Field, Modal, ProgressBar } from "./ui";

interface UploadSheetProps {
  visible: boolean;
  folderName: string;
  category: VaultCategoryId;
  autoRouteByFormat?: boolean;
  allowedFormats?: string[];
  folderId?: string;
  onUploaded?: (info: { fileName: string; category: VaultCategoryId }) => void;
  onClose: () => void;
}

interface PendingDocument {
  file: File;
  name: string;
  extension: string;
  status?: "pending" | "uploading" | "done" | "error";
  error?: string;
}

type SheetMode = "pick-category" | "source" | "rename" | "batch" | "github";

const UPLOADABLE_CATEGORIES = VAULT_CATEGORIES.filter((cat) => cat.id !== "storage");

export default function UploadSheet(props: UploadSheetProps) {
  if (!props.visible) return null;
  return <UploadSheetBody {...props} />;
}

function UploadSheetBody({
  folderName,
  category,
  autoRouteByFormat = false,
  allowedFormats,
  folderId = "",
  onUploaded,
  onClose,
}: UploadSheetProps) {
  const dialog = useDialog();
  const { uploadDeviceFile, importGithubUrl, quota, user } = useApp();
  const inputRef = useRef<HTMLInputElement>(null);

  const requiresCategoryChoice = category === "storage" && !autoRouteByFormat;

  const [selectedCategory, setSelectedCategory] = useState<VaultCategoryId | null>(
    requiresCategoryChoice ? null : category,
  );
  const [mode, setMode] = useState<SheetMode>(
    requiresCategoryChoice ? "pick-category" : "source",
  );
  const [pending, setPending] = useState<PendingDocument | null>(null);
  const [batchQueue, setBatchQueue] = useState<PendingDocument[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [githubUrl, setGithubUrl] = useState("");
  const [githubName, setGithubName] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);

  const activeCategoryId: VaultCategoryId = selectedCategory ?? category;
  const activeCategoryConfig = useMemo(
    () => getCategoryConfig(activeCategoryId),
    [activeCategoryId],
  );

  // Single source of truth: derive allowed extensions from VAULT_CATEGORIES (or folder config when auto-routing)
  const supportedExtensions = useMemo(() => {
    if (autoRouteByFormat) {
      if (Array.isArray(allowedFormats) && allowedFormats.length > 0) {
        return allowedFormats.filter((fmt) => fmt.startsWith(".")).map((fmt) => fmt.toLowerCase());
      }
      return ALL_VAULT_FORMATS;
    }
    return getCategorySupportedExtensions(activeCategoryId);
  }, [activeCategoryId, allowedFormats, autoRouteByFormat]);

  const acceptAttr = useMemo(() => {
    if (autoRouteByFormat) {
      return supportedExtensions.join(",");
    }
    return getCategoryAcceptAttribute(activeCategoryId);
  }, [activeCategoryId, autoRouteByFormat, supportedExtensions]);

  const allowedFormatsDisplay = useMemo(() => {
    if (autoRouteByFormat) {
      return supportedExtensions.join(", ");
    }
    return activeCategoryConfig.formats.join(", ");
  }, [activeCategoryConfig.formats, autoRouteByFormat, supportedExtensions]);

  const targetDisplayName = autoRouteByFormat ? folderName : activeCategoryConfig.title;

  const detectedCategory: VaultCategoryId = pending
    ? autoRouteByFormat
      ? inferCategoryFromExtension(pending.extension, newName.trim() || pending.name)
      : activeCategoryId
    : activeCategoryId;

  const detectedCategoryTitle = getCategoryConfig(detectedCategory).title;

  const processSelectedFiles = async (fileList: File[]) => {
    if (!fileList.length) return;
    setValidationError(null);

    if (!user) {
      setValidationError("Please login");
      await dialog.alert("Please login", "Please login");
      return;
    }

    if (requiresCategoryChoice && !selectedCategory) {
      setValidationError("Select a destination category first before uploading files.");
      setMode("pick-category");
      return;
    }

    const validDocs: PendingDocument[] = [];
    const rejectedReasons: string[] = [];
    const invalidFormatError = `Only ${allowedFormatsDisplay} allowed in ${targetDisplayName}`;

    for (const selected of fileList) {
      if (selected.size > MAX_FILE_SIZE_BYTES) {
        rejectedReasons.push(
          `"${selected.name}" (${formatBytes(selected.size)}) exceeds the 60 MB limit.`,
        );
        continue;
      }

      const ext = normalizeFileExtension(selected.name);
      const isAllowed = Boolean(ext) && supportedExtensions.includes(ext);

      if (!isAllowed) {
        if (!rejectedReasons.includes(invalidFormatError)) {
          rejectedReasons.push(invalidFormatError);
        }
        continue;
      }

      validDocs.push({
        file: selected,
        name: selected.name,
        extension: ext,
        status: "pending",
      });
    }

    if (rejectedReasons.length > 0) {
      const errorText = rejectedReasons.join("\n");
      setValidationError(errorText);
      await dialog.alert(
        validDocs.length === 0 ? "File type not allowed" : "Some files skipped",
        errorText,
      );
    }

    if (validDocs.length === 0) return;

    if (validDocs.length === 1) {
      const only = validDocs[0]!;
      setPending(only);
      const baseWithoutExt = only.name.startsWith(".") && !only.name.slice(1).includes(".")
        ? only.name
        : only.name.replace(/\.[^.]+$/, "");
      setNewName(baseWithoutExt || "file");
      setMode("rename");
      return;
    }

    setBatchQueue(validDocs);
    setMode("batch");
  };

  const onFileChosen = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(event.target.files ?? []);
    event.target.value = "";
    await processSelectedFiles(selectedFiles);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (busy) return;
    const dropped = Array.from(e.dataTransfer.files ?? []);
    await processSelectedFiles(dropped);
  };

  const saveSelectedFile = async () => {
    if (!pending || !newName.trim()) {
      await dialog.alert("Name required", "Enter a file name before saving.");
      return;
    }
    if (!user) {
      await dialog.alert("Please login", "Please login");
      return;
    }

    const cleanCustom = newName.trim();
    const targetCategory: VaultCategoryId = autoRouteByFormat
      ? inferCategoryFromExtension(pending.extension, `${cleanCustom}${pending.extension}`)
      : activeCategoryId;

    // Re-verify against single source of truth before uploading
    if (!autoRouteByFormat && !getCategorySupportedExtensions(targetCategory).includes(pending.extension)) {
      const msg = `Only ${allowedFormatsDisplay} allowed in ${targetDisplayName}`;
      setValidationError(msg);
      await dialog.alert("File type not allowed", msg);
      return;
    }

    setBusy(true);
    setProgress(5);
    try {
      await uploadDeviceFile({
        file: pending.file,
        customName: cleanCustom,
        category: targetCategory,
        folderId,
        onProgress: (pct) => setProgress(pct),
      });
      const savedDisplayName = cleanCustom.toLowerCase().endsWith(pending.extension.toLowerCase())
        ? cleanCustom
        : `${cleanCustom}${pending.extension}`;
      onUploaded?.({ fileName: savedDisplayName, category: targetCategory });
      onClose();
    } catch (error: unknown) {
      console.log("Upload failed:", error);
      const isLoggedOut = error instanceof Error && error.message === "Please login";
      await dialog.alert(
        isLoggedOut ? "Please login" : "Upload could not be completed",
        isLoggedOut
          ? "Please login"
          : error instanceof Error && error.message
            ? error.message
            : "Upload could not be completed. Please try again.",
      );
    } finally {
      setBusy(false);
      setProgress(0);
    }
  };

  const saveBatchFiles = async () => {
    if (!batchQueue.length) return;
    if (!user) {
      await dialog.alert("Please login", "Please login");
      return;
    }

    setBusy(true);
    setProgress(2);
    let successCount = 0;
    let lastCategory: VaultCategoryId = activeCategoryId;

    try {
      for (let i = 0; i < batchQueue.length; i++) {
        const item = batchQueue[i]!;
        if (item.status === "done") {
          successCount++;
          continue;
        }
        setBatchQueue((prev) =>
          prev.map((q, idx) => (idx === i ? { ...q, status: "uploading", error: undefined } : q)),
        );

        const targetCategory: VaultCategoryId = autoRouteByFormat
          ? inferCategoryFromExtension(item.extension, item.name)
          : activeCategoryId;
        lastCategory = targetCategory;

        try {
          const baseWithoutExt =
            item.name.startsWith(".") && !item.name.slice(1).includes(".")
              ? item.name
              : item.name.replace(/\.[^.]+$/, "");

          await uploadDeviceFile({
            file: item.file,
            customName: baseWithoutExt || "file",
            category: targetCategory,
            folderId,
            onProgress: (pct) => {
              const overall = Math.round(((i + pct / 100) / batchQueue.length) * 100);
              setProgress(overall);
            },
          });
          successCount++;
          setBatchQueue((prev) =>
            prev.map((q, idx) => (idx === i ? { ...q, status: "done" } : q)),
          );
        } catch (err: unknown) {
          console.log("Batch upload item failed:", err);
          const isLoggedOut = err instanceof Error && err.message === "Please login";
          setBatchQueue((prev) =>
            prev.map((q, idx) =>
              idx === i
                ? {
                    ...q,
                    status: "error",
                    error: isLoggedOut
                      ? "Please login"
                      : err instanceof Error && err.message
                        ? err.message
                        : "Upload could not be completed. Please try again.",
                  }
                : q,
            ),
          );
        }
      }

      if (successCount > 0) {
        onUploaded?.({
          fileName: `${successCount} ${successCount === 1 ? "file" : "files"}`,
          category: lastCategory,
        });
      }
      if (successCount === batchQueue.length) {
        onClose();
      }
    } finally {
      setBusy(false);
      setProgress(0);
    }
  };

  const saveGithubLink = async () => {
    setValidationError(null);
    if (!user) {
      setValidationError("Please login");
      await dialog.alert("Please login", "Please login");
      return;
    }

    const trimmedUrl = githubUrl.trim();
    if (!/^https?:\/\/.+/i.test(trimmedUrl)) {
      const msg = "Enter a full URL beginning with https:// (e.g. https://github.com/owner/repo).";
      setValidationError(msg);
      await dialog.alert("Invalid URL", msg);
      return;
    }

    let resolvedCategory: VaultCategoryId = activeCategoryId;
    if (autoRouteByFormat) {
      const urlExt = extractUrlExtension(trimmedUrl);
      if (urlExt) {
        if (!supportedExtensions.includes(urlExt)) {
          const msg = `Only ${allowedFormatsDisplay} allowed in ${targetDisplayName}`;
          setValidationError(msg);
          await dialog.alert("Unsupported URL format", msg);
          return;
        }
        resolvedCategory = inferCategoryFromExtension(urlExt, urlExt);
      } else {
        const linksValidation = validateUrlForCategory(trimmedUrl, "links");
        if (!linksValidation.valid) {
          const msg = linksValidation.error ?? "Invalid URL.";
          setValidationError(msg);
          await dialog.alert("Invalid URL", msg);
          return;
        }
        resolvedCategory = "links";
      }
    } else {
      const urlValidation = validateUrlForCategory(trimmedUrl, activeCategoryId);
      if (!urlValidation.valid) {
        const msg = urlValidation.error ?? `Only ${allowedFormatsDisplay} allowed in ${targetDisplayName}`;
        setValidationError(msg);
        await dialog.alert("URL format not allowed", msg);
        return;
      }
      resolvedCategory = urlValidation.resolvedCategory;
    }

    setBusy(true);
    setProgress(10);
    try {
      await importGithubUrl({
        githubUrl: trimmedUrl,
        customName: githubName.trim(),
        category: resolvedCategory,
        folderId,
        onProgress: (pct) => setProgress(pct),
      });
      const cleanPath = trimmedUrl.split("?")[0]?.replace(/\/+$/, "") ?? "";
      const lastSeg = cleanPath.split("/").pop() || "Imported Link";
      onUploaded?.({
        fileName: githubName.trim() || lastSeg,
        category: resolvedCategory,
      });
      onClose();
    } catch (error: unknown) {
      console.log("GitHub URL import failed:", error);
      const isLoggedOut = error instanceof Error && error.message === "Please login";
      await dialog.alert(
        isLoggedOut ? "Please login" : "Upload could not be completed",
        isLoggedOut
          ? "Please login"
          : error instanceof Error && error.message
            ? error.message
            : "Upload could not be completed. Please try again.",
      );
    } finally {
      setBusy(false);
      setProgress(0);
    }
  };

  const title =
    mode === "pick-category"
      ? `Upload to ${folderName}`
      : mode === "rename"
        ? "Confirm & Save File"
        : mode === "batch"
          ? `Upload ${batchQueue.length} Files`
          : mode === "github"
            ? "Import from GitHub / Web URL"
            : `Add to ${targetDisplayName}`;

  const subtitle =
    mode === "pick-category"
      ? "Select a category first. Only file formats allowed by that category can be uploaded."
      : mode === "rename"
        ? `Size: ${formatBytes(pending?.file.size ?? 0)} · Destination: ${detectedCategoryTitle}`
        : mode === "batch"
          ? autoRouteByFormat
            ? "Each file will automatically be routed to its matching category tab."
            : `Uploading ${batchQueue.length} validated files into ${targetDisplayName}.`
          : mode === "github"
            ? autoRouteByFormat
              ? "Paste a GitHub repository link, file URL, or web URL."
              : `Allowed in ${targetDisplayName}: ${allowedFormatsDisplay}`
            : `Allowed formats: ${allowedFormatsDisplay}`;

  const hasFileExtensions = supportedExtensions.length > 0;

  return (
    <Modal open onClose={busy ? () => undefined : onClose} title={title} subtitle={subtitle}>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={acceptAttr || undefined}
        className="hidden"
        onChange={(e) => void onFileChosen(e)}
      />

      {/* 15 GB Server-Side Cloud Storage Quota Bar */}
      <div className="rounded-xl border border-blue-100 bg-[#EFF6FF]/70 px-3.5 py-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
            <HardDrive className="h-3.5 w-3.5 text-[#2563EB]" />
            <span>Free Cloud Storage (Max 60 MB / file)</span>
          </span>
          <span className="font-mono tabular-nums font-semibold text-[#2563EB]">
            {quota.usedFormatted} / {quota.limitFormatted} ({quota.percentUsed}%)
          </span>
        </div>
        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-blue-100">
          <div
            className="h-full rounded-full bg-[#2563EB] transition-all"
            style={{ width: `${Math.max(quota.usedBytes > 0 ? 1 : 0, quota.percentUsed)}%` }}
          />
        </div>
      </div>

      {validationError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <p className="flex-1 whitespace-pre-line font-medium">{validationError}</p>
          <button
            type="button"
            aria-label="Dismiss error"
            onClick={() => setValidationError(null)}
            className="shrink-0 text-red-400 hover:text-red-700"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {busy ? <ProgressBar value={progress} label={`Uploading to ${detectedCategoryTitle}...`} /> : null}

      {mode === "pick-category" ? (
        <div className="flex flex-col gap-2.5">
          <div className="grid max-h-80 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
            {UPLOADABLE_CATEGORIES.map((cat) => {
              const Icon = CATEGORY_ICONS[cat.id];
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setValidationError(null);
                    setSelectedCategory(cat.id);
                    setMode(cat.id === "links" ? "github" : "source");
                  }}
                  className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left transition duration-150 hover:border-[#2563EB] hover:bg-[#EFF6FF]/40"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-bold text-slate-900">{cat.title}</span>
                    <span className="mt-0.5 block truncate font-mono text-[11px] text-[#2563EB]">
                      {cat.formats.join(", ")}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : mode === "source" ? (
        <div className="flex flex-col gap-2.5">
          {requiresCategoryChoice ? (
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
              <span className="text-slate-600">
                Category: <strong className="text-slate-900">{activeCategoryConfig.title}</strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  setValidationError(null);
                  setPending(null);
                  setBatchQueue([]);
                  setSelectedCategory(null);
                  setMode("pick-category");
                }}
                className="inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Change category</span>
              </button>
            </div>
          ) : null}

          {hasFileExtensions ? (
            <>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => void handleDrop(e)}
                onClick={() => inputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    inputRef.current?.click();
                  }
                }}
                className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-5 text-center transition ${
                  dragActive
                    ? "border-[#2563EB] bg-[#EFF6FF]"
                    : "border-blue-200 bg-[#EFF6FF]/35 hover:border-[#2563EB] hover:bg-[#EFF6FF]/60"
                }`}
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#2563EB] shadow-xs">
                  <UploadCloud className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    Drag &amp; drop files here
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Or click to pick files ({allowedFormatsDisplay}) · max 60 MB
                  </p>
                </div>
              </div>

              <SourceRow
                title="Upload from Device"
                subtitle={`Allowed: ${allowedFormatsDisplay}`}
                icon={Laptop}
                onClick={() => inputRef.current?.click()}
              />
            </>
          ) : (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => void handleDrop(e)}
              className="rounded-xl border border-blue-100 bg-[#EFF6FF]/40 px-3.5 py-3 text-xs text-slate-700"
            >
              <strong>{activeCategoryConfig.title}</strong> accepts URLs only ({allowedFormatsDisplay}).
            </div>
          )}

          <SourceRow
            title="GitHub / Web URL Import"
            subtitle={
              activeCategoryId === "links" || autoRouteByFormat
                ? "Save a GitHub repository, code file URL, or web link"
                : `Import a direct file URL (${allowedFormatsDisplay})`
            }
            icon={Github}
            onClick={() => {
              setValidationError(null);
              setMode("github");
            }}
          />
        </div>
      ) : mode === "rename" ? (
        <div className="flex flex-col gap-4">
          <Field
            label="File Name"
            value={newName}
            onChange={setNewName}
            placeholder="Enter file name"
            autoFocus
          />
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-100 bg-[#EFF6FF]/60 px-3 py-2 text-xs">
            <span className="font-mono text-slate-600">
              Format: <strong className="text-slate-900">{pending?.extension}</strong> ·{" "}
              {formatBytes(pending?.file.size ?? 0)}
            </span>
            <span className="font-semibold text-[#2563EB]">
              Category: {detectedCategoryTitle}
            </span>
          </div>
          <div className="flex gap-2.5">
            <Button variant="outline" disabled={busy} onClick={() => setMode("source")}>
              Back
            </Button>
            <Button loading={busy} onClick={() => void saveSelectedFile()}>
              Save to {detectedCategoryTitle}
            </Button>
          </div>
        </div>
      ) : mode === "batch" ? (
        <div className="flex flex-col gap-3.5">
          <div className="max-h-60 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white">
            {batchQueue.map((item, idx) => {
              const targetCat = autoRouteByFormat
                ? inferCategoryFromExtension(item.extension, item.name)
                : activeCategoryId;
              const catTitle = getCategoryConfig(targetCat).title;
              return (
                <div
                  key={`${item.name}-${idx}`}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    {item.status === "done" ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    ) : (
                      <FileIcon className="h-4 w-4 shrink-0 text-[#2563EB]" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-slate-900">{item.name}</p>
                      <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {formatBytes(item.file.size)} ·{" "}
                        <span className="font-sans font-semibold text-[#2563EB]">{catTitle}</span>
                        {item.error ? (
                          <span className="ml-2 font-sans font-semibold text-red-600">
                            {item.error}
                          </span>
                        ) : null}
                      </p>
                    </div>
                  </div>
                  {!busy && item.status !== "done" ? (
                    <button
                      type="button"
                      aria-label={`Remove ${item.name} from queue`}
                      onClick={() => {
                        const next = batchQueue.filter((_, i) => i !== idx);
                        if (next.length === 0) {
                          setBatchQueue([]);
                          setMode("source");
                        } else {
                          setBatchQueue(next);
                        }
                      }}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
          <div className="flex gap-2.5">
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                setBatchQueue([]);
                setMode("source");
              }}
            >
              Back
            </Button>
            <Button loading={busy} onClick={() => void saveBatchFiles()}>
              Upload All ({batchQueue.length})
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {requiresCategoryChoice ? (
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
              <span className="text-slate-600">
                Category: <strong className="text-slate-900">{activeCategoryConfig.title}</strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  setValidationError(null);
                  setSelectedCategory(null);
                  setMode("pick-category");
                }}
                className="inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Change category</span>
              </button>
            </div>
          ) : null}
          <Field
            label="GitHub Repository or Web URL"
            value={githubUrl}
            onChange={setGithubUrl}
            placeholder="https://github.com/username/repository"
            type="url"
            inputMode="url"
            autoFocus
          />
          <Field
            label="Display Name (optional)"
            value={githubName}
            onChange={setGithubName}
            placeholder="e.g. Portfolio Website Repo"
          />
          <div className="flex gap-2.5">
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                setValidationError(null);
                setMode(requiresCategoryChoice && activeCategoryId === "links" ? "pick-category" : "source");
              }}
            >
              Back
            </Button>
            <Button loading={busy} onClick={() => void saveGithubLink()}>
              Import URL
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

function SourceRow({
  title,
  subtitle,
  icon: Icon,
  onClick,
}: {
  title: string;
  subtitle: string;
  icon: LucideIcon;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-3.5 rounded-xl border border-slate-200 bg-white p-3.5 text-left transition duration-150 hover:border-[#2563EB] hover:bg-[#EFF6FF]/40"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
        <Icon className="h-5 w-5" />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-semibold text-slate-900">{title}</span>
        <span className="mt-0.5 block text-xs text-slate-500">{subtitle}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
    </button>
  );
}
