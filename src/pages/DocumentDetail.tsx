import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Ban,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  FilePenLine,
  FileText,
  Link2,
  Lock,
  PenLine,
  PencilLine,
  Printer,
  Send,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  DocumentPaper,
  PrintPortal,
  SignatureDisplay,
} from "../components/DocumentPaper";
import { Modal } from "../components/Modal";
import { StatusBadge } from "../components/StatusBadge";
import { TemplateGlyph } from "../components/TemplateGlyph";
import { useAppStore } from "../store";
import type { AuditType, Envelope, Notify } from "../types";
import {
  avatarColor,
  copyText,
  cx,
  decodeEnvelopePayload,
  firstName,
  formatDateShort,
  formatDateTime,
  getActiveSigner,
  getSignedCount,
  go,
  initials,
  lowerFirst,
  makeAudit,
  makeDocumentLink,
  makeSignLink,
  preparePath,
  relativeTime,
  templateFor,
} from "../utils";

const AUDIT_ICONS: Record<AuditType, typeof PenLine> = {
  created: FilePenLine,
  sent: Send,
  viewed: Eye,
  signed: PenLine,
  completed: CheckCircle2,
  declined: Ban,
  voided: Ban,
};

export function DocumentDetailPage({
  id,
  query,
  notify,
}: {
  id: string;
  query: URLSearchParams;
  notify: Notify;
}) {
  const { envelopes, upsertEnvelope, removeEnvelope } = useAppStore();
  const [copiedKind, setCopiedKind] = useState<"sign" | "copy" | null>(null);
  const [confirmAction, setConfirmAction] = useState<"void" | "delete" | null>(
    null,
  );

  const incoming = useMemo(() => {
    const payload = decodeEnvelopePayload(query.get("d"));
    if (!payload || payload.envelope.id !== id) return null;
    return payload.envelope;
  }, [id, query]);

  useEffect(() => {
    const snap = incoming;
    if (!snap) return;
    const current = envelopes.find((item) => item.id === id);
    if (
      !current ||
      new Date(snap.updatedAt).getTime() > new Date(current.updatedAt).getTime()
    ) {
      upsertEnvelope(snap);
    }
    // Only react to a new incoming snapshot or document id.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incoming, id, upsertEnvelope]);

  const local = envelopes.find((envelope) => envelope.id === id);
  const doc: Envelope | undefined =
    local && incoming && incoming.id === id
      ? new Date(incoming.updatedAt).getTime() > new Date(local.updatedAt).getTime()
        ? incoming
        : local
      : local ?? incoming ?? undefined;

  if (!doc) {
    return (
      <div className="page">
        <div className="empty-state panel">
          <div className="empty-orb">
            <FileText size={24} />
          </div>
          <h2>We couldn't find that document.</h2>
          <p>It may have been deleted, or the link is incomplete.</p>
          <button
            type="button"
            className="btn btn-dark"
            onClick={() => go("/documents")}
          >
            Back to documents
          </button>
        </div>
      </div>
    );
  }

  const envelope: Envelope = doc;
  const template = templateFor(envelope);
  const activeSigner = getActiveSigner(envelope);
  const signedCount = getSignedCount(doc);
  const shareLink = activeSigner ? makeSignLink(doc, activeSigner.id) : "";
  const declinedSigner = doc.signers.find((signer) => signer.status === "declined");
  const sortedAudit = [...doc.audit].sort(
    (a, b) => new Date(b.at).getTime() - new Date(a.at).getTime(),
  );

  async function copySigningLink() {
    if (!shareLink) return;
    const ok = await copyText(shareLink);
    if (ok) {
      setCopiedKind("sign");
      notify("Signing link copied.", "success");
      window.setTimeout(() => setCopiedKind(null), 2200);
    } else {
      notify("Could not copy automatically. Select the link instead.", "danger");
    }
  }

  async function copyDocumentLink() {
    const ok = await copyText(makeDocumentLink(envelope));
    if (ok) {
      setCopiedKind("copy");
      notify("Copy link copied.", "success");
      window.setTimeout(() => setCopiedKind(null), 2200);
    } else {
      notify("Could not copy automatically.", "danger");
    }
  }

  function printDocument() {
    window.print();
  }

  function voidDocument() {
    const now = new Date().toISOString();
    const updated: Envelope = {
      ...envelope,
      status: "voided",
      voidedAt: now,
      updatedAt: now,
      audit: [
        ...envelope.audit,
        makeAudit(
          "voided",
          "You",
          "Voided the document before all signatures were collected.",
        ),
      ],
    };
    upsertEnvelope(updated);
    setConfirmAction(null);
    notify("Document voided.", "success");
  }

  function deleteDraft() {
    removeEnvelope(envelope.id);
    setConfirmAction(null);
    notify("Draft deleted.");
    go("/documents");
  }

  return (
    <div className="page document-detail-page">
      <div className="detail-back-row">
        <button
          type="button"
          className="back-link"
          onClick={() => go("/documents")}
        >
          <ArrowLeft size={16} /> All documents
        </button>
      </div>

      <div className="detail-header panel">
        <div className="detail-header-main">
          <span
            className="doc-glyph doc-glyph-lg"
            style={{ background: template.tint, color: template.ink }}
          >
            <TemplateGlyph id={doc.templateId} size={26} />
          </span>
          <div className="detail-header-copy">
            <div className="detail-header-tags">
              <StatusBadge envelope={doc} />
              <span className="soft-pill">{template.name}</span>
            </div>
            <h1 className="detail-header-title">{doc.title}</h1>
            <p className="detail-header-meta">
              Created {formatDateShort(doc.createdAt)} · {doc.signers.length}{" "}
              signer{doc.signers.length === 1 ? "" : "s"} · ID{" "}
              {doc.id.slice(-8)}
            </p>
          </div>
        </div>

        <div className="detail-header-actions">
          {doc.status === "completed" && (
            <>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={copyDocumentLink}
              >
                {copiedKind === "copy" ? <Check size={15} /> : <Link2 size={15} />}
                {copiedKind === "copy" ? "Copied" : "Copy link"}
              </button>
              <button
                type="button"
                className="btn btn-dark btn-sm"
                onClick={printDocument}
              >
                <Printer size={15} /> Print / Save PDF
              </button>
            </>
          )}
          {doc.status === "awaiting" && activeSigner && (
            <button
              type="button"
              className="btn btn-dark btn-sm"
              onClick={copySigningLink}
            >
              {copiedKind === "sign" ? <Check size={15} /> : <Copy size={15} />}
              {copiedKind === "sign" ? "Copied" : "Copy signing link"}
            </button>
          )}
          {doc.status === "draft" && (
            <button
              type="button"
              className="btn btn-dark btn-sm"
              onClick={() => go(preparePath(doc.templateId, doc.id))}
            >
              <PencilLine size={15} /> Continue editing
            </button>
          )}
          {(doc.status === "declined" || doc.status === "voided") && (
            <button
              type="button"
              className="btn btn-dark btn-sm"
              onClick={() => go(`/prepare/${doc.templateId}`)}
            >
              Use template again <ArrowRight size={15} />
            </button>
          )}
        </div>
      </div>

      {(doc.status === "voided" || doc.status === "declined") && (
        <div className="detail-banner">
          {doc.status === "voided" ? <Ban size={17} /> : <XCircle size={17} />}
          <span>
            {doc.status === "voided"
              ? "This document was voided and can no longer be signed."
              : `${declinedSigner?.name || "A signer"} declined to sign this document.`}
          </span>
        </div>
      )}

      <div className="doc-detail-grid">
        <section className="document-view">
          <div className="preview-topbar">
            <span className="preview-label">
              <FileText size={15} /> Agreement
            </span>
            <span className="preview-pages">
              {template.pages.length} page{template.pages.length === 1 ? "" : "s"} ·
              audit trail attached
            </span>
          </div>
          <div className="paper-viewport">
            <DocumentPaper
              template={template}
              fields={doc.fields}
              signers={doc.signers}
              envelope={doc}
            />
          </div>
        </section>

        <aside className="detail-side">
          {doc.status === "awaiting" && activeSigner && (
            <div className="side-card side-card-share">
              <div className="side-card-eyebrow">
                <span className="pulse-dot" /> Next to sign
              </div>
              <div className="share-signer">
                <span
                  className="avatar avatar-md"
                  style={avatarColor(activeSigner.name || activeSigner.email)}
                >
                  {initials(activeSigner.name || activeSigner.email)}
                </span>
                <div>
                  <strong>{activeSigner.name}</strong>
                  <span>{activeSigner.email}</span>
                  <small>{activeSigner.capacity}</small>
                </div>
              </div>
              <p className="side-card-text">
                Copy this private link and send it to {firstName(activeSigner.name)}.
                DocuSlate runs in your browser and does not send email for you.
              </p>
              <div className="share-box compact">
                <div className="share-box-label">
                  <Lock size={14} /> Private signing link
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
                    className={cx(
                      "btn btn-sm",
                      copiedKind === "sign" ? "btn-lime" : "btn-dark",
                    )}
                    onClick={copySigningLink}
                  >
                    {copiedKind === "sign" ? (
                      <Check size={15} />
                    ) : (
                      <Copy size={15} />
                    )}
                    {copiedKind === "sign" ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>
              <div className="inline-note">
                <FilePenLine size={15} />
                <span>
                  One signer at a time. After {firstName(activeSigner.name)} signs,
                  come back here to copy the link for the next signer.
                </span>
              </div>
              <button
                type="button"
                className="btn btn-danger-ghost btn-full btn-sm"
                onClick={() => setConfirmAction("void")}
              >
                <Ban size={15} /> Void document
              </button>
            </div>
          )}

          {doc.status === "awaiting" && !activeSigner && (
            <div className="side-card">
              <div className="side-card-eyebrow">Awaiting signature</div>
              <h3 className="side-card-title">All signers are up to date.</h3>
              <p className="side-card-text">
                Refresh this page if the status does not update.
              </p>
            </div>
          )}

          {doc.status === "draft" && (
            <div className="side-card side-card-draft">
              <div className="side-card-eyebrow">Draft</div>
              <h3 className="side-card-title">Not shared yet.</h3>
              <p className="side-card-text">
                Keep filling in the details, then send it for signature. Nothing
                leaves this browser.
              </p>
              <button
                type="button"
                className="btn btn-dark btn-full"
                onClick={() => go(preparePath(doc.templateId, doc.id))}
              >
                <PencilLine size={16} /> Continue editing
              </button>
              <button
                type="button"
                className="btn btn-danger-ghost btn-full btn-sm"
                onClick={() => setConfirmAction("delete")}
              >
                <Trash2 size={15} /> Delete draft
              </button>
            </div>
          )}

          {doc.status === "completed" && (
            <div className="side-card side-card-done">
              <div className="done-mark">
                <CheckCircle2 size={28} />
              </div>
              <div className="side-card-eyebrow">Complete</div>
              <h3 className="side-card-title">Signed by everyone.</h3>
              <p className="side-card-text">
                Completed {formatDateTime(doc.completedAt)}. Print or save a PDF
                with all signatures and the certificate of completion.
              </p>
              <button
                type="button"
                className="btn btn-dark btn-full"
                onClick={printDocument}
              >
                <Printer size={16} /> Print / Save PDF
              </button>
              <button
                type="button"
                className="btn btn-outline btn-full btn-sm"
                onClick={copyDocumentLink}
              >
                {copiedKind === "copy" ? <Check size={15} /> : <Link2 size={15} />}
                {copiedKind === "copy" ? "Copy link copied" : "Copy link to this signed copy"}
              </button>
            </div>
          )}

          {doc.status === "declined" && (
            <div className="side-card side-card-declined">
              <div className="side-card-eyebrow">Declined</div>
              <h3 className="side-card-title">
                {declinedSigner?.name || "A signer"} declined to sign.
              </h3>
              <p className="side-card-text">
                {declinedSigner?.declineReason
                  ? `Reason given: “${declinedSigner.declineReason}”`
                  : "No reason was provided."}{" "}
                You can start a fresh copy from the same template.
              </p>
              <button
                type="button"
                className="btn btn-dark btn-full"
                onClick={() => go(`/prepare/${doc.templateId}`)}
              >
                Use template again <ArrowRight size={15} />
              </button>
            </div>
          )}

          {doc.status === "voided" && (
            <div className="side-card side-card-draft">
              <div className="side-card-eyebrow">Voided</div>
              <h3 className="side-card-title">This document is void.</h3>
              <p className="side-card-text">
                Voided {formatDateTime(doc.voidedAt)}. Signing links for this
                document no longer work. Start a fresh copy if you still need
                signatures.
              </p>
              <button
                type="button"
                className="btn btn-dark btn-full"
                onClick={() => go(`/prepare/${doc.templateId}`)}
              >
                Use template again <ArrowRight size={15} />
              </button>
            </div>
          )}

          <div className="side-card">
            <div className="side-card-head">
              <h3>Signers</h3>
              <span className="side-card-count">
                {signedCount} of {doc.signers.length} signed
              </span>
            </div>
            {doc.signers.length === 0 ? (
              <p className="side-card-text">No signers have been added yet.</p>
            ) : (
              <div className="detail-signer-list">
                {doc.signers.map((signer, index) => {
                  const isActive = activeSigner?.id === signer.id;
                  return (
                    <div
                      className={cx(
                        "detail-signer",
                        isActive && "detail-signer-active",
                      )}
                      key={signer.id}
                    >
                      <span
                        className="avatar avatar-md"
                        style={avatarColor(signer.name || signer.email)}
                      >
                        {initials(signer.name || signer.email)}
                      </span>
                      <div className="detail-signer-copy">
                        <div className="detail-signer-top">
                          <strong>{signer.name || "Unassigned signer"}</strong>
                          {signer.status === "signed" && (
                            <span className="signer-state state-signed">
                              Signed
                            </span>
                          )}
                          {signer.status === "declined" && (
                            <span className="signer-state state-declined">
                              Declined
                            </span>
                          )}
                          {signer.status === "pending" && isActive && (
                            <span className="signer-state state-next">Up next</span>
                          )}
                          {signer.status === "pending" &&
                            !isActive &&
                            doc.status === "awaiting" && (
                              <span className="signer-state state-waiting">
                                Waiting · #{index + 1}
                              </span>
                            )}
                        </div>
                        <span className="detail-signer-email">
                          {signer.email || "No email yet"}
                        </span>
                        <span className="detail-signer-role">
                          {signer.capacity}
                        </span>
                        {signer.status === "signed" && signer.signature && (
                          <div className="signer-signed">
                            <SignatureDisplay signer={signer} />
                            <span>
                              Signed {formatDateTime(signer.signedAt)}
                            </span>
                          </div>
                        )}
                        {signer.status === "declined" && signer.declinedAt && (
                          <span className="detail-signer-email">
                            Declined {formatDateTime(signer.declinedAt)}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="side-card">
            <div className="side-card-head">
              <h3>Audit trail</h3>
              <span className="side-card-count">{doc.audit.length} events</span>
            </div>
            <div className="audit-timeline">
              {sortedAudit.map((event) => {
                const Icon = AUDIT_ICONS[event.type];
                return (
                  <div className="audit-row" key={event.id}>
                    <span className={`timeline-icon audit-${event.type}`}>
                      <Icon size={15} />
                    </span>
                    <div className="audit-copy">
                      <span className="timeline-text">
                        <strong>{event.actor}</strong> {lowerFirst(event.detail)}
                      </span>
                      <span className="timeline-meta" title={formatDateTime(event.at)}>
                        {relativeTime(event.at)} · {formatDateTime(event.at)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="inline-note">
              <Lock size={15} />
              <span>
                Stored with this document in your browser. Completed documents
                include this trail when printed.
              </span>
            </div>
          </div>
        </aside>
      </div>

      <Modal
        open={confirmAction !== null}
        onClose={() => setConfirmAction(null)}
        eyebrow="Please confirm"
        title={
          confirmAction === "void" ? "Void this document?" : "Delete this draft?"
        }
        size="sm"
      >
        <p className="confirm-text">
          {confirmAction === "void"
            ? "Voiding stops the signing process. Any signing link already shared will no longer work, and this cannot be undone."
            : "This draft will be removed from this browser. This cannot be undone."}
        </p>
        <div className="confirm-actions">
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => setConfirmAction(null)}
          >
            {confirmAction === "void" ? "Keep document" : "Keep draft"}
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={confirmAction === "void" ? voidDocument : deleteDraft}
          >
            {confirmAction === "void" ? (
              <>
                <Ban size={16} /> Void document
              </>
            ) : (
              <>
                <Trash2 size={16} /> Delete draft
              </>
            )}
          </button>
        </div>
      </Modal>

      {doc.status === "completed" && <PrintPortal envelope={doc} />}
    </div>
  );
}
