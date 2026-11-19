import { HelpCircle, Mail, Play, Search, Terminal, X } from "lucide-react";
import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import SeoHead from "../components/SeoHead";
import { Card, EmptyState, IconButton, PageTitle } from "../components/ui";

interface FaqItem {
  id: string;
  category: string;
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    id: "use-codelab",
    category: "Code Lab",
    question: "How do I use ProVault Code Lab to create and save code?",
    answer:
      "Sign in and open Code Lab from the navigation bar. Click 'New Code File', choose a language (C, C++, HTML, Python, Java, or JavaScript), edit your file name (the extension is locked automatically so you never get double extensions), write code in the Monaco Editor, and press Save or Ctrl+S / Cmd+S to store it permanently in your 15 GB cloud vault.",
  },
  {
    id: "run-code",
    category: "Code Runner",
    question: "How do I run code and provide interactive keyboard input (stdin)?",
    answer:
      "Click 'Run in Terminal' in the Code Lab toolbar. You can enter multi-line standard input directly in the terminal's stdin input box for any language (HTML, JavaScript, Python, C, C++, Java) and click 'Run with Stdin', or respond to interactive terminal prompts for scanf, cin, Scanner, input(), and prompt(). HTML, JavaScript, and Python (via Pyodide) execute unlimited directly inside your browser, while C, C++, and Java compile and run via the OnlineCompiler API.",
  },
  {
    id: "supported-languages",
    category: "Languages",
    question: "Which programming languages and runners are supported?",
    answer:
      "ProVault Code Lab supports executable programs in HTML5 + CSS + JS (live browser iframe preview), JavaScript (in-browser execution with console capture), Python (in-browser Pyodide v0.26.4), C (OnlineCompiler API), C++ (OnlineCompiler API), and Java (OnlineCompiler API). You can also store and syntax-view TypeScript, CSS, JSON, SQL, XML, YAML, and Markdown files.",
  },
  {
    id: "runner-fails",
    category: "Troubleshooting",
    question: "Why does the code runner fail or show an error?",
    answer:
      "Common reasons include: (1) Compile or syntax errors in your code (shown in red from stderr), (2) Missing Main class or main() entry point in Java/C/C++, (3) Execution timeouts caused by infinite loops, or (4) Offline connections preventing Pyodide CDN or OnlineCompiler API requests from completing. ProVault automatically switches to a backup API key if the primary OnlineCompiler key hits a rate limit and displays the real error message so you can fix it immediately.",
  },
  {
    id: "upload-github",
    category: "Cloud Vault",
    question: "How do I upload files or import GitHub repository links?",
    answer:
      "Click 'Upload / Import' on the Dashboard or inside any folder. Choose 'Upload from Device' to store PDFs, notes, certificates, media, or code files (automatically sorted by extension), or choose 'GitHub / Web URL Import' to bookmark your GitHub repositories in one click.",
  },
  {
    id: "contact-support",
    category: "Support",
    question: "How do I contact ProVault support or report a bug?",
    answer:
      "Use the Contact page to send an email directly to nikhilkumarkaringu959@gmail.com with your device details, browser name, and the error message shown in the terminal.",
  },
];

export default function HelpPage() {
  const [searchQuery, setSearchQuery] = useState("");

  const filteredFaqs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return FAQ_ITEMS;
    return FAQ_ITEMS.filter(
      (item) =>
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q),
    );
  }, [searchQuery]);

  const faqJsonLd = useMemo(
    () => ({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: FAQ_ITEMS.map((item) => ({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: item.answer,
        },
      })),
    }),
    [],
  );

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <SeoHead
        title="Help & FAQ – ProVault Code Lab & Cloud Storage Guide"
        description="Search ProVault FAQs: learn how to use Monaco Code Lab, run Python, C, C++, Java, JavaScript, troubleshoot runner errors, and contact support."
        keywords="ProVault help, Code Lab FAQ, how to run C Java Python online, Pyodide OnlineCompiler troubleshooting"
        jsonLd={faqJsonLd}
      />

      <PageTitle
        title="Help & FAQ"
        subtitle="Guides for Code Lab, interactive Terminal execution, supported runtimes, and troubleshooting."
      />

      {/* Search Bar */}
      <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-1 focus-within:border-[#2563EB] focus-within:ring-2 focus-within:ring-[#2563EB]/15">
        <Search className="h-4 w-4 shrink-0 text-slate-400" />
        <input
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search help topics (e.g. Code Lab, Python, Pyodide, Java, GitHub)..."
          aria-label="Search FAQ"
          className="h-10 flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
        />
        {searchQuery ? (
          <IconButton label="Clear search" onClick={() => setSearchQuery("")} className="h-8 w-8">
            <X className="h-4 w-4" />
          </IconButton>
        ) : null}
      </div>

      {/* Quick Reference Cards */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="flex flex-col gap-2.5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Play className="h-4 w-4 text-[#2563EB]" />
            <span>Supported Executable Runtimes</span>
          </div>
          <ul className="space-y-1.5 font-mono text-xs text-slate-600">
            <li>HTML5 + CSS + JS — Browser Live Preview (.html)</li>
            <li>JavaScript — Direct Browser Runner (.js)</li>
            <li>Python — Browser Pyodide v0.26.4 (.py)</li>
            <li>C — OnlineCompiler API (.c)</li>
            <li>C++ — OnlineCompiler API (.cpp)</li>
            <li>Java — OnlineCompiler API (.java)</li>
          </ul>
        </Card>

        <Card className="flex flex-col gap-2.5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Terminal className="h-4 w-4 text-[#2563EB]" />
            <span>Why Runner Errors Happen</span>
          </div>
          <p className="text-xs leading-5 text-slate-600">
            HTML, JavaScript, and Python (via Pyodide) execute directly in your browser without
            limits. C, C++, and Java compile and run via the OnlineCompiler API proxy with
            automatic dual-key failover. If compilation or runtime fails,{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono">stderr</code> appears in
            red. Ensure your Java entry class is named{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono">Main</code> and avoid
            infinite loops.
          </p>
        </Card>
      </div>

      {/* Searchable FAQ Accordion / Cards */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">Frequently Asked Questions</h2>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {filteredFaqs.length} {filteredFaqs.length === 1 ? "topic" : "topics"}
          </span>
        </div>

        {filteredFaqs.length > 0 ? (
          <div className="flex flex-col gap-3">
            {filteredFaqs.map((item) => (
              <Card key={item.id} className="flex flex-col gap-2">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="flex items-start gap-2 text-sm font-bold text-slate-900 sm:text-base">
                    <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
                    <span>{item.question}</span>
                  </h3>
                  <span className="shrink-0 rounded-lg border border-blue-200 bg-[#EFF6FF] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#2563EB]">
                    {item.category}
                  </span>
                </div>
                <p className="pl-6 text-xs leading-6 text-slate-600 sm:text-sm">{item.answer}</p>
              </Card>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No matching help topics"
            description="Try searching with another keyword like Python, Terminal, Save, or GitHub."
          />
        )}
      </section>

      {/* Contact Support Callout */}
      <Card className="flex flex-wrap items-center justify-between gap-4 border-blue-200 bg-[#EFF6FF]/45">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2563EB] text-white">
            <Mail className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-bold text-slate-900">Still need help?</p>
            <p className="text-xs text-slate-600">
              Reach out directly to our developer support team.
            </p>
          </div>
        </div>
        <Link
          to="/contact"
          className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition hover:bg-[#1D4ED8]"
        >
          Contact Support
        </Link>
      </Card>
    </div>
  );
}
