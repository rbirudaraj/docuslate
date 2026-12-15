import {
  useRef,
  useState,
  type DragEvent,
  type ChangeEvent,
} from "react";
import {
  AlertTriangle,
  AlignLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardPaste,
  FileText,
  Info,
  ListChecks,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Upload,
  Users,
  X,
} from "lucide-react";
import { api, ApiRequestError } from "../api";
import { useAppStore } from "../store";
import type { AiAnalysis } from "../types";
import { go } from "../utils";

const MAX_BYTES = 3 * 1024 * 1024;
const MAX_TEXT_CHARS = 45_000;
const ALLOWED_EXTENSIONS = [".pdf", ".docx", ".txt", ".md", ".markdown"];

type InputTab = "paste" | "upload";

type AnalyzePayload =
  | { text: string }
  | { filename: string; mimeType: string; dataBase64: string };

function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = "";
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }
  return btoa(binary);
}

function mimeFor(file: File): string {
  if (file.type) return file.type;
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf")) return "application/pdf";
  if (name.endsWith(".docx")) {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }
  return "text/plain";
}

async function fileToPayload(file: File): Promise<AnalyzePayload> {
  const buffer = await file.arrayBuffer();
  return {
    filename: file.name,
    mimeType: mimeFor(file),
    dataBase64: bytesToBase64(new Uint8Array(buffer)),
  };
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function severityLabel(severity: "low" | "medium" | "high"): string {
  if (severity === "high") return "High";
  if (severity === "medium") return "Medium";
  return "Low";
}

export function AnalyzePage() {
  const { config, signOut } = useAppStore();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<InputTab>("paste");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [analysis, setAnalysis] = useState<AiAnalysis | null>(null);

  const aiConfigured = config?.aiConfigured ?? false;

  function switchTab(next: InputTab) {
    setTab(next);
    setError(null);
  }

  function chooseFile(next: File | null) {
    setError(null);
    if (!next) {
      setFile(null);
      return;
    }
    const lower = next.name.toLowerCase();
    if (!ALLOWED_EXTENSIONS.some((extension) => lower.endsWith(extension))) {
      setError("Upload a PDF, DOCX, TXT, or Markdown file.");
      setFile(null);
      return;
    }
    if (next.size === 0) {
      setError("That file is empty. Choose another file.");
      setFile(null);
      return;
    }
    if (next.size > MAX_BYTES) {
      setError("The file is too large. The maximum size is 3 MB.");
      setFile(null);
      return;
    }
    setFile(next);
  }

  function handleFileInput(event: ChangeEvent<HTMLInputElement>) {
    const next = event.target.files?.[0] ?? null;
    chooseFile(next);
    event.target.value = "";
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    const next = event.dataTransfer.files?.[0] ?? null;
    if (next) chooseFile(next);
  }

  async function runAnalysis() {
    if (busy) return;
    setError(null);

    let payload: AnalyzePayload;
    if (tab === "paste") {
      if (text.trim().length < 40) {
        setError("Paste at least a few sentences of the document.");
        return;
      }
      payload = { text };
    } else {
      if (!file) {
        setError("Choose a PDF, DOCX, TXT, or Markdown file first.");
        return;
      }
      try {
        payload = await fileToPayload(file);
      } catch {
        setError("We could not read that file. Try another file.");
        return;
      }
    }

    setBusy(true);
    try {
      const response = await api.analyze(payload);
      setAnalysis(response.analysis);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      if (err instanceof ApiRequestError) {
        if (err.status === 401) {
          await signOut();
          return;
        }
        setError(err.message);
      } else {
        setError("Something went wrong. Try again.");
      }
    } finally {
      setBusy(false);
    }
  }

  function startAnother() {
    setAnalysis(null);
    setError(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="page analyze-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">AI review</div>
          <h1 className="page-title">
            Look closer at your <em>template.</em>
          </h1>
          <p className="page-subtitle">
            Paste an existing agreement or upload a file. DocuSlate's AI finds
            missing clauses, risks, signer roles, and editable fields before you
            send it.
          </p>
        </div>
        <div className="heading-chips">
          <span className="heading-chip">
            <Sparkles size={14} /> PDF, DOCX, TXT, or pasted text
          </span>
        </div>
      </div>

      {analysis ? (
        <div className="analyze-result">
          <section className="panel analyze-summary">
            <div className="analyze-summary-head">
              <div>
                <div className="eyebrow">Review · {analysis.documentType}</div>
                <h2 className="section-title">What this document does</h2>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={startAnother}
              >
                <RotateCcw size={15} /> New review
              </button>
            </div>
            <p className="analyze-summary-text">{analysis.summary}</p>
            <div className="analyze-meta">
              <span className="soft-pill">{analysis.meta.model}</span>
              <span className="soft-pill">
                {analysis.meta.characters.toLocaleString()} characters read
              </span>
              {analysis.meta.pages ? (
                <span className="soft-pill">{analysis.meta.pages} pages</span>
              ) : null}
              {analysis.meta.truncated ? (
                <span className="soft-pill analyze-pill-warn">
                  Shortened to {MAX_TEXT_CHARS.toLocaleString()} characters
                </span>
              ) : null}
            </div>
            {analysis.meta.notes && analysis.meta.notes.length > 0 && (
              <div className="analyze-notes">
                {analysis.meta.notes.map((note) => (
                  <div className="inline-note" key={note}>
                    <Info size={15} />
                    <span>{note}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <div className="analyze-result-grid">
            <section className="panel analyze-card">
              <div className="analyze-card-head">
                <span className="analyze-card-icon tone-amber">
                  <ListChecks size={18} />
                </span>
                <div>
                  <h2 className="section-title">Missing or weak clauses</h2>
                  <p className="section-subtitle">
                    Common protections that may be absent or need work.
                  </p>
                </div>
                <span className="side-card-count">{analysis.missingClauses.length}</span>
              </div>
              {analysis.missingClauses.length === 0 ? (
                <p className="analyze-empty">No missing clauses were flagged.</p>
              ) : (
                <ul className="analyze-list">
                  {analysis.missingClauses.map((item, index) => (
                    <li key={`${item.clause}-${index}`}>
                      <strong>{item.clause}</strong>
                      {item.why && <p>{item.why}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="panel analyze-card">
              <div className="analyze-card-head">
                <span className="analyze-card-icon tone-red">
                  <ShieldAlert size={18} />
                </span>
                <div>
                  <h2 className="section-title">Risk flags</h2>
                  <p className="section-subtitle">
                    Clauses to review with care before signing.
                  </p>
                </div>
                <span className="side-card-count">{analysis.risks.length}</span>
              </div>
              {analysis.risks.length === 0 ? (
                <p className="analyze-empty">No risks were flagged.</p>
              ) : (
                <ul className="analyze-list">
                  {analysis.risks.map((item, index) => (
                    <li key={`${item.clause}-${index}`}>
                      <div className="analyze-risk-head">
                        <strong>{item.clause}</strong>
                        <span className={`severity-badge severity-${item.severity}`}>
                          {severityLabel(item.severity)}
                        </span>
                      </div>
                      {item.issue && <p>{item.issue}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="panel analyze-card">
              <div className="analyze-card-head">
                <span className="analyze-card-icon tone-blue">
                  <Users size={18} />
                </span>
                <div>
                  <h2 className="section-title">Who signs</h2>
                  <p className="section-subtitle">
                    Signer roles this template should collect.
                  </p>
                </div>
                <span className="side-card-count">{analysis.signers.length}</span>
              </div>
              {analysis.signers.length === 0 ? (
                <p className="analyze-empty">No signer roles were suggested.</p>
              ) : (
                <ul className="analyze-list">
                  {analysis.signers.map((item, index) => (
                    <li key={`${item.role}-${index}`}>
                      <strong>{item.role}</strong>
                      {item.reason && <p>{item.reason}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="panel analyze-card">
              <div className="analyze-card-head">
                <span className="analyze-card-icon tone-lime">
                  <FileText size={18} />
                </span>
                <div>
                  <h2 className="section-title">Editable fields</h2>
                  <p className="section-subtitle">
                    Blanks to fill in before sending.
                  </p>
                </div>
                <span className="side-card-count">{analysis.fields.length}</span>
              </div>
              {analysis.fields.length === 0 ? (
                <p className="analyze-empty">No editable fields were suggested.</p>
              ) : (
                <ul className="analyze-field-list">
                  {analysis.fields.map((item, index) => (
                    <li key={`${item.label}-${index}`}>
                      <span>{item.label}</span>
                      <span className="soft-pill">{item.type}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="panel analyze-card analyze-card-wide">
              <div className="analyze-card-head">
                <span className="analyze-card-icon tone-forest">
                  <AlignLeft size={18} />
                </span>
                <div>
                  <h2 className="section-title">Section outline</h2>
                  <p className="section-subtitle">
                    How the document is organized, in plain words.
                  </p>
                </div>
                <span className="side-card-count">{analysis.outline.length}</span>
              </div>
              {analysis.outline.length === 0 ? (
                <p className="analyze-empty">No outline sections were returned.</p>
              ) : (
                <ol className="analyze-outline">
                  {analysis.outline.map((item, index) => (
                    <li key={`${item.heading}-${index}`}>
                      <span className="analyze-outline-num">{index + 1}</span>
                      <div>
                        <strong>{item.heading}</strong>
                        {item.summary && <p>{item.summary}</p>}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>

          <div className="disclaimer-card analyze-disclaimer">
            <AlertTriangle size={16} />
            <p>{analysis.disclaimer}</p>
          </div>

          <div className="analyze-actions">
            <button
              type="button"
              className="btn btn-dark"
              onClick={() => go("/templates")}
            >
              Browse templates <ArrowRight size={16} />
            </button>
            <button type="button" className="btn btn-outline" onClick={startAnother}>
              <RotateCcw size={16} /> Analyze another
            </button>
          </div>
        </div>
      ) : (
        <div className="analyze-grid">
          <section className="panel analyze-input-panel">
            {config && !aiConfigured && (
              <div className="analyze-alert" role="status">
                <Info size={18} />
                <div>
                  <strong>AI review is not configured on this server yet.</strong>
                  <span>
                    Add <code>AI_API_KEY</code> to the server environment variables
                    (with <code>AI_API_URL</code> and <code>AI_MODEL</code> for Groq),
                    or add <code>BASETEN_API_KEY</code> for Baseten, then reload.
                    Locally, put it in <code>.env</code>. On Netlify, add it under
                    Site configuration → Environment variables.
                  </span>
                </div>
              </div>
            )}

            <div className="analyze-tabs" role="tablist" aria-label="Input method">
              <button
                type="button"
                role="tab"
                aria-selected={tab === "paste"}
                className={`analyze-tab ${tab === "paste" ? "analyze-tab-active" : ""}`}
                onClick={() => switchTab("paste")}
              >
                <ClipboardPaste size={16} /> Paste text
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "upload"}
                className={`analyze-tab ${tab === "upload" ? "analyze-tab-active" : ""}`}
                onClick={() => switchTab("upload")}
              >
                <Upload size={16} /> Upload file
              </button>
            </div>

            {tab === "paste" ? (
              <div className="analyze-pane">
                <label className="field-label" htmlFor="analyze-text">
                  Paste the full text of your agreement
                </label>
                <textarea
                  id="analyze-text"
                  className="input textarea analyze-textarea"
                  rows={14}
                  value={text}
                  onChange={(event) => {
                    setText(event.target.value);
                    setError(null);
                  }}
                  placeholder="Paste the clauses of your contract or template here…"
                  spellCheck={false}
                />
                <div className="analyze-counter">
                  <span>
                    {text.length.toLocaleString()} character
                    {text.length === 1 ? "" : "s"}
                  </span>
                  <span>
                    Longer text is shortened to {MAX_TEXT_CHARS.toLocaleString()}{" "}
                    characters.
                  </span>
                </div>
              </div>
            ) : (
              <div className="analyze-pane">
                <div className="field-label">Upload a document</div>
                <label
                  className="analyze-drop"
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={handleDrop}
                >
                  <input
                    ref={fileInputRef}
                    className="sr-only"
                    type="file"
                    accept=".pdf,.docx,.txt,.md,.markdown,application/pdf,text/plain"
                    onChange={handleFileInput}
                  />
                  {file ? (
                    <div className="analyze-file">
                      <span className="doc-glyph">
                        <FileText size={22} />
                      </span>
                      <div>
                        <strong>{file.name}</strong>
                        <span>{formatBytes(file.size)} · ready to review</span>
                      </div>
                    </div>
                  ) : (
                    <>
                      <span className="analyze-drop-icon">
                        <Upload size={24} />
                      </span>
                      <strong>Drop a file here, or click to choose</strong>
                      <span>PDF, DOCX, TXT, or Markdown · maximum 3 MB</span>
                    </>
                  )}
                </label>
                {file && (
                  <button
                    type="button"
                    className="text-link analyze-remove"
                    onClick={() => chooseFile(null)}
                  >
                    <X size={14} /> Remove file
                  </button>
                )}
                <p className="sign-small-print">
                  Text-based PDFs and DOCX files work best. Scanned PDFs need OCR
                  before they can be analyzed.
                </p>
              </div>
            )}

            {error && (
              <div className="form-alert" role="alert">
                <Info size={17} />
                <span>{error}</span>
              </div>
            )}

            <button
              type="button"
              className="btn btn-dark btn-lg btn-full"
              onClick={runAnalysis}
              disabled={busy}
            >
              <Sparkles size={17} />
              {busy ? "Reviewing your template…" : "Review with AI"}
            </button>
            <p className="analyze-foot">
              Usually takes 10–30 seconds. The review is not stored on your account.
            </p>
          </section>

          <aside className="analyze-side">
            <section className="panel analyze-info-card">
              <span className="analyze-info-icon">
                <Sparkles size={20} />
              </span>
              <h2 className="section-title">What you get back</h2>
              <ul className="check-list analyze-check-list">
                <li>
                  <ListChecks size={17} />
                  <span>Missing or weak clauses, and why they matter</span>
                </li>
                <li>
                  <ShieldAlert size={17} />
                  <span>Risk flags rated low, medium, or high</span>
                </li>
                <li>
                  <Users size={17} />
                  <span>Signer roles the document should collect</span>
                </li>
                <li>
                  <FileText size={17} />
                  <span>Editable fields to turn it into a reusable template</span>
                </li>
                <li>
                  <AlignLeft size={17} />
                  <span>A plain-language outline of the sections</span>
                </li>
              </ul>
            </section>

            <section className="panel analyze-privacy-card">
              <div className="side-card-eyebrow">
                <ShieldAlert size={14} /> Privacy and limits
              </div>
              <ul className="analyze-privacy-list">
                <li>
                  <CheckCircle2 size={16} />
                  <span>
                    Your file or pasted text is sent to the configured AI provider
                    to produce this review.
                  </span>
                </li>
                <li>
                  <CheckCircle2 size={16} />
                  <span>
                    DocuSlate does not store the uploaded file, the extracted text,
                    or the review.
                  </span>
                </li>
                <li>
                  <CheckCircle2 size={16} />
                  <span>Limit: 5 reviews per day for each account.</span>
                </li>
              </ul>
              <div className="inline-note">
                <Info size={15} />
                <span>
                  AI output can be wrong. This is not legal advice. Check every
                  point with a qualified attorney.
                </span>
              </div>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}

