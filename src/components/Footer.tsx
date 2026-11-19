import React from "react";
import { Link } from "react-router-dom";
import { useShowNav } from "./Header";

const FOOTER_LINKS = [
  { to: "/about", label: "About" },
  { to: "/help", label: "Help / FAQ" },
  { to: "/privacy-policy", label: "Privacy Policy" },
  { to: "/terms-and-conditions", label: "Terms & Conditions" },
  { to: "/contact", label: "Contact" },
] as const;

export default function Footer() {
  const showNav = useShowNav();
  return (
    <footer
      className={`border-t border-slate-800 bg-slate-950 px-4 py-6 text-center text-xs leading-5 text-slate-300 ${
        showNav ? "pb-24 md:pb-6" : ""
      }`}
    >
      <div className="mx-auto flex max-w-4xl flex-col items-center justify-center gap-2 text-center">
        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 pb-1"
        >
          {FOOTER_LINKS.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="font-medium text-slate-300 transition hover:text-blue-400 hover:underline"
            >
              {item.label}
            </Link>
          ))}
          <a
            href="/sitemap.html"
            className="font-medium text-slate-300 transition hover:text-blue-400 hover:underline"
          >
            Sitemap
          </a>
        </nav>
        <p className="font-medium text-white">Created &amp; Developed by Nikhil Kumar Karingu</p>
        <p className="text-slate-300">
          Contact:{" "}
          <a
            href="mailto:nikhilkumarkaringu959@gmail.com"
            className="font-semibold text-blue-400 transition hover:text-blue-300 hover:underline"
          >
            nikhilkumarkaringu959@gmail.com
          </a>
        </p>
        <p className="text-slate-400">© 2026 ProVault. All Rights are Reserved</p>
      </div>
    </footer>
  );
}
