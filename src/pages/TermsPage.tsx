import { Scale } from "lucide-react";
import React from "react";
import { Link } from "react-router-dom";
import SeoHead from "../components/SeoHead";
import { Card, PageTitle } from "../components/ui";

export default function TermsPage() {
  return (
    <article className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <SeoHead
        title="Terms & Conditions – ProVault Student Coding Platform"
        description="Review ProVault's Terms and Conditions covering student responsibilities, Code Lab execution rules, acceptable use, liability, and account termination."
        keywords="ProVault terms and conditions, acceptable use policy, code runner rules, student coding terms"
      />

      <PageTitle
        title="Terms & Conditions"
        subtitle="Effective Date: November 18, 2026 · Rules governing access to ProVault Cloud Vault & Code Lab"
      />

      <Card className="flex flex-col gap-3 border-blue-200 bg-[#EFF6FF]/50">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <Scale className="h-5 w-5 text-[#2563EB]" />
          <span>Acceptance of Terms</span>
        </div>
        <p className="text-xs leading-6 text-slate-700 sm:text-sm">
          By creating an account or using ProVault, you agree to comply with these Terms &amp;
          Conditions and our{" "}
          <Link to="/privacy-policy" className="font-semibold text-[#2563EB] hover:underline">
            Privacy Policy
          </Link>
          . If you do not agree, please discontinue using the platform.
        </p>
      </Card>

      <Card className="flex flex-col gap-5 text-sm leading-6 text-slate-700">
        <section className="flex flex-col gap-2">
          <h2 className="text-base font-bold text-slate-900">1. User Responsibilities</h2>
          <ul className="list-disc space-y-1.5 pl-5 text-xs leading-6 sm:text-sm">
            <li>
              You are responsible for maintaining the confidentiality of your account credentials and
              all activity carried out under your ProVault session.
            </li>
            <li>
              You must provide accurate registration information and keep your uploaded materials
              within your allocated 15 GB free cloud storage quota.
            </li>
            <li>
              You retain 100% ownership and intellectual property rights over all original code,
              assignments, and documents you store on ProVault.
            </li>
          </ul>
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="text-base font-bold text-slate-900">
            2. Code Execution Rules &amp; Fair Use
          </h2>
          <p className="text-xs leading-6 sm:text-sm">
            ProVault Code Lab provides sandboxed execution for educational and software development
            practice using in-browser runtimes (HTML, JavaScript, Python via Pyodide) and the
            OnlineCompiler API (C, C++, Java). Executions are subject to automatic CPU, memory, and
            timeout limits. Attempting to bypass sandbox restrictions, overload the runner with
            infinite loops or fork bombs, or automate bulk requests is strictly prohibited.
          </p>
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="text-base font-bold text-slate-900">
            3. Strictly Prohibited &amp; Illegal Code
          </h2>
          <p className="text-xs leading-6 sm:text-sm">
            You must NOT upload, store, distribute, or execute any illegal code or content,
            including:
          </p>
          <ul className="list-disc space-y-1.5 pl-5 text-xs leading-6 sm:text-sm">
            <li>Malware, viruses, ransomware, trojans, keyloggers, or exploit payloads.</li>
            <li>
              Network attacks, port scanning, credential stuffing, DDoS scripts, or unauthorized
              access tools.
            </li>
            <li>Cryptocurrency mining scripts or resource-exhaustion programs.</li>
            <li>
              Pirated software, copyrighted material without authorization, or unlawful/harmful
              content prohibited under Indian IT laws or applicable international law.
            </li>
          </ul>
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="text-base font-bold text-slate-900">4. Limitation of Liability</h2>
          <p className="text-xs leading-6 sm:text-sm">
            ProVault is provided on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo; basis for
            educational and portfolio convenience. While we implement industry-standard cloud backup
            and security practices, we do not guarantee uninterrupted uptime of third-party services
            (including OnlineCompiler API, Pyodide CDN, GitHub, or cloud storage endpoints) and are
            not liable for indirect or consequential damages, exam deadlines, or accidental loss of
            unsaved editor buffers. Always keep local backups of critical academic submissions.
          </p>
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="text-base font-bold text-slate-900">5. Account Termination</h2>
          <p className="text-xs leading-6 sm:text-sm">
            We reserve the right to suspend or terminate accounts that violate these Terms, abuse
            code execution infrastructure, upload malicious binaries, or engage in unlawful
            activity. You may stop using ProVault or delete your stored files at any time.
          </p>
        </section>

        <section className="flex flex-col gap-2 border-t border-slate-100 pt-4">
          <h2 className="text-base font-bold text-slate-900">6. Contact</h2>
          <p className="text-xs leading-6 sm:text-sm">
            Questions regarding these Terms &amp; Conditions can be sent to{" "}
            <a
              href="mailto:nikhilkumarkaringu959@gmail.com"
              className="font-semibold text-[#2563EB] hover:underline"
            >
              nikhilkumarkaringu959@gmail.com
            </a>{" "}
            or via our{" "}
            <Link to="/contact" className="font-semibold text-[#2563EB] hover:underline">
              Contact page
            </Link>
            .
          </p>
        </section>
      </Card>
    </article>
  );
}
