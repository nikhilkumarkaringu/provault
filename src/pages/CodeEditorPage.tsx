import Editor from "@monaco-editor/react";
import {
  ArrowLeft,
  CheckCircle2,
  Code,
  Download,
  FileCode2,
  FilePlus2,
  FolderOpen,
  Loader2,
  Play,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useDialog } from "../components/Dialogs";
import { AuthGuard } from "../components/ProfileSelectors";
import SeoHead from "../components/SeoHead";
import UploadSheet from "../components/UploadSheet";
import {
  Banner,
  Button,
  Card,
  EmptyState,
  PageTitle,
  ProgressBar,
  type BannerTone,
} from "../components/ui";
import { useApp } from "../context/AppContext";
import { useTheme } from "../context/ThemeContext";
import { STORAGE_KEYS, mapExtensionToRunnerLanguage } from "../lib/terminalRunner";
import { downloadBlob, formatTimeAgo } from "../lib/utils";
import {
  CODE_LAB_LANGUAGES,
  PROGRAMMING_LANGUAGES,
  getMonacoLanguageForExtension,
  isEditableCodeFile,
  type ProgrammingLanguage,
  type VaultFile,
} from "../types";

type CodeLabScreen = "list" | "select-language" | "editor";

interface StoredEditorMeta {
  activeFileId?: string | null;
  baseName?: string;
  lockedExtension?: string;
  isDirty?: boolean;
}

/**
 * Strips any dot and any extension(s) typed by the user so only the clean base file name remains.
 * Never allows double extensions (e.g. "main.py" or "app.py.py" -> "main" / "app").
 */
