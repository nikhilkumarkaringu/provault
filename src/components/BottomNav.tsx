import { Code, Folder, Home, User, type LucideIcon } from "lucide-react";
import React from "react";
import { Link, useLocation } from "react-router-dom";
import { NAV_ITEMS, useShowNav } from "./Header";

const ICONS: Record<string, LucideIcon> = {
  "/dashboard": Home,
  "/folders": Folder,
  "/code-editor": Code,
  "/profile": User,
};

export default function BottomNav() {
  const { pathname } = useLocation();
  const showNav = useShowNav();
  if (!showNav) return null;

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-2 pb-[max(0.4rem,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur md:hidden"
    >
      <div className="mx-auto flex max-w-md items-center justify-around">
        {NAV_ITEMS.map((item) => {
          const Icon = ICONS[item.href] ?? Home;
          const active =
            pathname === item.href ||
            pathname.startsWith(`${item.href}/`) ||
            (item.href === "/code-editor" && pathname.startsWith("/codelab"));
          return (
            <Link
              key={item.href}
              to={item.href}
              state={{ fromNav: true }}
              aria-current={active ? "page" : undefined}
              className={`flex min-w-[68px] flex-col items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 transition ${
                active ? "text-[#2563EB]" : "text-slate-500 hover:text-slate-900"
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
