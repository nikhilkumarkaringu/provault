import { Check, ChevronDown } from "lucide-react";
import React, { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { BRANCH_OPTIONS } from "../types";
import { Modal, cn } from "./ui";

export const YEAR_OPTIONS = ["1st Year", "2nd Year", "3rd Year", "4th Year", "5th Year"];
export const SEMESTER_OPTIONS = ["1st Semester", "2nd Semester"];

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const { authReady, user, emailVerified } = useApp();
  const navigate = useNavigate();

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      navigate("/login", { replace: true });
      return;
    }
    if (!emailVerified) {
      navigate("/verify-email", { replace: true });
    }
  }, [authReady, user, emailVerified, navigate]);

  if (!authReady || !user || !emailVerified) return null;
  return <>{children}</>;
}

export function SelectButton({
  label,
  value,
  placeholder,
  onClick,
}: {
  label: string;
  value: string;
  placeholder: string;
  onClick: () => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold text-slate-700">{label}</span>
      <button
        type="button"
        onClick={onClick}
        className="flex min-h-[44px] items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-left text-sm transition hover:border-[#2563EB]"
      >
        <span className={cn("flex-1 truncate", value ? "text-slate-900" : "text-slate-400")}>
          {value || placeholder}
        </span>
        <ChevronDown className="h-4 w-4 text-slate-400" />
      </button>
    </div>
  );
}

export function BranchModal({
  open,
  selected,
  onSelect,
  onClose,
}: {
  open: boolean;
  selected: string;
  onSelect: (branch: string) => void;
  onClose: () => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title="Select Academic Branch">
      <div className="-mx-2 flex flex-col divide-y divide-slate-100">
        {BRANCH_OPTIONS.map((branch) => {
          const active = selected === branch;
          return (
            <button
              key={branch}
              type="button"
              onClick={() => onSelect(branch)}
              className={cn(
                "flex min-h-[46px] items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition hover:bg-[#EFF6FF]",
                active && "bg-[#EFF6FF] font-semibold text-[#2563EB]",
              )}
            >
              <span className="flex-1">{branch}</span>
              {active ? <Check className="h-4 w-4 text-[#2563EB]" /> : null}
            </button>
          );
        })}
      </div>
    </Modal>
  );
}

export function YearModal({
  open,
  selected,
  onSelect,
  onClose,
}: {
  open: boolean;
  selected: string;
  onSelect: (value: string) => void;
  onClose: () => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title="Select Year & Semester">
      <div className="flex flex-col gap-3.5">
        {YEAR_OPTIONS.map((year) => (
          <div key={year} className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-slate-700">{year}</span>
            <div className="grid grid-cols-2 gap-2">
              {SEMESTER_OPTIONS.map((semester) => {
                const value = `${year} · ${semester}`;
                const active = selected === value;
                return (
                  <button
                    key={semester}
                    type="button"
                    onClick={() => onSelect(value)}
                    className={cn(
                      "rounded-xl border px-3 py-2.5 text-xs font-semibold whitespace-nowrap transition",
                      active
                        ? "border-[#2563EB] bg-[#2563EB] text-white"
                        : "border-slate-200 bg-white text-slate-700 hover:border-[#2563EB] hover:text-[#2563EB]",
                    )}
                  >
                    {semester}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}