function sanitizeEditableBaseName(rawInput: string): string {
  const trimmed = rawInput.trim();
  const dotIdx = trimmed.indexOf(".");
  const withoutExt = dotIdx !== -1 ? trimmed.slice(0, dotIdx) : trimmed;
  return withoutExt.replace(/[\\/:*?"<>|]/g, "_").trim();
}

function getDefaultBaseForExtension(ext: string): string {
  const lower = ext.toLowerCase();
  if (lower === ".java") return "Main";
  if (lower === ".html" || lower === ".htm") return "index";
  if (lower === ".js" || lower === ".jsx" || lower === ".ts") return "script";
  return "main";
}

function extensionFromRunnerLanguage(lang: string): string {
  const normalized = lang.trim().toLowerCase();
  if (normalized === "c") return ".c";
  if (normalized === "c++" || normalized === "cpp") return ".cpp";
  if (normalized === "java") return ".java";
  if (normalized === "javascript" || normalized === "js") return ".js";
  if (normalized === "html") return ".html";
  if (normalized === "python" || normalized === "py") return ".py";
  return ".c";
}

function splitVaultFileName(fullName: string, rawExt: string): { base: string; lockedExt: string } {
  const fallbackExt = rawExt && rawExt.startsWith(".") ? rawExt.toLowerCase() : ".txt";
  const lastDot = fullName.lastIndexOf(".");
  if (lastDot > 0) {
    const ext = fullName.slice(lastDot).toLowerCase();
    const base = sanitizeEditableBaseName(fullName.slice(0, lastDot));
    return {
      base: base || getDefaultBaseForExtension(ext),
      lockedExt: ext,
    };
  }
  const cleanBase = sanitizeEditableBaseName(fullName);
  return {
    base: cleanBase || getDefaultBaseForExtension(fallbackExt),
    lockedExt: fallbackExt,
  };
}

function readRestoredSession(isRestore: boolean): {
  restored: boolean;
  activeFileId: string | null;
  baseName: string;
  lockedExtension: string;
  code: string;
  isDirty: boolean;
} {
  const defaultCode = CODE_LAB_LANGUAGES.find((l) => l.id === "python")?.starterTemplate ?? "";
  if (!isRestore) {
    return {
      restored: false,
      activeFileId: null,
      baseName: "main",
      lockedExtension: ".py",
      code: defaultCode,
      isDirty: false,
    };
  }

  try {
    const savedCode = localStorage.getItem(STORAGE_KEYS.CODE);
    const savedLang = localStorage.getItem(STORAGE_KEYS.LANGUAGE) ?? "c";
    const metaRaw = localStorage.getItem(STORAGE_KEYS.EDITOR_META);
    const meta: StoredEditorMeta = metaRaw ? (JSON.parse(metaRaw) as StoredEditorMeta) : {};

    const resolvedExt = meta.lockedExtension || extensionFromRunnerLanguage(savedLang);
    const resolvedBase =
      (meta.baseName && sanitizeEditableBaseName(meta.baseName)) ||
      getDefaultBaseForExtension(resolvedExt);

    return {
      restored: true,
      activeFileId: meta.activeFileId ?? null,
      baseName: resolvedBase,
      lockedExtension: resolvedExt,
      code: savedCode ?? "",
      isDirty: Boolean(meta.isDirty),
    };
  } catch {
    return {
      restored: false,
      activeFileId: null,
      baseName: "main",
      lockedExtension: ".py",
      code: defaultCode,
      isDirty: false,
    };
  }
}

function CodeLabContent() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const dialog = useDialog();
  const { files, loadCodeContent, saveCodeFile, deleteFile } = useApp();
  const { isDark } = useTheme();

  const editableFiles = useMemo(
    () => files.filter((file) => isEditableCodeFile(file)),
    [files],
  );

  const requestedFileId = searchParams.get("fileId") ?? "";
  const isRestoreParam = searchParams.get("restore") === "1";

  const initialSession = useMemo(() => readRestoredSession(isRestoreParam), [isRestoreParam]);

  const [screen, setScreen] = useState<CodeLabScreen>(
    initialSession.restored || requestedFileId ? "editor" : "list",
  );
  const [activeFileId, setActiveFileId] = useState<string | null>(initialSession.activeFileId);
  const [baseName, setBaseName] = useState<string>(initialSession.baseName);
  const [lockedExtension, setLockedExtension] = useState<string>(initialSession.lockedExtension);
  const [code, setCode] = useState<string>(initialSession.code);
  const [loadingFile, setLoadingFile] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [saveProgress, setSaveProgress] = useState<number>(0);
  const [isDirty, setIsDirty] = useState<boolean>(initialSession.isDirty);
  const [uploadVisible, setUploadVisible] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ message: string; tone: BannerTone } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const skipNextCloudFetchRef = useRef<boolean>(initialSession.restored);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Clean up ?restore=1 query parameter after restoring from Terminal Page
  useEffect(() => {
    if (!isRestoreParam) return;
    if (activeFileId) {
      setSearchParams({ fileId: activeFileId }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  }, [activeFileId, isRestoreParam, setSearchParams]);

  const activeVaultFile: VaultFile | null = useMemo(
    () => editableFiles.find((f) => f.id === activeFileId) ?? null,
    [editableFiles, activeFileId],
  );

  const monacoLanguage = useMemo(
    () => getMonacoLanguageForExtension(lockedExtension),
    [lockedExtension],
  );

  const resolvedFullFileName = useMemo(() => {
    const stripped = sanitizeEditableBaseName(baseName);
    const finalBase = stripped || getDefaultBaseForExtension(lockedExtension);
    return `${finalBase}${lockedExtension}`;
  }, [baseName, lockedExtension]);

  const openVaultCodeFile = useCallback(
    async (target: VaultFile) => {
      setScreen("editor");
      setLoadingFile(true);
      setFeedback(null);
      try {
        const text = await loadCodeContent(target);
        const { base, lockedExt } = splitVaultFileName(target.name, target.extension);
        setActiveFileId(target.id);
        setBaseName(base);
        setLockedExtension(lockedExt);
        setCode(text);
        setIsDirty(false);
        setSearchParams({ fileId: target.id }, { replace: true });
      } catch (error: unknown) {
        setFeedback({
          message:
            error instanceof Error
              ? error.message
              : "Could not load source code from cloud storage.",
          tone: "error",
        });
      } finally {
        setLoadingFile(false);
      }
    },
    [loadCodeContent, setSearchParams],
  );

  // Open ?fileId=... automatically if navigated via query string (unless just restored from Terminal)
  useEffect(() => {
    if (!requestedFileId) return;
    if (skipNextCloudFetchRef.current) {
      skipNextCloudFetchRef.current = false;
      return;
    }
    if (requestedFileId === activeFileId && screen === "editor") return;
    const found = editableFiles.find((item) => item.id === requestedFileId);
    if (found) {
      void openVaultCodeFile(found);
    }
  }, [requestedFileId, editableFiles, activeFileId, screen, openVaultCodeFile]);

  // Reset to Code Lab list when user clicks "Code Lab" tab in main navigation
  useEffect(() => {
    const navState = location.state as { fromNav?: boolean } | null;
    if (navState?.fromNav && !requestedFileId && !isRestoreParam) {
      setScreen("list");
    }
  }, [isRestoreParam, location.key, location.state, requestedFileId]);

  const handleOpenLanguagePicker = async () => {
    if (screen === "editor" && isDirty) {
      const discard = await dialog.confirm({
        title: "Unsaved changes in editor",
        message: "Creating a new code file will discard unsaved edits in the current file.",
        confirmLabel: "Continue",
        destructive: true,
      });
      if (!discard) return;
    }
    setFeedback(null);
    setScreen("select-language");
  };

  const handleSelectLanguage = (lang: ProgrammingLanguage) => {
    setActiveFileId(null);
    setBaseName(lang.defaultBaseName);
    setLockedExtension(lang.extension);
    setCode(lang.starterTemplate);
    setIsDirty(false);
    setFeedback(null);
    setSearchParams({}, { replace: true });
    setScreen("editor");
  };

  const handleBackToCodeLabList = () => {
    setSearchParams({}, { replace: true });
    setScreen("list");
  };

  const handleSaveToStorage = useCallback(async () => {
    const cleanBase =
      sanitizeEditableBaseName(baseName) || getDefaultBaseForExtension(lockedExtension);
    const singleExtFileName = `${cleanBase}${lockedExtension}`;

    // Keep input visually synced with stripped base name (no dots or duplicate extensions)
    setBaseName(cleanBase);

    setSaving(true);
    setSaveProgress(10);
    setFeedback(null);
    try {
      const saved = await saveCodeFile({
        existingFile: activeVaultFile,
        fileName: singleExtFileName,
        extension: lockedExtension,
        code,
        onProgress: (pct) => setSaveProgress(pct),
      });
      const parsedSaved = splitVaultFileName(saved.name, saved.extension);
      setActiveFileId(saved.id);
      setBaseName(parsedSaved.base);
      setLockedExtension(parsedSaved.lockedExt);
      setIsDirty(false);
      setSearchParams({ fileId: saved.id }, { replace: true });
      showToast(`Saved "${saved.name}" to Code Lab`);
    } catch (error: unknown) {
      console.log("Code Lab save failed:", error);
      const isLoggedOut = error instanceof Error && error.message === "Please login";
      setFeedback({
        message: isLoggedOut
          ? "Please login"
          : "Upload could not be completed, please login again and try",
        tone: "error",
      });
    } finally {
      setSaving(false);
      setSaveProgress(0);
    }
  }, [
    activeVaultFile,
    baseName,
    code,
    lockedExtension,
    saveCodeFile,
    setSearchParams,
    showToast,
  ]);

  // Ctrl+S / Cmd+S shortcut in editor
  useEffect(() => {
    if (screen !== "editor") return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (!saving) void handleSaveToStorage();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleSaveToStorage, saving, screen]);

  const handleRunInTerminal = () => {
    const runnerLanguage = mapExtensionToRunnerLanguage(lockedExtension);
    const cleanBase =
      sanitizeEditableBaseName(baseName) || getDefaultBaseForExtension(lockedExtension);

    try {
      localStorage.setItem(STORAGE_KEYS.CODE, code);
      localStorage.setItem(STORAGE_KEYS.LANGUAGE, runnerLanguage);
      localStorage.setItem(
        STORAGE_KEYS.EDITOR_META,
        JSON.stringify({
          activeFileId,
          baseName: cleanBase,
          lockedExtension,
          isDirty,
        } satisfies StoredEditorMeta),
      );
      localStorage.removeItem(STORAGE_KEYS.TERMINAL_CLEARED);
    } catch {
      // Proceed to navigate even if browser storage is restricted
    }

    navigate("/terminal");
  };

  const handleAllClear = () => {
    setCode("");
    setIsDirty(false);
    setFeedback(null);

    try {
      localStorage.removeItem(STORAGE_KEYS.CODE);
      localStorage.removeItem(STORAGE_KEYS.LANGUAGE);
      localStorage.removeItem(STORAGE_KEYS.EDITOR_META);
      localStorage.setItem(STORAGE_KEYS.TERMINAL_CLEARED, "1");
    } catch {
      // Ignore storage errors
    }

    showToast("Cleared code editor, terminal output, and saved code");
  };

  const handleDeleteFile = async (target: VaultFile, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const ok = await dialog.confirm({
      title: "Delete code file?",
      message: `"${target.name}" will be permanently deleted from your Code Lab and cloud vault.`,
      confirmLabel: "Delete",
      destructive: true,
    });
    if (!ok) return;
    await deleteFile(target);
    if (activeFileId === target.id) {
      setActiveFileId(null);
      setIsDirty(false);
      setSearchParams({}, { replace: true });
      setScreen("list");
    }
    showToast(`Deleted "${target.name}"`);
  };

  const handleDownloadCopy = () => {
    downloadBlob(new Blob([code], { type: "text/plain;charset=utf-8" }), resolvedFullFileName);
  };

  return (
    <div className="flex flex-col gap-6">
      <SeoHead
        title="Code Lab – Online Monaco Editor & Compiler | ProVault"
        description="Write, edit, save, and run C, C++, Java, Python, JavaScript, and HTML programs online inside ProVault's Monaco Code Lab workspace."
        keywords="ProVault Code Lab, Monaco code editor online, run Python C C++ Java online"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          name: "ProVault Code Lab",
          applicationCategory: "DeveloperApplication",
          operatingSystem: "All",
          description:
            "Write, edit, save, and run C, C++, Java, Python, JavaScript, and HTML programs online inside ProVault's Monaco Code Lab workspace.",
          offers: {
            "@type": "Offer",
            price: "0",
            priceCurrency: "USD",
          },
        }}
      />
      {/* Floating Save Toast */}
      {toastMessage ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 right-4 z-50 flex items-center gap-2.5 rounded-xl border border-blue-200 bg-[#2563EB] px-4 py-3 text-xs font-semibold text-white shadow-lg md:bottom-6 md:right-6"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      ) : null}

      {feedback ? (
        <Banner
          message={feedback.message}
          tone={feedback.tone}
          onDismiss={() => setFeedback(null)}
        />
      ) : null}

      {/* SCREEN 1: CODE LAB SAVED FILES LIST */}
      {screen === "list" ? (
        <>
          <PageTitle
            title="Code Lab"
            subtitle="Create, run, and save C, C++, HTML, Python, Java, and JavaScript programs directly in your cloud vault."
            action={
              <div className="flex flex-wrap items-center gap-2.5">
                <Button
                  variant="outline"
                  full={false}
                  icon={<Upload className="h-4 w-4" />}
                  onClick={() => setUploadVisible(true)}
                >
                  Upload Code File
                </Button>
                <Button
                  full={false}
                  icon={<FilePlus2 className="h-4 w-4" />}
                  onClick={() => void handleOpenLanguagePicker()}
                >
                  New Code File
                </Button>
              </div>
            }
          />

          <Card className="flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <FolderOpen className="h-4 w-4 text-[#2563EB]" />
                <h2 className="text-base font-bold text-slate-900">Saved Code Lab Files</h2>
              </div>
              <span className="font-mono tabular-nums text-xs font-semibold text-[#2563EB]">
                {editableFiles.length} {editableFiles.length === 1 ? "file" : "files"}
              </span>
            </div>

            {editableFiles.length > 0 ? (
              <div className="grid gap-3 md:grid-cols-2">
                {editableFiles.map((file) => (
                  <div
                    key={file.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => void openVaultCodeFile(file)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        void openVaultCodeFile(file);
                      }
                    }}
                    className="group flex min-h-[72px] cursor-pointer items-center gap-3.5 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left transition duration-150 hover:border-[#2563EB] hover:bg-[#EFF6FF]/35"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
                      <Code className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-mono text-sm font-semibold text-slate-900 group-hover:text-[#2563EB]">
                        {file.name}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
                        {formatTimeAgo(file.createdAtMs)} · {file.sizeFormatted} · {file.extension}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Delete ${file.name}`}
                      title={`Delete ${file.name}`}
                      onClick={(e) => void handleDeleteFile(file, e)}
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                title="No Code Lab files saved yet"
                description="Click New Code File to pick a language (C, C++, HTML, Python, Java, or JavaScript) and start coding in Monaco Editor."
                action={
                  <Button
                    full={false}
                    icon={<FilePlus2 className="h-4 w-4" />}
                    onClick={() => void handleOpenLanguagePicker()}
                  >
                    New Code File
                  </Button>
                }
              />
            )}
          </Card>
        </>
      ) : null}

      {/* SCREEN 2: SELECT LANGUAGE */}
      {screen === "select-language" ? (
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleBackToCodeLabList}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:border-[#2563EB] hover:text-[#2563EB]"
                aria-label="Back to Code Lab"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                  Select Language
                </h1>
                <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
                  Choose a language to open Monaco Editor with a ready-to-run starter template.
                </p>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {CODE_LAB_LANGUAGES.map((lang) => {
              const autoFileName = `${lang.defaultBaseName}${lang.extension}`;
              return (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => handleSelectLanguage(lang)}
                  className="group flex min-h-[148px] flex-col items-start justify-between rounded-2xl border border-slate-200 bg-white p-5 text-left transition duration-150 hover:border-[#2563EB] hover:bg-[#EFF6FF]/40 hover:shadow-sm"
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB] transition group-hover:bg-[#2563EB] group-hover:text-white">
                      <FileCode2 className="h-5 w-5" />
                    </span>
                    <span className="rounded-lg border border-blue-200 bg-[#EFF6FF] px-2.5 py-1 font-mono text-xs font-bold text-[#2563EB]">
                      {autoFileName}
                    </span>
                  </div>
                  <div className="mt-4">
                    <h2 className="text-base font-bold text-slate-900 group-hover:text-[#2563EB]">
                      {lang.displayName}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">{lang.subtitle}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* SCREEN 3: MONACO EDITOR WORKSPACE */}
      {screen === "editor" ? (
        <div className="flex flex-col gap-4">
          <h1 className="sr-only">Code Lab Editor – {resolvedFullFileName}</h1>
          {/* Top Navigation Bar inside Code Lab Editor */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleBackToCodeLabList}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-[#2563EB] hover:text-[#2563EB]"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Code Lab Files ({editableFiles.length})</span>
              </button>

              <button
                type="button"
                onClick={() => void handleOpenLanguagePicker()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-blue-200 bg-[#EFF6FF] px-3.5 py-2 text-xs font-semibold text-[#2563EB] transition hover:bg-blue-100"
              >
                <FilePlus2 className="h-4 w-4" />
                <span>New Code File</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadCopy}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-[#2563EB] hover:text-[#2563EB]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download</span>
              </button>
              {activeVaultFile ? (
                <button
                  type="button"
                  onClick={() => void handleDeleteFile(activeVaultFile)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-red-600 transition hover:border-red-300 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>
          </div>

          {saving ? (
            <ProgressBar
              value={saveProgress}
              label={`Saving ${resolvedFullFileName} to Code Lab...`}
            />
          ) : null}

          {/* Editor Card: [ editable name ] + [ locked extension in grey ] + Save + Run in Terminal + All Clear */}
          <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/80 px-4 py-3">
              {/* File Name Input with Locked Grey Extension */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex items-stretch overflow-hidden rounded-xl border border-slate-300 bg-white focus-within:border-[#2563EB] focus-within:ring-2 focus-within:ring-[#2563EB]/20">
                  <input
                    type="text"
                    value={baseName}
                    onChange={(e) => {
                      setBaseName(e.target.value);
                      setIsDirty(true);
                    }}
                    onBlur={() => {
                      const clean = sanitizeEditableBaseName(baseName);
                      if (clean !== baseName) {
                        setBaseName(clean || getDefaultBaseForExtension(lockedExtension));
                      }
                    }}
                    placeholder={getDefaultBaseForExtension(lockedExtension)}
                    aria-label="Code file name without extension"
                    className="min-w-[130px] max-w-[220px] bg-white px-3 py-2 font-mono text-xs font-semibold text-slate-900 outline-none sm:text-sm"
                  />
                  <span
                    aria-label={`Locked extension ${lockedExtension}`}
                    title="File extension is locked to the selected language"
                    className="inline-flex select-none items-center border-l border-slate-200 bg-slate-200/80 px-3 py-2 font-mono text-xs font-bold text-slate-600 sm:text-sm"
                  >
                    {lockedExtension}
                  </span>
                </div>

                <span className="hidden text-xs font-mono text-slate-500 sm:inline">
                  {monacoLanguage}
                  {isDirty ? " · Unsaved" : activeVaultFile ? " · Saved" : ""}
                </span>
              </div>

              {/* Save + Run in Terminal + All Clear (Right Corner) */}
              <div className="ml-auto flex flex-wrap items-center gap-2.5 shrink-0">
                <Button
                  variant="outline"
                  full={false}
                  loading={saving}
                  icon={<Save className="h-4 w-4 text-[#2563EB]" />}
                  onClick={() => void handleSaveToStorage()}
                  className="min-h-[40px] border-blue-200 px-4 py-2 text-xs sm:text-sm"
                >
                  Save
                </Button>

                <Button
                  variant="primary"
                  full={false}
                  disabled={saving}
                  icon={<Play className="h-4 w-4 fill-current" />}
                  onClick={handleRunInTerminal}
                  className="min-h-[40px] px-4 py-2 text-xs sm:text-sm"
                >
                  Run in Terminal
                </Button>

                <Button
                  variant="danger"
                  full={false}
                  disabled={saving}
                  icon={<Trash2 className="h-4 w-4" />}
                  onClick={handleAllClear}
                  className="min-h-[40px] px-4 py-2 text-xs sm:text-sm"
                >
                  All Clear
                </Button>
              </div>
            </div>

            {/* Monaco Editor Surface */}
            <div className="relative h-[560px] w-full bg-white">
              {loadingFile ? (
                <div className="flex h-full items-center justify-center gap-2 text-sm text-slate-600">
                  <Loader2 className="h-5 w-5 animate-spin text-[#2563EB]" />
                  <span>Loading file from Code Lab...</span>
                </div>
              ) : (
                <Editor
                  height="100%"
                  theme={isDark ? "vs-dark" : "vs"}
                  language={monacoLanguage}
                  value={code}
                  onChange={(val) => {
                    setCode(val ?? "");
                    setIsDirty(true);
                  }}
                  options={{
                    fontSize: 14,
                    fontFamily: "'JetBrains Mono', monospace",
                    minimap: { enabled: false },
                    scrollBeyondLastLine: false,
                    wordWrap: "on",
                    automaticLayout: true,
                    tabSize: 4,
                    padding: { top: 14, bottom: 14 },
                    renderLineHighlight: "all",
                  }}
                />
              )}
            </div>
          </div>
        </div>
      ) : null}

      <UploadSheet
        visible={uploadVisible}
        folderName="Code Lab"
        category="code"
        onClose={() => setUploadVisible(false)}
      />
    </div>
  );
}

export default function CodeEditorPage() {
  return (
    <AuthGuard>
      <CodeLabContent />
    </AuthGuard>
  );
}
