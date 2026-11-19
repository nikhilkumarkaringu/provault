export type RunnerLanguage = "c" | "c++" | "java" | "javascript" | "python" | "html";

export const STORAGE_KEYS = {
  CODE: "provault_code",
  LANGUAGE: "provault_language",
  EDITOR_META: "provault_editor_state",
  TERMINAL_CLEARED: "provault_terminal_cleared",
} as const;

export interface InputRequirement {
  prompt: string;
  tokenCount: number;
  lineMode: boolean;
  varNames: string[];
}

export interface ExecutionResult {
  stdout: string;
  stderr: string;
  compileError: string;
  exitCode: number;
  runTimeSeconds: number;
}

export function mapExtensionToRunnerLanguage(extOrLang: string): RunnerLanguage {
  const clean = extOrLang.trim().toLowerCase();
  if (clean === "c" || clean === ".c" || clean === ".h") return "c";
  if (
    clean === "c++" ||
    clean === "cpp" ||
    clean === ".cpp" ||
    clean === ".cc" ||
    clean === ".cxx" ||
    clean === ".hpp"
  ) {
    return "c++";
  }
  if (clean === "java" || clean === ".java") return "java";
  if (
    clean === "javascript" ||
    clean === "js" ||
    clean === "node" ||
    clean === "nodejs" ||
    clean === ".js" ||
    clean === ".mjs" ||
    clean === ".cjs" ||
    clean === ".jsx" ||
    clean === ".ts" ||
    clean === ".tsx"
  ) {
    return "javascript";
  }
  if (
    clean === "python" ||
    clean === "python3" ||
    clean === "py" ||
    clean === "py3" ||
    clean === ".py" ||
    clean === ".pyw"
  ) {
    return "python";
  }
  if (clean === "html" || clean === ".html" || clean === ".htm") return "html";
  return "c";
}

/**
 * Decodes C/Java/JS/Python string escape sequences (\n, \t, \", \\, etc.) for display in terminal prompts.
 */
function unescapeStringLiteral(raw: string): string {
  let out = "";
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === "\\" && i + 1 < raw.length) {
      const next = raw[i + 1];
      i++;
      switch (next) {
        case "n":
          out += "\n";
          break;
        case "t":
          out += "\t";
          break;
        case "r":
          out += "";
          break;
        case '"':
          out += '"';
          break;
        case "'":
          out += "'";
          break;
        case "\\":
          out += "\\";
          break;
        default:
          out += next;
          break;
      }
    } else {
      out += ch;
    }
  }
  return out;
}

/**
 * Strips //, /* * /, and Python # comments while preserving string literals intact
 * so commented-out scanf/cin/Scanner calls are never counted.
 */
export function stripCommentsPreservingStrings(code: string, lang: RunnerLanguage): string {
  let result = "";
  let i = 0;
  const n = code.length;

  while (i < n) {
    const ch = code[i];
    const next = i + 1 < n ? code[i + 1] : "";

    // String literals: "...", '...', `...`
    if (ch === '"' || ch === "'" || (lang === "javascript" && ch === "`")) {
      const quote = ch;
      result += ch;
      i++;
      while (i < n) {
        const c = code[i];
        result += c;
        if (c === "\\" && i + 1 < n) {
          i++;
          result += code[i];
        } else if (c === quote) {
          i++;
          break;
        }
        i++;
      }
      continue;
    }

    // C / C++ / Java / JS single-line comment
    if (lang !== "python" && ch === "/" && next === "/") {
      while (i < n && code[i] !== "\n") i++;
      continue;
    }

    // C / C++ / Java / JS block comment
    if (lang !== "python" && ch === "/" && next === "*") {
      i += 2;
      while (i < n && !(code[i] === "*" && code[i + 1] === "/")) {
        if (code[i] === "\n") result += "\n";
        i++;
      }
      i += 2;
      continue;
    }

    // Python # comment
    if (lang === "python" && ch === "#") {
      while (i < n && code[i] !== "\n") i++;
      continue;
    }

    result += ch;
    i++;
  }

  return result;
}

