import {
  Award,
  Camera,
  CheckCircle2,
  Download,
  File as FileIcon,
  Folder,
  Loader2,
  Move,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  X,
  ZoomIn,
  type LucideIcon,
} from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import { useDialog } from "../components/Dialogs";
import {
  AuthGuard,
  BranchModal,
  SelectButton,
  YearModal,
} from "../components/ProfileSelectors";
import SeoHead from "../components/SeoHead";
import {
  Banner,
  Button,
  Card,
  Field,
  IconButton,
  Modal,
  PageTitle,
  ProgressBar,
  cn,
  type BannerTone,
} from "../components/ui";
import { useApp } from "../context/AppContext";
import { downloadDataUrl, openExternalLinkSafe, renderBanner1584x396 } from "../lib/utils";
import { getProfileCompletion, type Gender } from "../types";

interface BannerCropModalProps {
  open: boolean;
  imageSrc: string;
  saving: boolean;
  onClose: () => void;
  onChooseAnotherFile: () => void;
  onSave: (zoom: number, offsetX: number, offsetY: number) => Promise<void>;
}

function BannerCropModal({
  open,
  imageSrc,
  saving,
  onClose,
  onChooseAnotherFile,
  onSave,
}: BannerCropModalProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    initialOffsetX: number;
    initialOffsetY: number;
  } | null>(null);

  const [imgRatio, setImgRatio] = useState<number>(4);
  const [zoom, setZoom] = useState<number>(1);
  const [offsetX, setOffsetX] = useState<number>(0);
  const [offsetY, setOffsetY] = useState<number>(0);

  useEffect(() => {
    if (!open) return;
    setZoom(1);
    setOffsetX(0);
    setOffsetY(0);
  }, [open, imageSrc]);

  if (!open || !imageSrc) return null;

  // Compute exact 4:1 cover percentages matching 1584x396 canvas math
  const TARGET_ASPECT = 4;
  const baseWidthPct = imgRatio >= TARGET_ASPECT ? (imgRatio / TARGET_ASPECT) * 100 : 100;
  const baseHeightPct = imgRatio < TARGET_ASPECT ? (TARGET_ASPECT / imgRatio) * 100 : 100;

  const drawWidthPct = baseWidthPct * zoom;
  const drawHeightPct = baseHeightPct * zoom;

  // Percentage of the drawn image's own width/height corresponding to offsetX/offsetY in [-1, 1]
  const shiftOwnPctX = drawWidthPct > 100 ? 50 - 5000 / drawWidthPct : 0;
  const shiftOwnPctY = drawHeightPct > 100 ? 50 - 5000 / drawHeightPct : 0;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (saving) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      initialOffsetX: offsetX,
      initialOffsetY: offsetY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId || !stageRef.current) return;

    const rect = stageRef.current.getBoundingClientRect();
    const maxShiftPxX = Math.max(0, ((drawWidthPct / 100 - 1) * rect.width) / 2);
    const maxShiftPxY = Math.max(0, ((drawHeightPct / 100 - 1) * rect.height) / 2);

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;

    if (maxShiftPxX > 0.5) {
      const nextX = Math.min(1, Math.max(-1, drag.initialOffsetX + dx / maxShiftPxX));
      setOffsetX(nextX);
    }
    if (maxShiftPxY > 0.5) {
      const nextY = Math.min(1, Math.max(-1, drag.initialOffsetY + dy / maxShiftPxY));
      setOffsetY(nextY);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current?.pointerId === e.pointerId) {
      dragStateRef.current = null;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-[2px] sm:p-5"
      onMouseDown={(e) => {
        if (!saving && e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Adjust LinkedIn Cover Banner"
        className="flex w-full max-w-2xl flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Adjust Cover Banner (4:1)</h2>
            <p className="mt-0.5 text-xs text-slate-600">
              LinkedIn standard 1584 × 396 px · Drag image to reposition and zoom to fit cleanly.
            </p>
          </div>
          <IconButton label="Close" onClick={onClose} disabled={saving} className="-mr-2 -mt-1">
            <X className="h-5 w-5" />
          </IconButton>
        </div>

        {/* Interactive 4:1 (1584x396) Drag Stage */}
        <div
          ref={stageRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="relative aspect-[4/1] w-full cursor-grab select-none overflow-hidden rounded-xl border-2 border-[#2563EB]/40 bg-slate-900 touch-none active:cursor-grabbing"
        >
          <img
            src={imageSrc}
            alt="Banner reposition preview"
            width={1584}
            height={396}
            decoding="async"
            draggable={false}
            referrerPolicy="no-referrer"
            onLoad={(e) => {
              const el = e.currentTarget;
              if (el.naturalWidth > 0 && el.naturalHeight > 0) {
                setImgRatio(el.naturalWidth / el.naturalHeight);
              }
            }}
            style={{
              width: `${drawWidthPct}%`,
              height: `${drawHeightPct}%`,
              maxWidth: "none",
              maxHeight: "none",
              left: "50%",
              top: "50%",
              transform: `translate(calc(-50% + ${offsetX * shiftOwnPctX}%), calc(-50% + ${offsetY * shiftOwnPctY}%))`,
            }}
            className="pointer-events-none absolute select-none"
          />

          <div className="pointer-events-none absolute bottom-2.5 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-lg bg-slate-950/75 px-3 py-1 text-[11px] font-semibold text-white backdrop-blur-xs">
            <Move className="h-3.5 w-3.5 text-blue-300" />
            <span>Drag to reposition</span>
          </div>
        </div>

        {/* Zoom + Reset + Upload Another Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
          <div className="flex min-w-[200px] flex-1 items-center gap-2.5">
            <ZoomIn className="h-4 w-4 shrink-0 text-[#2563EB]" />
            <span className="text-xs font-semibold text-slate-700">Zoom</span>
            <input
              type="range"
              min={1}
              max={2.5}
              step={0.02}
              value={zoom}
              onChange={(e) => setZoom(parseFloat(e.target.value))}
              aria-label="Zoom banner"
              className="h-1.5 flex-1 cursor-pointer accent-[#2563EB]"
            />
            <span className="w-10 text-right font-mono text-xs font-semibold text-[#2563EB]">
              {Math.round(zoom * 100)}%
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setZoom(1);
                setOffsetX(0);
                setOffsetY(0);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-[#2563EB] hover:text-[#2563EB]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Center</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={onChooseAnotherFile}
              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-[#EFF6FF] px-2.5 py-1.5 text-xs font-semibold text-[#2563EB] transition hover:bg-blue-100"
            >
              <Camera className="h-3.5 w-3.5" />
              <span>Change Photo</span>
            </button>
          </div>
        </div>

        <div className="flex justify-end gap-2.5 pt-1">
          <Button variant="outline" full={false} disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          <Button
            full={false}
            loading={saving}
            onClick={() => void onSave(zoom, offsetX, offsetY)}
          >
            Save Banner (1584 × 396)
          </Button>
        </div>
      </div>
    </div>
  );
}

function ProfileContent() {
  const dialog = useDialog();
  const {
    user,
    profile,
    files,
    folders,
    mediaUploadingField,
    mediaUploadProgress,
    updateProfile,
    saveProfileImmediate,
    uploadProfileImageFile,
    saveCroppedBanner,
    addSkill,
    removeSkill,
  } = useApp();

  const photoInput = useRef<HTMLInputElement>(null);
  const bannerInput = useRef<HTMLInputElement>(null);

  const [showSkillModal, setShowSkillModal] = useState(false);
  const [newSkill, setNewSkill] = useState("");
  const [showBranchModal, setShowBranchModal] = useState(false);
  const [showYearModal, setShowYearModal] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [bannerNotice, setBannerNotice] = useState<{ message: string; tone: BannerTone } | null>(
    null,
  );

  // LinkedIn 4:1 Banner Crop / Reposition Modal State
  const [bannerEditorSrc, setBannerEditorSrc] = useState<string | null>(null);
  const [bannerObjectUrl, setBannerObjectUrl] = useState<string | null>(null);
  const [savingBannerCrop, setSavingBannerCrop] = useState(false);
  const [bannerMenuOpen, setBannerMenuOpen] = useState(false);
  const [bannerImgError, setBannerImgError] = useState(false);
  const bannerMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setBannerImgError(false);
  }, [profile.bannerURL]);

  useEffect(() => {
    if (!bannerMenuOpen) return undefined;

    const handleOutsideClick = (event: MouseEvent | TouchEvent) => {
      if (bannerMenuRef.current && !bannerMenuRef.current.contains(event.target as Node)) {
        setBannerMenuOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setBannerMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("touchstart", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("touchstart", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [bannerMenuOpen]);

  useEffect(() => {
    return () => {
      if (bannerObjectUrl) {
        URL.revokeObjectURL(bannerObjectUrl);
      }
    };
  }, [bannerObjectUrl]);

  const completion = getProfileCompletion(profile);
  const displayName = profile.fullName.trim() || user?.email?.split("@")[0] || "Your Profile";

  const handlePhotoPick = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0];
    event.target.value = "";
    if (!selected) return;

    try {
      await uploadProfileImageFile("photoURL", selected);
      setBannerNotice({
        message: "Profile photo permanently saved to your account.",
        tone: "success",
      });
    } catch (error: unknown) {
      await dialog.alert(
        "Image upload failed",
        error instanceof Error ? error.message : "Please try another image.",
      );
    }
  };

  const handleBannerPick = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0];
    event.target.value = "";
    if (!selected) return;

    if (bannerObjectUrl) {
      URL.revokeObjectURL(bannerObjectUrl);
    }
    const nextUrl = URL.createObjectURL(selected);
    setBannerObjectUrl(nextUrl);
    setBannerEditorSrc(nextUrl);
  };

  const closeBannerEditor = () => {
    setBannerEditorSrc(null);
    if (bannerObjectUrl) {
      URL.revokeObjectURL(bannerObjectUrl);
      setBannerObjectUrl(null);
    }
  };

  const handleSaveCroppedBanner = async (zoom: number, offsetX: number, offsetY: number) => {
    if (!bannerEditorSrc) return;
    setSavingBannerCrop(true);
    try {
      const { blob, dataUrl } = await renderBanner1584x396({
        imageSrc: bannerEditorSrc,
        zoom,
        offsetX,
        offsetY,
      });
      closeBannerEditor();
      await saveCroppedBanner(blob, dataUrl);
      setBannerNotice({
        message: "Cover banner resized to 1584 × 396 (4:1) and permanently saved.",
        tone: "success",
      });
    } catch (error: unknown) {
      await dialog.alert(
        "Banner adjustment failed",
        error instanceof Error
          ? error.message
          : "Please upload the banner image from your device and try again.",
      );
    } finally {
      setSavingBannerCrop(false);
    }
  };

  const handleDownloadPhoto = () => {
    if (!profile.photoURL) return;
    if (profile.photoURL.startsWith("data:")) {
      downloadDataUrl(profile.photoURL, "provault-profile-photo.jpg");
    } else {
      openExternalLinkSafe(profile.photoURL);
    }
  };

  const handleSaveProfile = async () => {
    setSavingProfile(true);
    try {
      await saveProfileImmediate({
        isProfileCompleted: Boolean(profile.fullName.trim()) || profile.isProfileCompleted,
      });
      setBannerNotice({
        message: "Profile details saved permanently to Firestore.",
        tone: "success",
      });
    } catch (error: unknown) {
      setBannerNotice({
        message: error instanceof Error ? error.message : "Could not save profile.",
        tone: "error",
      });
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <SeoHead
        title="My Student Portfolio Profile – ProVault Workspace"
        description="Manage your ProVault student portfolio profile, academic branch, semester, skills, profile photo, and 1584x396 LinkedIn-standard cover banner."
        keywords="ProVault student profile, developer portfolio, academic branch skills"
      />
      <PageTitle
        title="My Profile"
        subtitle="Your student portfolio, profile photo, and cover banner stay synced across every sign-in."
        action={
          <Button
            full={false}
            loading={savingProfile}
            icon={<Save className="h-4 w-4" />}
            onClick={() => void handleSaveProfile()}
          >
            Save Profile
          </Button>
        }
      />

      {bannerNotice ? (
        <Banner
          message={bannerNotice.message}
          tone={bannerNotice.tone}
          onDismiss={() => setBannerNotice(null)}
        />
      ) : null}

      {mediaUploadingField ? (
        <ProgressBar
          value={mediaUploadProgress}
          label={
            mediaUploadingField === "photoURL"
              ? "Saving profile photo permanently..."
              : "Saving 1584 × 396 cover banner permanently..."
          }
        />
      ) : null}

      <input
        ref={photoInput}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => void handlePhotoPick(e)}
      />
      <input
        ref={bannerInput}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleBannerPick}
      />

      {/* Persistent LinkedIn 1584x396 (4:1) Cover Banner + Profile Avatar */}
      <div className="rounded-2xl border border-slate-200 bg-white">
        <div className="relative aspect-[4/1] min-h-[116px] w-full sm:min-h-[156px]">
          <div className="absolute inset-0 overflow-hidden rounded-t-2xl bg-gradient-to-r from-[#1E3A8A] via-[#2563EB] to-[#1D4ED8]">
            {profile.bannerURL && !bannerImgError ? (
              <img
                src={profile.bannerURL}
                alt="Profile cover banner"
                width={1584}
                height={396}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setBannerImgError(true)}
                className="block h-full w-full object-cover object-center"
              />
            ) : null}
          </div>

          {/* Single Small Circular White Pencil Icon Button + 2-Option Dropdown Menu */}
          <div
            ref={bannerMenuRef}
            className="absolute top-2.5 right-2.5 z-20 sm:top-3.5 sm:right-3.5"
          >
            <button
              type="button"
              aria-label="Edit cover banner"
              aria-haspopup="menu"
              aria-expanded={bannerMenuOpen}
              disabled={Boolean(mediaUploadingField)}
              onClick={() => setBannerMenuOpen((prev) => !prev)}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200/80 bg-white text-slate-700 shadow-md transition hover:bg-slate-50 hover:text-[#2563EB] focus-visible:ring-2 focus-visible:ring-[#2563EB] outline-none disabled:opacity-60 sm:h-9 sm:w-9"
            >
              {mediaUploadingField === "bannerURL" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2563EB] sm:h-4 sm:w-4" />
              ) : (
                <Pencil className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              )}
            </button>

            {bannerMenuOpen ? (
              <div
                role="menu"
                aria-label="Banner options"
                className="absolute right-0 top-full z-30 mt-1.5 w-40 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setBannerMenuOpen(false);
                    if (profile.bannerURL && !bannerImgError) {
                      setBannerEditorSrc(profile.bannerURL);
                    } else {
                      bannerInput.current?.click();
                    }
                  }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-slate-700 transition hover:bg-[#EFF6FF] hover:text-[#2563EB]"
                >
                  <Move className="h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
                  <span>Reposition</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setBannerMenuOpen(false);
                    bannerInput.current?.click();
                  }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-slate-700 transition hover:bg-[#EFF6FF] hover:text-[#2563EB]"
                >
                  <Camera className="h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
                  <span>Edit Banner</span>
                </button>
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-4 rounded-b-2xl px-4 pb-5 sm:px-6">
          <div className="flex flex-wrap items-end gap-4">
            <div className="relative z-10 -mt-8 h-20 w-20 shrink-0 rounded-full border-4 border-white bg-[#EFF6FF] shadow-sm sm:-mt-11 sm:h-24 sm:w-24">
              <img
                src={profile.photoURL || "/avatar-default.png"}
                alt="Profile avatar"
                width={96}
                height={96}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  const target = e.currentTarget;
                  if (!target.dataset.fallback) {
                    target.dataset.fallback = "1";
                    target.src = "/assets/aistudio/IMG-20261022-WA9508_611d2678.jpg";
                  }
                }}
                className="h-full w-full rounded-full object-cover"
              />
              <button
                type="button"
                aria-label="Upload profile photo"
                disabled={Boolean(mediaUploadingField)}
                onClick={() => photoInput.current?.click()}
                className="absolute -bottom-0.5 -right-0.5 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-[#2563EB] text-white transition hover:bg-[#1D4ED8] sm:h-8 sm:w-8"
              >
                {mediaUploadingField === "photoURL" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Camera className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            <div className="min-w-0 pt-2.5 pb-0.5 sm:pt-3">
              <div className="flex items-center gap-1.5">
                <h2 className="break-words text-lg font-bold text-slate-900 sm:text-xl">
                  {displayName}
                </h2>
                {completion.isVerified ? (
                  <CheckCircle2
                    className="h-4 w-4 shrink-0 text-[#2563EB]"
                    aria-label="Complete profile"
                  />
                ) : null}
              </div>
              <p className="truncate text-xs text-slate-500">
                {profile.email || user?.email || ""}
              </p>
              {profile.username ? (
                <p className="mt-0.5 font-mono text-xs font-semibold text-[#2563EB]">
                  @{profile.username}
                </p>
              ) : null}
            </div>
          </div>

          {profile.photoURL ? (
            <Button
              variant="outline"
              full={false}
              icon={<Download className="h-4 w-4" />}
              onClick={handleDownloadPhoto}
              className="min-h-[38px] text-xs"
            >
              Download Photo
            </Button>
          ) : null}
        </div>
      </div>

      {/* Profile Strength */}
      <Card className="flex flex-col gap-3.5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Portfolio Completion</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {completion.isVerified
                ? "All portfolio milestones completed."
                : "Complete all sections to reach 100% profile strength."}
            </p>
          </div>
          <span className="font-mono tabular-nums text-2xl font-bold text-[#2563EB]">
            {completion.totalPercentage}%
          </span>
        </div>

        <div className="h-2 overflow-hidden rounded-full bg-blue-100">
          <div
            className="h-full rounded-full bg-[#2563EB] transition-all duration-200"
            style={{ width: `${completion.totalPercentage}%` }}
          />
        </div>

        <div className="grid gap-2 pt-1 sm:grid-cols-2">
          <ScoreRow label="Profile photo uploaded" score={completion.photoScore} maximum={10} />
          <ScoreRow
            label="Full name, branch & year"
            score={completion.nameBranchYearScore}
            maximum={30}
          />
          <ScoreRow
            label="College & semester"
            score={completion.collegeSemesterScore}
            maximum={20}
          />
          <ScoreRow label="3+ technical skills" score={completion.skillsScore} maximum={20} />
          <ScoreRow label="GitHub or LinkedIn URL" score={completion.linksScore} maximum={20} />
        </div>
      </Card>

      {/* Personal & Education Details */}
      <div className="grid gap-5 md:grid-cols-2">
        <Card className="flex flex-col gap-4">
          <h2 className="text-base font-bold text-slate-900">Personal Details</h2>
          <Field
            label="Full Name"
            value={profile.fullName}
            onChange={(fullName) => updateProfile({ fullName })}
            placeholder="Your full name"
            autoComplete="name"
          />
          <Field
            label="Username"
            value={profile.username}
            onChange={(username) => updateProfile({ username: username.replace(/\s+/g, "") })}
            placeholder="Choose a username"
            autoComplete="username"
          />
          <Field
            label="Date of Birth"
            value={profile.dob}
            onChange={(dob) => updateProfile({ dob })}
            placeholder="YYYY-MM-DD"
          />
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-slate-700">Gender</span>
            <div className="flex flex-wrap gap-2">
              {(["Male", "Female", "Others"] as const).map((g: Gender) => {
                const active = profile.gender === g;
                return (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={active}
                    onClick={() => updateProfile({ gender: g })}
                    className={cn(
                      "rounded-xl border px-4 py-2 text-xs font-semibold transition",
                      active
                        ? "border-[#2563EB] bg-[#2563EB] text-white"
                        : "border-slate-200 bg-white text-slate-700 hover:border-[#2563EB] hover:text-[#2563EB]",
                    )}
                  >
                    {g}
                  </button>
                );
              })}
            </div>
          </div>
        </Card>

        <Card className="flex flex-col gap-4">
          <h2 className="text-base font-bold text-slate-900">Education &amp; Links</h2>
          <Field
            label="College / University"
            value={profile.collegeName}
            onChange={(collegeName) => updateProfile({ collegeName })}
            placeholder="Your college or university"
          />
          <SelectButton
            label="Branch"
            value={profile.branch}
            placeholder="Select your branch"
            onClick={() => setShowBranchModal(true)}
          />
          <SelectButton
            label="Year & Semester"
            value={profile.yearSemester}
            placeholder="Select year and semester"
            onClick={() => setShowYearModal(true)}
          />
          <Field
            label="GitHub URL"
            value={profile.githubUrl}
            onChange={(githubUrl) => updateProfile({ githubUrl })}
            placeholder="https://github.com/username"
            type="url"
            inputMode="url"
          />
          <Field
            label="LinkedIn URL"
            value={profile.linkedInUrl}
            onChange={(linkedInUrl) => updateProfile({ linkedInUrl })}
            placeholder="https://linkedin.com/in/username"
            type="url"
            inputMode="url"
          />
        </Card>
      </div>

      {/* Technical Skills */}
      <Card className="flex flex-col gap-3.5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Technical Skills</h2>
            <p className="text-xs text-slate-500">Highlight programming languages and tools</p>
          </div>
          <Button
            variant="secondary"
            full={false}
            icon={<Plus className="h-4 w-4" />}
            onClick={() => setShowSkillModal(true)}
            className="min-h-[38px] px-3 py-1.5 text-xs"
          >
            Add Skill
          </Button>
        </div>

        {profile.skills.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {profile.skills.map((skill) => (
              <span
                key={skill}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-[#EFF6FF] px-3 py-1.5 text-xs font-semibold text-[#1E3A8A]"
              >
                <span>{skill}</span>
                <IconButton
                  label={`Remove ${skill}`}
                  onClick={() => removeSkill(skill)}
                  className="h-5 w-5 rounded-md text-slate-500 hover:text-red-600"
                >
                  <X className="h-3.5 w-3.5" />
                </IconButton>
              </span>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500">
            No skills added yet. Add 3 or more skills to boost your portfolio completion.
          </p>
        )}
      </Card>

      {/* Account Summary Metrics */}
      <Card className="flex items-center justify-around !py-4">
        <StatItem label="Vault Files" value={String(files.length)} icon={FileIcon} />
        <div className="h-10 w-px bg-slate-200" />
        <StatItem label="Folders" value={String(folders.length)} icon={Folder} />
        <div className="h-10 w-px bg-slate-200" />
        <StatItem label="Skills" value={String(profile.skills.length)} icon={Award} />
      </Card>

      <BranchModal
        open={showBranchModal}
        selected={profile.branch}
        onClose={() => setShowBranchModal(false)}
        onSelect={(branch) => {
          updateProfile({ branch });
          setShowBranchModal(false);
        }}
      />
      <YearModal
        open={showYearModal}
        selected={profile.yearSemester}
        onClose={() => setShowYearModal(false)}
        onSelect={(yearSemester) => {
          updateProfile({ yearSemester });
          setShowYearModal(false);
        }}
      />

      <Modal
        open={showSkillModal}
        onClose={() => setShowSkillModal(false)}
        title="Add Technical Skill"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newSkill.trim()) return;
            addSkill(newSkill);
            setNewSkill("");
            setShowSkillModal(false);
          }}
          className="flex flex-col gap-4"
        >
          <Field
            label="Skill Name"
            value={newSkill}
            onChange={setNewSkill}
            placeholder="e.g. TypeScript, Python, React, Next.js"
            autoFocus
          />
          <div className="flex gap-2.5">
            <Button variant="outline" onClick={() => setShowSkillModal(false)}>
              Cancel
            </Button>
            <Button type="submit">Add Skill</Button>
          </div>
        </form>
      </Modal>

      {/* LinkedIn 1584x396 (4:1) Auto-Resize + Drag Reposition Modal */}
      <BannerCropModal
        open={Boolean(bannerEditorSrc)}
        imageSrc={bannerEditorSrc ?? ""}
        saving={savingBannerCrop || mediaUploadingField === "bannerURL"}
        onClose={closeBannerEditor}
        onChooseAnotherFile={() => bannerInput.current?.click()}
        onSave={handleSaveCroppedBanner}
      />
    </div>
  );
}

function ScoreRow({
  label,
  score,
  maximum,
}: {
  label: string;
  score: number;
  maximum: number;
}) {
  return (
    <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs">
      <span className="text-slate-600">{label}</span>
      <span className="font-mono tabular-nums font-semibold text-slate-900">
        {score}/{maximum}
      </span>
    </div>
  );
}

function StatItem({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon: LucideIcon;
}) {
  return (
    <div className="flex flex-1 flex-col items-center gap-1">
      <Icon className="h-4 w-4 text-[#2563EB]" />
      <span className="font-mono tabular-nums text-lg font-bold text-slate-900">{value}</span>
      <span className="text-xs text-slate-500">{label}</span>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <AuthGuard>
      <ProfileContent />
    </AuthGuard>
  );
}
