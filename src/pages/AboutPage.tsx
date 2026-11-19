import { ArrowRight, Code, FolderOpen, HardDrive, ShieldCheck, UserCheck } from "lucide-react";
import React from "react";
import { Link } from "react-router-dom";
import SeoHead from "../components/SeoHead";
import { Card, PageTitle } from "../components/ui";

const FEATURES = [
  {
    icon: HardDrive,
    title: "15 GB Free Student Cloud Vault",
    description:
      "Store notes, PDFs, lab records, certificates, presentations, AutoCAD drawings, and media in 10 smart categories plus custom colored folders.",
  },
  {
    icon: Code,
    title: "Monaco Code Lab & CMD Terminal",
    description:
      "Write HTML, JavaScript, Python, C, C++, and Java with desktop-grade Monaco Editor syntax highlighting — run HTML/CSS/JS, JS console, and Python (Pyodide) directly in browser, and compile C, C++, and Java via OnlineCompiler API.",
  },
  {
    icon: FolderOpen,
    title: "One-Click GitHub Repository Imports",
    description:
      "Keep all your GitHub project links, deployed demos, and source files organized together for placements, hackathons, and semester reviews.",
  },
  {
    icon: UserCheck,
    title: "Persistent Student Portfolio Profile",
    description:
      "Track profile completion strength, showcase technical skills, branch, semester, and upload a crisp 1584 × 396 LinkedIn-standard cover banner.",
  },
];

export default function AboutPage() {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <SeoHead
        title="About ProVault – Student Cloud Workspace & Coding Platform"
        description="Discover ProVault's mission to empower students with 15 GB free cloud storage, GitHub project organization, and an interactive multi-language Code Lab."
        keywords="About ProVault, student coding platform, Nikhil Kumar Karingu, cloud vault for students, online Monaco IDE"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "AboutPage",
          name: "About ProVault",
          description:
            "Discover ProVault's mission to empower students with 15 GB free cloud storage, GitHub project organization, and an interactive multi-language Code Lab.",
        }}
      />

      <PageTitle
        title="About ProVault"
        subtitle="Built for students and aspiring engineers to organize academic work, showcase portfolios, and code anywhere."
      />

      <Card className="flex flex-col gap-3 border-blue-200 bg-[#EFF6FF]/45">
        <h2 className="text-lg font-bold text-slate-900">Our Mission for Students</h2>
        <p className="text-xs leading-6 text-slate-700 sm:text-sm">
          Engineering and computer science students juggle scattered PDFs, lab programs, GitHub
          repositories, certificates, and resumes across multiple devices. ProVault unifies these
          into a single, fast, distraction-free workspace — giving every student 15 GB of structured
          cloud storage, a real Monaco Code Lab with an interactive terminal runner, and a clean
          developer profile that works smoothly across both desktop and mobile browsers.
        </p>
      </Card>

      <section className="flex flex-col gap-3.5">
        <h2 className="text-lg font-bold text-slate-900">Key Platform Features</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {FEATURES.map((feat) => {
            const Icon = feat.icon;
            return (
              <Card key={feat.title} className="flex flex-col gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
                  <Icon className="h-5 w-5" />
                </span>
                <h3 className="text-base font-bold text-slate-900">{feat.title}</h3>
                <p className="text-xs leading-5 text-slate-600 sm:text-sm">{feat.description}</p>
              </Card>
            );
          })}
        </div>
      </section>

      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-bold text-slate-900">Created &amp; Developed by Nikhil Kumar Karingu</p>
            <p className="text-xs text-slate-600">
              Protected by Firebase Authentication and Zero-Trust Firestore Security Rules.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/help"
            className="inline-flex min-h-[40px] items-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:border-[#2563EB] hover:text-[#2563EB]"
          >
            Read Help / FAQ
          </Link>
          <Link
            to="/"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1D4ED8]"
          >
            <span>Open ProVault</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </Card>
    </div>
  );
}
