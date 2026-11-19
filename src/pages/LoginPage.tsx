import { KeyRound, MailCheck, ShieldCheck } from "lucide-react";
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Logo from "../components/Logo";
import SeoHead from "../components/SeoHead";
import {
  Banner,
  Button,
  Card,
  Field,
  Modal,
  Spinner,
  type BannerTone,
} from "../components/ui";
import { useApp } from "../context/AppContext";

export default function LoginPage() {
  const navigate = useNavigate();
  const {
    user,
    authReady,
    profile,
    register,
    signIn,
    signInWithGoogle,
    resetPassword,
    statusMessage,
    setStatusMessage,
  } = useApp();

  const [isRegisterMode, setIsRegisterMode] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [localBanner, setLocalBanner] = useState<{ message: string; tone: BannerTone } | null>(
    null,
  );

  // Dedicated Password Reset Modal state
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetEmailInput, setResetEmailInput] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [resetFeedback, setResetFeedback] = useState<{
    message: string;
    tone: BannerTone;
  } | null>(null);

  useEffect(() => {
    if (!authReady || !user) return;
    navigate(profile.isProfileCompleted ? "/dashboard" : "/profile-setup", { replace: true });
  }, [authReady, profile.isProfileCompleted, navigate, user]);

  const showMessage = (message: string, tone: BannerTone) => {
    setLocalBanner({ message, tone });
    setStatusMessage(null);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!email.trim() || !password) {
      showMessage("Enter both your email address and password to continue.", "error");
      return;
    }
    if (isRegisterMode && password.length < 6) {
      showMessage("Password must be at least 6 characters long.", "error");
      return;
    }
    if (isRegisterMode && password !== confirmPassword) {
      showMessage("Passwords do not match. Please check and try again.", "error");
      return;
    }

    setBusy(true);
    try {
      if (isRegisterMode) {
        await register(email, password);
        navigate("/profile-setup", { replace: true });
      } else {
        await signIn(email, password);
      }
      setLocalBanner(null);
    } catch (error: unknown) {
      showMessage(
        error instanceof Error ? error.message : "Authentication failed. Please try again.",
        "error",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleLogin = async () => {
    setGoogleBusy(true);
    try {
      await signInWithGoogle();
      setLocalBanner(null);
    } catch (error: unknown) {
      showMessage(
        error instanceof Error ? error.message : "Google sign-in could not be completed.",
        "error",
      );
    } finally {
      setGoogleBusy(false);
    }
  };

  const openResetModal = () => {
    setResetEmailInput(email.trim());
    setResetFeedback(null);
    setResetModalOpen(true);
  };

  const handleSendResetEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEmail = resetEmailInput.trim().toLowerCase();
    if (!targetEmail) {
      setResetFeedback({
        message: "Please enter the email address registered with your ProVault account.",
        tone: "error",
      });
      return;
    }
    setResetBusy(true);
    try {
      await resetPassword(targetEmail);
      setResetFeedback({
        message: `Password reset email sent to ${targetEmail}. Check your Inbox as well as your Spam or Promotions folder for a message from Firebase Auth.`,
        tone: "success",
      });
    } catch (error: unknown) {
      setResetFeedback({
        message:
          error instanceof Error ? error.message : "Could not send password reset email.",
        tone: "error",
      });
    } finally {
      setResetBusy(false);
    }
  };

  const visibleBanner =
    localBanner ?? (statusMessage ? { message: statusMessage, tone: "info" as const } : null);

  if (!authReady || user) return <Spinner />;

  return (
    <div className="mx-auto grid w-full max-w-5xl items-center gap-10 py-6 lg:grid-cols-12 lg:py-12">
      <SeoHead
        title="ProVault – Student Cloud Workspace & Online Code Lab"
        description="Store up to 15 GB of academic files, import GitHub repositories, and write and run Python, C, C++, Java, JavaScript, and HTML in Monaco Editor."
        keywords="ProVault, student cloud storage, online compiler, Monaco editor, student portfolio"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "WebApplication",
          name: "ProVault",
          applicationCategory: "DeveloperApplication",
          operatingSystem: "All",
          description:
            "Store up to 15 GB of academic files, import GitHub repositories, and write and run Python, C, C++, Java, JavaScript, and HTML in Monaco Editor.",
          offers: {
            "@type": "Offer",
            price: "0",
            priceCurrency: "USD",
          },
        }}
      />
      {/* Left Brand Showcase */}
      <div className="flex flex-col items-start gap-5 lg:col-span-6">
        <Logo size="lg" href="/" />
        <h1
          className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl"
          style={{ textWrap: "balance" }}
        >
          Your cloud workspace for files, GitHub projects, and source code.
        </h1>
        <p className="max-w-lg text-sm leading-6 text-slate-600 sm:text-base">
          Store up to 15 GB of documents, certificates, and media with instant cloud sync, import
          GitHub repositories, and edit HTML, Python, Java, C, C++, and JavaScript directly inside
          Monaco Editor.
        </p>

        <div className="grid w-full max-w-md grid-cols-3 gap-4 border-y border-slate-200 py-4">
          <div>
            <p className="font-mono tabular-nums text-xl font-bold text-[#2563EB]">15 GB</p>
            <p className="mt-0.5 text-xs text-slate-600">Free Vault Quota</p>
          </div>
          <div>
            <p className="font-mono tabular-nums text-xl font-bold text-[#2563EB]">6+</p>
            <p className="mt-0.5 text-xs text-slate-600">Monaco Languages</p>
          </div>
          <div>
            <p className="font-mono tabular-nums text-xl font-bold text-[#2563EB]">100%</p>
            <p className="mt-0.5 text-xs text-slate-600">Cloud Synced</p>
          </div>
        </div>
      </div>

      {/* Right Authentication Card */}
      <div className="lg:col-span-6">
        <Card className="mx-auto w-full max-w-md !p-6 sm:!p-8">
          <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4">
            <div>
              <h2 className="text-2xl font-bold text-slate-900">
                {isRegisterMode ? "Create your account" : "Sign in to ProVault"}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                {isRegisterMode
                  ? "Set up your private 15 GB ProVault account."
                  : "Access your saved files, folders, and Monaco Code Editor."}
              </p>
            </div>

            {visibleBanner ? (
              <Banner
                message={visibleBanner.message}
                tone={visibleBanner.tone}
                onDismiss={() => {
                  setLocalBanner(null);
                  setStatusMessage(null);
                }}
              />
            ) : null}

            <Field
              label="Email Address"
              value={email}
              onChange={setEmail}
              placeholder="you@college.edu"
              type="email"
              autoComplete="email"
              inputMode="email"
            />

            <Field
              label="Password"
              value={password}
              onChange={setPassword}
              placeholder={isRegisterMode ? "At least 6 characters" : "Enter your password"}
              type="password"
              autoComplete={isRegisterMode ? "new-password" : "current-password"}
              showPasswordToggle
            />

            {isRegisterMode ? (
              <Field
                label="Confirm Password"
                value={confirmPassword}
                onChange={setConfirmPassword}
                placeholder="Re-enter your password"
                type="password"
                autoComplete="new-password"
                showPasswordToggle
              />
            ) : (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={openResetModal}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>Forgot password?</span>
                </button>
              </div>
            )}

            <Button type="submit" loading={busy} disabled={googleBusy}>
              {isRegisterMode ? "Create Account" : "Sign In"}
            </Button>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-slate-200" />
              <span className="mx-3 shrink-0 text-xs font-medium text-slate-400">or</span>
              <div className="flex-grow border-t border-slate-200" />
            </div>

            <Button
              type="button"
              variant="outline"
              loading={googleBusy}
              disabled={busy}
              onClick={() => void handleGoogleLogin()}
              icon={
                <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#2563EB"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
                  />
                </svg>
              }
            >
              Continue with Google
            </Button>

            <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1 text-xs">
              <span className="text-slate-600">
                {isRegisterMode ? "Already have an account?" : "New to ProVault?"}
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsRegisterMode((prev) => !prev);
                  setLocalBanner(null);
                  setConfirmPassword("");
                }}
                className="font-semibold text-[#2563EB] hover:underline"
              >
                {isRegisterMode ? "Sign in" : "Create account"}
              </button>
            </div>
          </form>

          <p className="mt-5 flex items-center justify-center gap-1.5 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#2563EB]" />
            <span>Protected by Firebase Auth &amp; Zero-Trust Firestore Rules</span>
          </p>
        </Card>
      </div>

      {/* Password Reset Modal */}
      <Modal
        open={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        title="Reset Your Password"
        subtitle="Enter your account email and we will send a Firebase password reset link immediately."
      >
        <form onSubmit={(e) => void handleSendResetEmail(e)} className="flex flex-col gap-4">
          {resetFeedback ? (
            <Banner
              message={resetFeedback.message}
              tone={resetFeedback.tone}
              onDismiss={() => setResetFeedback(null)}
            />
          ) : null}

          <Field
            label="Account Email"
            value={resetEmailInput}
            onChange={setResetEmailInput}
            placeholder="you@college.edu"
            type="email"
            autoComplete="email"
            autoFocus
          />

          <div className="flex items-start gap-2 rounded-xl bg-[#EFF6FF] p-3 text-xs leading-5 text-slate-700">
            <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
            <span>
              Tip: If the reset email does not appear in your primary Inbox within 1 minute, check
              your <strong>Spam</strong> or <strong>Promotions</strong> folder.
            </span>
          </div>

          <div className="flex gap-2.5">
            <Button variant="outline" onClick={() => setResetModalOpen(false)}>
              Close
            </Button>
            <Button type="submit" loading={resetBusy}>
              Send Reset Email
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
