import {
  ArrowRight,
  ArrowUpRight,
  Code,
  HardDrive,
  Info,
  Plus,
  Search,
  User,
  X,
} from "lucide-react";
import React, { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import CategoryInfoModal from "../components/CategoryInfoModal";
import { useDialog } from "../components/Dialogs";
import { CATEGORY_ICONS } from "../components/icons";
import { AuthGuard } from "../components/ProfileSelectors";
import SeoHead from "../components/SeoHead";
import UploadSheet from "../components/UploadSheet";
import { Banner, Button, Card, EmptyState, IconButton } from "../components/ui";
import VaultFileCard from "../components/VaultFileCard";
import { useApp } from "../context/AppContext";
import {
  VAULT_CATEGORIES,
  type VaultCategory,
  type VaultCategoryId,
  type VaultFile,
} from "../types";

function DashboardContent() {
  const navigate = useNavigate();
  const dialog = useDialog();
  const { user, profile, files, filesLoading, quota, deleteFile } = useApp();
  const [search, setSearch] = useState("");
  const [uploadVisible, setUploadVisible] = useState(false);
  const [infoCategory, setInfoCategory] = useState<VaultCategory | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);

  const queryText = search.trim().toLowerCase();

  const filteredCategories = useMemo(
    () =>
      VAULT_CATEGORIES.filter((cat) =>
        `${cat.title} ${cat.subtitle}`.toLowerCase().includes(queryText),
      ),
    [queryText],
  );

  const filteredFiles = useMemo(
    () =>
      files.filter((file) =>
        `${file.name} ${file.category} ${file.extension}`.toLowerCase().includes(queryText),
      ),
    [files, queryText],
  );

  const displayName = profile.fullName.trim() || user?.email?.split("@")[0] || "Developer";

  const confirmDeleteFile = async (file: VaultFile) => {
    const ok = await dialog.confirm({
      title: "Delete from ProVault?",
      message: `"${file.name}" will be permanently removed from your vault and your 15 GB storage quota will be updated.`,
      confirmLabel: "Delete",
      destructive: true,
    });
    if (!ok) return;
    try {
      await deleteFile(file);
    } catch (error: unknown) {
      await dialog.alert(
        "Could not delete file",
        error instanceof Error ? error.message : "Please try again.",
      );
    }
  };

  const openCategory = (categoryId: VaultCategoryId) => {
    navigate(categoryId === "storage" ? "/category/storage" : `/category/${categoryId}`);
  };

  return (
    <div className="flex flex-col gap-8">
      <SeoHead
        title="Dashboard – ProVault Student Cloud Workspace"
        description="Manage your 15 GB ProVault cloud storage quota, GitHub repository bookmarks, categorized academic files, and Monaco Code Lab projects."
        keywords="ProVault dashboard, student cloud storage, 15GB academic vault, GitHub repository organizer"
      />
      {/* Greeting & Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <Link
            to="/profile"
            aria-label="Open profile"
            className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#2563EB]/20 bg-[#EFF6FF] text-[#2563EB]"
          >
            {profile.photoURL ? (
              <img
                src={profile.photoURL}
                alt={displayName}
                width={48}
                height={48}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <User className="h-6 w-6" />
            )}
          </Link>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Welcome, {displayName}
            </h1>
            <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
              Manage your cloud vault, GitHub links, and Code Lab files.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            full={false}
            icon={<Plus className="h-4 w-4" />}
            onClick={() => setUploadVisible(true)}
          >
            Upload / Import
          </Button>
        </div>
      </div>

      {uploadNotice ? (
        <Banner
          message={uploadNotice}
          tone="success"
          onDismiss={() => setUploadNotice(null)}
        />
      ) : null}

      {/* Hero Banner + 15 GB Storage Quota Strip */}
      <div className="grid gap-4 lg:grid-cols-12 items-stretch">
        <div className="flex flex-col justify-between gap-4 rounded-2xl bg-[#2563EB] p-6 text-white sm:p-7 lg:col-span-7">
          <div className="flex flex-col gap-2">
            <h2
              className="text-xl font-bold leading-snug sm:text-2xl"
              style={{ textWrap: "balance" }}
            >
              Permanent cloud storage with instant Code Lab execution.
            </h2>
            <p className="max-w-lg text-xs leading-5 text-blue-100 sm:text-sm">
              Upload documents, certificates, media, or source code from your device, or import
              GitHub repositories directly. Click any file to preview it instantly in your browser.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => setUploadVisible(true)}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-bold text-[#2563EB] whitespace-nowrap shrink-0 transition hover:bg-blue-50"
            >
              <Plus className="h-4 w-4" />
              <span>Add File or GitHub URL</span>
            </button>
            <Link
              to="/code-editor"
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition hover:bg-white/20"
            >
              <Code className="h-4 w-4" />
              <span>Open Code Lab</span>
            </Link>
          </div>
        </div>

        <Card className="flex flex-col justify-between gap-4 lg:col-span-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
                <HardDrive className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Cloud Storage Quota</h3>
                <p className="text-xs text-slate-500">15 GB free per ProVault account</p>
              </div>
            </div>
            <span className="font-mono tabular-nums text-sm font-bold text-[#2563EB]">
              {quota.percentUsed}%
            </span>
          </div>

          <div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-blue-100">
              <div
                className="h-full rounded-full bg-[#2563EB] transition-all duration-200"
                style={{ width: `${Math.max(quota.usedBytes > 0 ? 1.5 : 0, quota.percentUsed)}%` }}
              />
            </div>
            <div className="mt-2.5 flex items-center justify-between text-xs text-slate-600 font-mono tabular-nums">
              <span>{quota.usedFormatted} used</span>
              <span>{quota.limitFormatted} total</span>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600">
            <span className="font-mono tabular-nums">
              {files.length} {files.length === 1 ? "file" : "files"} stored
            </span>
            <Link
              to="/category/storage"
              className="inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:underline"
            >
              <span>View all files</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </Card>
      </div>

      {/* Search Input */}
      <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-1 focus-within:border-[#2563EB] focus-within:ring-2 focus-within:ring-[#2563EB]/15">
        <Search className="h-4 w-4 shrink-0 text-slate-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search files, extensions (.py, .html, .pdf), or categories..."
          aria-label="Search files and categories"
          className="h-10 flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
        />
        {search ? (
          <IconButton label="Clear search" onClick={() => setSearch("")} className="h-8 w-8">
            <X className="h-4 w-4" />
          </IconButton>
        ) : null}
      </div>

      {/* Categories Grid */}
      <section className="flex flex-col gap-3.5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Vault Categories</h2>
            <p className="text-xs text-slate-500">
              {VAULT_CATEGORIES.length} organized workspaces for your documents and code
            </p>
          </div>
          <Link
            to="/folders"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
          >
            <span>Custom Folders</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {filteredCategories.length > 0 ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {filteredCategories.map((cat) => {
              const count =
                cat.id === "storage"
                  ? files.length
                  : files.filter((f) => f.category === cat.id).length;
              const Icon = CATEGORY_ICONS[cat.id];
              return (
                <div
                  key={cat.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openCategory(cat.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openCategory(cat.id);
                    }
                  }}
                  className="relative flex min-h-[112px] cursor-pointer flex-col items-start justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4 text-left transition duration-150 hover:border-[#2563EB] hover:bg-[#EFF6FF]/35"
                >
                  <button
                    type="button"
                    aria-label={`Supported file types for ${cat.title}`}
                    title={`Supported file types for ${cat.title}`}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setInfoCategory(cat);
                    }}
                    onKeyDown={(e) => e.stopPropagation()}
                    className="absolute right-3 top-3 inline-flex h-7 w-7 items-center justify-center rounded-full border border-blue-200 bg-[#EFF6FF] text-[#2563EB] transition hover:bg-[#2563EB] hover:text-white"
                  >
                    <Info className="h-3.5 w-3.5" />
                  </button>

                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="w-full pr-6">
                    <p className="truncate text-sm font-semibold text-slate-900">{cat.title}</p>
                    <p className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
                      {count} {count === 1 ? "item" : "items"}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState title="No matching categories" description="Try a different search term." />
        )}
      </section>

      {/* Recent Files */}
      <section className="flex flex-col gap-3.5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {queryText ? "Matching Vault Files" : "Recent Files"}
            </h2>
            <p className="text-xs text-slate-500">
              Click any file to open in preview modal (or open links directly in a new tab)
            </p>
          </div>
          <Button
            variant="secondary"
            full={false}
            icon={<Plus className="h-4 w-4" />}
            onClick={() => setUploadVisible(true)}
            className="min-h-[38px] px-3 py-1.5 text-xs"
          >
            Add File
          </Button>
        </div>

        {filesLoading ? (
          <div className="grid gap-3 md:grid-cols-2">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-[72px] animate-pulse rounded-2xl border border-slate-200 bg-slate-50"
              />
            ))}
          </div>
        ) : filteredFiles.length > 0 ? (
          <div className="grid gap-3 md:grid-cols-2">
            {filteredFiles.slice(0, 10).map((file) => (
              <VaultFileCard
                key={file.id}
                file={file}
                onDelete={() => void confirmDeleteFile(file)}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            title={queryText ? "No matching files found" : "Your cloud vault is empty"}
            description={
              queryText
                ? "Try searching with another filename or extension."
                : "Upload documents or code files from your device, or import a GitHub repository URL."
            }
            action={
              !queryText ? (
                <Button
                  full={false}
                  icon={<Plus className="h-4 w-4" />}
                  onClick={() => setUploadVisible(true)}
                >
                  Upload First File
                </Button>
              ) : undefined
            }
          />
        )}
      </section>

      {/* Code Lab Shortcut */}
      <Card className="flex flex-wrap items-center justify-between gap-4 bg-[#EFF6FF]/45 border-blue-200">
        <div className="flex items-center gap-3.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#2563EB] text-white">
            <Code className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-bold text-slate-900">Code Lab (Monaco)</p>
            <p className="mt-0.5 text-xs text-slate-600">
              Create, run, and save C, HTML, Python, Java, and JavaScript code files directly in your cloud vault.
            </p>
          </div>
        </div>
        <Link
          to="/code-editor"
          className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition hover:bg-[#1D4ED8]"
        >
          <span>Launch Code Lab</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </Card>

      <CategoryInfoModal category={infoCategory} onClose={() => setInfoCategory(null)} />

      <UploadSheet
        visible={uploadVisible}
        folderName="ProVault"
        category="documents"
        autoRouteByFormat
        onUploaded={({ fileName, category }) => {
          const catTitle =
            VAULT_CATEGORIES.find((c) => c.id === category)?.title ?? "Vault";
          setUploadNotice(`"${fileName}" uploaded and moved to ${catTitle}.`);
        }}
        onClose={() => setUploadVisible(false)}
      />
    </div>
  );
}

export default function DashboardPage() {
  return (
    <AuthGuard>
      <DashboardContent />
    </AuthGuard>
  );
}
