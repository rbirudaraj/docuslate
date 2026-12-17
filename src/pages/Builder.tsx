import { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  Eye,
  FilePlus2,
  FileText,
  Info,
  Palette,
  Plus,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import { api, ApiRequestError, type EnvelopeInput } from "../api";
import { DocumentPaper } from "../components/DocumentPaper";
import {
  CUSTOM_PALETTES,
  defaultCustomState,
  slugKey,
  toCustomTemplate,
  type CustomBuilderState,
} from "../custom";
import { useAppStore } from "../store";
import type {
  Block,
  Envelope,
  FieldType,
  Notify,
  Signer,
  TemplateField,
} from "../types";
import {
  copyText,
  cx,
  go,
  initFields,
  initSigners,
  uid,
} from "../utils";

type BuilderBlockType =
  | "heading"
  | "para"
  | "subtitle"
  | "list"
  | "table"
  | "box"
  | "note"
  | "spacer"
  | "signatures";

const BLOCK_LABELS: Record<string, string> = {
  title: "Cover heading",
  subtitle: "Subtitle",
  preamble: "Preamble",
  heading: "Heading",
  para: "Paragraph",
  list: "Bullet list",
  table: "Table",
  box: "Container box",
  note: "Note box",
  spacer: "Spacer",
  signatures: "Signature block",
  vestingSchedule: "Vesting schedule",
};

const BLOCK_MENU: Array<{ type: BuilderBlockType; label: string }> = [
  { type: "heading", label: "Heading" },
  { type: "para", label: "Paragraph" },
  { type: "subtitle", label: "Subtitle" },
  { type: "list", label: "Bullet list" },
  { type: "table", label: "Table" },
  { type: "box", label: "Container box" },
  { type: "note", label: "Note box" },
  { type: "spacer", label: "Spacer" },
  { type: "signatures", label: "Signature block" },
];

const FIELD_TYPES: Array<{ value: FieldType; label: string }> = [
  { value: "text", label: "Short text" },
  { value: "textarea", label: "Long text" },
  { value: "date", label: "Date" },
  { value: "number", label: "Number" },
  { value: "select", label: "Dropdown" },
];

const STEPS = [
  { label: "Page setup", hint: "Name your document and pick a color." },
  { label: "Pages & content", hint: "Add pages, text, and containers." },
  { label: "Fields", hint: "Add fillable fields and their tokens." },
  { label: "Signers", hint: "Set the order of the signers." },
  { label: "Review", hint: "Check the document and save the draft." },
];

function createBlock(type: BuilderBlockType): Block {
  switch (type) {
    case "heading":
      return { type: "heading", text: "New section" };
    case "subtitle":
      return { type: "subtitle", text: "Subtitle" };
    case "list":
      return { type: "list", items: ["First point", "Second point"] };
    case "table":
      return {
        type: "table",
        headers: ["Column 1", "Column 2"],
        rows: [["", ""]],
      };
    case "box":
      return { type: "box", title: "Section title", text: "", items: [] };
    case "note":
      return { type: "note", text: "Note text." };
    case "spacer":
      return { type: "spacer" };
    case "signatures":
      return { type: "signatures" };
    default:
      return { type: "para", text: "" };
  }
}

function rowsToText(rows: string[][]): string {
  return rows.map((row) => row.join(" | ")).join("\n");
}

function textToRows(value: string): string[][] {
  return value.split("\n").map((line) => line.split("|").map((cell) => cell.trim()));
}

function paletteIndexFor(template: {
  accent: string;
  tint: string;
  ink: string;
}): number {
  const index = CUSTOM_PALETTES.findIndex(
    (palette) =>
      palette.accent === template.accent && palette.tint === template.tint,
  );
  return index >= 0 ? index : 0;
}

export function BuilderPage({
  query,
  notify,
}: {
  query: URLSearchParams;
  notify: Notify;
}) {
  const { getEnvelope, upsertEnvelope, signOut, config } = useAppStore();
  const draftId = query.get("draft");
  const [state, setState] = useState<CustomBuilderState>(() => defaultCustomState());
  const [step, setStep] = useState(0);
  const [existing, setExisting] = useState<Envelope | null>(null);
  const [loading, setLoading] = useState(Boolean(draftId));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [addTypes, setAddTypes] = useState<Record<number, BuilderBlockType>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [aiDescription, setAiDescription] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  useEffect(() => {
    if (!draftId) return;
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    getEnvelope(draftId)
      .then((env) => {
        if (cancelled) return;
        if (env.status !== "draft" || env.templateId !== "custom") {
          setLoadError(
            "This document can no longer be edited as a custom draft. It may have been sent or deleted.",
          );
          return;
        }
        const template = env.customTemplate;
        if (!template) {
          setLoadError("This custom draft has no saved layout.");
          return;
        }
        setExisting(env);
        setState({
          name: template.name || env.title || "Custom document",
          paletteIndex: paletteIndexFor(template),
          pages:
            template.pages.length > 0
              ? (JSON.parse(JSON.stringify(template.pages)) as Block[][])
              : defaultCustomState().pages,
          fields: template.fields.map((field) => ({ ...field })),
          roles: template.signerRoles.map((role) => ({ ...role })),
        });
      })
      .catch((error) => {
        if (cancelled) return;
        if (error instanceof ApiRequestError) {
          if (error.status === 401) {
            void signOut();
            return;
          }
          setLoadError(error.message);
        } else {
          setLoadError("We could not load this custom draft. Try again.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [draftId, getEnvelope, signOut]);

  const template = useMemo(() => toCustomTemplate(state), [state]);
  const previewFields = useMemo(() => initFields(template), [template]);
  const previewSigners = useMemo(() => initSigners(template), [template]);

  function clearError(key: string) {
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function updateState(patch: Partial<CustomBuilderState>) {
    setState((current) => ({ ...current, ...patch }));
  }

  function updatePages(updater: (pages: Block[][]) => Block[][]) {
    setState((current) => ({ ...current, pages: updater(current.pages) }));
  }

  function updateCoverBlock(type: "title" | "subtitle", text: string) {
    updatePages((pages) => {
      const next = pages.map((page) => [...page]);
      if (next.length === 0) next.push([]);
      const first = next[0];
      const index = first.findIndex((block) => block.type === type);
      if (index >= 0) {
        first[index] = { ...first[index], text } as Block;
        return next;
      }
      if (!text) return next;
      const insertAt = type === "title" ? 0 : first[0]?.type === "title" ? 1 : 0;
      first.splice(insertAt, 0, { type, text });
      return next;
    });
  }

  function patchBlock(pageIndex: number, blockIndex: number, patch: Record<string, unknown>) {
    updatePages((pages) =>
      pages.map((page, pi) =>
        pi !== pageIndex
          ? page
          : page.map((block, bi) =>
              bi === blockIndex ? ({ ...block, ...patch } as Block) : block,
            ),
      ),
    );
  }

  function removeBlock(pageIndex: number, blockIndex: number) {
    updatePages((pages) =>
      pages.map((page, pi) =>
        pi !== pageIndex ? page : page.filter((_, bi) => bi !== blockIndex),
      ),
    );
  }

  function moveBlock(pageIndex: number, blockIndex: number, direction: -1 | 1) {
    updatePages((pages) =>
      pages.map((page, pi) => {
        if (pi !== pageIndex) return page;
        const target = blockIndex + direction;
        if (target < 0 || target >= page.length) return page;
        const next = [...page];
        [next[blockIndex], next[target]] = [next[target], next[blockIndex]];
        return next;
      }),
    );
  }

  function addBlock(pageIndex: number) {
    const type = addTypes[pageIndex] ?? "para";
    updatePages((pages) =>
      pages.map((page, pi) => {
        if (pi !== pageIndex) return page;
        const block = createBlock(type);
        if (type === "signatures") {
          return [...page, block];
        }
        return [...page, block];
      }),
    );
    setAddTypes((current) => ({ ...current, [pageIndex]: "para" }));
  }

  function addPage() {
    updatePages((pages) => [
      ...pages,
      [
        { type: "heading", text: `Section ${pages.length + 1}` },
        { type: "para", text: "" },
      ],
    ]);
  }

  function removePage(pageIndex: number) {
    updatePages((pages) =>
      pages.length <= 1 ? pages : pages.filter((_, index) => index !== pageIndex),
    );
  }

  function addField() {
    setState((current) => {
      const keys = current.fields.map((field) => field.key);
      const key = slugKey("", "field", keys);
      const nextField: TemplateField = {
        key,
        label: `Field ${current.fields.length + 1}`,
        type: "text",
      };
      return { ...current, fields: [...current.fields, nextField] };
    });
  }

  function patchField(index: number, patch: Partial<TemplateField>) {
    setState((current) => ({
      ...current,
      fields: current.fields.map((field, fi) =>
        fi === index ? { ...field, ...patch } : field,
      ),
    }));
  }

  function removeField(index: number) {
    setState((current) => ({
      ...current,
      fields: current.fields.filter((_, fi) => fi !== index),
    }));
  }

  function addRole() {
    setState((current) => {
      if (current.roles.length >= 8) return current;
      const keys = current.roles.map((role) => role.key);
      const key = slugKey("", "role", keys);
      return {
        ...current,
        roles: [
          ...current.roles,
          {
            key,
            label: `Signer ${current.roles.length + 1}`,
            capacity: "Authorized signatory",
            blurb: "",
          },
        ],
      };
    });
  }

  function patchRole(index: number, patch: Partial<CustomBuilderState["roles"][number]>) {
    setState((current) => ({
      ...current,
      roles: current.roles.map((role, ri) =>
        ri === index ? { ...role, ...patch } : role,
      ),
    }));
  }

  function removeRole(index: number) {
    setState((current) =>
      current.roles.length <= 1
        ? current
        : { ...current, roles: current.roles.filter((_, ri) => ri !== index) },
    );
  }

  async function generateWithAI() {
    if (aiBusy) return;
    const description = aiDescription.trim();
    if (description.length < 8) {
      setAiError("Describe the document in a few words first.");
      return;
    }
    setAiError(null);
    setAiBusy(true);
    try {
      const response = await api.generateTemplate({ description });
      setState(response.draft);
      setErrors({});
      setStep(1);
      notify("AI created a template. Check the pages, fields, and signers.", "success");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      if (error instanceof ApiRequestError) {
        if (error.status === 401) {
          await signOut();
          return;
        }
        setAiError(error.message);
        notify(error.message, "danger");
      } else {
        setAiError("AI could not create the template. Try again.");
        notify("AI could not create the template. Try again.", "danger");
      }
    } finally {
      setAiBusy(false);
    }
  }

  async function copyToken(key: string) {
    const ok = await copyText(`{{${key}}}`);
    if (ok) {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((current) => (current === key ? null : current)), 1800);
      notify("Field token copied.", "success");
    } else {
      notify(`Copy this token: {{${key}}}`, "default");
    }
  }

  function validate(): Record<string, string> {
    const next: Record<string, string> = {};
    if (!state.name.trim()) {
      next.name = "Give your document a name.";
    }
    state.fields.forEach((field, index) => {
      if (!field.label.trim()) {
        next[`field-${index}`] = "Give this field a label.";
      }
      if (field.type === "select" && (field.options ?? []).filter((item) => item.trim()).length === 0) {
        next[`field-${index}`] = "Add at least one dropdown option.";
      }
    });
    state.roles.forEach((role, index) => {
      if (!role.label.trim()) {
        next[`role-${index}`] = "Give this signer role a name.";
      }
    });
    return next;
  }

  function showStepForError(key: string) {
    if (key === "name") {
      setStep(0);
    } else if (key.startsWith("field-")) {
      setStep(2);
    } else if (key.startsWith("role-")) {
      setStep(3);
    }
  }

  function nextStep() {
    if (step === 0 && !state.name.trim()) {
      setErrors({ name: "Give your document a name." });
      notify("Give your document a name first.", "danger");
      return;
    }
    setStep((current) => Math.min(STEPS.length - 1, current + 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function previousStep() {
    setStep((current) => Math.max(0, current - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function persist() {
    if (busy) return;
    const nextErrors = validate();
    setErrors(nextErrors);
    const firstError = Object.keys(nextErrors)[0];
    if (firstError) {
      showStepForError(firstError);
      notify(nextErrors[firstError], "danger");
      return;
    }

    const nextTemplate = toCustomTemplate(state);
    const fields = initFields(nextTemplate, existing?.fields);
    const signers: Signer[] = initSigners(nextTemplate, existing?.signers);
    const payload: EnvelopeInput = {
      templateId: "custom",
      customTemplate: nextTemplate,
      title: nextTemplate.defaultTitle,
      fields,
      signers: signers.map((signer) => ({
        id: signer.id || uid("sig"),
        roleKey: signer.roleKey,
        roleLabel: signer.roleLabel,
        capacity: signer.capacity,
        name: signer.name.trim(),
        email: signer.email.trim(),
      })),
      message: existing?.message ?? "",
      send: false,
    };

    setBusy(true);
    try {
      const response = existing
        ? await api.updateEnvelope(existing.id, payload)
        : await api.createEnvelope(payload);
      upsertEnvelope(response.envelope);
      notify("Custom draft saved. Add the details and signers next.", "success");
      go(`/prepare/custom?draft=${encodeURIComponent(response.envelope.id)}`);
    } catch (error) {
      if (error instanceof ApiRequestError) {
        if (error.status === 401) {
          await signOut();
          return;
        }
        notify(error.message, "danger");
      } else {
        notify("Something went wrong. Try again.", "danger");
      }
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="page builder-page">
        <div className="empty-state panel" role="status">
          <div className="empty-orb">
            <FilePlus2 size={24} />
          </div>
          <h2>Loading your custom draft…</h2>
          <p>Fetching the layout from your private workspace.</p>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="page builder-page">
        <div className="empty-state panel">
          <div className="empty-orb">
            <Info size={24} />
          </div>
          <h2>We could not open that draft.</h2>
          <p>{loadError}</p>
          <button
            type="button"
            className="btn btn-dark"
            onClick={() => go("/build")}
          >
            Start a new document
          </button>
        </div>
      </div>
    );
  }

  const coverTitle =
    (state.pages[0]?.find((block) => block.type === "title") as
      | { type: "title"; text: string }
      | undefined)?.text ?? "";
  const coverSubtitle =
    (state.pages[0]?.find((block) => block.type === "subtitle") as
      | { type: "subtitle"; text: string }
      | undefined)?.text ?? "";
  const errorCount = Object.keys(errors).length;

  return (
    <div className="page builder-page">
      <div className="prep-topbar">
        <div className="prep-topbar-left">
          <button
            type="button"
            className="back-link"
            onClick={() => go("/documents")}
          >
            <ArrowLeft size={16} /> Back to documents
          </button>
          <span className="prep-crumb-sep">/</span>
          <span className="prep-crumb">Custom builder</span>
        </div>
        <div className="prep-topbar-actions">
          <button
            type="button"
            className="btn btn-dark btn-sm"
            onClick={() => void persist()}
            disabled={busy}
          >
            {busy ? "Saving…" : "Save draft & continue"} <ArrowRight size={15} />
          </button>
        </div>
      </div>

      <div className="page-heading prep-heading">
        <div>
          <div className="eyebrow">Custom document builder</div>
          <h1 className="page-title">
            {existing ? "Edit your custom document." : "Make your own document."}
          </h1>
          <p className="page-subtitle">
            Follow the steps to set up the page, add containers and fields, and
            choose the signers. The preview updates as you type.
          </p>
        </div>
        <span className="draft-pill">
          {existing ? "Editing custom draft" : "New custom document"}
        </span>
      </div>

      <div className="prepare-layout">
        <div className="config-panel">
          <ol className="builder-steps" aria-label="Builder steps">
            {STEPS.map((item, index) => (
              <li key={item.label}>
                <button
                  type="button"
                  className={cx(
                    "builder-step",
                    index === step && "builder-step-active",
                    index < step && "builder-step-done",
                  )}
                  onClick={() => setStep(index)}
                  aria-current={index === step ? "step" : undefined}
                >
                  <span className="builder-step-num">
                    {index < step ? <Check size={13} /> : index + 1}
                  </span>
                  <span>{item.label}</span>
                </button>
              </li>
            ))}
          </ol>

          {errorCount > 0 && (
            <div className="form-alert" role="alert">
              <Info size={17} />
              <span>
                <strong>
                  {errorCount} detail{errorCount === 1 ? "" : "s"} need attention.
                </strong>{" "}
                Check the highlighted fields and try again.
              </span>
            </div>
          )}

          {step === 0 && (
            <>
              <section className="form-card builder-ai-card">
                <div className="form-card-head">
                  <div>
                    <div className="form-step">Optional · AI</div>
                    <h2>Create from a short description</h2>
                  </div>
                  <Sparkles size={19} className="form-card-icon" />
                </div>
                <p className="form-hint">
                  Describe the document in one or two sentences. AI will fill the
                  pages, fields, and signers for you. You can edit everything
                  after.
                </p>
                <div className="field">
                  <label className="field-label" htmlFor="builder-ai-description">
                    Description
                  </label>
                  <textarea
                    id="builder-ai-description"
                    className="input textarea"
                    rows={2}
                    value={aiDescription}
                    onChange={(event) => {
                      setAiDescription(event.target.value);
                      setAiError(null);
                    }}
                    placeholder="e.g. Freelance design contract with a 50% deposit and two revision rounds."
                    disabled={aiBusy}
                  />
                </div>
                {aiError && (
                  <div className="field-error" role="alert">
                    {aiError}
                  </div>
                )}
                {config && !config.aiConfigured && (
                  <div className="inline-note">
                    <Info size={16} />
                    <span>
                      AI is not set up on this site yet. Add AI_API_KEY on the
                      server to use it.
                    </span>
                  </div>
                )}
                <div className="builder-add-row">
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => void generateWithAI()}
                    disabled={aiBusy || !config?.aiConfigured}
                  >
                    <Sparkles size={15} />{" "}
                    {aiBusy ? "Creating…" : "Create with AI"}
                  </button>
                </div>
                <div className="field-help">
                  This replaces the current pages, fields, and signers.
                </div>
              </section>

              <section className="form-card">
              <div className="form-card-head">
                <div>
                  <div className="form-step">Step 01</div>
                  <h2>Page setup</h2>
                </div>
                <Palette size={19} className="form-card-icon" />
              </div>
              <p className="form-hint">{STEPS[0].hint}</p>

              <div className="field">
                <label className="field-label" htmlFor="builder-name">
                  Document name<span className="req">*</span>
                </label>
                <input
                  id="builder-name"
                  className="input input-title"
                  type="text"
                  value={state.name}
                  onChange={(event) => {
                    updateState({ name: event.target.value });
                    clearError("name");
                  }}
                  placeholder="Service Agreement"
                  aria-invalid={Boolean(errors.name)}
                />
                {errors.name && <div className="field-error">{errors.name}</div>}
              </div>

              <div className="field">
                <label className="field-label" htmlFor="builder-cover-title">
                  Cover heading
                </label>
                <input
                  id="builder-cover-title"
                  className="input"
                  type="text"
                  value={coverTitle}
                  onChange={(event) => updateCoverBlock("title", event.target.value)}
                  placeholder="SERVICE AGREEMENT"
                />
                <div className="field-help">
                  The big title at the top of the first page.
                </div>
              </div>

              <div className="field">
                <label className="field-label" htmlFor="builder-cover-subtitle">
                  Cover subtitle
                </label>
                <input
                  id="builder-cover-subtitle"
                  className="input"
                  type="text"
                  value={coverSubtitle}
                  onChange={(event) =>
                    updateCoverBlock("subtitle", event.target.value)
                  }
                  placeholder="Prepared for signature"
                />
              </div>

              <div className="field">
                <span className="field-label">Color theme</span>
                <div className="builder-palette" role="group" aria-label="Color theme">
                  {CUSTOM_PALETTES.map((palette, index) => (
                    <button
                      key={palette.name}
                      type="button"
                      className={cx(
                        "builder-swatch",
                        state.paletteIndex === index && "builder-swatch-active",
                      )}
                      style={{ background: palette.tint, color: palette.ink }}
                      onClick={() => updateState({ paletteIndex: index })}
                      aria-pressed={state.paletteIndex === index}
                      title={palette.name}
                    >
                      <span
                        className="builder-swatch-dot"
                        style={{ background: palette.accent }}
                      />
                      {palette.name}
                    </button>
                  ))}
                </div>
              </div>
            </section>
            </>
          )}

          {step === 1 && (
            <>
              {state.pages.map((page, pageIndex) => (
                <section className="form-card" key={pageIndex}>
                  <div className="form-card-head">
                    <div>
                      <div className="form-step">
                        Step 02 · Page {pageIndex + 1} of {state.pages.length}
                      </div>
                      <h2>Page {pageIndex + 1}</h2>
                    </div>
                    {state.pages.length > 1 && (
                      <button
                        type="button"
                        className="btn btn-danger-ghost btn-sm"
                        onClick={() => removePage(pageIndex)}
                      >
                        <Trash2 size={14} /> Remove page
                      </button>
                    )}
                  </div>
                  <p className="form-hint">
                    Add text blocks and container boxes in the order you want
                    them to appear.
                  </p>

                  {page.length === 0 ? (
                    <div className="builder-empty">
                      This page is empty. Add a block below.
                    </div>
                  ) : (
                    <div className="builder-block-list">
                      {page.map((block, blockIndex) => (
                        <div className="builder-block-card" key={blockIndex}>
                          <div className="builder-block-head">
                            <span className="builder-block-label">
                              {BLOCK_LABELS[block.type] ?? block.type}
                            </span>
                            <div className="builder-block-actions">
                              <button
                                type="button"
                                className="icon-mini"
                                onClick={() => moveBlock(pageIndex, blockIndex, -1)}
                                disabled={blockIndex === 0}
                                aria-label="Move block up"
                              >
                                <ArrowUp size={14} />
                              </button>
                              <button
                                type="button"
                                className="icon-mini"
                                onClick={() => moveBlock(pageIndex, blockIndex, 1)}
                                disabled={blockIndex === page.length - 1}
                                aria-label="Move block down"
                              >
                                <ArrowDown size={14} />
                              </button>
                              <button
                                type="button"
                                className="icon-mini icon-mini-danger"
                                onClick={() => removeBlock(pageIndex, blockIndex)}
                                aria-label="Remove block"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>

                          {(block.type === "title" ||
                            block.type === "subtitle" ||
                            block.type === "heading" ||
                            block.type === "preamble" ||
                            block.type === "para" ||
                            block.type === "note") && (
                            <textarea
                              className="input textarea"
                              rows={block.type === "para" || block.type === "preamble" ? 4 : 2}
                              value={block.text}
                              onChange={(event) =>
                                patchBlock(pageIndex, blockIndex, {
                                  text: event.target.value,
                                })
                              }
                              placeholder="Write the text here. Use {{fieldKey}} to insert a field."
                            />
                          )}

                          {block.type === "list" && (
                            <textarea
                              className="input textarea"
                              rows={4}
                              value={block.items.join("\n")}
                              onChange={(event) =>
                                patchBlock(pageIndex, blockIndex, {
                                  items: event.target.value.split("\n"),
                                })
                              }
                              placeholder="One list item per line"
                            />
                          )}

                          {block.type === "table" && (
                            <div className="builder-table-edit">
                              <label className="field-label">
                                Column headers (one per line)
                                <textarea
                                  className="input textarea"
                                  rows={2}
                                  value={block.headers.join("\n")}
                                  onChange={(event) =>
                                    patchBlock(pageIndex, blockIndex, {
                                      headers: event.target.value.split("\n"),
                                    })
                                  }
                                />
                              </label>
                              <label className="field-label">
                                Rows (one row per line, separate cells with |)
                                <textarea
                                  className="input textarea"
                                  rows={3}
                                  value={rowsToText(block.rows)}
                                  onChange={(event) =>
                                    patchBlock(pageIndex, blockIndex, {
                                      rows: textToRows(event.target.value),
                                    })
                                  }
                                />
                              </label>
                            </div>
                          )}

                          {block.type === "box" && (
                            <div className="builder-box-edit">
                              <div className="field">
                                <label className="field-label">Container title</label>
                                <input
                                  className="input"
                                  type="text"
                                  value={block.title ?? ""}
                                  onChange={(event) =>
                                    patchBlock(pageIndex, blockIndex, {
                                      title: event.target.value,
                                    })
                                  }
                                  placeholder="Section title"
                                />
                              </div>
                              <div className="field">
                                <label className="field-label">Container text</label>
                                <textarea
                                  className="input textarea"
                                  rows={3}
                                  value={block.text}
                                  onChange={(event) =>
                                    patchBlock(pageIndex, blockIndex, {
                                      text: event.target.value,
                                    })
                                  }
                                  placeholder="Text inside the box. Leave a blank line for a new paragraph."
                                />
                              </div>
                              <div className="field">
                                <label className="field-label">
                                  List items (optional, one per line)
                                </label>
                                <textarea
                                  className="input textarea"
                                  rows={2}
                                  value={(block.items ?? []).join("\n")}
                                  onChange={(event) =>
                                    patchBlock(pageIndex, blockIndex, {
                                      items: event.target.value.split("\n"),
                                    })
                                  }
                                  placeholder="One item per line"
                                />
                              </div>
                            </div>
                          )}

                          {block.type === "spacer" && (
                            <div className="field-help">Adds vertical space.</div>
                          )}
                          {block.type === "signatures" && (
                            <div className="field-help">
                              Shows one signature line for each signer. Place it
                              where the signatures should appear. If you do not add
                              one, it is placed on the last page.
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="builder-add-row">
                    <select
                      className="input select"
                      value={addTypes[pageIndex] ?? "para"}
                      onChange={(event) =>
                        setAddTypes((current) => ({
                          ...current,
                          [pageIndex]: event.target.value as BuilderBlockType,
                        }))
                      }
                      aria-label={`Block type for page ${pageIndex + 1}`}
                    >
                      {BLOCK_MENU.map((item) => (
                        <option key={item.type} value={item.type}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => addBlock(pageIndex)}
                    >
                      <Plus size={15} /> Add block
                    </button>
                  </div>
                </section>
              ))}
              <button
                type="button"
                className="btn btn-outline"
                onClick={addPage}
              >
                <FileText size={16} /> Add page
              </button>
            </>
          )}

          {step === 2 && (
            <section className="form-card">
              <div className="form-card-head">
                <div>
                  <div className="form-step">Step 03</div>
                  <h2>Fields</h2>
                </div>
                <FileText size={19} className="form-card-icon" />
              </div>
              <p className="form-hint">
                Fields are the blanks the sender fills in before sending. Each
                field has a token like <code>{"{{clientName}}"}</code>. Put the
                token in any text, list item, table cell, or container box to show
                the value. You can also put it in the signing capacity.
              </p>

              {state.fields.length === 0 ? (
                <div className="builder-empty">
                  No fields yet. Add one to make a fillable blank, or keep the
                  document static.
                </div>
              ) : (
                <div className="builder-block-list">
                  {state.fields.map((field, index) => {
                    const error = errors[`field-${index}`];
                    return (
                      <div className="builder-block-card" key={field.key}>
                        <div className="builder-block-head">
                          <span className="builder-token">
                            {`{{${field.key}}}`}
                            <button
                              type="button"
                              className="icon-mini"
                              onClick={() => void copyToken(field.key)}
                              aria-label={`Copy token for ${field.label}`}
                            >
                              {copiedKey === field.key ? (
                                <Check size={13} />
                              ) : (
                                <Copy size={13} />
                              )}
                            </button>
                          </span>
                          <button
                            type="button"
                            className="icon-mini icon-mini-danger"
                            onClick={() => removeField(index)}
                            aria-label="Remove field"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                        <div className="form-grid">
                          <div className="field field-wide">
                            <label className="field-label">
                              Label<span className="req">*</span>
                            </label>
                            <input
                              className="input"
                              type="text"
                              value={field.label}
                              onChange={(event) => {
                                patchField(index, { label: event.target.value });
                                clearError(`field-${index}`);
                              }}
                              placeholder="Client name"
                              aria-invalid={Boolean(error)}
                            />
                          </div>
                          <div className="field">
                            <label className="field-label">Type</label>
                            <select
                              className="input select"
                              value={field.type}
                              onChange={(event) => {
                                const type = event.target.value as FieldType;
                                patchField(index, {
                                  type,
                                  ...(type === "select" && !(field.options ?? []).length
                                    ? { options: ["Option 1", "Option 2"] }
                                    : {}),
                                });
                                clearError(`field-${index}`);
                              }}
                            >
                              {FIELD_TYPES.map((item) => (
                                <option key={item.value} value={item.value}>
                                  {item.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="field">
                            <label className="field-label">Placeholder</label>
                            <input
                              className="input"
                              type="text"
                              value={field.placeholder ?? ""}
                              onChange={(event) =>
                                patchField(index, { placeholder: event.target.value })
                              }
                              placeholder="Acme Inc."
                            />
                          </div>
                          {field.type === "select" ? (
                            <div className="field field-wide">
                              <label className="field-label">
                                Dropdown options (comma separated)
                              </label>
                              <input
                                className="input"
                                type="text"
                                value={(field.options ?? []).join(", ")}
                                onChange={(event) => {
                                  patchField(index, {
                                    options: event.target.value
                                      .split(",")
                                      .map((item) => item.trimStart()),
                                  });
                                  clearError(`field-${index}`);
                                }}
                                placeholder="Option 1, Option 2"
                              />
                            </div>
                          ) : (
                            <div className="field">
                              <label className="field-label">Default value</label>
                              <input
                                className="input"
                                type="text"
                                value={field.defaultValue ?? ""}
                                onChange={(event) =>
                                  patchField(index, { defaultValue: event.target.value })
                                }
                                placeholder="Empty"
                              />
                            </div>
                          )}
                          <div className="field field-wide">
                            <label className="field-label">Help text</label>
                            <input
                              className="input"
                              type="text"
                              value={field.help ?? ""}
                              onChange={(event) =>
                                patchField(index, { help: event.target.value })
                              }
                              placeholder="Shown under the field in the prepare form."
                            />
                          </div>
                          <div className="field builder-checks">
                            <label className="check-row">
                              <input
                                type="checkbox"
                                checked={Boolean(field.required)}
                                onChange={(event) =>
                                  patchField(index, { required: event.target.checked })
                                }
                              />
                              <span>Required</span>
                            </label>
                            <label className="check-row">
                              <input
                                type="checkbox"
                                checked={Boolean(field.wide)}
                                onChange={(event) =>
                                  patchField(index, { wide: event.target.checked })
                                }
                              />
                              <span>Full width in the form</span>
                            </label>
                          </div>
                        </div>
                        {error && <div className="field-error">{error}</div>}
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="builder-add-row">
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={addField}
                >
                  <Plus size={15} /> Add field
                </button>
              </div>
            </section>
          )}

          {step === 3 && (
            <section className="form-card">
              <div className="form-card-head">
                <div>
                  <div className="form-step">Step 04</div>
                  <h2>Signers</h2>
                </div>
                <Users size={19} className="form-card-icon" />
              </div>
              <p className="form-hint">
                Signers sign in the order below. Each role gets one signature
                line. You will enter the signer names and emails in the next
                screen.
              </p>

              <div className="signer-edit-list">
                {state.roles.map((role, index) => {
                  const error = errors[`role-${index}`];
                  return (
                    <div className="signer-edit-card" key={role.key}>
                      <div className="signer-edit-head">
                        <span className="role-number">{index + 1}</span>
                        <div className="signer-edit-title">
                          <strong>Signer {index + 1}</strong>
                          <span>
                            Signs{" "}
                            {index === 0
                              ? "1st"
                              : index === 1
                                ? "2nd"
                                : index === 2
                                  ? "3rd"
                                  : `${index + 1}th`}
                          </span>
                        </div>
                        {state.roles.length > 1 && (
                          <button
                            type="button"
                            className="icon-mini icon-mini-danger"
                            onClick={() => removeRole(index)}
                            aria-label="Remove signer role"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                      <div className="field">
                        <label className="field-label">
                          Role name<span className="req">*</span>
                        </label>
                        <input
                          className="input"
                          type="text"
                          value={role.label}
                          onChange={(event) => {
                            patchRole(index, { label: event.target.value });
                            clearError(`role-${index}`);
                          }}
                          placeholder="Client"
                          aria-invalid={Boolean(error)}
                        />
                        {error && <div className="field-error">{error}</div>}
                      </div>
                      <div className="field">
                        <label className="field-label">Signing capacity</label>
                        <input
                          className="input"
                          type="text"
                          value={role.capacity}
                          onChange={(event) =>
                            patchRole(index, { capacity: event.target.value })
                          }
                          placeholder="Authorized signatory"
                        />
                      </div>
                      <div className="field">
                        <label className="field-label">Short description</label>
                        <input
                          className="input"
                          type="text"
                          value={role.blurb}
                          onChange={(event) =>
                            patchRole(index, { blurb: event.target.value })
                          }
                          placeholder="Signs for the client."
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              {state.roles.length < 8 && (
                <div className="builder-add-row">
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={addRole}
                  >
                    <Plus size={15} /> Add signer
                  </button>
                </div>
              )}
            </section>
          )}

          {step === 4 && (
            <section className="form-card">
              <div className="form-card-head">
                <div>
                  <div className="form-step">Step 05</div>
                  <h2>Review</h2>
                </div>
                <FilePlus2 size={19} className="form-card-icon" />
              </div>
              <p className="form-hint">
                Check the layout in the preview, then save the draft. You will
                fill in the fields, add the signer names and emails, and send it
                for signature on the next screen.
              </p>

              <div className="builder-review">
                <div className="builder-review-row">
                  <span>Document name</span>
                  <strong>{state.name.trim() || "Custom document"}</strong>
                </div>
                <div className="builder-review-row">
                  <span>Pages</span>
                  <strong>{template.pages.length}</strong>
                </div>
                <div className="builder-review-row">
                  <span>Fields</span>
                  <strong>{template.fields.length}</strong>
                </div>
                <div className="builder-review-row">
                  <span>Signers</span>
                  <strong>{template.signerRoles.length}</strong>
                </div>
              </div>

              <div className="builder-review-list">
                <strong>Signer order</strong>
                {template.signerRoles.map((role, index) => (
                  <span key={role.key}>
                    {index + 1}. {role.label} · {role.capacity}
                  </span>
                ))}
              </div>

              {template.fields.length > 0 && (
                <div className="builder-review-list">
                  <strong>Field tokens</strong>
                  {template.fields.map((field) => (
                    <span key={field.key}>
                      {field.label} · <code>{`{{${field.key}}}`}</code>
                    </span>
                  ))}
                </div>
              )}

              {template.fields.length === 0 && (
                <div className="inline-note">
                  <Info size={16} />
                  <span>
                    This document has no fillable fields. That is fine for a
                    static document.
                  </span>
                </div>
              )}

              <div className="form-actions">
                <button
                  type="button"
                  className="btn btn-dark btn-lg"
                  onClick={() => void persist()}
                  disabled={busy}
                >
                  {busy ? "Saving…" : existing ? "Save changes & continue" : "Save draft & continue"}{" "}
                  <ArrowRight size={18} />
                </button>
              </div>
            </section>
          )}

          <div className="builder-nav">
            <button
              type="button"
              className="btn btn-outline"
              onClick={previousStep}
              disabled={step === 0}
            >
              <ArrowLeft size={16} /> Back
            </button>
            {step < STEPS.length - 1 ? (
              <button
                type="button"
                className="btn btn-dark"
                onClick={nextStep}
              >
                Next <ArrowRight size={16} />
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-dark"
                onClick={() => void persist()}
                disabled={busy}
              >
                {busy ? "Saving…" : "Save draft & continue"} <ArrowRight size={16} />
              </button>
            )}
          </div>

          <p className="legal-note">
            Custom documents are stored in your private workspace. Templates are
            not legal advice.
          </p>
        </div>

        <div className="preview-pane">
          <div className="preview-topbar">
            <span className="preview-label">
              <Eye size={15} /> Live preview
            </span>
            <span className="preview-pages">
              {template.pages.length} page{template.pages.length === 1 ? "" : "s"} ·
              updates live
            </span>
          </div>
          <div className="paper-viewport prep-paper-viewport">
            <DocumentPaper
              template={template}
              fields={previewFields}
              signers={previewSigners}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
