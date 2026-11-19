import { ArrowLeft, Plus, Search, X } from "lucide-react";
import React, { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useDialog } from "../components/Dialogs";
import { AuthGuard } from "../components/ProfileSelectors";
import SeoHead from "../components/SeoHead";
import UploadSheet from "../components/UploadSheet";
import { Button, EmptyState, IconButton, PageTitle } from "../components/ui";
import VaultFileCard from "../components/VaultFileCard";
import { useApp } from "../context/AppContext";
import { VAULT_CATEGORIES, type VaultCategoryId, type VaultFile } from "../types";

function CategoryContent() {
  const { category: categoryId = "" } = useParams<{ category: string }>();
  const navigate = useNavigate();
  const dialog = useDialog();
  const { files, deleteFile } = useApp();
  const [search, setSearch] = useState("");
  const [uploadVisible, setUploadVisible] = useState(false);

  const category = VAULT_CATEGORIES.find((item) => item.id === categoryId);
  const isStorage = categoryId === "storage";

  const matchedFiles = useMemo(
    () =>
      files.filter((file) => {
        const belongs = isStorage || file.category === categoryId;
        return belongs && file.name.toLowerCase().includes(search.trim().toLowerCase());
      }),
    [categoryId, files, isStorage, search],
  );

  if (!category && !isStorage) {
    return (
      <div className="flex min-h-[45vh] flex-col items-center justify-center gap-4 text-center">
        <SeoHead
          title="Category Not Found – ProVault Cloud Workspace"
          description="The requested ProVault category could not be found. Return to Folders & Categories to browse your organized student cloud files."
          keywords="ProVault category not found, cloud folders"
        />
        <h1 className="text-xl font-bold text-slate-900">Category not found</h1>
        <Button full={false} onClick={() => navigate("/folders")}>
          Back to Folders
        </Button>
      </div>
    );
  }

  const displayTitle = isStorage ? "All Cloud Vault Files" : (category?.title ?? "Files");
  const categoryValue: VaultCategoryId = isStorage ? "storage" : (categoryId as VaultCategoryId);

  const confirmDelete = async (file: VaultFile) => {
    const ok = await dialog.confirm({
      title: "Delete from ProVault?",
      message: `"${file.name}" will be permanently removed from your vault.`,
      confirmLabel: "Delete",
      destructive: true,
    });
    if (ok) await deleteFile(file);
  };

  return (
    <div className="flex flex-col gap-5">
      <SeoHead
        title={`${displayTitle} – ProVault Cloud Workspace`}
        description={`Browse, search, upload, download, and preview your academic files stored inside ${displayTitle} on ProVault Cloud Workspace.`}
        keywords={`ProVault ${displayTitle}, student cloud files, file preview`}
      />
      <div className="flex items-center gap-2.5">
        <IconButton label="Back" onClick={() => navigate(-1)}>
          <ArrowLeft className="h-5 w-5" />
        </IconButton>
        <div className="flex-1">
          <PageTitle
            title={displayTitle}
            subtitle={`${matchedFiles.length} ${matchedFiles.length === 1 ? "file" : "files"} stored`}
            action={
              <Button
                full={false}
                icon={<Plus className="h-4 w-4" />}
                onClick={() => setUploadVisible(true)}
              >
                Add File
              </Button>
            }
          />
        </div>
      </div>

      <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-1 focus-within:border-[#2563EB] focus-within:ring-2 focus-within:ring-[#2563EB]/15">
        <Search className="h-4 w-4 shrink-0 text-slate-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={`Search inside ${displayTitle.toLowerCase()}...`}
          aria-label={`Search ${displayTitle}`}
          className="h-10 flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
        />
        {search ? (
          <IconButton label="Clear search" onClick={() => setSearch("")} className="h-8 w-8">
            <X className="h-4 w-4" />
          </IconButton>
        ) : null}
      </div>

      {matchedFiles.length > 0 ? (
        <div className="grid gap-3 md:grid-cols-2">
          {matchedFiles.map((file) => (
            <VaultFileCard
              key={file.id}
              file={file}
              onDelete={() => void confirmDelete(file)}
            />
          ))}
        </div>
      ) : (
        <EmptyState
          title={search ? "No matching files" : "No files in this category yet"}
          description={
            search
              ? "Try another search term."
              : "Upload a file from your device or import a GitHub URL."
          }
          action={
            !search ? (
              <Button
                full={false}
                icon={<Plus className="h-4 w-4" />}
                onClick={() => setUploadVisible(true)}
              >
                Upload File
              </Button>
            ) : undefined
          }
        />
      )}

      <UploadSheet
        visible={uploadVisible}
        folderName={displayTitle}
        category={categoryValue}
        autoRouteByFormat={false}
        onClose={() => setUploadVisible(false)}
      />
    </div>
  );
}

export default function CategoryPage() {
  return (
    <AuthGuard>
      <CategoryContent />
    </AuthGuard>
  );
}
