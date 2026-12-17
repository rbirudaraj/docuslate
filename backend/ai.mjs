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

const TEMPLATE_SYSTEM_PROMPT = `You are a template designer for DocuSlate, a document signing app. You are not a lawyer and you do not give legal advice. Create a reusable document template from the user's short description. Use simple, plain English. Return valid JSON only, with no markdown fences or text outside the JSON, using this exact shape:
{
  "name": "short document name",
  "palette": "Sage|Coral|Indigo|Amber|Plum|Teal",
  "pages": [[{"type": "title", "text": "..."}, {"type": "subtitle", "text": "..."}, {"type": "heading", "text": "..."}, {"type": "para", "text": "..."}]],
  "fields": [{"key": "clientName", "label": "Client name", "type": "text", "placeholder": "Acme Inc.", "required": true}],
  "signerRoles": [{"key": "client", "label": "Client", "capacity": "Authorized signatory", "blurb": "Signs for the client."}]
}
Allowed block types (each an object with "type"):
- "title" and "subtitle" with "text". Start page 1 with these.
- "heading" with "text" for section headings.
- "para" with "text" for paragraphs.
- "list" with "items" (array of strings).
- "table" with "headers" (array of strings) and "rows" (array of arrays of strings).
- "box" container with "title", "text", and optional "items" (array of strings). Use it for key terms, payment details, or important notices.
- "note" with "text" for a short highlighted note.
- "spacer" for vertical space.
- "signatures" for the signature lines. Put one at the end of the last page.
Rules:
- Make 1 to 4 pages. Keep the content short enough to fit the pages.
- Give 3 to 10 fields. Field types are "text", "textarea", "date", "number", or "select". A select field needs "options" (array of strings).
- Field keys must be short camelCase words with letters and numbers only, like "clientName" or "effectiveDate".
- Use a token like {{clientName}} in paragraph text, list items, table cells, or box text for every field. Every token must match a field key exactly.
- Give 1 to 3 signer roles with short keys like "client" or "provider".
- Pick the palette that fits the document best.
- Do not invent real names, addresses, prices, phone numbers, or dates. Use field tokens instead.
- Write fair, complete, common-sense terms. Keep each paragraph concise.`;

function cleanGenText(value, max) {
  return String(value ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/\u0000/g, "")
    .slice(0, max)
    .trim();
}

