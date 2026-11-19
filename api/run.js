const ONLINECOMPILER_URL = "https://api.onlinecompiler.io/api/v2/piston/execute";

const ONLINECOMPILER_KEYS = [
  process.env.ONLINECOMPILER_KEY_1 || "6838c6e0afdfda843e9f0674b94eb799",
  process.env.ONLINECOMPILER_KEY_2 || "3d375bea1464199dd19da29410f26db9",
].filter(Boolean);

const SUPPORTED_REMOTE_LANGUAGES = new Set(["c", "cpp", "java", "python", "javascript"]);

function setCorsHeaders(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

function parseBody(rawBody) {
  if (!rawBody) return {};
  if (typeof rawBody === "string") {
    try {
      return JSON.parse(rawBody);
    } catch {
      return {};
    }
  }
  return typeof rawBody === "object" ? rawBody : {};
}

function normalizeRemoteLanguage(rawLang) {
  const clean = typeof rawLang === "string" ? rawLang.trim().toLowerCase() : "";
  if (clean === "c" || clean === ".c" || clean === ".h") return "c";
  if (
    clean === "cpp" ||
    clean === "c++" ||
    clean === ".cpp" ||
    clean === ".cc" ||
    clean === ".cxx" ||
    clean === ".hpp"
  ) {
    return "cpp";
  }
  if (clean === "java" || clean === ".java") return "java";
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
  return "";
}

function isFailoverError(status, parsedData, rawText) {
  if (status === 401 || status === 403 || status === 429) return true;
  const combined = `${parsedData?.message || ""} ${parsedData?.error || ""} ${rawText || ""}`.toLowerCase();
  return (
    combined.includes("limit") ||
    combined.includes("quota") ||
    combined.includes("rate") ||
    combined.includes("unauthorized") ||
    combined.includes("invalid key") ||
    combined.includes("api key")
  );
}

async function callOnlineCompiler(apiKey, payload) {
  const response = await fetch(ONLINECOMPILER_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(20000),
  });

  const rawText = await response.text();
  let parsedData = null;
  try {
    parsedData = rawText ? JSON.parse(rawText) : null;
  } catch {
    parsedData = null;
  }

  return { response, rawText, parsedData };
}

export default async function handler(req, res) {
  setCorsHeaders(res);

  if (req.method === "OPTIONS") {
    res.status(200).end();
    return;
  }

  if (req.method !== "POST") {
    res.status(405).json({ error: "Method Not Allowed. Use POST /api/run." });
    return;
  }

  try {
    const body = parseBody(req.body);
    const language = normalizeRemoteLanguage(body.language);

    if (!SUPPORTED_REMOTE_LANGUAGES.has(language)) {
      res.status(400).json({
        error: `Unsupported remote language "${body.language || "unknown"}". OnlineCompiler proxy handles C, C++, Java, Python, and JavaScript.`,
      });
      return;
    }

    const incomingFiles = Array.isArray(body.files) ? body.files : [];
    const firstFile = incomingFiles[0];
    const sourceContent =
      typeof firstFile?.content === "string"
        ? firstFile.content
        : typeof body.code === "string"
          ? body.code
          : "";

    if (!sourceContent.trim()) {
      res.status(400).json({ error: "Source code cannot be empty." });
      return;
    }

    const payload = {
      language,
      files: [{ content: sourceContent }],
      stdin: typeof body.stdin === "string" ? body.stdin : "",
    };

    let lastResult = null;
    for (let i = 0; i < ONLINECOMPILER_KEYS.length; i++) {
      const key = ONLINECOMPILER_KEYS[i];
      const attempt = await callOnlineCompiler(key, payload);
      lastResult = attempt;

      if (attempt.response.ok && attempt.parsedData && typeof attempt.parsedData === "object") {
        // Check if API returned 200 with a quota/limit error payload without run/compile
        if (
          !attempt.parsedData.run &&
          !attempt.parsedData.compile &&
          isFailoverError(attempt.response.status, attempt.parsedData, attempt.rawText) &&
          i + 1 < ONLINECOMPILER_KEYS.length
        ) {
          continue;
        }
        res.status(200).json(attempt.parsedData);
        return;
      }

      if (
        isFailoverError(attempt.response.status, attempt.parsedData, attempt.rawText) &&
        i + 1 < ONLINECOMPILER_KEYS.length
      ) {
        continue;
      }

      break;
    }

    const status = lastResult?.response?.status || 502;
    const realError =
      lastResult?.parsedData?.message ||
      lastResult?.parsedData?.error ||
      (lastResult?.rawText && lastResult.rawText.slice(0, 300)) ||
      `OnlineCompiler API returned HTTP ${status}`;

    res.status(status).json({
      error: realError,
      status,
      language,
    });
  } catch (err) {
    const isTimeout =
      err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    const message = isTimeout
      ? "OnlineCompiler API request timed out after 20 seconds. Please try again."
      : err instanceof Error && err.message
        ? `Runner proxy error: ${err.message}`
        : "Runner proxy failed to reach OnlineCompiler API.";
    res.status(502).json({ error: message });
  }
}