function countScanfSpecifiers(formatStr: string): { count: number; lineMode: boolean } {
  let count = 0;
  let lineMode = false;
  let i = 0;
  while (i < formatStr.length) {
    if (formatStr[i] === "%") {
      if (formatStr[i + 1] === "%") {
        i += 2;
        continue;
      }
      i++;
      let suppressed = false;
      if (formatStr[i] === "*") {
        suppressed = true;
        i++;
      }
      while (i < formatStr.length && /\d/.test(formatStr[i] ?? "")) i++;
      if (formatStr[i] === "[") {
        if (formatStr.slice(i, i + 4) === "[^\\n") {
          lineMode = true;
        }
        while (i < formatStr.length && formatStr[i] !== "]") i++;
        if (formatStr[i] === "]") i++;
        if (!suppressed) count++;
        continue;
      }
      while (i < formatStr.length && /[hljztL]/.test(formatStr[i] ?? "")) i++;
      if (i < formatStr.length && /[diuoxXfFeEgGaAcspn]/.test(formatStr[i] ?? "")) {
        if (!suppressed && formatStr[i] !== "n") {
          count++;
        }
        i++;
      }
    } else {
      i++;
    }
  }
  return { count: Math.max(1, count), lineMode };
}

function extractScanfVarNames(argsPart: string): string[] {
  const vars: string[] = [];
  const matches = argsPart.matchAll(/&?\b([a-zA-Z_]\w*)\s*(?:,|$)/g);
  for (const m of matches) {
    if (m[1]) vars.push(m[1]);
  }
  return vars;
}

interface ParsedOp {
  type: "print" | "input" | "loop";
  text?: string;
  tokenCount?: number;
  lineMode?: boolean;
  varNames?: string[];
  loopCount?: number;
  loopBoundVar?: string;
  bodyOps?: ParsedOp[];
}

function findMatchingBrace(str: string, openIdx: number): number {
  let depth = 0;
  let inQuote: string | null = null;
  for (let i = openIdx; i < str.length; i++) {
    const ch = str[i];
    if (inQuote) {
      if (ch === "\\" && i + 1 < str.length) {
        i++;
        continue;
      }
      if (ch === inQuote) inQuote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inQuote = ch;
      continue;
    }
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function extractCoutText(expr: string): string {
  let out = "";
  const parts = expr.split("<<");
  for (let i = 1; i < parts.length; i++) {
    const seg = (parts[i] ?? "").trim();
    const strMatch = seg.match(/^"((?:\\.|[^"\\])*)"/);
    if (strMatch?.[1] !== undefined) {
      out += unescapeStringLiteral(strMatch[1]);
    } else if (/^(?:std::)?endl\b/.test(seg)) {
      out += "\n";
    }
  }
  return out;
}

function parseBlockOperations(codeSlice: string, lang: RunnerLanguage): ParsedOp[] {
  const ops: ParsedOp[] = [];
  const idx = 0;

  // Focus on main() body for C / C++ / Java when present so helper defs above main don't duplicate
  if (idx === 0 && (lang === "c" || lang === "c++" || lang === "java")) {
    const mainMatch = /\bmain\s*\([^)]*\)\s*\{/.exec(codeSlice);
    if (mainMatch) {
      const braceStart = codeSlice.indexOf("{", mainMatch.index);
      const braceEnd = braceStart !== -1 ? findMatchingBrace(codeSlice, braceStart) : -1;
      if (braceStart !== -1 && braceEnd > braceStart) {
        return parseSegment(codeSlice.slice(braceStart + 1, braceEnd), lang);
      }
    }
  }

  void ops;
  return parseSegment(codeSlice, lang);
}