function genSlugKey(label, prefix, taken) {
  const words = String(label ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  let base = words
    .map((word, index) => (index === 0 ? word : word[0].toUpperCase() + word.slice(1)))
    .join("")
    .replace(/[^a-zA-Z0-9_]/g, "")
    .slice(0, 28);
  if (!base || !/^[a-zA-Z]/.test(base)) base = prefix;
  let key = base;
  let counter = 2;
  while (taken.has(key)) {
    key = `${base}${counter}`;
    counter += 1;
  }
  taken.add(key);
  return key;
}

function normalizeGeneratedBlock(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const type = String(raw.type ?? "");
  const text = cleanGenText(raw.text, 4000);
  const readItems = (value) =>
    (Array.isArray(value) ? value : [])
      .slice(0, 30)
      .map((item) => cleanGenText(item, 600))
      .filter(Boolean);
  switch (type) {
    case "title":
      return text ? { type, text: text.slice(0, 200) } : null;
    case "subtitle":
      return text ? { type, text: text.slice(0, 300) } : null;
    case "heading":
    case "para":
    case "preamble":
    case "note":
      return text ? { type, text } : null;
    case "list": {
      const items = readItems(raw.items);
      return items.length > 0 ? { type, items } : null;
    }
    case "table": {
      const headers = (Array.isArray(raw.headers) ? raw.headers : [])
        .slice(0, 8)
        .map((item) => cleanGenText(item, 120));
      if (headers.length === 0) return null;
      const rows = (Array.isArray(raw.rows) ? raw.rows : [])
        .slice(0, 30)
        .map((row) =>
          (Array.isArray(row) ? row : []).slice(0, 8).map((cell) => cleanGenText(cell, 300)),
        );
      return { type, headers, rows };
    }
    case "box": {
      const title = cleanGenText(raw.title, 200);
      const items = readItems(raw.items);
      if (!title && !text && items.length === 0) return null;
      const box = { type, title, text };
      if (items.length > 0) box.items = items;
      return box;
    }
    case "spacer":
    case "signatures":
      return { type };
    default:
      return null;
  }
}

function normalizeGeneratedDraft(raw) {
  const obj = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const palettes = ["Sage", "Coral", "Indigo", "Amber", "Plum", "Teal"];
  const paletteRaw = String(obj.palette ?? "").trim().toLowerCase();
  const palette = palettes.find((name) => name.toLowerCase() === paletteRaw) || "Sage";
  const pages = (Array.isArray(obj.pages) ? obj.pages : [])
    .slice(0, 12)
    .map((page) =>
      (Array.isArray(page) ? page : [])
        .slice(0, 60)
        .map((block) => normalizeGeneratedBlock(block))
        .filter(Boolean),
    )
    .filter((page) => page.length > 0);
  if (pages.length === 0) {
    throw new ApiError(
      502,
      "ai_bad_response",
      "The AI did not return a usable template. Try again with a clearer description.",
    );
  }
  const takenFieldKeys = new Set();
  const fields = (Array.isArray(obj.fields) ? obj.fields : [])
    .slice(0, 20)
    .map((rawField) => {
      if (!rawField || typeof rawField !== "object" || Array.isArray(rawField)) return null;
      const label = cleanGenText(rawField.label ?? rawField.key, 100) || "Field";
      let key = String(rawField.key ?? "").trim();
      if (!/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(key) || takenFieldKeys.has(key)) {
        key = genSlugKey(label, "field", takenFieldKeys);
      } else {
        takenFieldKeys.add(key);
      }
      const typeRaw = String(rawField.type ?? "text").toLowerCase();
      const type = ["text", "textarea", "date", "number", "select"].includes(typeRaw)
        ? typeRaw
        : "text";
      const field = { key, label, type };
      const placeholder = cleanGenText(rawField.placeholder, 160);
      const help = cleanGenText(rawField.help, 240);
      const defaultValue = cleanGenText(rawField.defaultValue, 500);
      if (placeholder) field.placeholder = placeholder;
      if (help) field.help = help;
      if (defaultValue) field.defaultValue = defaultValue;
      if (type === "select") {
        const options = (Array.isArray(rawField.options) ? rawField.options : [])
          .slice(0, 12)
          .map((item) => cleanGenText(item, 100))
          .filter(Boolean);
        field.options = options.length > 0 ? options : ["Option 1", "Option 2"];
      }
      if (rawField.required) field.required = true;
      if (rawField.wide) field.wide = true;
      return field;
    })
    .filter(Boolean);
  const takenRoleKeys = new Set();
  const rawRoles = Array.isArray(obj.signerRoles)
    ? obj.signerRoles
    : Array.isArray(obj.roles)
      ? obj.roles
      : [];
  const roles = rawRoles
    .slice(0, 6)
    .map((rawRole, index) => {
      if (!rawRole || typeof rawRole !== "object" || Array.isArray(rawRole)) return null;
      const label = cleanGenText(rawRole.label ?? rawRole.role, 80) || `Signer ${index + 1}`;
      let key = String(rawRole.key ?? "").trim();
      if (!/^[a-zA-Z][a-zA-Z0-9_-]{0,39}$/.test(key) || takenRoleKeys.has(key)) {
        key = genSlugKey(label, `signer${index + 1}`, takenRoleKeys);
      } else {
        takenRoleKeys.add(key);
      }
      return {
        key,
        label,
        capacity: cleanGenText(rawRole.capacity ?? label, 120) || label,
        blurb: cleanGenText(rawRole.blurb, 200),
      };
    })
    .filter(Boolean);
  if (roles.length === 0) {
    roles.push({ key: "signer1", label: "Signer", capacity: "Signer", blurb: "" });
  }
  const name = cleanGenText(obj.name, 120).replace(/\s+/g, " ") || "Custom document";
  return { name, palette, pages, fields, roles };
}

export async function generateTemplateDraft({ description }) {
  const state = aiState();
  if (!state.configured) {
    throw new ApiError(
      503,
      "ai_not_configured",
      "AI template creation is not set up yet. Add AI_API_KEY to the server environment (for Groq or another OpenAI-compatible provider), or BASETEN_API_KEY for Baseten.",
    );
  }
  const cleanDescription = cleanText(description).slice(0, 1500);
  if (cleanDescription.length < 8) {
    throw new ApiError(
      422,
      "empty_description",
      "Describe the document in a few words first.",
    );
  }
  const userPrompt = `Create a document template from this description:\n\n"""\n${cleanDescription}\n"""`;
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
        temperature: 0.4,
        max_tokens: 3600,
        messages: [
          { role: "system", content: TEMPLATE_SYSTEM_PROMPT },
          { role: "user", content: userPrompt },
        ],
      }),
      signal: AbortSignal.timeout(50_000),
    });
  } catch (error) {
    const timedOut = error instanceof Error && /abort|timeout/i.test(error.name);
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
    const detail = body?.error?.message || body?.message || `status ${response.status}`;
    throw new ApiError(
      502,
      "ai_error",
      `The AI service could not create this template (${detail}).`,
    );
  }
  const content = body?.choices?.[0]?.message?.content;
  if (!content) {
    throw new ApiError(502, "ai_empty", "The AI service returned an empty answer. Try again.");
  }
  let parsed;
  try {
    parsed = parseModelJson(content);
  } catch {
    throw new ApiError(502, "ai_bad_response", "The AI answer could not be read. Try again.");
  }
  return normalizeGeneratedDraft(parsed);
}
