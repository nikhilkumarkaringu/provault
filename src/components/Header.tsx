import { LogOut, Menu, Moon, Sun, Trash2, X } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { useTheme } from "../context/ThemeContext";
import { useDialog } from "./Dialogs";
import Logo from "./Logo";
import { PWAInstallButton } from "./PWAInstallButton";

export const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/folders", label: "Folders" },
  { href: "/code-editor", label: "Code Lab" },
  { href: "/profile", label: "Profile" },
] as const;

const PUBLIC_NAV_ITEMS = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/help", label: "Help / FAQ" },
  { href: "/contact", label: "Contact" },
] as const;

const EXTRA_PUBLIC_LINKS = [
  { href: "/about", label: "About" },
  { href: "/help", label: "Help / FAQ" },
  { href: "/contact", label: "Contact" },
  { href: "/privacy-policy", label: "Privacy Policy" },
  { href: "/terms-and-conditions", label: "Terms & Conditions" },
] as const;

const HIDDEN_NAV_PATHS = ["/", "/profile-setup", "/terminal"];

export function useShowNav(): boolean {
  const { pathname } = useLocation();
  const { user, authReady } = useApp();
  return authReady && Boolean(user) && !HIDDEN_NAV_PATHS.includes(pathname);
}

export default function Header() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const dialog = useDialog();
  const { user, signOut } = useApp();
  const { theme, isDark, toggleTheme } = useTheme();
  const showNav = useShowNav();
  const [menuOpen, setMenuOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const handleOutside = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [menuOpen]);

  if (pathname === "/terminal") {
    return null;
  }

  const handleSignOut = async () => {
    const ok = await dialog.confirm({
      title: "Sign out of ProVault?",
      message:
        "Your files, code snippets, profile photo, and banner stay permanently saved in your account.",
      confirmLabel: "Sign out",
      destructive: true,
    });
    if (!ok) return;
    try {
      await signOut();
      navigate("/", { replace: true });
    } catch (error: unknown) {
      await dialog.alert(
        "Could not sign out",
        error instanceof Error ? error.message : "Please try again.",
      );
    }
  };

  const desktopLinks = showNav
    ? [
        ...NAV_ITEMS,
        { href: "/about", label: "About" },
        { href: "/help", label: "Help" },
        { href: "/contact", label: "Contact" },
      ]
    : PUBLIC_NAV_ITEMS;

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur"
    >
      <div className="relative mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:gap-8 sm:px-6">
        {/* Zone 1: Top-Left Brand Logo */}
        <Logo href={user ? "/dashboard" : "/"} />

        {/* Zone 2: Clean Single-Line Text Navigation Links */}
        <nav className="hidden md:flex items-center gap-6" aria-label="Main navigation">
          {desktopLinks.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname === item.href ||
                  pathname.startsWith(`${item.href}/`) ||
                  (item.href === "/code-editor" && pathname.startsWith("/codelab"));
            return (
              <Link
                key={item.href}
                to={item.href}
                state={{ fromNav: true }}
                aria-current={active ? "page" : undefined}
                className={`relative py-2 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? "text-[#2563EB] after:absolute after:inset-x-0 after:-bottom-[13px] after:h-0.5 after:bg-[#2563EB]"
                    : "text-slate-600 hover:text-[#2563EB]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Zone 3: Primary Action & Top-Right Three-Lines Menu */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <PWAInstallButton />

          {user ? (
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0 transition hover:border-[#2563EB] hover:text-[#2563EB]"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign Out</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-controls="provault-header-menu"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:border-[#2563EB] hover:text-[#2563EB]"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Desktop Positioned Three-Lines Menu Dropdown */}
        {menuOpen ? (
          <nav
            id="provault-header-menu-desktop"
            aria-label="Menu options"
            className="hidden md:block absolute right-6 top-[calc(100%+8px)] z-50 w-72 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl"
          >
            <div className="flex flex-col gap-1">
              {!showNav ? (
                <Link
                  to="/"
                  className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${
                    pathname === "/"
                      ? "bg-[#EFF6FF] text-[#2563EB]"
                      : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {user ? "Dashboard" : "Home / Sign In"}
                </Link>
              ) : (
                NAV_ITEMS.map((item) => (
                  <Link
                    key={item.href}
                    to={item.href}
                    state={{ fromNav: true }}
                    className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${
                      pathname === item.href
                        ? "bg-[#EFF6FF] text-[#2563EB]"
                        : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {item.label}
                  </Link>
                ))
              )}
              <div className="my-1 border-t border-slate-100" />
              {EXTRA_PUBLIC_LINKS.map((item) => (
                <Link
                  key={item.href}
                  to={item.href}
                  className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${
                    pathname === item.href
                      ? "bg-[#EFF6FF] text-[#2563EB]"
                      : "text-slate-600 hover:bg-slate-50 hover:text-[#2563EB]"
                  }`}
                >
                  {item.label}
                </Link>
              ))}
              <div className="my-1 border-t border-slate-100" />
              <button
                type="button"
                role="switch"
                aria-checked={isDark}
                aria-label={`Switch to ${isDark ? "Light Mode" : "Dark Mode"}`}
                onClick={toggleTheme}
                className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <span className="flex items-center gap-2.5">
                  {isDark ? (
                    <Moon className="h-4 w-4 text-[#60A5FA]" />
                  ) : (
                    <Sun className="h-4 w-4 text-amber-500" />
                  )}
                  <span>{theme === "dark" ? "Dark Mode" : "Light Mode"}</span>
                </span>
                <span
                  aria-hidden="true"
                  className={`inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                    isDark ? "bg-[#2563EB]" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                      isDark ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </span>
              </button>
              {user ? (
                <>
                  <div className="my-1 border-t border-slate-100" />
                  <Link
                    to="/delete-account"
                    onClick={() => setMenuOpen(false)}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-red-600 transition ${
                      pathname === "/delete-account" ? "bg-red-50" : "hover:bg-red-50"
                    }`}
                  >
                    <Trash2 className="h-4 w-4 shrink-0" />
                    <span>Permanent Account Deletion</span>
                  </Link>
                </>
              ) : null}
            </div>
          </nav>
        ) : null}
      </div>

      {/* Mobile Dropdown Navigation */}
      {menuOpen ? (
        <nav
          id="provault-header-menu"
          aria-label="Mobile page navigation"
          className="border-t border-slate-200 bg-white px-4 py-3 md:hidden"
        >
          <div className="flex flex-col gap-1">
            {!showNav ? (
              <Link
                to="/"
                className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${
                  pathname === "/"
                    ? "bg-[#EFF6FF] text-[#2563EB]"
                    : "text-slate-700 hover:bg-slate-50"
                }`}
              >
                {user ? "Dashboard" : "Home / Sign In"}
              </Link>
            ) : (
              NAV_ITEMS.map((item) => (
                <Link
                  key={item.href}
                  to={item.href}
                  state={{ fromNav: true }}
                  className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${
                    pathname === item.href
                      ? "bg-[#EFF6FF] text-[#2563EB]"
                      : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {item.label}
                </Link>
              ))
            )}
            <div className="my-1 border-t border-slate-100" />
            {EXTRA_PUBLIC_LINKS.map((item) => (
              <Link
                key={item.href}
                to={item.href}
                className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${
                  pathname === item.href
                    ? "bg-[#EFF6FF] text-[#2563EB]"
                    : "text-slate-600 hover:bg-slate-50 hover:text-[#2563EB]"
                }`}
              >
                {item.label}
              </Link>
            ))}
            <div className="my-1 border-t border-slate-100" />
            <button
              type="button"
              role="switch"
              aria-checked={isDark}
              aria-label={`Switch to ${isDark ? "Light Mode" : "Dark Mode"}`}
              onClick={toggleTheme}
              className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <span className="flex items-center gap-2.5">
                {isDark ? (
                  <Moon className="h-4 w-4 text-[#60A5FA]" />
                ) : (
                  <Sun className="h-4 w-4 text-amber-500" />
                )}
                <span>{theme === "dark" ? "Dark Mode" : "Light Mode"}</span>
              </span>
              <span
                aria-hidden="true"
                className={`inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                  isDark ? "bg-[#2563EB]" : "bg-slate-300"
                }`}
              >
                <span
                  className={`h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                    isDark ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </span>
            </button>
            {user ? (
              <>
                <div className="my-1 border-t border-slate-100" />
                <Link
                  to="/delete-account"
                  onClick={() => setMenuOpen(false)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-red-600 transition ${
                    pathname === "/delete-account" ? "bg-red-50" : "hover:bg-red-50"
                  }`}
                >
                  <Trash2 className="h-4 w-4 shrink-0" />
                  <span>Permanent Account Deletion</span>
                </Link>
              </>
            ) : null}
          </div>
        </nav>
      ) : null}
    </header>
  );
}
