import Editor from "@monaco-editor/react";
import {
  Code,
  Download,
  ExternalLink,
  Eye,
  FileArchive,
  FileText,
  Loader2,
  Music,
  X,
} from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { useApp } from "../context/AppContext";
import { dataUrlToBlob, openExternalLinkSafe } from "../lib/utils";
import { getMonacoLanguageForExtension, type VaultFile } from "../types";
import { useDialog } from "./Dialogs";
import { Button } from "./ui";

type PreviewKind =
  | "image"
  | "pdf"
  | "video"
  | "audio"
  | "code"
  | "office"
  | "download-only";

const DOWNLOAD_ONLY_EXTS = new Set([
  ".zip",
  ".psd",
  ".fig",
  ".apk",
  ".aab",
  ".dwg",
  ".dxf",
  ".db",
  ".sqlite",
  ".rar",
  ".7z",
]);

const IMAGE_EXTS = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".svg",
  ".gif",
  ".bmp",
  ".ico",
]);

const VIDEO_EXTS = new Set([".mp4", ".mov", ".webm", ".mkv", ".m4v"]);
const AUDIO_EXTS = new Set([".mp3", ".wav", ".ogg", ".m4a", ".aac", ".flac"]);
const OFFICE_EXTS = new Set([".docx", ".doc", ".xlsx", ".xls", ".pptx", ".ppt"]);
const CODE_TEXT_EXTS = new Set([
  ".txt",
  ".py",
  ".js",
  ".jsx",
  ".ts",
  ".tsx",
  ".java",
  ".c",
  ".cpp",
  ".cc",
  ".cxx",
  ".h",
  ".hpp",
  ".html",
  ".htm",
  ".css",
  ".json",
  ".sql",
  ".md",
  ".xml",
  ".yml",
  ".yaml",
  ".csv",
  ".env",
  ".ipynb",
]);

function getNormalizedExtension(file: VaultFile): string {
  const fromName = file.name.includes(".")
    ? `.${file.name.split(".").pop()?.toLowerCase() ?? ""}`
    : "";
  const raw = (file.extension || fromName).trim().toLowerCase();
  if (!raw || raw === "link") return fromName || "";
  return raw.startsWith(".") ? raw : `.${raw}`;
}

function classifyPreviewKind(file: VaultFile, ext: string): PreviewKind {
  if (DOWNLOAD_ONLY_EXTS.has(ext)) return "download-only";
  if (ext === ".pdf" || file.mimeType === "application/pdf") return "pdf";
  if (IMAGE_EXTS.has(ext) || file.mimeType.startsWith("image/")) return "image";
  if (VIDEO_EXTS.has(ext) || file.mimeType.startsWith("video/")) return "video";
  if (AUDIO_EXTS.has(ext) || file.mimeType.startsWith("audio/")) return "audio";
  if (OFFICE_EXTS.has(ext)) return "office";
  if (CODE_TEXT_EXTS.has(ext) || file.mimeType.startsWith("text/")) return "code";
  return "download-only";
}

