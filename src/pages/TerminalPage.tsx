import { ArrowLeft, Loader2, Moon, Play, RotateCcw, Sun, Trash2 } from "lucide-react";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AuthGuard } from "../components/ProfileSelectors";
import SeoHead from "../components/SeoHead";
import { useTheme } from "../context/ThemeContext";
import {
  InteractiveInputPlanner,
  STORAGE_KEYS,
  deduplicateStderr,
  executeInTerminalRunner,
  mapExtensionToRunnerLanguage,
  stripDisplayedPromptsFromStdout,
  type InputRequirement,
  type RunnerLanguage,
} from "../lib/terminalRunner";

interface TerminalLine {
  id: number;
  text: string;
  tone: "green" | "red" | "muted";
}

type TerminalPhase = "booting" | "waiting-input" | "executing" | "finished" | "cleared";

function buildHtmlPreviewDoc(htmlSource: string, stdinValue: string): string {
  if (!stdinValue) return htmlSource;
  const serialized = JSON.stringify(stdinValue);
  const helperScript = `<script>(function(){var raw=${serialized};var lines=raw?raw.replace(/\\r\\n/g,"\\n").split("\\n"):[];var idx=0;window.__PROVAULT_STDIN__=raw;var origPrompt=window.prompt;window.prompt=function(msg,def){if(idx<lines.length){return lines[idx++];}return typeof origPrompt==="function"?origPrompt.call(window,msg,def):"";};})();<\\/script>`.replace(
    "<\\/script>",
    "</script>",
  );
  if (/<head[^>]*>/i.test(htmlSource)) {
    return htmlSource.replace(/<head[^>]*>/i, (match) => `${match}\n${helperScript}`);
  }
  return `${helperScript}\n${htmlSource}`;
}

const TERMINAL_LANGUAGE_OPTIONS: { id: RunnerLanguage; label: string }[] = [
  { id: "python", label: "Python" },
  { id: "javascript", label: "JavaScript" },
  { id: "html", label: "HTML (Preview)" },
  { id: "c", label: "C" },
  { id: "c++", label: "C++" },
  { id: "java", label: "Java" },
];

function readSavedRunnerLanguage(): RunnerLanguage {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.LANGUAGE);
    if (saved && saved.trim()) {
      return mapExtensionToRunnerLanguage(saved);
    }
    const metaRaw = localStorage.getItem(STORAGE_KEYS.EDITOR_META);
    if (metaRaw) {
      const meta = JSON.parse(metaRaw) as { lockedExtension?: string };
      if (meta.lockedExtension) {
        return mapExtensionToRunnerLanguage(meta.lockedExtension);
      }
    }
  } catch {
    // Fallback below
  }
  return "c";
}

