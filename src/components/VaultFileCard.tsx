import {
  CheckSquare,
  Code,
  Download,
  ExternalLink,
  FileText,
  FolderInput,
  Link as LinkIcon,
  Pencil,
  Square,
  Star,
  Trash2,
} from "lucide-react";
import React, { useState } from "react";
import { useApp } from "../context/AppContext";
import { formatTimeAgo, openExternalLinkSafe } from "../lib/utils";
import { isEditableCodeFile, type VaultFile } from "../types";
import { useDialog } from "./Dialogs";
import { IconButton } from "./ui";

interface VaultFileCardProps {
  file: VaultFile;
  onDelete: () => void;
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: () => void;
  onMoveFolder?: () => void;
}

export default function VaultFileCard({
  file,
  onDelete,
  selectable = false,
  selected = false,
  onToggleSelect,
  onMoveFolder,
}: VaultFileCardProps) {
  const dialog = useDialog();
  const { downloadFile, renameFile, toggleStarFile, setPreviewFile } = useApp();
  const [downloading, setDownloading] = useState(false);

  const editableCode = isEditableCodeFile(file);
  const isLink = file.category === "links" || file.extension.toLowerCase() === "link";

  const handleCardClick = () => {
    if (selectable && onToggleSelect) {
      onToggleSelect();
      return;
    }
    if (isLink) {
      if (file.downloadUrl) {
        openExternalLinkSafe(file.downloadUrl);
      }
      return;
    }
    setPreviewFile(file);
  };

  const handleDownloadOrOpen = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (downloading) return;
    setDownloading(true);
    try {
      await downloadFile(file);
    } catch (error: unknown) {
      await dialog.alert(
        "Could not open file",
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      setDownloading(false);
    }
  };

  const handleRename = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const nextName = await dialog.prompt({
      title: "Rename File",
      message: "Enter a new name for this file in your vault.",
      defaultValue: file.name,
      placeholder: "e.g. main.py",
      confirmLabel: "Rename",
    });
    if (!nextName || nextName === file.name) return;
    try {
      await renameFile(file, nextName);
    } catch (error: unknown) {
      await dialog.alert(
        "Could not rename file",
        error instanceof Error ? error.message : "Please try again.",
      );
    }
  };

  const handleToggleStar = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      await toggleStarFile(file);
    } catch (error: unknown) {
      await dialog.alert(
        "Could not update star status",
        error instanceof Error ? error.message : "Please try again.",
      );
    }
  };

  const Icon = isLink ? LinkIcon : editableCode ? Code : FileText;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={handleCardClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleCardClick();
        }
      }}
      className={`group flex min-h-[72px] cursor-pointer items-center gap-3.5 rounded-2xl border px-4 py-3 transition duration-150 ${
        selected
          ? "border-[#2563EB] bg-[#EFF6FF]/60"
          : "border-slate-200 bg-white hover:border-[#2563EB] hover:bg-[#EFF6FF]/35"
      }`}
    >
      {selectable ? (
        <button
          type="button"
          aria-label={selected ? `Deselect ${file.name}` : `Select ${file.name}`}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onToggleSelect?.();
          }}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#2563EB] hover:bg-blue-100/60"
        >
          {selected ? <CheckSquare className="h-4 w-4" /> : <Square className="h-4 w-4 text-slate-400" />}
        </button>
      ) : null}

      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
        <Icon className="h-[18px] w-[18px]" />
      </div>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-slate-900 group-hover:text-[#2563EB]">
          {file.name}
        </p>
        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 font-mono tabular-nums">
          <span>{formatTimeAgo(file.createdAtMs)}</span>
          <span aria-hidden="true">·</span>
          <span>{file.sizeFormatted}</span>
          <span aria-hidden="true">·</span>
          <span>{file.extension}</span>
          <span aria-hidden="true">·</span>
          <span className="font-sans font-semibold text-[#2563EB]">
            {selectable ? (selected ? "Selected" : "Select") : isLink ? "Open link" : "Preview"}
          </span>
        </div>
      </div>

      <div
        className="flex items-center gap-0.5 shrink-0"
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <IconButton
          label={file.isStarred ? `Unstar ${file.name}` : `Star ${file.name}`}
          onClick={(e) => void handleToggleStar(e)}
          className={file.isStarred ? "text-amber-500 hover:bg-amber-50" : undefined}
        >
          <Star className={`h-4 w-4 ${file.isStarred ? "fill-amber-400 text-amber-500" : ""}`} />
        </IconButton>
        {onMoveFolder ? (
          <IconButton
            label={`Move ${file.name} to folder`}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onMoveFolder();
            }}
          >
            <FolderInput className="h-4 w-4" />
          </IconButton>
        ) : null}
        <IconButton label={`Rename ${file.name}`} onClick={(e) => void handleRename(e)}>
          <Pencil className="h-4 w-4" />
        </IconButton>
        <IconButton
          label={isLink ? `Open ${file.name}` : `Download ${file.name}`}
          onClick={(e) => void handleDownloadOrOpen(e)}
          disabled={downloading}
        >
          {isLink ? <ExternalLink className="h-4 w-4" /> : <Download className="h-4 w-4" />}
        </IconButton>
        <IconButton
          label={`Move ${file.name} to Trash`}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onDelete();
          }}
          className="text-slate-500 hover:bg-red-50 hover:text-red-600"
        >
          <Trash2 className="h-4 w-4" />
        </IconButton>
      </div>
    </div>
  );
}
