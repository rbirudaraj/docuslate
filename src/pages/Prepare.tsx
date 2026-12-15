import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  FileText,
  Info,
  Link2,
  Mail,
  Send,
  ShieldCheck,
  Users,
} from "lucide-react";
import { DocumentPaper } from "../components/DocumentPaper";
import { Modal } from "../components/Modal";
import { TemplateGlyph } from "../components/TemplateGlyph";
import { TEMPLATE_MAP } from "../templates";
import { useAppStore } from "../store";
import type { Envelope, Notify, Signer, TemplateId } from "../types";
import {
  copyText,
  cx,
  firstName,
  formatDateShort,
  go,
  initFields,
  initSigners,
  isValidEmail,
  makeAudit,
  makeSignLink,
  uid,
} from "../utils";

export function PreparePage({
  templateId,
  query,
  notify,
}: {
  templateId: TemplateId;
  query: URLSearchParams;
  notify: Notify;
}) {
  const template = TEMPLATE_MAP[templateId];
  const { envelopes, upsertEnvelope } = useAppStore();
  const draftId = query.get("draft");
  const existingDraft = draftId
    ? envelopes.find(
        (item) =>
          item.id === draftId &&
          item.status === "draft" &&
          item.templateId === templateId,
      )
    : undefined;

  const [fields, setFields] = useState<Record<string, string>>(() =>
    initFields(template, existingDraft?.fields),
  );
  const [signers, setSigners] = useState<Signer[]>(() =>
    initSigners(template, existingDraft?.signers),
  );
  const [title, setTitle] = useState(
    existingDraft?.title ?? template.defaultTitle,
  );
  const [message, setMessage] = useState(existingDraft?.message ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sentEnvelope, setSentEnvelope] = useState<Envelope | null>(null);
  const [firstSignerId, setFirstSignerId] = useState("");
  const [copied, setCopied] = useState(false);

  const errorCount = Object.keys(errors).length;

  const previewSigners = useMemo(
    () =>
      signers.map((signer) => ({
        ...signer,
        name: signer.name.trim() || "",
      })),
    [signers],
  );

  function clearError(key: string) {
    setErrors((current) => {
      if (!current[key] && !current.form) return current;
      const next = { ...current };
      delete next[key];
      delete next.form;
      return next;
    });
  }

  function updateField(key: string, value: string) {
    setFields((current) => ({ ...current, [key]: value }));
    clearError(`field:${key}`);
  }

  function updateSigner(id: string, patch: Partial<Signer>) {
    setSigners((current) =>
      current.map((signer) => (signer.id === id ? { ...signer, ...patch } : signer)),
    );
    if (patch.name !== undefined) clearError(`signer-name:${id}`);
    if (patch.email !== undefined) clearError(`signer-email:${id}`);
  }

  function validate(): Record<string, string> {
    const next: Record<string, string> = {};
    if (!title.trim()) next.title = "Give this document a name.";

    for (const field of template.fields) {
      const value = (fields[field.key] ?? "").trim();
      if (field.required && !value) {
        next[`field:${field.key}`] = "This field is required.";
        continue;
      }
      if (!value) continue;
      if (field.type === "number") {
        const numeric = Number(value);
        if (!Number.isFinite(numeric) || numeric <= 0) {
          next[`field:${field.key}`] = "Enter a number greater than zero.";
        }
      }
    }

    if (templateId === "founders-vesting") {
      const years = Number(fields.totalVestingYears);
      const cliff = Number(fields.cliffMonths);
      if (
        Number.isFinite(years) &&
        Number.isFinite(cliff) &&
        cliff > years * 12
      ) {
        next["field:cliffMonths"] =
          "The cliff cannot be longer than the total vesting period.";
      }
    }

    for (const signer of signers) {
      if (!signer.name.trim()) {
        next[`signer-name:${signer.id}`] = "Enter the signer's full name.";
      }
      if (!signer.email.trim()) {
        next[`signer-email:${signer.id}`] = "Enter the signer's email.";
      } else if (!isValidEmail(signer.email)) {
        next[`signer-email:${signer.id}`] = "Enter a valid email address.";
      }
    }

    return next;
  }

  function showErrors(next: Record<string, string>) {
    setErrors(next);
    if (Object.keys(next).length === 0) return;
    notify("Please fix the highlighted fields.", "danger");
    window.setTimeout(() => {
      const first = document.querySelector<HTMLElement>('[aria-invalid="true"]');
      first?.scrollIntoView({ behavior: "smooth", block: "center" });
      first?.focus({ preventScroll: true });
    }, 60);
  }

  function saveDraft() {
    const now = new Date().toISOString();
    const id = existingDraft?.id ?? uid("env");
    const draft: Envelope = {
      id,
      templateId,
      title: title.trim() || template.defaultTitle,
      status: "draft",
      fields,
      signers: signers.map((signer) => ({ ...signer, name: signer.name.trim(), email: signer.email.trim() })),
      message: message.trim(),
      createdAt: existingDraft?.createdAt ?? now,
      updatedAt: now,
      audit:
        existingDraft?.audit ??
        [makeAudit("created", "You", `Draft created from the ${template.name} template.`)],
    };
    upsertEnvelope(draft);
    notify("Draft saved.", "success");
    go(`/document/${id}`);
  }

  function sendForSignature() {
    const nextErrors = validate();
    showErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const now = new Date().toISOString();
    const id = existingDraft?.id ?? uid("env");
    const cleanSigners = signers.map((signer) => ({
      ...signer,
      name: signer.name.trim(),
      email: signer.email.trim(),
    }));
    const audit = existingDraft?.audit
      ? [...existingDraft.audit]
      : [
          makeAudit(
            "created",
            "You",
            `Created from the ${template.name} template.`,
          ),
        ];
    audit.push(
      makeAudit(
        "sent",
        "You",
        `Shared a signing link with ${cleanSigners[0].name} for signature.`,
        cleanSigners[0].id,
      ),
    );

    const envelope: Envelope = {
      id,
      templateId,
      title: title.trim(),
      status: "awaiting",
      fields,
      signers: cleanSigners,
      message: message.trim(),
      createdAt: existingDraft?.createdAt ?? now,
      sentAt: now,
      updatedAt: now,
      audit,
    };

    upsertEnvelope(envelope);
    setSentEnvelope(envelope);
    setFirstSignerId(cleanSigners[0].id);
    setCopied(false);
    notify("Document is ready to share.", "success");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function closeSentModal() {
    const envelope = sentEnvelope;
    setSentEnvelope(null);
    if (envelope) go(`/document/${envelope.id}`);
  }

  const shareLink =
    sentEnvelope && firstSignerId
      ? makeSignLink(sentEnvelope, firstSignerId)
      : "";
  const firstSigner = sentEnvelope?.signers.find(
    (signer) => signer.id === firstSignerId,
  );

  async function handleCopyLink() {
    if (!shareLink) return;
    const ok = await copyText(shareLink);
    if (ok) {
      setCopied(true);
      notify("Signing link copied.", "success");
    } else {
      notify("Could not copy automatically. Select the link and copy it.", "danger");
    }
  }

  return (
    <div className="page prepare-page">
      <div className="prep-topbar">
        <div className="prep-topbar-left">
          <button
            type="button"
            className="back-link"
            onClick={() => go(`/template/${templateId}`)}
          >
            <ArrowLeft size={16} /> Back to template
          </button>
          <span className="prep-crumb-sep">/</span>
          <span className="prep-crumb">Prepare document</span>
        </div>
        <div className="prep-topbar-actions">
          <button type="button" className="btn btn-outline btn-sm" onClick={saveDraft}>
            Save draft
          </button>
          <button
            type="button"
            className="btn btn-dark btn-sm"
            onClick={sendForSignature}
          >
            <Send size={15} /> Send for signature
          </button>
        </div>
      </div>

      <div className="page-heading prep-heading">
        <div>
          <div className="eyebrow">Prepare · {template.category}</div>
          <h1 className="page-title">
            {existingDraft ? "Pick up your draft." : "Make it yours."}
          </h1>
          <p className="page-subtitle">
            Fill in the blanks, add your signers, and send it out for signature.
            The preview on the right updates as you type.
          </p>
        </div>
        <span className="draft-pill">Draft · saved locally</span>
      </div>

      <div className="prepare-layout">
        <div className="config-panel">
          {errorCount > 0 && (
            <div className="form-alert" role="alert">
              <Info size={17} />
              <span>
                <strong>{errorCount} detail{errorCount === 1 ? "" : "s"} need attention.</strong>{" "}
                Check the highlighted fields below and try again.
              </span>
            </div>
          )}

          <section className="form-card">
            <div className="form-card-head">
              <div>
                <div className="form-step">01</div>
                <h2>Document name</h2>
              </div>
            </div>
            <label className="field-label" htmlFor="doc-title">
              Name this agreement
            </label>
            <input
              id="doc-title"
              className="input input-title"
              type="text"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                clearError("title");
              }}
              placeholder={template.defaultTitle}
              aria-invalid={Boolean(errors.title)}
              aria-describedby={errors.title ? "error-title" : undefined}
            />
            {errors.title && (
              <div className="field-error" id="error-title">
                {errors.title}
              </div>
            )}
            <div className="template-chip">
              <span
                className="doc-glyph doc-glyph-sm"
                style={{ background: template.tint, color: template.ink }}
              >
                <TemplateGlyph id={templateId} size={18} />
              </span>
              <div className="template-chip-copy">
                <strong>{template.name}</strong>
                <span>
                  {template.signerRoles.length} signers · {template.pages.length}{" "}
                  pages · {template.fields.length} fields
                </span>
              </div>
              <button
                type="button"
                className="text-link"
                onClick={() => go("/templates")}
              >
                Change
              </button>
            </div>
          </section>

          <section className="form-card">
            <div className="form-card-head">
              <div>
                <div className="form-step">02</div>
                <h2>Agreement details</h2>
              </div>
              <FileText size={19} className="form-card-icon" />
            </div>
            <p className="form-hint">
              These answers fill the blanks in the document. You can edit any
              field before sharing.
            </p>
            <div className="form-grid">
              {template.fields.map((field) => {
                const error = errors[`field:${field.key}`];
                const inputId = `field-${field.key}`;
                const shared = {
                  id: inputId,
                  value: fields[field.key] ?? "",
                  "aria-invalid": Boolean(error),
                  "aria-describedby": error ? `error-${field.key}` : field.help ? `help-${field.key}` : undefined,
                };
                return (
                  <div
                    className={cx("field", field.wide && "field-wide")}
                    key={field.key}
                  >
                    <label className="field-label" htmlFor={inputId}>
                      {field.label}
                      {field.required && <span className="req">*</span>}
                    </label>
                    {field.type === "textarea" ? (
                      <textarea
                        {...shared}
                        className="input textarea"
                        rows={3}
                        placeholder={field.placeholder}
                        onChange={(event) =>
                          updateField(field.key, event.target.value)
                        }
                      />
                    ) : field.type === "select" ? (
                      <select
                        {...shared}
                        className="input select"
                        onChange={(event) =>
                          updateField(field.key, event.target.value)
                        }
                      >
                        {(field.options ?? []).map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        {...shared}
                        className="input"
                        type={field.type === "number" ? "number" : field.type}
                        min={field.type === "number" ? 0 : undefined}
                        step={
                          field.type === "number"
                            ? field.key === "equityPercent"
                              ? "0.01"
                              : "1"
                            : undefined
                        }
                        placeholder={field.placeholder}
                        onChange={(event) =>
                          updateField(field.key, event.target.value)
                        }
                      />
                    )}
                    {field.help && !error && (
                      <div className="field-help" id={`help-${field.key}`}>
                        {field.help}
                      </div>
                    )}
                    {error && (
                      <div className="field-error" id={`error-${field.key}`}>
                        {error}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          <section className="form-card">
            <div className="form-card-head">
              <div>
                <div className="form-step">03</div>
                <h2>Signers</h2>
              </div>
              <Users size={19} className="form-card-icon" />
            </div>
            <p className="form-hint">
              Signers sign in order. DocuSlate does not send email — after this
              step you will get a private link to share with each signer.
            </p>

            <div className="signer-edit-list">
              {signers.map((signer, index) => {
                const nameError = errors[`signer-name:${signer.id}`];
                const emailError = errors[`signer-email:${signer.id}`];
                return (
                  <div className="signer-edit-card" key={signer.id}>
                    <div className="signer-edit-head">
                      <span className="role-number">{index + 1}</span>
                      <div className="signer-edit-title">
                        <strong>{signer.roleLabel}</strong>
                        <span>{signer.capacity}</span>
                      </div>
                      <span className="soft-pill">
                        Signs {index === 0 ? "1st" : index === 1 ? "2nd" : `${index + 1}th`}
                      </span>
                    </div>
                    <div className="signer-edit-grid">
                      <div className="field">
                        <label
                          className="field-label"
                          htmlFor={`signer-name-${signer.id}`}
                        >
                          Full name<span className="req">*</span>
                        </label>
                        <input
                          id={`signer-name-${signer.id}`}
                          className="input"
                          type="text"
                          value={signer.name}
                          onChange={(event) =>
                            updateSigner(signer.id, { name: event.target.value })
                          }
                          placeholder={
                            signer.roleKey === "company"
                              ? "Maya Chen"
                              : "Alex Rivera"
                          }
                          aria-invalid={Boolean(nameError)}
                        />
                        {nameError && <div className="field-error">{nameError}</div>}
                      </div>
                      <div className="field">
                        <label
                          className="field-label"
                          htmlFor={`signer-email-${signer.id}`}
                        >
                          Email<span className="req">*</span>
                        </label>
                        <input
                          id={`signer-email-${signer.id}`}
                          className="input"
                          type="email"
                          value={signer.email}
                          onChange={(event) =>
                            updateSigner(signer.id, { email: event.target.value })
                          }
                          placeholder={
                            signer.roleKey === "company"
                              ? "maya@company.com"
                              : "alex@example.com"
                          }
                          aria-invalid={Boolean(emailError)}
                        />
                        {emailError && <div className="field-error">{emailError}</div>}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="inline-note">
              <ShieldCheck size={16} />
              <span>
                The email is used on the signature certificate. No emails are sent
                from this app.
              </span>
            </div>
          </section>

          <section className="form-card">
            <div className="form-card-head">
              <div>
                <div className="form-step">04</div>
                <h2>Message to signers</h2>
              </div>
              <Mail size={19} className="form-card-icon" />
            </div>
            <p className="form-hint">
              Optional. Add a short note for context — it appears at the top of
              the signing room.
            </p>
            <label className="sr-only" htmlFor="signer-message">
              Message to signers
            </label>
            <textarea
              id="signer-message"
              className="input textarea"
              rows={3}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Hi Alex — please review and sign when you have a moment."
            />
          </section>

          <div className="form-actions">
            <button type="button" className="btn btn-outline" onClick={saveDraft}>
              Save as draft
            </button>
            <button
              type="button"
              className="btn btn-dark btn-lg"
              onClick={sendForSignature}
            >
              Send for signature <ArrowRight size={18} />
            </button>
          </div>

          <p className="legal-note">
            By sharing this document, you confirm it is accurate and that you have
            the authority to send it. Templates are not legal advice.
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
              fields={fields}
              signers={previewSigners}
            />
          </div>
        </div>
      </div>

      <Modal
        open={Boolean(sentEnvelope)}
        onClose={closeSentModal}
        eyebrow="Ready to sign"
        title="Your document is ready to share."
        size="md"
      >
        {sentEnvelope && firstSigner && (
          <div className="sent-modal">
            <div className="sent-mark">
              <CheckCircle2 size={26} />
            </div>
            <p className="sent-lead">
              <strong>{sentEnvelope.title}</strong> is saved on this device.
              DocuSlate does not send email, so copy the private signing link for{" "}
              <strong>{firstName(firstSigner.name)}</strong> and send it however
              you like.
            </p>

            <div className="share-box">
              <div className="share-box-label">
                <Link2 size={15} /> Signing link for {firstSigner.name}
              </div>
              <div className="share-row">
                <input
                  className="input share-input"
                  readOnly
                  value={shareLink}
                  onFocus={(event) => event.currentTarget.select()}
                  aria-label="Signing link"
                />
                <button
                  type="button"
                  className={cx("btn btn-sm", copied ? "btn-lime" : "btn-dark")}
                  onClick={handleCopyLink}
                >
                  {copied ? <Check size={15} /> : <Copy size={15} />}
                  {copied ? "Copied" : "Copy link"}
                </button>
              </div>
            </div>

            <ol className="sent-steps">
              <li>
                <span>1</span> Send this link to {firstName(firstSigner.name)}.
              </li>
              <li>
                <span>2</span> After they sign, the next signer's link is generated
                for you.
              </li>
              <li>
                <span>3</span> Print or save the completed document as a PDF with
                its audit certificate.
              </li>
            </ol>

            <div className="sent-note">
              <Info size={16} />
              <span>
                This app runs locally. The link carries a snapshot of the document,
                so it works without a server. For multiple signers, share links one
                at a time.
              </span>
            </div>

            <div className="sent-actions">
              <a
                className="btn btn-outline"
                href={shareLink}
                target="_blank"
                rel="noreferrer"
              >
                Preview signing room <ExternalLink size={15} />
              </a>
              <button
                type="button"
                className="btn btn-dark"
                onClick={closeSentModal}
              >
                Open document <ArrowRight size={16} />
              </button>
            </div>
            <p className="sent-foot">
              Sent {formatDateShort(sentEnvelope.sentAt)} ·{" "}
              {sentEnvelope.id.slice(0, 18)}
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}