export default function FilePreviewModal() {
  const dialog = useDialog();
  const { previewFile, setPreviewFile, loadCodeContent, resolvePreviewData, downloadFile } =
    useApp();

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [mediaUrl, setMediaUrl] = useState<string>("");
  const [publicUrl, setPublicUrl] = useState<string>("");
  const [codeText, setCodeText] = useState<string>("");
  const [htmlTab, setHtmlTab] = useState<"code" | "preview">("code");
  const [downloading, setDownloading] = useState(false);

  const ext = useMemo(
    () => (previewFile ? getNormalizedExtension(previewFile) : ""),
    [previewFile],
  );
  const kind = useMemo(
    () => (previewFile ? classifyPreviewKind(previewFile, ext) : "download-only"),
    [previewFile, ext],
  );
  const isHtmlFile = ext === ".html" || ext === ".htm";

  useEffect(() => {
    if (!previewFile) return undefined;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPreviewFile(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [previewFile, setPreviewFile]);

  useEffect(() => {
    if (!previewFile) {
      setMediaUrl("");
      setPublicUrl("");
      setCodeText("");
      setErrorMsg(null);
      setHtmlTab("code");
      return undefined;
    }

    let cancelled = false;
    let createdObjectUrl: string | null = null;

    setLoading(true);
    setErrorMsg(null);
    setMediaUrl("");
    setPublicUrl("");
    setCodeText("");
    setHtmlTab("code");

    (async () => {
      try {
        if (kind === "download-only") {
          const resolved = await resolvePreviewData(previewFile).catch(() => ({
            publicUrl: previewFile.downloadUrl || "",
            dataUrl: "",
            textContent: "",
          }));
          if (!cancelled) {
            setPublicUrl(resolved.publicUrl);
          }
          return;
        }

        if (kind === "code") {
          const text = await loadCodeContent(previewFile);
          if (!cancelled) {
            setCodeText(text);
            setPublicUrl(previewFile.downloadUrl || "");
          }
          return;
        }

        const resolved = await resolvePreviewData(previewFile);
        if (cancelled) return;

        setPublicUrl(resolved.publicUrl);
        if (resolved.publicUrl) {
          setMediaUrl(resolved.publicUrl);
        } else if (resolved.dataUrl) {
          const fallbackMime =
            kind === "pdf"
              ? "application/pdf"
              : previewFile.mimeType || "application/octet-stream";
          const blob = dataUrlToBlob(resolved.dataUrl, fallbackMime);
          createdObjectUrl = URL.createObjectURL(blob);
          setMediaUrl(createdObjectUrl);
        } else {
          setErrorMsg("Preview source could not be loaded for this file.");
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : "Could not load file preview.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl);
      }
    };
  }, [previewFile, kind, loadCodeContent, resolvePreviewData]);

  if (!previewFile) return null;

  const handleClose = () => setPreviewFile(null);

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      await downloadFile(previewFile);
    } catch (err: unknown) {
      await dialog.alert(
        "Download failed",
        err instanceof Error ? err.message : "Please try again.",
      );
    } finally {
      setDownloading(false);
    }
  };

  const handleOpenInNewTab = async () => {
    try {
      if (kind === "office" && publicUrl) {
        openExternalLinkSafe(
          `https://docs.google.com/gview?url=${encodeURIComponent(publicUrl)}&embedded=false`,
        );
        return;
      }
      if (publicUrl) {
        openExternalLinkSafe(publicUrl);
        return;
      }
      if (mediaUrl) {
        openExternalLinkSafe(mediaUrl);
        return;
      }
      if (kind === "code") {
        const mime = isHtmlFile ? "text/html;charset=utf-8" : "text/plain;charset=utf-8";
        const blobUrl = URL.createObjectURL(new Blob([codeText], { type: mime }));
        openExternalLinkSafe(blobUrl);
        setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
        return;
      }
      await handleDownload();
    } catch (err: unknown) {
      await dialog.alert(
        "Could not open in new tab",
        err instanceof Error ? err.message : "Try downloading the file instead.",
      );
    }
  };

  const officeViewerUrl = publicUrl
    ? `https://docs.google.com/gview?url=${encodeURIComponent(publicUrl)}&embedded=true`
    : "";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-[2px] sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Preview ${previewFile.name}`}
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        {/* Header Bar: File Name + HTML Live Preview Toggle + Download + Open in New Tab + Close */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
              <FileText className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2
                title={previewFile.name}
                className="truncate text-sm font-bold text-slate-900 sm:text-base"
              >
                {previewFile.name}
              </h2>
              <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                {previewFile.sizeFormatted} · {ext || previewFile.extension}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {kind === "code" && isHtmlFile ? (
              <div className="mr-1 inline-flex rounded-xl border border-blue-200 bg-[#EFF6FF] p-0.5">
                <button
                  type="button"
                  onClick={() => setHtmlTab("code")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    htmlTab === "code"
                      ? "bg-[#2563EB] text-white shadow-xs"
                      : "text-[#2563EB] hover:bg-blue-100/70"
                  }`}
                >
                  <Code className="h-3.5 w-3.5" />
                  <span>Code</span>
                </button>
                <button
                  type="button"
                  onClick={() => setHtmlTab("preview")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    htmlTab === "preview"
                      ? "bg-[#2563EB] text-white shadow-xs"
                      : "text-[#2563EB] hover:bg-blue-100/70"
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Live Preview</span>
                </button>
              </div>
            ) : null}

            <Button
              variant="secondary"
              full={false}
              loading={downloading}
              icon={<Download className="h-4 w-4" />}
              onClick={() => void handleDownload()}
              className="min-h-[38px] px-3.5 py-1.5 text-xs"
            >
              Download
            </Button>

            <Button
              variant="outline"
              full={false}
              icon={<ExternalLink className="h-4 w-4" />}
              onClick={() => void handleOpenInNewTab()}
              className="min-h-[38px] px-3.5 py-1.5 text-xs"
            >
              Open in New Tab
            </Button>

            <Button
              variant="outline"
              full={false}
              icon={<X className="h-4 w-4" />}
              onClick={handleClose}
              className="min-h-[38px] px-3 py-1.5 text-xs"
            >
              Close
            </Button>
          </div>
        </div>

        {/* Preview Body */}
        <div className="flex min-h-[360px] flex-1 flex-col items-center justify-center overflow-auto bg-slate-50/70 p-4 sm:p-6">
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-2.5 py-16 text-slate-600">
              <Loader2 className="h-7 w-7 animate-spin text-[#2563EB]" />
              <span className="text-xs font-semibold">Loading file preview...</span>
            </div>
          ) : errorMsg ? (
            <div className="flex max-w-md flex-col items-center gap-3 rounded-2xl border border-slate-200 bg-white p-6 text-center">
              <p className="text-sm font-bold text-slate-900">Preview not available</p>
              <p className="text-xs leading-5 text-slate-600">{errorMsg}</p>
              <Button
                full={false}
                loading={downloading}
                icon={<Download className="h-4 w-4" />}
                onClick={() => void handleDownload()}
              >
                Download File
              </Button>
            </div>
          ) : kind === "download-only" ? (
            <div className="flex max-w-md flex-col items-center gap-4 rounded-2xl border border-blue-100 bg-white p-8 text-center shadow-xs">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB]">
                <FileArchive className="h-7 w-7" />
              </span>
              <div>
                <p className="text-base font-bold text-slate-900">Preview not available</p>
                <p className="mt-1 text-xs leading-5 text-slate-600">
                  Direct browser preview is not supported for{" "}
                  <span className="font-mono font-semibold text-[#2563EB]">
                    {ext || previewFile.extension}
                  </span>{" "}
                  files. Download the file to open it on your device.
                </p>
              </div>
              <Button
                full={false}
                loading={downloading}
                icon={<Download className="h-4 w-4" />}
                onClick={() => void handleDownload()}
              >
                Download {previewFile.name}
              </Button>
            </div>
          ) : kind === "image" && mediaUrl ? (
            <img
              src={mediaUrl}
              alt={previewFile.name}
              width={800}
              height={600}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className="h-auto max-h-[70vh] w-auto max-w-full rounded-xl border border-slate-200 bg-white object-contain shadow-xs"
            />
          ) : kind === "pdf" && mediaUrl ? (
            <iframe
              src={mediaUrl}
              title={previewFile.name}
              className="h-[72vh] w-full rounded-xl border border-slate-200 bg-white"
            />
          ) : kind === "video" && mediaUrl ? (
            <video
              src={mediaUrl}
              controls
              className="max-h-[70vh] w-full rounded-xl bg-black shadow-sm"
            >
              Your browser does not support HTML5 video playback.
            </video>
          ) : kind === "audio" && mediaUrl ? (
            <div className="flex w-full max-w-lg flex-col items-center gap-5 rounded-2xl border border-blue-100 bg-white p-8 text-center shadow-xs">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB]">
                <Music className="h-7 w-7" />
              </span>
              <p className="max-w-full truncate text-sm font-bold text-slate-900">
                {previewFile.name}
              </p>
              <audio src={mediaUrl} controls className="w-full">
                Your browser does not support HTML5 audio playback.
              </audio>
            </div>
          ) : kind === "office" ? (
            officeViewerUrl ? (
              <iframe
                src={officeViewerUrl}
                title={previewFile.name}
                className="h-[72vh] w-full rounded-xl border border-slate-200 bg-white"
              />
            ) : (
              <div className="flex max-w-md flex-col items-center gap-4 rounded-2xl border border-blue-100 bg-white p-8 text-center shadow-xs">
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB]">
                  <FileText className="h-7 w-7" />
                </span>
                <div>
                  <p className="text-base font-bold text-slate-900">
                    Office Document Stored Locally in Vault
                  </p>
                  <p className="mt-1 text-xs leading-5 text-slate-600">
                    Google Docs Viewer requires a public cloud URL. Download this document to view
                    it in Microsoft Office, LibreOffice, or Google Docs.
                  </p>
                </div>
                <Button
                  full={false}
                  loading={downloading}
                  icon={<Download className="h-4 w-4" />}
                  onClick={() => void handleDownload()}
                >
                  Download {previewFile.name}
                </Button>
              </div>
            )
          ) : kind === "code" ? (
            isHtmlFile && htmlTab === "preview" ? (
              <iframe
                title={`${previewFile.name} Live Preview`}
                srcDoc={codeText}
                sandbox="allow-scripts allow-modals"
                className="h-[70vh] w-full rounded-xl border border-slate-200 bg-white"
              />
            ) : (
              <div className="h-[70vh] w-full overflow-hidden rounded-xl border border-slate-200 bg-white">
                <Editor
                  height="100%"
                  theme="vs"
                  language={getMonacoLanguageForExtension(previewFile.name || ext)}
                  value={codeText}
                  options={{
                    readOnly: true,
                    domReadOnly: true,
                    fontSize: 13.5,
                    fontFamily: "'JetBrains Mono', monospace",
                    minimap: { enabled: false },
                    scrollBeyondLastLine: false,
                    wordWrap: "on",
                    automaticLayout: true,
                    padding: { top: 14, bottom: 14 },
                  }}
                />
              </div>
            )
          ) : null}
        </div>
      </div>
    </div>
  );
}