function parseSegment(segment: string, lang: RunnerLanguage): ParsedOp[] {
  const ops: ParsedOp[] = [];

  // Detect simple for-loops in C / C++ / Java / JS so loops with scanf/cin/Scanner expand accurately
  if (lang !== "python") {
    const forRegex =
      /\bfor\s*\(\s*(?:int|long|size_t|var|let)?\s*([a-zA-Z_]\w*)\s*=\s*(\d+)\s*;\s*\1\s*(<=|<)\s*(\d+|[a-zA-Z_]\w*)\s*;\s*[^)]+\)\s*\{/g;
    let lastPos = 0;
    let match: RegExpExecArray | null;

    while ((match = forRegex.exec(segment)) !== null) {
      if (match.index < lastPos) continue;
      const before = segment.slice(lastPos, match.index);
      ops.push(...parseFlatStatements(before, lang));

      const braceOpen = segment.indexOf("{", match.index);
      const braceClose = braceOpen !== -1 ? findMatchingBrace(segment, braceOpen) : -1;
      if (braceOpen !== -1 && braceClose > braceOpen) {
        const startVal = parseInt(match[2] ?? "0", 10);
        const opSym = match[3] ?? "<";
        const rawBound = match[4] ?? "0";
        const body = segment.slice(braceOpen + 1, braceClose);
        const bodyOps = parseSegment(body, lang);

        if (/^\d+$/.test(rawBound)) {
          const endVal = parseInt(rawBound, 10);
          const tripCount = Math.max(
            0,
            Math.min(50, opSym === "<=" ? endVal - startVal + 1 : endVal - startVal),
          );
          ops.push({ type: "loop", loopCount: tripCount, bodyOps });
        } else {
          ops.push({
            type: "loop",
            loopBoundVar: rawBound,
            loopCount: opSym === "<=" && startVal === 0 ? 1 : 0,
            bodyOps,
          });
        }
        lastPos = braceClose + 1;
        forRegex.lastIndex = lastPos;
      }
    }

    if (lastPos < segment.length) {
      ops.push(...parseFlatStatements(segment.slice(lastPos), lang));
    }
    return ops;
  }

  return parseFlatStatements(segment, lang);
}

