import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";
import { ApiError } from "./errors.mjs";

const MAX_TEXT_CHARS = 45_000;

export function aiState() {
  const apiKey = process.env.BASETEN_API_KEY || process.env.AI_API_KEY || "";
  const apiUrl = (
    process.env.BASETEN_API_URL ||
    process.env.AI_API_URL ||
    "https://inference.baseten.co/v1"
  ).replace(/\/+$/, "");
  const model =
    process.env.BASETEN_MODEL_ID || process.env.AI_MODEL || "zai-org/GLM-5.3";
  return { configured: Boolean(apiKey), apiKey, apiUrl, model };
}

function cleanText(text) {
  return String(text ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/\u0000/g, "")
    .replace(/[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{4,}/g, "\n\n\n")
    .trim();
}

function extensionOf(filename, mimeType) {
  const name = String(filename || "").toLowerCase();
  if (name.endsWith(".pdf")) return "pdf";
  if (name.endsWith(".docx")) return "docx";
  if (name.endsWith(".txt") || name.endsWith(".md") || name.endsWith(".markdown"))
    return "text";
  const mime = String(mimeType || "").toLowerCase();
  if (mime === "application/pdf") return "pdf";
  if (mime.includes("wordprocessingml.document")) return "docx";
  if (mime.startsWith("text/")) return "text";
  return "";
}

/**
 * Extract plain text from an uploaded file. The browser sends base64; the
 * server never stores the original file.
 */
export async function extractUploadText({ filename, mimeType, dataBase64 }) {
  const kind = extensionOf(filename, mimeType);
  if (!kind) {
    throw new ApiError(
      415,
      "unsupported_file_type",
      "Upload a PDF, DOCX, TXT, or Markdown file.",
    );
  }
  let buffer;
  try {
    const raw = String(dataBase64 || "").replace(/^data:[^,]+,/, "");
    buffer = Buffer.from(raw, "base64");
  } catch {
    throw new ApiError(400, "bad_file", "The uploaded file could not be read.");
  }
  if (!buffer.length) {
    throw new ApiError(400, "bad_file", "The uploaded file is empty.");
  }

  let text = "";
  let pages = null;
  let notes = [];
  try {
    if (kind === "pdf") {
      const pdf = await getDocumentProxy(new Uint8Array(buffer));
      try {
        const result = await extractText(pdf, { mergePages: true });
        pages = result.totalPages ?? null;
        text = Array.isArray(result.text) ? result.text.join("\n\n") : result.text;
      } finally {
        await pdf.loadingTask?.destroy?.();
      }
      if (cleanText(text).length < 40) {
        notes.push(
          "This PDF has little or no readable text. Scanned PDFs need OCR before analysis.",
        );
      }
    } else if (kind === "docx") {
      const result = await mammoth.extractRawText({ buffer });
      text = result.value;
    } else {
      text = buffer.toString("utf8");
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    const label = kind === "pdf" ? "PDF" : kind === "docx" ? "DOCX" : "text";
    throw new ApiError(
      422,
      "unreadable_file",
      `We could not read this ${label} file. It may be damaged, protected, or in an unsupported format.`,
    );
  }

  let cleaned = cleanText(text);
  if (cleaned.length < 40) {
    throw new ApiError(
      422,
      "empty_document",
      notes[0] ||
        "The document has too little text to analyze. Paste the text or upload a text-based PDF or DOCX.",
    );
  }
  let truncated = false;
  if (cleaned.length > MAX_TEXT_CHARS) {
    cleaned = cleaned.slice(0, MAX_TEXT_CHARS);
    truncated = true;
  }
  return { text: cleaned, pages, truncated, notes };
}

export function cleanPastedText(raw) {
  const cleaned = cleanText(raw);
  if (cleaned.length < 40) {
    throw new ApiError(
      422,
      "empty_document",
      "Paste at least a few sentences of the document.",
    );
  }
  let truncated = false;
  let text = cleaned;
  if (text.length > MAX_TEXT_CHARS) {
    text = text.slice(0, MAX_TEXT_CHARS);
    truncated = true;
  }
  return { text, pages: null, truncated, notes: [] };
}

const SYSTEM_PROMPT = `You are a careful contract analyst for DocuSlate, a document signing app. You are not a lawyer and you do not give legal advice. Analyze the document the user provides as a reusable template. Use simple, plain English. Return valid JSON only, with no markdown fences or text outside the JSON, using this exact shape:
{
  "documentType": "short name of the agreement type",
  "summary": "3 to 6 plain-language sentences on what the document does and who it is for",
  "missingClauses": [{"clause": "name of a common clause that is missing or weak", "why": "why it matters"}],
  "risks": [{"clause": "clause name or quote", "issue": "the concern in plain words", "severity": "low|medium|high"}],
  "signers": [{"role": "signer role", "reason": "why this role signs"}],
  "fields": [{"label": "editable field label", "type": "text|textarea|date|number|select"}],
  "outline": [{"heading": "section heading", "summary": "one sentence on what the section covers"}]
}
Rules: Give 2 to 8 missing clauses, 2 to 10 risks, 1 to 5 signers, 4 to 12 fields, and 4 to 14 outline sections. Mark high severity only for serious legal, payment, liability, or ownership gaps. If the document is not a contract, say so in the summary and still provide helpful best-effort results. Do not include anyone's private contact details in your answer.`;

function normalizeAnalysis(raw, meta) {
  const obj = raw && typeof raw === "object" ? raw : {};
  const str = (value, max = 400) =>
    String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
  const list = (value, max) => (Array.isArray(value) ? value.slice(0, max) : []);

  const missingClauses = list(obj.missingClauses, 10)
    .map((item) =>
      typeof item === "string"
        ? { clause: str(item, 140), why: "" }
        : { clause: str(item?.clause, 140), why: str(item?.why, 400) },
    )
    .filter((item) => item.clause);

  const risks = list(obj.risks, 12)
    .map((item) => {
      if (typeof item === "string") {
        return { clause: str(item, 160), issue: "", severity: "medium" };
      }
      const severity = ["low", "medium", "high"].includes(
        String(item?.severity || "").toLowerCase(),
      )
        ? String(item.severity).toLowerCase()
        : "medium";
      return {
        clause: str(item?.clause, 160),
        issue: str(item?.issue, 500),
        severity,
      };
    })
    .filter((item) => item.clause || item.issue);

  const signers = list(obj.signers, 6)
    .map((item) =>
      typeof item === "string"
        ? { role: str(item, 100), reason: "" }
        : { role: str(item?.role, 100), reason: str(item?.reason, 300) },
    )
    .filter((item) => item.role);

  const allowedTypes = ["text", "textarea", "date", "number", "select"];
  const fields = list(obj.fields, 14)
    .map((item) => {
      if (typeof item === "string") return { label: str(item, 100), type: "text" };
      const type = allowedTypes.includes(String(item?.type || "").toLowerCase())
        ? String(item.type).toLowerCase()
        : "text";
      return { label: str(item?.label, 100), type };
    })
    .filter((item) => item.label);

  const outline = list(obj.outline, 16)
    .map((item) =>
      typeof item === "string"
        ? { heading: str(item, 140), summary: "" }
        : { heading: str(item?.heading, 140), summary: str(item?.summary, 320) },
    )
    .filter((item) => item.heading);

  return {
    documentType: str(obj.documentType, 100) || "Agreement template",
    summary:
      str(obj.summary, 2000) ||
      "The AI did not return a summary. Try again with more of the document text.",
    missingClauses,
    risks,
    signers,
    fields,
    outline,
    meta,
    disclaimer:
      "This review is generated by AI and is not legal advice. Check every point with a qualified attorney before you use or sign the document.",
  };
}

function parseModelJson(content) {
  let text = String(content ?? "").trim();
  text = text
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  try {
    return JSON.parse(text);
  } catch {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start !== -1 && end > start) {
      return JSON.parse(text.slice(start, end + 1));
    }
    throw new Error("No JSON object found in the AI answer.");
  }
}

export async function analyzeDocument({ text, filename, truncated, notes = [] }) {
  const state = aiState();
  if (!state.configured) {
    throw new ApiError(
      503,
      "ai_not_configured",
      "AI template review is not set up yet. Add AI_API_KEY to the server environment (for Groq or another OpenAI-compatible provider), or BASETEN_API_KEY for Baseten.",
    );
  }

  const userPrompt = `Analyze this document as a reusable template.${filename ? ` File name: ${filename}.` : ""}${truncated ? " The text was shortened to fit the model limit." : ""}\n\nDOCUMENT TEXT:\n"""\n${text}\n"""`;

  let response;
  try {
    response = await fetch(`${state.apiUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${state.apiKey}`,
      },
      body: JSON.stringify({
        model: state.model,
        temperature: 0.2,
        max_tokens: 2200,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: userPrompt },
        ],
      }),
      signal: AbortSignal.timeout(50_000),
    });
  } catch (error) {
    const timedOut =
      error instanceof Error && /abort|timeout/i.test(error.name);
    throw new ApiError(
      timedOut ? 504 : 502,
      timedOut ? "ai_timeout" : "ai_unreachable",
      timedOut
        ? "The AI service took too long to answer. Try again."
        : "The AI service is not reachable. Try again in a moment.",
    );
  }

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new ApiError(
        502,
        "ai_auth",
        "The AI service rejected its API key. Check AI_API_KEY (or BASETEN_API_KEY) on the server.",
      );
    }
    if (response.status === 402) {
      throw new ApiError(
        402,
        "ai_credit",
        "The AI provider cannot accept more requests. Check your AI provider plan or key on the server.",
      );
    }
    if (response.status === 429) {
      throw new ApiError(
        429,
        "ai_busy",
        "The AI service is busy right now or its daily limit is reached. Try again later.",
      );
    }
    const detail =
      body?.error?.message || body?.message || `status ${response.status}`;
    throw new ApiError(
      502,
      "ai_error",
      `The AI service could not analyze this document (${detail}).`,
    );
  }

  const content = body?.choices?.[0]?.message?.content;
  if (!content) {
    throw new ApiError(
      502,
      "ai_empty",
      "The AI service returned an empty answer. Try again.",
    );
  }
  let parsed;
  try {
    parsed = parseModelJson(content);
  } catch {
    throw new ApiError(
      502,
      "ai_bad_response",
      "The AI answer could not be read. Try again.",
    );
  }
  return normalizeAnalysis(parsed, {
    model: state.model,
    truncated: Boolean(truncated),
    characters: text.length,
    pages: null,
    notes,
  });
}
