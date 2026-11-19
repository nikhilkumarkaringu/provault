import { ArrowLeft, Compass, HelpCircle } from "lucide-react";
import React from "react";
import { Link } from "react-router-dom";
import SeoHead from "../components/SeoHead";
import { Card } from "../components/ui";

export default function NotFoundPage() {
  return (
    <div className="mx-auto flex min-h-[55vh] w-full max-w-xl items-center justify-center py-8">
      <SeoHead
        title="404 – Page Not Found | ProVault Cloud Workspace"
        description="The requested ProVault page could not be found or may have moved. Return to Home, Workspace Dashboard, Code Lab, or Help Center."
        keywords="ProVault 404, page not found, ProVault help center"
      />

      <Card className="flex w-full flex-col items-center gap-4 text-center sm:p-8">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EFF6FF] font-mono text-xl font-extrabold text-[#2563EB]">
          404
        </span>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Page Not Found
        </h1>
        <p className="max-w-md text-xs leading-5 text-slate-600 sm:text-sm">
          The page you are looking for might have been moved, renamed, or does not exist. Use one
          of the links below to continue.
        </p>

        <div className="mt-2 flex flex-wrap items-center justify-center gap-2.5">
          <Link
            to="/"
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1D4ED8]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Home</span>
          </Link>
          <Link
            to="/about"
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:border-[#2563EB] hover:text-[#2563EB]"
          >
            <Compass className="h-4 w-4" />
            <span>About ProVault</span>
          </Link>
          <Link
            to="/help"
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:border-[#2563EB] hover:text-[#2563EB]"
          >
            <HelpCircle className="h-4 w-4" />
            <span>Help / FAQ</span>
          </Link>
        </div>
      </Card>
    </div>
  );
}