function TerminalContent() {
  const navigate = useNavigate();
  const { isDark, toggleTheme } = useTheme();

  const [sourceCode, setSourceCode] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.CODE) ?? "";
    } catch {
      return "";
    }
  });

  const [language, setLanguage] = useState<RunnerLanguage>(() => readSavedRunnerLanguage());

  const [lines, setLines] = useState<TerminalLine[]>([]);
  const [phase, setPhase] = useState<TerminalPhase>("booting");
  const [inputValue, setInputValue] = useState<string>("");
  const [stdinBoxValue, setStdinBoxValue] = useState<string>("");
  const [htmlNonce, setHtmlNonce] = useState<number>(0);

  const lineIdRef = useRef<number>(1);
  const plannerRef = useRef<InteractiveInputPlanner | null>(null);
  const stepsRef = useRef<InputRequirement[]>([]);
  const stepIndexRef = useRef<number>(0);
  const remainingTokensInStepRef = useRef<number>(0);
  const stepCollectedTokensRef = useRef<string[]>([]);
  const stdinLinesRef = useRef<string[]>([]);
  const displayedPromptsRef = useRef<string[]>([]);
  const runTokenRef = useRef<number>(0);

  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const appendLine = useCallback((text: string, tone: TerminalLine["tone"] = "green") => {
    setLines((prev) => [...prev, { id: lineIdRef.current++, text, tone }]);
  }, []);

  // Auto-scroll terminal down on new output or phase change
  useEffect(() => {
    const el = scrollAreaRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [lines, phase]);

  // Keep inline terminal input focused when waiting for input or finished
  useEffect(() => {
    if (language === "html") return;
    if (phase === "waiting-input" || phase === "finished" || phase === "cleared") {
      inputRef.current?.focus();
    }
  }, [language, phase, lines.length]);

  const handleBackToEditor = () => {
    try {
      const metaRaw = localStorage.getItem(STORAGE_KEYS.EDITOR_META);
      if (metaRaw) {
        const meta = JSON.parse(metaRaw) as { activeFileId?: string | null };
        if (meta.activeFileId) {
          navigate(`/code-editor?fileId=${encodeURIComponent(meta.activeFileId)}&restore=1`);
          return;
        }
      }
    } catch {
      // Fallback to standard restore route
    }
    navigate("/code-editor?restore=1");
  };

  const runApiWithCollectedInputs = useCallback(
    async (
      codeToRun: string,
      langToRun: Exclude<RunnerLanguage, "html">,
      currentToken: number,
      explicitStdin?: string,
    ) => {
      setPhase("executing");
      const stdinPayload =
        explicitStdin !== undefined
          ? explicitStdin
          : stdinLinesRef.current.length > 0
            ? `${stdinLinesRef.current.join("\n")}\n`
            : "";

      try {
        const result = await executeInTerminalRunner({
          language: langToRun,
          code: codeToRun,
          stdin: stdinPayload,
        });

        if (currentToken !== runTokenRef.current) return;

        if (result.compileError.trim()) {
          appendLine(result.compileError.trimEnd(), "red");
        } else {
          const cleanedStdout = stripDisplayedPromptsFromStdout(
            result.stdout,
            displayedPromptsRef.current,
          );
          if (cleanedStdout) {
            appendLine(cleanedStdout.replace(/\r\n/g, "\n").replace(/\n$/, ""), "green");
          }
          const uniqueStderr = deduplicateStderr(
            result.stdout || cleanedStdout,
            result.stderr,
          );
          if (uniqueStderr.trim()) {
            appendLine(uniqueStderr.trimEnd(), "red");
          }
        }

        appendLine(
          `Run Time: ${result.runTimeSeconds.toFixed(2)}s | Exit Code: ${result.exitCode}`,
          "muted",
        );
        appendLine("> Program finished. Press Enter to run again.", "green");
        setPhase("finished");
      } catch (err: unknown) {
        if (currentToken !== runTokenRef.current) return;
        const msg =
          err instanceof Error && err.message
            ? err.message
            : "Error: Cannot connect to runner. Try again.";
        appendLine(msg, "red");
        appendLine("> Program finished. Press Enter to run again.", "green");
        setPhase("finished");
      }
    },
    [appendLine],
  );

  const presentCurrentStepOrExecute = useCallback(
    (codeToRun: string, langToRun: Exclude<RunnerLanguage, "html">, currentToken: number) => {
      const steps = stepsRef.current;
      const idx = stepIndexRef.current;

      if (idx >= steps.length) {
        void runApiWithCollectedInputs(codeToRun, langToRun, currentToken);
        return;
      }

      const step = steps[idx]!;
      remainingTokensInStepRef.current = Math.max(1, step.tokenCount);
      stepCollectedTokensRef.current = [];

      if (step.prompt) {
        displayedPromptsRef.current.push(step.prompt);
        appendLine(step.prompt.replace(/\n$/, ""), "green");
      }

      setPhase("waiting-input");
    },
    [appendLine, runApiWithCollectedInputs],
  );

  const startProgramExecution = useCallback(
    (overrideStdin?: string, overrideLang?: RunnerLanguage) => {
      const latestCode = (() => {
        try {
          return localStorage.getItem(STORAGE_KEYS.CODE) ?? sourceCode;
        } catch {
          return sourceCode;
        }
      })();
      const activeLanguage = overrideLang ?? language ?? readSavedRunnerLanguage();

      setSourceCode(latestCode);

      if (activeLanguage === "html") {
        setHtmlNonce((n) => n + 1);
        return;
      }

      const token = ++runTokenRef.current;
      setLines([]);
      setInputValue("");
      stdinLinesRef.current = [];
      displayedPromptsRef.current = [];
      stepIndexRef.current = 0;
      remainingTokensInStepRef.current = 0;
      stepCollectedTokensRef.current = [];

      let wasCleared = false;
      try {
        wasCleared = localStorage.getItem(STORAGE_KEYS.TERMINAL_CLEARED) === "1";
        localStorage.removeItem(STORAGE_KEYS.TERMINAL_CLEARED);
      } catch {
        // Ignore storage errors
      }

      if (wasCleared && !latestCode.trim()) {
        setPhase("cleared");
        return;
      }

      const activeBoxStdin = overrideStdin !== undefined ? overrideStdin : stdinBoxValue;
      if (activeBoxStdin.length > 0) {
        void runApiWithCollectedInputs(latestCode, activeLanguage, token, activeBoxStdin);
        return;
      }

      if (!latestCode.trim()) {
        appendLine("Error: No code found in editor. Click Back to Editor and write code first.", "red");
        appendLine("> Program finished. Press Enter to run again.", "green");
        setPhase("finished");
        return;
      }

      const planner = new InteractiveInputPlanner(latestCode, activeLanguage);
      plannerRef.current = planner;
      stepsRef.current = planner.buildSteps();

      presentCurrentStepOrExecute(latestCode, activeLanguage, token);
    },
    [
      appendLine,
      language,
      presentCurrentStepOrExecute,
      runApiWithCollectedInputs,
      sourceCode,
      stdinBoxValue,
    ],
  );

  const handleLanguageChange = (nextLang: RunnerLanguage) => {
    setLanguage(nextLang);
    try {
      localStorage.setItem(STORAGE_KEYS.LANGUAGE, nextLang);
    } catch {
      // Ignore storage errors
    }
    if (nextLang === "html") {
      setHtmlNonce((n) => n + 1);
    } else {
      startProgramExecution(stdinBoxValue, nextLang);
    }
  };

  // Auto-start running code from localStorage immediately on Terminal Page mount
  useEffect(() => {
    startProgramExecution();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleClearTerminal = () => {
    runTokenRef.current++;
    setLines([]);
    setInputValue("");
    setPhase("cleared");
    inputRef.current?.focus();
  };

  const handleTerminalSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (phase === "finished" || phase === "cleared") {
      startProgramExecution();
      return;
    }

    if (phase !== "waiting-input" || language === "html") {
      return;
    }

    const rawTyped = inputValue;
    setInputValue("");

    // Echo what the user typed right inside the terminal
    appendLine(`> ${rawTyped}`, "green");
    stdinLinesRef.current.push(rawTyped);

    const currentStep = stepsRef.current[stepIndexRef.current];
    if (!currentStep) {
      void runApiWithCollectedInputs(sourceCode, language, runTokenRef.current);
      return;
    }

    if (currentStep.lineMode) {
      remainingTokensInStepRef.current = 0;
      stepCollectedTokensRef.current.push(rawTyped);
    } else {
      const typedTokens = rawTyped.trim().length > 0 ? rawTyped.trim().split(/\s+/) : [""];
      stepCollectedTokensRef.current.push(...typedTokens);
      remainingTokensInStepRef.current -= typedTokens.length;
    }

    if (remainingTokensInStepRef.current > 0) {
      // Still waiting for remaining values in a multi-specifier scanf / cin statement
      setPhase("waiting-input");
      return;
    }

    // Record integer values in case a subsequent for-loop depends on n
    if (plannerRef.current && currentStep.varNames.length > 0) {
      plannerRef.current.recordVarValues(currentStep.varNames, stepCollectedTokensRef.current);
      stepsRef.current = plannerRef.current.buildSteps();
    }

    stepIndexRef.current += 1;
    presentCurrentStepOrExecute(sourceCode, language, runTokenRef.current);
  };

  // HTML Language: Show Full-Page Live Preview (HTML + CSS + JS) with stdin support
  if (language === "html") {
    const htmlPreviewDoc = buildHtmlPreviewDoc(sourceCode, stdinBoxValue);

    return (
      <div
        className={`flex min-h-[calc(100vh-88px)] w-full flex-col ${
          isDark ? "bg-black text-white" : "bg-white text-slate-900"
        }`}
      >
        <SeoHead
          title="HTML Live Preview – ProVault Terminal"
          description="Preview and run your HTML5, CSS, and JavaScript code live in your browser inside ProVault Code Lab Terminal with stdin support."
          keywords="ProVault HTML preview, live CSS JS runner, ProVault Terminal"
        />
        <header
          className={`flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 sm:px-6 ${
            isDark ? "border-zinc-800 bg-zinc-950" : "border-slate-200 bg-slate-50"
          }`}
        >
          <div className="flex items-center gap-2.5">
            <h1
              className={`font-mono text-xs font-bold tracking-wide sm:text-sm ${
                isDark ? "text-green-400" : "text-emerald-700"
              }`}
            >
              ProVault Terminal - HTML / CSS / JS Live Preview
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Select runner language"
              value={language}
              onChange={(e) => handleLanguageChange(mapExtensionToRunnerLanguage(e.target.value))}
              className={`min-h-[38px] rounded-lg border px-3 py-1.5 font-mono text-xs font-semibold outline-none transition ${
                isDark
                  ? "border-zinc-700 bg-zinc-900 text-[#4ADE80] hover:border-[#4ADE80] focus:border-[#4ADE80]"
                  : "border-slate-300 bg-white text-emerald-700 hover:border-[#2563EB] focus:border-[#2563EB]"
              }`}
            >
              {TERMINAL_LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleBackToEditor}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3.5 py-1.5 font-mono text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                isDark
                  ? "border-zinc-700 bg-zinc-900 text-white hover:border-[#2563EB] hover:bg-[#2563EB]"
                  : "border-slate-300 bg-white text-slate-800 hover:border-[#2563EB] hover:bg-[#2563EB] hover:text-white"
              }`}
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Editor</span>
            </button>
            <button
              type="button"
              onClick={() => setHtmlNonce((n) => n + 1)}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3.5 py-1.5 font-mono text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                isDark
                  ? "border-zinc-700 bg-zinc-900 text-green-400 hover:border-green-500 hover:bg-zinc-800"
                  : "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
              }`}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reload Preview</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${isDark ? "Light Mode" : "Dark Mode"}`}
              title={`Switch to ${isDark ? "Light Mode" : "Dark Mode"}`}
              className={`inline-flex h-[38px] w-[38px] items-center justify-center rounded-lg border transition ${
                isDark
                  ? "border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-[#4ADE80]"
                  : "border-slate-300 bg-white text-slate-700 hover:border-[#2563EB]"
              }`}
            >
              {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-slate-700" />}
            </button>
          </div>
        </header>

        {/* Standard Input (stdin) Box for HTML + JS */}
        <div
          className={`flex flex-col gap-2 border-b px-4 py-2.5 sm:flex-row sm:items-center sm:px-6 ${
            isDark ? "border-zinc-800 bg-zinc-950/90" : "border-slate-200 bg-slate-50"
          }`}
        >
          <label
            htmlFor="terminal-stdin-box"
            className={`shrink-0 font-mono text-xs font-semibold ${
              isDark ? "text-zinc-300" : "text-slate-700"
            }`}
          >
            stdin (html):
          </label>
          <textarea
            id="terminal-stdin-box"
            rows={1}
            value={stdinBoxValue}
            onChange={(e) => setStdinBoxValue(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                e.preventDefault();
                setHtmlNonce((n) => n + 1);
              }
            }}
            placeholder="Optional standard input for all languages (multi-line supported)..."
            spellCheck={false}
            className={`min-h-[36px] flex-1 resize-y rounded-lg border px-3 py-1.5 font-mono text-xs outline-none ${
              isDark
                ? "border-zinc-800 bg-black text-[#4ADE80] placeholder:text-zinc-600 focus:border-[#4ADE80]"
                : "border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB]"
            }`}
          />
          <button
            type="button"
            onClick={() => setHtmlNonce((n) => n + 1)}
            className={`inline-flex min-h-[36px] shrink-0 items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-xs font-semibold transition ${
              isDark
                ? "border-zinc-700 bg-zinc-900 text-[#4ADE80] hover:border-[#4ADE80] hover:bg-zinc-800"
                : "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
            }`}
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>Run with Stdin</span>
          </button>
        </div>

        <div className="flex flex-1 flex-col bg-white">
          <iframe
            key={htmlNonce}
            title="ProVault HTML Live Preview"
            srcDoc={htmlPreviewDoc}
            sandbox="allow-scripts allow-modals allow-forms"
            className="min-h-[calc(100vh-198px)] w-full flex-1 border-0 bg-white"
          />
        </div>
      </div>
    );
  }

  return (
    <div
      onClick={() => inputRef.current?.focus()}
      className={`flex min-h-[calc(100vh-88px)] w-full cursor-text flex-col font-mono ${
        isDark
          ? "bg-black text-[#4ADE80] selection:bg-green-500/30 selection:text-green-200"
          : "bg-white text-emerald-800 selection:bg-emerald-500/20 selection:text-emerald-950"
      }`}
    >
      <SeoHead
        title="Code Runner Terminal – ProVault Code Lab"
        description="Execute C, C++, Java, Python, JavaScript, and HTML programs interactively with stdin support inside the ProVault Terminal Runner."
        keywords="ProVault Terminal, online code runner, Python JavaScript C C++ Java terminal"
      />
      {/* CMD Top Bar */}
      <header
        onClick={(e) => e.stopPropagation()}
        className={`flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 sm:px-6 ${
          isDark ? "border-zinc-800 bg-zinc-950" : "border-slate-200 bg-slate-50"
        }`}
      >
        <h1
          className={`font-mono text-xs font-bold tracking-wide sm:text-sm ${
            isDark ? "text-[#4ADE80]" : "text-emerald-700"
          }`}
        >
          ProVault Terminal - HTML / JS / Python / C / C++ / Java Runner
        </h1>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Select runner language"
            value={language}
            onChange={(e) => handleLanguageChange(mapExtensionToRunnerLanguage(e.target.value))}
            disabled={phase === "executing"}
            className={`min-h-[38px] rounded-lg border px-3 py-1.5 font-mono text-xs font-semibold outline-none transition disabled:opacity-50 ${
              isDark
                ? "border-zinc-700 bg-zinc-900 text-[#4ADE80] hover:border-[#4ADE80] focus:border-[#4ADE80]"
                : "border-slate-300 bg-white text-emerald-700 hover:border-[#2563EB] focus:border-[#2563EB]"
            }`}
          >
            {TERMINAL_LANGUAGE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleBackToEditor}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3.5 py-1.5 font-mono text-xs font-semibold whitespace-nowrap shrink-0 transition ${
              isDark
                ? "border-zinc-700 bg-zinc-900 text-white hover:border-[#2563EB] hover:bg-[#2563EB]"
                : "border-slate-300 bg-white text-slate-800 hover:border-[#2563EB] hover:bg-[#2563EB] hover:text-white"
            }`}
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Editor</span>
          </button>

          <button
            type="button"
            onClick={() => startProgramExecution(stdinBoxValue)}
            disabled={phase === "executing"}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3.5 py-1.5 font-mono text-xs font-semibold whitespace-nowrap shrink-0 transition disabled:opacity-50 ${
              isDark
                ? "border-green-700/70 bg-green-950/60 text-[#4ADE80] hover:bg-green-900/70"
                : "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
            }`}
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>Run</span>
          </button>

          <button
            type="button"
            onClick={handleClearTerminal}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3.5 py-1.5 font-mono text-xs font-semibold whitespace-nowrap shrink-0 transition ${
              isDark
                ? "border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-red-500 hover:bg-red-600 hover:text-white"
                : "border-slate-300 bg-white text-slate-700 hover:border-red-500 hover:bg-red-600 hover:text-white"
            }`}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear Terminal</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${isDark ? "Light Mode" : "Dark Mode"}`}
            title={`Switch to ${isDark ? "Light Mode" : "Dark Mode"}`}
            className={`inline-flex h-[38px] w-[38px] items-center justify-center rounded-lg border transition ${
              isDark
                ? "border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-[#4ADE80]"
                : "border-slate-300 bg-white text-slate-700 hover:border-[#2563EB]"
            }`}
          >
            {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-slate-700" />}
          </button>
        </div>
      </header>

      {/* Standard Input (stdin) Box for All Languages */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex flex-col gap-2 border-b px-4 py-2.5 sm:flex-row sm:items-center sm:px-6 ${
          isDark ? "border-zinc-800 bg-zinc-950/90" : "border-slate-200 bg-slate-50"
        }`}
      >
        <label
          htmlFor="terminal-stdin-box"
          className={`shrink-0 font-mono text-xs font-semibold ${
            isDark ? "text-zinc-300" : "text-slate-700"
          }`}
        >
          stdin ({language}):
        </label>
        <textarea
          id="terminal-stdin-box"
          rows={1}
          value={stdinBoxValue}
          onChange={(e) => setStdinBoxValue(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
              e.preventDefault();
              startProgramExecution(stdinBoxValue);
            }
          }}
          placeholder="Optional standard input for all languages (multi-line supported)..."
          spellCheck={false}
          className={`min-h-[36px] flex-1 resize-y rounded-lg border px-3 py-1.5 font-mono text-xs outline-none ${
            isDark
              ? "border-zinc-800 bg-black text-[#4ADE80] placeholder:text-zinc-600 focus:border-[#4ADE80]"
              : "border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB]"
          }`}
        />
        <button
          type="button"
          disabled={phase === "executing"}
          onClick={() => startProgramExecution(stdinBoxValue)}
          className={`inline-flex min-h-[36px] shrink-0 items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-xs font-semibold transition disabled:opacity-50 ${
            isDark
              ? "border-zinc-700 bg-zinc-900 text-[#4ADE80] hover:border-[#4ADE80] hover:bg-zinc-800"
              : "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
          }`}
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          <span>Run with Stdin</span>
        </button>
      </div>

      {/* Main CMD Output & Inline Input Area */}
      <div
        ref={scrollAreaRef}
        className={`flex flex-1 flex-col justify-between overflow-y-auto px-4 py-4 sm:px-6 sm:py-5 ${
          isDark ? "bg-black" : "bg-white"
        }`}
      >
        <div className="flex flex-col gap-1">
          {lines.map((line) => (
            <pre
              key={line.id}
              className={`whitespace-pre-wrap break-words font-mono text-sm leading-6 ${
                line.tone === "red"
                  ? isDark
                    ? "text-red-400"
                    : "text-red-600"
                  : line.tone === "muted"
                    ? isDark
                      ? "mt-2 text-xs text-zinc-400 tabular-nums"
                      : "mt-2 text-xs text-slate-500 tabular-nums"
                    : isDark
                      ? "text-[#4ADE80]"
                      : "text-emerald-700"
              }`}
            >
              {line.text}
            </pre>
          ))}

          {phase === "executing" || phase === "booting" ? (
            <div
              role="status"
              aria-live="polite"
              className={`mt-1 flex items-center gap-2 font-mono text-sm ${
                isDark ? "text-green-300/90" : "text-emerald-700"
              }`}
            >
              <Loader2
                className={`h-4 w-4 animate-spin ${isDark ? "text-[#4ADE80]" : "text-emerald-600"}`}
              />
              <span>Executing...</span>
            </div>
          ) : null}

          {phase === "cleared" && lines.length === 0 ? (
            <div className={`font-mono text-xs ${isDark ? "text-zinc-500" : "text-slate-500"}`}>
              Terminal cleared. Press Enter to run your program again.
            </div>
          ) : null}
        </div>

        {/* Bottom Input Line Inside Terminal with ">" Cursor */}
        <form
          onSubmit={handleTerminalSubmit}
          className={`mt-3 flex items-center gap-2 border-t pt-3 ${
            isDark ? "border-zinc-900" : "border-slate-200"
          }`}
        >
          <span
            className={`select-none font-mono text-base font-bold ${
              isDark ? "text-[#4ADE80]" : "text-emerald-700"
            }`}
          >
            &gt;
          </span>
          <input
            ref={inputRef}
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            disabled={phase === "executing" || phase === "booting"}
            inputMode="text"
            enterKeyHint="send"
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            aria-label="Terminal standard input"
            placeholder={
              phase === "waiting-input"
                ? "Type input here and press Enter..."
                : phase === "finished" || phase === "cleared"
                  ? "Press Enter to run again..."
                  : ""
            }
            className={`min-h-[36px] flex-1 bg-transparent font-mono text-sm outline-none disabled:opacity-50 sm:text-base ${
              isDark
                ? "text-[#4ADE80] caret-[#4ADE80] placeholder:text-zinc-700"
                : "text-slate-900 caret-emerald-700 placeholder:text-slate-400"
            }`}
          />
        </form>
      </div>
    </div>
  );
}

export default function TerminalPage() {
  return (
    <AuthGuard>
      <TerminalContent />
    </AuthGuard>
  );
}
