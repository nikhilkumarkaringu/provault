import React from "react";
import type { VaultCategory } from "../types";
import { CATEGORY_ICONS } from "./icons";
import { Button, Modal } from "./ui";

interface CategoryInfoModalProps {
  category: VaultCategory | null;
  onClose: () => void;
}

export default function CategoryInfoModal({ category, onClose }: CategoryInfoModalProps) {
  if (!category) return null;
  const Icon = CATEGORY_ICONS[category.id];

  return (
    <Modal
      open={Boolean(category)}
      onClose={onClose}
      title={category.title}
      subtitle={category.subtitle}
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3 rounded-xl border border-blue-100 bg-[#EFF6FF]/70 p-3.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2563EB] text-white">
            <Icon className="h-5 w-5" />
          </span>
          <p className="text-xs leading-5 text-slate-700">{category.infoDescription}</p>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Supported File Types &amp; Formats
          </span>
          <div className="flex flex-wrap gap-2">
            {category.formats.map((format) => (
              <span
                key={format}
                className="rounded-lg border border-blue-200 bg-white px-2.5 py-1 font-mono text-xs font-semibold text-[#2563EB]"
              >
                {format}
              </span>
            ))}
          </div>
        </div>

        <div className="pt-1">
          <Button onClick={onClose}>Got it</Button>
        </div>
      </div>
    </Modal>
  );
}