function parseFlatStatements(segment: string, lang: RunnerLanguage): ParsedOp[] {
  const ops: ParsedOp[] = [];

  if (lang === "c" || lang === "c++") {
    const tokenRegex =
      /\bprintf\s*\(\s*"((?:\\.|[^"\\])*)"\s*(?:,[^;)]*)?\)|(?:\bputs\s*\(\s*"((?:\\.|[^"\\])*)"\s*\))|((?:\bstd::)?cout\s*(?:<<[^;]+)+)|(?:\bscanf\s*\(\s*"((?:\\.|[^"\\])*)"\s*(?:,([^;)]*))?\))|((?:\bstd::)?cin\s*(?:>>[^;]+)+)|(?:\b(?:std::)?getline\s*\(\s*(?:std::)?cin\b[^;)]*\))|(?:\bfgets\s*\([^;)]*\bstdin\b[^;)]*\))|(?:\bgets\s*\([^;)]*\))/g;

    let m: RegExpExecArray | null;
    while ((m = tokenRegex.exec(segment)) !== null) {
      if (m[1] !== undefined) {
        const rawFmt = m[1];
        const hasValueSpec = /%[^%]/.test(rawFmt);
        if (!hasValueSpec) {
          ops.push({ type: "print", text: unescapeStringLiteral(rawFmt) });
        }
      } else if (m[2] !== undefined) {
        ops.push({ type: "print", text: `${unescapeStringLiteral(m[2])}\n` });
      } else if (m[3] !== undefined) {
        const txt = extractCoutText(m[3]);
        if (txt) ops.push({ type: "print", text: txt });
      } else if (m[4] !== undefined) {
        const { count, lineMode } = countScanfSpecifiers(m[4]);
        const varNames = m[5] ? extractScanfVarNames(m[5]) : [];
        ops.push({ type: "input", tokenCount: count, lineMode, varNames });
      } else if (m[6] !== undefined) {
        const parts = m[6].split(">>").slice(1);
        const varNames = parts
          .map((p) => p.trim().match(/^([a-zA-Z_]\w*)/)?.[1] ?? "")
          .filter(Boolean);
        ops.push({
          type: "input",
          tokenCount: Math.max(1, parts.length),
          lineMode: false,
          varNames,
        });
      } else {
        ops.push({ type: "input", tokenCount: 1, lineMode: true, varNames: [] });
      }
    }
    return ops;
  }

  if (lang === "java") {
    const javaRegex =
      /\bSystem\.out\.(print|println)\s*\(\s*"((?:\\.|[^"\\])*)"\s*\)|(?:([a-zA-Z_]\w*)\s*=\s*)?[a-zA-Z_]\w*\s*\.\s*(nextLine|nextInt|nextDouble|nextFloat|nextLong|nextShort|nextByte|nextBoolean|next|readLine)\s*\(\s*\)/g;

    let m: RegExpExecArray | null;
    while ((m = javaRegex.exec(segment)) !== null) {
      if (m[1] && m[2] !== undefined) {
        const suffix = m[1] === "println" ? "\n" : "";
        ops.push({ type: "print", text: `${unescapeStringLiteral(m[2])}${suffix}` });
      } else if (m[4]) {
        const isLine = m[4] === "nextLine" || m[4] === "readLine";
        const varNames = m[3] ? [m[3]] : [];
        ops.push({ type: "input", tokenCount: 1, lineMode: isLine, varNames });
      }
    }
    return ops;
  }

  if (lang === "javascript") {
    const jsRegex =
      /\bconsole\.log\s*\(\s*(["'])((?:\\.|(?!\1)[^\\])*)\1\s*\)|\bprompt\s*\(\s*(?:(["'])((?:\\.|(?!\3)[^\\])*)\3)?\s*\)/g;
    let m: RegExpExecArray | null;
    while ((m = jsRegex.exec(segment)) !== null) {
      if (m[2] !== undefined) {
        ops.push({ type: "print", text: `${unescapeStringLiteral(m[2])}\n` });
      } else {
        const inlinePrompt = m[4] !== undefined ? unescapeStringLiteral(m[4]) : "";
        if (inlinePrompt) {
          ops.push({ type: "print", text: inlinePrompt });
        }
        ops.push({ type: "input", tokenCount: 1, lineMode: true, varNames: [] });
      }
    }
    return ops;
  }

  if (lang === "python") {
    const pyRegex =
      /\bprint\s*\(\s*(["'])((?:\\.|(?!\1)[^\\])*)\1\s*\)|\binput\s*\(\s*(?:(["'])((?:\\.|(?!\3)[^\\])*)\3)?\s*\)/g;
    let m: RegExpExecArray | null;
    while ((m = pyRegex.exec(segment)) !== null) {
      if (m[2] !== undefined) {
        ops.push({ type: "print", text: `${unescapeStringLiteral(m[2])}\n` });
      } else {
        const inlinePrompt = m[4] !== undefined ? unescapeStringLiteral(m[4]) : "";
        if (inlinePrompt) {
          ops.push({ type: "print", text: inlinePrompt });
        }
        ops.push({ type: "input", tokenCount: 1, lineMode: true, varNames: [] });
      }
    }
    return ops;
  }

  return ops;
}

/**
 * Evaluates parsed operations and supports dynamic loop counts (e.g. `scanf("%d", &n); for(i=0;i<n;i++) scanf(...)`)
 * by building static requirements up front and allowing runtime expansion when variable `n` is entered.
 */
export class InteractiveInputPlanner {
  private ops: ParsedOp[];
  private knownVars = new Map<string, number>();

  constructor(code: string, lang: RunnerLanguage) {
    if (lang === "html") {
      this.ops = [];
      return;
    }
    const uncommented = stripCommentsPreservingStrings(code, lang);
    this.ops = parseBlockOperations(uncommented, lang);
  }

  public recordVarValues(varNames: string[], tokens: string[]): void {
    for (let i = 0; i < varNames.length && i < tokens.length; i++) {
      const num = parseInt(tokens[i] ?? "", 10);
      if (varNames[i] && Number.isFinite(num) && num >= 0 && num <= 50) {
        this.knownVars.set(varNames[i]!, num);
      }
    }
  }

  public buildSteps(): InputRequirement[] {
    const steps: InputRequirement[] = [];
    let pendingPrompt = "";

    const visit = (list: ParsedOp[]) => {
      for (const op of list) {
        if (steps.length >= 60) return;
        if (op.type === "print" && op.text) {
          pendingPrompt += op.text;
        } else if (op.type === "input") {
          steps.push({
            prompt: pendingPrompt,
            tokenCount: op.tokenCount ?? 1,
            lineMode: Boolean(op.lineMode),
            varNames: op.varNames ?? [],
          });
          pendingPrompt = "";
        } else if (op.type === "loop" && op.bodyOps) {
          let count = op.loopCount ?? 0;
          if (op.loopBoundVar) {
            const resolved = this.knownVars.get(op.loopBoundVar);
            count = resolved !== undefined ? resolved + (op.loopCount ?? 0) : 0;
          }
          const safeTrips = Math.max(0, Math.min(50, count));
          for (let k = 0; k < safeTrips; k++) {
            visit(op.bodyOps);
          }
        }
      }
    };

    visit(this.ops);
    return steps;
  }
}

/**
 * Strips prompts that were already displayed interactively in the terminal from the beginning
 * of stdout so prompt strings are not duplicated right before the final result.
 */
export function stripDisplayedPromptsFromStdout(
  rawStdout: string,
  displayedPrompts: string[],
): string {
  let out = rawStdout;
  for (const prompt of displayedPrompts) {
    if (!prompt) continue;
    if (out.startsWith(prompt)) {
      out = out.slice(prompt.length);
      continue;
    }
    const trimmedPrompt = prompt.trim();
    if (trimmedPrompt && out.trimStart().startsWith(trimmedPrompt)) {
      const idx = out.indexOf(trimmedPrompt);
      if (idx !== -1 && idx <= 3) {
        out = out.slice(idx + trimmedPrompt.length);
        if (out.startsWith(" ")) out = out.slice(1);
        if (out.startsWith("\r\n")) out = out.slice(2);
        else if (out.startsWith("\n")) out = out.slice(1);
      }
    }
  }
  return out;
}

/**
 * Executes C, C++, Java, Python, or JavaScript via ProVault's /api/run proxy forwarding to
 * https://api.onlinecompiler.io/api/v2/piston/execute with automatic KEY_1 -> KEY_2 failover.
 * Always surfaces the real proxy/API error without falling back to browser execution.
 */
async function executeRemoteOnlineCompiler(
  language: Exclude<RunnerLanguage, "html">,
  code: string,
  stdin: string,
): Promise<ExecutionResult> {
  const normalized = mapExtensionToRunnerLanguage(language);
  if (
    normalized !== "c" &&
    normalized !== "c++" &&
    normalized !== "java" &&
    normalized !== "python" &&
    normalized !== "javascript"
  ) {
    throw new Error(`Unsupported remote language "${language}".`);
  }

  const startTime = performance.now();
  const apiLanguage = normalized === "c++" ? "cpp" : normalized;

  let response: Response;
  try {
    response = await fetch("/api/run", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        language: apiLanguage,
        files: [{ content: code }],
        stdin,
      }),
    });
  } catch (networkErr: unknown) {
    const detail =
      networkErr instanceof Error && networkErr.message
        ? networkErr.message
        : "Network request failed";
    throw new Error(`Runner connection error: ${detail}. Check your internet connection and retry.`);
  }

  const rawText = await response.text();
  interface OnlineCompilerResponse {
    error?: string;
    message?: string;
    compile?: { stdout?: string; stderr?: string; output?: string; code?: number | null };
    run?: {
      stdout?: string;
      stderr?: string;
      output?: string;
      code?: number | null;
      status?: string | null;
      signal?: string | null;
    };
  }
  let data: OnlineCompilerResponse | null = null;

  try {
    data = rawText ? (JSON.parse(rawText) as OnlineCompilerResponse) : null;
  } catch {
    data = null;
  }

  if (!response.ok) {
    const realError =
      data?.error ||
      data?.message ||
      (rawText && rawText.trim().slice(0, 300)) ||
      `HTTP ${response.status}`;
    throw new Error(`Runner error (${response.status}): ${realError}`);
  }

  if (!data || typeof data !== "object") {
    throw new Error("Runner returned an empty or invalid JSON response.");
  }

  if (data.error || (data.message && !data.run && !data.compile)) {
    throw new Error(`Runner error: ${data.error || data.message}`);
  }

  const elapsed = (performance.now() - startTime) / 1000;
  const compileCode = typeof data.compile?.code === "number" ? data.compile.code : 0;
  const compileFailed = compileCode !== 0;
  const compileError = compileFailed
    ? data.compile?.stderr || data.compile?.output || "Compilation failed."
    : "";

  const stdout = compileFailed ? "" : (data.run?.stdout ?? "");
  const rawRunStderr = compileFailed ? "" : (data.run?.stderr ?? "");
  const rawRunCode = typeof data.run?.code === "number" ? data.run.code : null;
  const hasRuntimeSignal = Boolean(data.run?.signal);

  const candidateStderr = compileFailed
    ? ""
    : rawRunStderr.trim()
      ? rawRunStderr
      : !stdout.trim() && rawRunCode !== null && rawRunCode !== 0
        ? (data.run?.output ?? "")
        : "";

  const stderr = deduplicateStderr(stdout, candidateStderr);

  let exitCode: number;
  if (compileFailed) {
    exitCode = compileCode;
  } else if (rawRunCode === 0) {
    exitCode = 0;
  } else if (!stderr.trim() && !hasRuntimeSignal && (rawRunCode === null || stdout.trim().length > 0)) {
    exitCode = 0;
  } else {
    exitCode = rawRunCode ?? 0;
  }

  return {
    stdout,
    stderr,
    compileError,
    exitCode,
    runTimeSeconds: Math.max(0.01, elapsed),
  };
}

function normalizeTerminalText(text: string): string {
  return text.replace(/\r\n/g, "\n").trim();
}

export function deduplicateStderr(stdout: string, rawStderr: string): string {
  const normErr = normalizeTerminalText(rawStderr);
  if (!normErr) return "";

  const normOut = normalizeTerminalText(stdout);
  if (!normOut) return rawStderr;

  if (normErr === normOut || normOut.includes(normErr)) {
    return "";
  }

  if (normErr.startsWith(normOut)) {
    const remainder = normErr.slice(normOut.length).trim();
    return remainder;
  }

  return rawStderr;
}

/**
 * Unified ProVault Terminal Runner:
 * - C / C++ / Java / Python / JavaScript -> OnlineCompiler API (/api/run with 2-key failover)
 * - HTML -> Live Preview iframe mode
 */
export async function executeInTerminalRunner(params: {
  language: Exclude<RunnerLanguage, "html"> | string;
  code: string;
  stdin: string;
}): Promise<ExecutionResult> {
  const normalized = mapExtensionToRunnerLanguage(String(params.language || "c"));
  const { code, stdin } = params;

  if (normalized === "html") {
    return {
      stdout: "",
      stderr: "HTML runs in Live Preview mode.",
      compileError: "",
      exitCode: 0,
      runTimeSeconds: 0.01,
    };
  }

  return executeRemoteOnlineCompiler(normalized, code, stdin);
}
