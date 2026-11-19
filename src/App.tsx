/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import BottomNav from "./components/BottomNav";
import { DialogProvider } from "./components/Dialogs";
import FilePreviewModal from "./components/FilePreviewModal";
import Footer from "./components/Footer";
import Header from "./components/Header";
import { AppProvider } from "./context/AppContext";
import { ThemeProvider, useTheme } from "./context/ThemeContext";
import AboutPage from "./pages/AboutPage";
import CategoryPage from "./pages/CategoryPage";
import CodeEditorPage from "./pages/CodeEditorPage";
import ContactPage from "./pages/ContactPage";
import DashboardPage from "./pages/DashboardPage";
import DeleteAccountPage from "./pages/DeleteAccountPage";
import FoldersPage from "./pages/FoldersPage";
import HelpPage from "./pages/HelpPage";
import LoginPage from "./pages/LoginPage";
import NotFoundPage from "./pages/NotFoundPage";
import PrivacyPolicyPage from "./pages/PrivacyPolicyPage";
import ProfilePage from "./pages/ProfilePage";
import ProfileSetupPage from "./pages/ProfileSetupPage";
import TerminalPage from "./pages/TerminalPage";
import TermsPage from "./pages/TermsPage";

function AppShell() {
  const { pathname } = useLocation();
  const { isDark } = useTheme();
  const isTerminalPage = pathname === "/terminal";

  return (
    <div
      className={
        isTerminalPage
          ? isDark
            ? "flex min-h-screen flex-col bg-black text-slate-100"
            : "flex min-h-screen flex-col bg-white text-slate-900"
          : isDark
            ? "flex min-h-screen flex-col bg-slate-950 text-slate-100"
            : "flex min-h-screen flex-col bg-white text-slate-900"
      }
    >
      <Header />
      <main
        className={
          isTerminalPage
            ? isDark
              ? "flex w-full flex-1 flex-col bg-black"
              : "flex w-full flex-1 flex-col bg-white"
            : "mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8"
        }
      >
        <Routes>
          <Route path="/" element={<LoginPage />} />
          <Route path="/profile-setup" element={<ProfileSetupPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/home" element={<Navigate to="/dashboard" replace />} />
          <Route path="/folders" element={<FoldersPage />} />
          <Route path="/category/:category" element={<CategoryPage />} />
          <Route path="/code-editor" element={<CodeEditorPage />} />
          <Route path="/codelab" element={<CodeEditorPage />} />
          <Route path="/terminal" element={<TerminalPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/delete-account" element={<DeleteAccountPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/help" element={<HelpPage />} />
          <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
          <Route path="/terms-and-conditions" element={<TermsPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
      <Footer />
      <BottomNav />
      <FilePreviewModal />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <AppProvider>
          <DialogProvider>
            <AppShell />
          </DialogProvider>
        </AppProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}
