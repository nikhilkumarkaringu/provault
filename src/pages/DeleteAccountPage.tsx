import { AlertTriangle, ArrowLeft, ShieldAlert, Trash2 } from "lucide-react";
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import SeoHead from "../components/SeoHead";
import { Banner, Button, Card, Field, Spinner } from "../components/ui";
import { useApp } from "../context/AppContext";

export default function DeleteAccountPage() {
  const navigate = useNavigate();
  const { authReady, user, profile, deleteAccountPermanently } = useApp();

  const [confirmNameInput, setConfirmNameInput] = useState("");
  const [needsPasswordReauth, setNeedsPasswordReauth] = useState(false);
  const [reauthPassword, setReauthPassword] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    if (authReady && !user && !deletingAccount) {
      navigate("/", { replace: true });
    }
  }, [authReady, user, deletingAccount, navigate]);

  if (!authReady) {
    return <Spinner />;
  }

  if (!user) {
    return null;
  }

  const accountName = (
    profile.fullName.trim() ||
    user.displayName?.trim() ||
    profile.username.trim() ||
    user.email?.trim() ||
    user.uid ||
    ""
  ).trim();

  const isExactNameMatch = Boolean(accountName) && confirmNameInput === accountName;

  const handleBack = () => {
    if (deletingAccount) return;
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate("/dashboard");
    }
  };

  const handleConfirmPermanentDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isExactNameMatch || deletingAccount) return;
    if (needsPasswordReauth && !reauthPassword) {
      setDeleteError("Enter your account password to confirm permanent deletion.");
      return;
    }

    setDeletingAccount(true);
    setDeleteError(null);
    try {
      await deleteAccountPermanently(
        needsPasswordReauth ? { password: reauthPassword } : undefined,
      );
      navigate("/", { replace: true });
    } catch (error: unknown) {
      if (error instanceof Error && error.message === "REAUTH_REQUIRED_PASSWORD") {
        setNeedsPasswordReauth(true);
        setDeleteError(
          "For security verification, enter your account password to finish deleting your account.",
        );
      } else {
        setDeleteError(
          error instanceof Error ? error.message : "Could not delete account. Please try again.",
        );
      }
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-5 py-2 sm:py-6">
      <SeoHead
        title="Permanent Account Deletion – ProVault"
        description="Permanently delete your ProVault account and all associated cloud vault data."
        keywords="ProVault permanent account deletion, delete account"
      />

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          disabled={deletingAccount}
          onClick={handleBack}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-[#2563EB] hover:text-[#2563EB] disabled:opacity-50"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back</span>
        </button>
      </div>

      <Card className="flex flex-col gap-5 border-red-200">
        {/* User's Name on Top */}
        <div className="rounded-xl border border-red-200 bg-red-50 p-4">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-600 text-white">
              <AlertTriangle className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-red-700">
                Account Name
              </p>
              <p className="mt-0.5 break-words text-lg font-bold text-slate-900">
                {accountName}
              </p>
              {user.email && user.email !== accountName ? (
                <p className="mt-0.5 truncate text-xs text-slate-600">{user.email}</p>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 shrink-0 text-red-600" />
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Permanent Account Deletion
            </h1>
          </div>
          <p className="text-sm leading-6 text-slate-600">
            This action permanently deletes your ProVault account and removes all your uploaded
            files, folders, code snippets, activity logs, notifications, and profile details from
            the database. Once deleted, your data cannot be recovered.
          </p>
        </div>

        <form onSubmit={(e) => void handleConfirmPermanentDelete(e)} className="flex flex-col gap-4">
          <Field
            id="confirm-delete-account-name"
            label={`Type "${accountName}" exactly to confirm`}
            value={confirmNameInput}
            onChange={setConfirmNameInput}
            placeholder={accountName}
            autoComplete="off"
            autoFocus
          />

          {needsPasswordReauth ? (
            <Field
              id="confirm-delete-account-password"
              label="Account Password"
              type="password"
              value={reauthPassword}
              onChange={setReauthPassword}
              placeholder="Enter your password"
              autoComplete="current-password"
              showPasswordToggle
            />
          ) : null}

          {deleteError ? (
            <Banner message={deleteError} tone="error" onDismiss={() => setDeleteError(null)} />
          ) : null}

          <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row">
            <Button
              variant="outline"
              disabled={deletingAccount}
              onClick={handleBack}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              icon={<Trash2 className="h-4 w-4" />}
              loading={deletingAccount}
              disabled={!isExactNameMatch || deletingAccount || (needsPasswordReauth && !reauthPassword)}
            >
              Delete Account Permanently
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
