import {
  ChevronRight,
  File as FileIcon,
  Folder,
  FolderPlus,
  Info,
  LayoutGrid,
  Plus,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import CategoryInfoModal from "../components/CategoryInfoModal";
import { useDialog } from "../components/Dialogs";
import { CATEGORY_ICONS } from "../components/icons";
import { AuthGuard } from "../components/ProfileSelectors";
import SeoHead from "../components/SeoHead";
import UploadSheet from "../components/UploadSheet";
import {
  Button,
  Card,
  EmptyState,
  Field,
  IconButton,
  Modal,
  PageTitle,
} from "../components/ui";
import VaultFileCard from "../components/VaultFileCard";
import { useApp } from "../context/AppContext";
import { VAULT_CATEGORIES, type VaultCategory, type VaultFile, type VaultFolder } from "../types";

const FOLDER_COLORS = ["#2563EB", "#1D4ED8", "#0284C7", "#0EA5E9", "#3B82F6", "#1E40AF"];
const REGULAR_CATEGORIES = VAULT_CATEGORIES.filter((c) => c.id !== "storage");

function FoldersContent() {
  const navigate = useNavigate();
  const dialog = useDialog();
  const { folders, files, createFolder, deleteFolder, deleteFile } = useApp();

  const [showModal, setShowModal] = useState(false);
  const [newName, setNewName] = useState("");
  const [selectedColor, setSelectedColor] = useState(FOLDER_COLORS[0] ?? "#2563EB");
  const [creating, setCreating] = useState(false);
  const [activeFolder, setActiveFolder] = useState<VaultFolder | null>(null);
  const [uploadTarget, setUploadTarget] = useState<VaultFolder | null>(null);
  const [infoCategory, setInfoCategory] = useState<VaultCategory | null>(null);

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      await dialog.alert("Folder name required", "Enter a name for your new folder.");
      return;
    }
    setCreating(true);
    try {
      await createFolder(newName, selectedColor);
      setNewName("");
      setSelectedColor(FOLDER_COLORS[0] ?? "#2563EB");
      setShowModal(false);
    } catch (error: unknown) {
      await dialog.alert(
        "Could not create folder",
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      setCreating(false);
    }
  };

  const handleRemoveFolder = async (folder: VaultFolder) => {
    const itemCount = files.filter((f) => f.folderId === folder.id).length;
    const ok = await dialog.confirm({
      title: "Delete folder?",
      message: `"${folder.name}" will be deleted. ${itemCount} ${
        itemCount === 1 ? "file" : "files"
      } inside will remain safe in your vault.`,
      confirmLabel: "Delete folder",
      destructive: true,
    });
    if (!ok) return;
    try {
      await deleteFolder(folder.id);
      if (activeFolder?.id === folder.id) setActiveFolder(null);
    } catch (error: unknown) {
      await dialog.alert(
        "Could not delete folder",
        error instanceof Error ? error.message : "Please try again.",
      );
    }
  };

  const handleDeleteFile = async (file: VaultFile) => {
    const ok = await dialog.confirm({
      title: "Delete file?",
      message: `Remove "${file.name}" permanently from your vault?`,
      confirmLabel: "Delete",
      destructive: true,
    });
    if (!ok) return;
    await deleteFile(file);
  };

  const folderFiles = activeFolder
    ? files.filter((f) => f.folderId === activeFolder.id)
    : [];

  return (
    <div className="flex flex-col gap-7">
      <SeoHead
        title="Folders & Categories – ProVault Cloud Workspace"
        description="Organize your college documents, source code files, certificates, AutoCAD drawings, and GitHub links into smart categories and custom folders."
        keywords="ProVault folders, smart file categories, student vault organizer, GitHub links"
      />
      <PageTitle
        title="Folders & Categories"
        subtitle="Organize your files into structured categories and custom blue folders."
        action={
          <Button
            full={false}
            icon={<FolderPlus className="h-4 w-4" />}
            onClick={() => setShowModal(true)}
          >
            New Folder
          </Button>
        }
      />

      <div className="grid grid-cols-3 gap-3">
        <SummaryCard label="Categories" value={String(REGULAR_CATEGORIES.length)} icon={LayoutGrid} />
        <SummaryCard label="Custom Folders" value={String(folders.length)} icon={Folder} />
        <SummaryCard label="Total Files" value={String(files.length)} icon={FileIcon} />
      </div>

      {/* Custom Folders Section */}
      <section className="flex flex-col gap-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">Custom Folders</h2>
          <span className="font-mono tabular-nums text-xs text-slate-500">
            {folders.length} {folders.length === 1 ? "folder" : "folders"}
          </span>
        </div>

        {folders.length > 0 ? (
          <div className="grid gap-3 md:grid-cols-2">
            {folders.map((folder) => {
              const count = files.filter((f) => f.folderId === folder.id).length;
              const isSelected = activeFolder?.id === folder.id;
              return (
                <div
                  key={folder.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setActiveFolder(isSelected ? null : folder)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setActiveFolder(isSelected ? null : folder);
                    }
                  }}
                  className={`flex min-h-[70px] cursor-pointer items-center gap-3.5 rounded-2xl border bg-white px-4 py-3 transition ${
                    isSelected
                      ? "border-[#2563EB] bg-[#EFF6FF]/50"
                      : "border-slate-200 hover:border-[#2563EB]"
                  }`}
                >
                  <span
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                    style={{
                      backgroundColor: `${folder.colorHex}18`,
                      color: folder.colorHex,
                    }}
                  >
                    <Folder className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900">{folder.name}</p>
                    <p className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
                      {count} {count === 1 ? "file" : "files"}
                    </p>
                  </div>
                  <IconButton
                    label={`Add file to ${folder.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setUploadTarget(folder);
                    }}
                  >
                    <Plus className="h-4 w-4 text-[#2563EB]" />
                  </IconButton>
                  <IconButton
                    label={`Delete ${folder.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleRemoveFolder(folder);
                    }}
                    className="hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </IconButton>
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState
            title="No custom folders yet"
            description="Create custom folders for semesters, hackathons, or client projects."
            action={
              <Button
                full={false}
                variant="outline"
                icon={<Plus className="h-4 w-4" />}
                onClick={() => setShowModal(true)}
              >
                Create Folder
              </Button>
            }
          />
        )}

        {activeFolder ? (
          <Card className="mt-2 flex flex-col gap-3.5 bg-slate-50/60">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Files in &ldquo;{activeFolder.name}&rdquo;
                </h3>
                <p className="text-xs text-slate-500">
                  {folderFiles.length} {folderFiles.length === 1 ? "item" : "items"}
                </p>
              </div>
              <Button
                full={false}
                icon={<Plus className="h-4 w-4" />}
                onClick={() => setUploadTarget(activeFolder)}
                className="min-h-[38px] px-3 py-1.5 text-xs"
              >
                Upload Here
              </Button>
            </div>
            {folderFiles.length > 0 ? (
              <div className="grid gap-3 md:grid-cols-2">
                {folderFiles.map((file) => (
                  <VaultFileCard
                    key={file.id}
                    file={file}
                    onDelete={() => void handleDeleteFile(file)}
                  />
                ))}
              </div>
            ) : (
              <p className="py-4 text-center text-xs text-slate-500">
                No files inside this folder yet. Click Upload Here to add one.
              </p>
            )}
          </Card>
        ) : null}
      </section>

      {/* Standard Categories */}
      <section className="flex flex-col gap-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">Standard Categories</h2>
          <span className="font-mono tabular-nums text-xs text-slate-500">
            {REGULAR_CATEGORIES.length} categories
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {REGULAR_CATEGORIES.map((category) => {
            const count = files.filter((f) => f.category === category.id).length;
            const Icon = CATEGORY_ICONS[category.id];
            return (
              <div
                key={category.id}
                role="button"
                tabIndex={0}
                onClick={() => navigate(`/category/${category.id}`)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    navigate(`/category/${category.id}`);
                  }
                }}
                className="relative flex min-h-[112px] cursor-pointer flex-col items-start justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4 text-left transition hover:border-[#2563EB] hover:bg-[#EFF6FF]/35"
              >
                <button
                  type="button"
                  aria-label={`Supported file types for ${category.title}`}
                  title={`Supported file types for ${category.title}`}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setInfoCategory(category);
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
                  <p className="truncate text-sm font-semibold text-slate-900">{category.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
                    {count} {count === 1 ? "item" : "items"}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <Modal
        open={showModal}
        onClose={() => setShowModal(false)}
        title="Create Custom Folder"
        subtitle="Organize related files and GitHub repositories together."
      >
        <form onSubmit={(e) => void handleCreateFolder(e)} className="flex flex-col gap-4">
          <Field
            label="Folder Name"
            value={newName}
            onChange={setNewName}
            placeholder="e.g. Final Year Project"
            autoFocus
          />
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-slate-700">Accent Shade</span>
            <div className="flex items-center gap-2.5">
              {FOLDER_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  aria-label={`Select folder color ${color}`}
                  aria-pressed={selectedColor === color}
                  onClick={() => setSelectedColor(color)}
                  className="h-8 w-8 rounded-full transition-transform hover:scale-105"
                  style={{
                    backgroundColor: color,
                    boxShadow:
                      selectedColor === color
                        ? "0 0 0 2px #FFFFFF, 0 0 0 4px #2563EB"
                        : "none",
                  }}
                />
              ))}
            </div>
          </div>
          <div className="flex gap-2.5">
            <Button variant="outline" onClick={() => setShowModal(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={creating}>
              Create Folder
            </Button>
          </div>
        </form>
      </Modal>

      <CategoryInfoModal category={infoCategory} onClose={() => setInfoCategory(null)} />

      {uploadTarget ? (
        <UploadSheet
          key={uploadTarget.id}
          visible
          folderName={uploadTarget.name}
          category="documents"
          autoRouteByFormat
          allowedFormats={uploadTarget.allowedFormats}
          folderId={uploadTarget.id}
          onClose={() => setUploadTarget(null)}
        />
      ) : null}
    </div>
  );
}

function SummaryCard({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon: LucideIcon;
}) {
  return (
    <Card className="flex flex-col items-center gap-1.5 !px-3 !py-4 text-center">
      <Icon className="h-4 w-4 text-[#2563EB]" />
      <span className="font-mono tabular-nums text-xl font-bold text-slate-900">{value}</span>
      <span className="text-xs text-slate-500">{label}</span>
    </Card>
  );
}

export default function FoldersPage() {
  return (
    <AuthGuard>
      <FoldersContent />
    </AuthGuard>
  );
}
