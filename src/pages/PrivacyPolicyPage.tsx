import { ShieldCheck } from "lucide-react";
import React from "react";
import { Link } from "react-router-dom";
import SeoHead from "../components/SeoHead";
import { Card, PageTitle } from "../components/ui";

export default function PrivacyPolicyPage() {
  return (
    <article className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <SeoHead
        title="Privacy Policy – ProVault Student Cloud & Code Lab"
        description="Read ProVault's GDPR and India IT Act / DPDP compliant Privacy Policy covering account data, cookies, cloud code storage, and Code Lab execution."
        keywords="ProVault privacy policy, GDPR, India IT Act, student data privacy, OnlineCompiler Pyodide code execution"
      />

      <PageTitle
        title="Privacy Policy"
        subtitle="Last updated: November 18, 2026 · Compliant with EU GDPR and India Information Technology Act, 2000 & DPDP Act, 2023"
      />

      <Card className="flex flex-col gap-3 border-blue-200 bg-[#EFF6FF]/50">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <ShieldCheck className="h-5 w-5 text-[#2563EB]" />
          <span>Your Privacy &amp; Student Data Ownership</span>
        </div>
        <p className="text-xs leading-6 text-slate-700 sm:text-sm">
          ProVault (&ldquo;we&rdquo;, &ldquo;our&rdquo;, or &ldquo;the Platform&rdquo;) is built for
          students and developers to securely store academic documents, organize GitHub links, and
          write and execute source code. We never sell your personal information, source code, or
          uploaded files to third parties or advertisers.
        </p>
      </Card>

      <Card className="flex flex-col gap-5 text-sm leading-6 text-slate-700">
        <section className="flex flex-col gap-2">
          <h2 className="text-base font-bold text-slate-900">1. Information We Collect</h2>
          <ul className="list-disc space-y-1.5 pl-5 text-xs leading-6 sm:text-sm">
            <li>
              <strong>Account &amp; Authentication Data:</strong> Email address, Firebase
              Authentication user ID (UID), and sign-in provider metadata (Email/Password or Google
              OAuth).
            </li>
            <li>
              <strong>Student Portfolio Profile:</strong> Information you voluntarily add, such as
              full name, username, college or university name, academic branch, year and semester,
              date of birth, gender, technical skills, GitHub/LinkedIn URLs, profile photo, and
              cover banner.
            </li>
            <li>
              <strong>Vault Files &amp; Source Code:</strong> Documents, code files created in Code
              Lab, custom folders, and imported repository URLs that you upload or save to your 15
              GB cloud quota.
            </li>
            <li>
              <strong>Technical Logs:</strong> Standard browser and serverless request metadata
              (such as timestamps and HTTP status codes) required strictly to operate authentication,
              file sync, and code execution.
            </li>
          </ul>
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="text-base font-bold text-slate-900">
            2. Cookies &amp; Browser Local Storage
          </h2>
          <p className="text-xs leading-6 sm:text-sm">
            ProVault uses essential browser storage and authentication tokens to keep your workspace
            fast and reliable:
          </p>
          <ul className="list-disc space-y-1.5 pl-5 text-xs leading-6 sm:text-sm">
            <li>
              <strong>Firebase Authentication Persistence:</strong> Keeps you securely signed in
              across browser reloads.
            </li>
            <li>
              <strong>Code Lab &amp; Terminal State:</strong> Keys such as{" "}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">
                provault_code
              </code>
              ,{" "}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">
                provault_language
              </code>
              , and{" "}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">
                provault_editor_state
              </code>{" "}
              temporarily hold your active editor buffer and language selection so navigating
              between the Monaco Editor and Terminal preserves your work.
            </li>
            <li>
              <strong>PWA Offline Cache:</strong> Static app shell assets cached by the Service
              Worker for fast loading. We do not use invasive cross-site advertising cookies.
            </li>
          </ul>
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="text-base font-bold text-slate-900">
            3. Cloud File &amp; Code Storage Security
          </h2>
          <p className="text-xs leading-6 sm:text-sm">
            Your saved files, folders, and Code Lab programs are stored under your authenticated user
            namespace using Google Firebase Firestore (with zero-trust owner-isolated security
            rules) and cloud media storage providers. Only your signed-in account UID can read,
            update, or delete your vault records.
          </p>
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="text-base font-bold text-slate-900">
            4. Code Execution Engines (Browser &amp; OnlineCompiler API)
          </h2>
          <p className="text-xs leading-6 sm:text-sm">
            HTML previews, JavaScript programs, and Python scripts (via WebAssembly{" "}
            <strong>Pyodide</strong>) run locally inside your own browser without transmitting source
            code to external execution servers. When you click <strong>Run in Terminal</strong> for
            C, C++, or Java, your source code and standard input (stdin) are transmitted securely over
            HTTPS through our <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">/api/run</code>{" "}
            proxy to the <strong>OnlineCompiler API</strong>. Code is compiled and executed inside
            an ephemeral isolated container and is not permanently stored by the runner. Please do
            not include sensitive passwords, API keys, or confidential personal data inside code
            snippets you execute.
          </p>
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="text-base font-bold text-slate-900">
            5. Your Rights Under GDPR &amp; Indian Law (IT Act / DPDP Act)
          </h2>
          <p className="text-xs leading-6 sm:text-sm">
            In compliance with the European Union General Data Protection Regulation (GDPR), the
            Information Technology Act, 2000 (Section 43A &amp; SPDI Rules, 2011), and India&apos;s
            Digital Personal Data Protection (DPDP) Act, 2023, you have the right to:
          </p>
          <ul className="list-disc space-y-1.5 pl-5 text-xs leading-6 sm:text-sm">
            <li>Access, download, and export all files and profile details in your account.</li>
            <li>Rectify or update inaccurate personal or academic portfolio information anytime.</li>
            <li>
              Delete individual files, custom folders, or request full account erasure by contacting
              our Grievance &amp; Data Protection contact below.
            </li>
            <li>Withdraw consent and stop using optional portfolio features at any time.</li>
          </ul>
        </section>

        <section className="flex flex-col gap-2 border-t border-slate-100 pt-4">
          <h2 className="text-base font-bold text-slate-900">
            6. Data Retention &amp; Grievance Contact
          </h2>
          <p className="text-xs leading-6 sm:text-sm">
            We retain your files and profile data only while your account remains active or until
            you delete them. For privacy questions, GDPR data requests, or Grievance Officer
            inquiries under India&apos;s IT Rules, contact{" "}
            <a
              href="mailto:nikhilkumarkaringu959@gmail.com"
              className="font-semibold text-[#2563EB] hover:underline"
            >
              nikhilkumarkaringu959@gmail.com
            </a>{" "}
            or visit our{" "}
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
