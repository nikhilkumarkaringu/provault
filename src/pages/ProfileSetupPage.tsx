import { UserCheck } from "lucide-react";
import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDialog } from "../components/Dialogs";
import {
  AuthGuard,
  BranchModal,
  SelectButton,
  YearModal,
} from "../components/ProfileSelectors";
import SeoHead from "../components/SeoHead";
import { Button, Card, Field } from "../components/ui";
import { useApp } from "../context/AppContext";

function ProfileSetupContent() {
  const navigate = useNavigate();
  const dialog = useDialog();
  const { profile, updateProfile, saveProfileImmediate } = useApp();
  const [branchModal, setBranchModal] = useState(false);
  const [yearModal, setYearModal] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!profile.fullName.trim()) {
      await dialog.alert("Full name required", "Please enter your full name to continue.");
      return;
    }
    setSaving(true);
    try {
      await saveProfileImmediate({ isProfileCompleted: true });
      navigate("/dashboard", { replace: true });
    } finally {
      setSaving(false);
    }
  };

  const handleSkip = async () => {
    setSaving(true);
    try {
      await saveProfileImmediate({ isProfileCompleted: true });
      navigate("/dashboard", { replace: true });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-5 py-4 sm:py-8">
      <SeoHead
        title="Complete Your Student Profile – ProVault Workspace"
        description="Set up your ProVault student or developer portfolio profile with your college name, branch, semester, and GitHub links to get started."
        keywords="ProVault profile setup, student developer onboarding, student portfolio"
      />
      <div className="flex flex-col items-center gap-2 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB]">
          <UserCheck className="h-6 w-6" />
        </span>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Complete Your Profile
        </h1>
        <p className="max-w-xs text-xs leading-5 text-slate-600 sm:text-sm">
          Add your student or developer details now, or skip optional fields and update them anytime.
        </p>
      </div>

      <Card className="flex flex-col gap-4">
        <Field
          label="Full Name"
          value={profile.fullName}
          onChange={(fullName) => updateProfile({ fullName })}
          placeholder="Your full name"
          autoComplete="name"
        />
        <Field
          label="Username (optional)"
          value={profile.username}
          onChange={(username) => updateProfile({ username: username.replace(/\s+/g, "") })}
          placeholder="nikhil_dev"
          autoComplete="username"
        />
        <Field
          label="College or University (optional)"
          value={profile.collegeName}
          onChange={(collegeName) => updateProfile({ collegeName })}
          placeholder="Your college or university"
        />
        <SelectButton
          label="Branch (optional)"
          value={profile.branch}
          placeholder="Select your branch"
          onClick={() => setBranchModal(true)}
        />
        <SelectButton
          label="Year & Semester (optional)"
          value={profile.yearSemester}
          placeholder="Select year and semester"
          onClick={() => setYearModal(true)}
        />
      </Card>

      <Button loading={saving} onClick={() => void handleSave()}>
        Save &amp; Open Vault
      </Button>

      <button
        type="button"
        disabled={saving}
        onClick={() => void handleSkip()}
        className="py-1.5 text-xs font-semibold text-slate-500 transition hover:text-[#2563EB]"
      >
        Skip for now
      </button>

      <BranchModal
        open={branchModal}
        selected={profile.branch}
        onClose={() => setBranchModal(false)}
        onSelect={(branch) => {
          updateProfile({ branch });
          setBranchModal(false);
        }}
      />
      <YearModal
        open={yearModal}
        selected={profile.yearSemester}
        onClose={() => setYearModal(false)}
        onSelect={(yearSemester) => {
          updateProfile({ yearSemester });
          setYearModal(false);
        }}
      />
    </div>
  );
}

export default function ProfileSetupPage() {
  return (
    <AuthGuard>
      <ProfileSetupContent />
    </AuthGuard>
  );
}
