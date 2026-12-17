import { useEffect, useRef, useState } from "react";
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
  Info,
  Lock,
  PenLine,
  PencilLine,
  Printer,
  Send,
  Trash2,
  XCircle,
} from "lucide-react";
import { api, ApiRequestError } from "../api";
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
  firstName,
  formatDateShort,
  formatDateTime,
  getActiveSigner,
  getSignedCount,
  go,
  initials,
  lowerFirst,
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
  notify,
}: {
  id: string;
  notify: Notify;
}) {
  const {
    envelopes,
    upsertEnvelope,
    removeEnvelope,
    getEnvelope,
    config,
    signOut,
  } = useAppStore();
  const cachedRef = useRef<Envelope | undefined>(
    envelopes.find((item) => item.id === id),
  );
  const [doc, setDoc] = useState<Envelope | null>(cachedRef.current ?? null);
  const [loading, setLoading] = useState(!cachedRef.current);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [copiedKind, setCopiedKind] = useState<"sign" | null>(null);
  const [confirmAction, setConfirmAction] = useState<"void" | "delete" | null>(
    null,
  );
  const [busy, setBusy] = useState<"void" | "delete" | null>(null);

  useEffect(() => {
    let cancelled = false;
    getEnvelope(id)
      .then((fresh) => {
        if (cancelled) return;
        setDoc(fresh);
        setLoadError(null);
        setLoading(false);
      })
      .catch((error) => {
        if (cancelled) return;
        if (error instanceof ApiRequestError) {
          if (error.status === 401) {
            void signOut();
            return;
          }
          if (!cachedRef.current) {
            setLoadError(error.status === 404 ? "not_found" : error.message);
            setDoc(null);
          }
        } else if (!cachedRef.current) {
          setLoadError("We couldn't load this document. Check your connection and try again.");
          setDoc(null);
        }
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id, getEnvelope, signOut]);

  if (loading && !doc) {
    return (
      <div className="page document-detail-page">
        <div className="empty-state panel" role="status">
          <div className="empty-orb">
            <FileText size={24} />
          </div>
          <h2>Loading your document…</h2>
          <p>Fetching the latest status from your private workspace.</p>
        </div>
      </div>
    );
  }

  if (!doc) {
    const notFound = loadError === "not_found";
    return (
      <div className="page document-detail-page">
        <div className="empty-state panel">
          <div className="empty-orb">
            <FileText size={24} />
          </div>
          <h2>
            {notFound
              ? "We couldn't find that document."
              : "We couldn't load that document."}
          </h2>
          <p>
            {notFound
              ? "It may have been deleted, or it belongs to another account."
              : loadError ?? "Check your connection and try again."}
          </p>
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
  const signedCount = getSignedCount(envelope);
  const shareLink = activeSigner ? envelope.links?.[activeSigner.id] ?? "" : "";
  const emailMode = config?.emailMode ?? "off";
  const declinedSigner = envelope.signers.find(
    (signer) => signer.status === "declined",
  );
  const sortedAudit = [...envelope.audit].sort(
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

  function printDocument() {
    window.print();
  }

  async function voidDocument() {
    if (busy) return;
    setBusy("void");
    try {
      const response = await api.voidEnvelope(envelope.id);
      upsertEnvelope(response.envelope);
      setDoc(response.envelope);
      setConfirmAction(null);
      notify("Document voided.", "success");
    } catch (error) {
      if (error instanceof ApiRequestError) {
        if (error.status === 401) {
          await signOut();
          return;
        }
        notify(error.message, "danger");
      } else {
        notify("Could not void the document. Try again.", "danger");
      }
      setConfirmAction(null);
    } finally {
      setBusy(null);
    }
  }

  async function deleteDraft() {
    if (busy) return;
    setBusy("delete");
    try {
      await api.deleteEnvelope(envelope.id);
      removeEnvelope(envelope.id);
      setConfirmAction(null);
      notify("Draft deleted.");
      go("/documents");
    } catch (error) {
      if (error instanceof ApiRequestError) {
        if (error.status === 401) {
          await signOut();
          return;
        }
        notify(error.message, "danger");
      } else {
        notify("Could not delete the draft. Try again.", "danger");
      }
      setConfirmAction(null);
    } finally {
      setBusy(null);
    }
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
            <TemplateGlyph id={envelope.templateId} size={26} />
          </span>
          <div className="detail-header-copy">
            <div className="detail-header-tags">
              <StatusBadge envelope={envelope} />
              <span className="soft-pill">{template.name}</span>
            </div>
            <h1 className="detail-header-title">{envelope.title}</h1>
            <p className="detail-header-meta">
              Created {formatDateShort(envelope.createdAt)} ·{" "}
              {envelope.signers.length} signer
              {envelope.signers.length === 1 ? "" : "s"} · ID{" "}
              {envelope.id.slice(-8)}
            </p>
          </div>
        </div>

        <div className="detail-header-actions">
          {envelope.status === "completed" && (
            <button
              type="button"
              className="btn btn-dark btn-sm"
              onClick={printDocument}
            >
              <Printer size={15} /> Print / Save PDF
            </button>
          )}
          {envelope.status === "awaiting" && activeSigner && shareLink && (
            <button
              type="button"
              className="btn btn-dark btn-sm"
              onClick={copySigningLink}
            >
              {copiedKind === "sign" ? <Check size={15} /> : <Copy size={15} />}
              {copiedKind === "sign" ? "Copied" : "Copy signing link"}
            </button>
          )}
          {envelope.status === "draft" && (
            <button
              type="button"
              className="btn btn-dark btn-sm"
              onClick={() => go(preparePath(envelope.templateId, envelope.id))}
            >
              <PencilLine size={15} /> Continue editing
            </button>
          )}
          {(envelope.status === "declined" || envelope.status === "voided") && (
            <button
              type="button"
              className="btn btn-dark btn-sm"
              onClick={() =>
                go(
                  envelope.templateId === "custom"
                    ? "/build"
                    : `/prepare/${envelope.templateId}`,
                )
              }
            >
              Use template again <ArrowRight size={15} />
            </button>
          )}
        </div>
      </div>

      {(envelope.status === "voided" || envelope.status === "declined") && (
        <div className="detail-banner">
          {envelope.status === "voided" ? <Ban size={17} /> : <XCircle size={17} />}
          <span>
            {envelope.status === "voided"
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
              fields={envelope.fields}
              signers={envelope.signers}
              envelope={envelope}
            />
          </div>
        </section>

        <aside className="detail-side">
          {envelope.status === "awaiting" && activeSigner && (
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
              {emailMode === "live" ? (
                <p className="side-card-text">
                  We emailed the private signing link to{" "}
                  {firstName(activeSigner.name)} at {activeSigner.email}. You can
                  also copy the link below as a backup.
                </p>
              ) : emailMode === "console" ? (
                <p className="side-card-text">
                  Local dev: email is in console mode, so no real email was sent.
                  Copy this private link and send it to{" "}
                  {firstName(activeSigner.name)} directly.
                </p>
              ) : (
                <p className="side-card-text">
                  Automatic email is not set up on this server, so copy this private
                  link and send it to {firstName(activeSigner.name)} directly.
                </p>
              )}
              {shareLink ? (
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
              ) : (
                <div className="inline-note">
                  <Info size={15} />
                  <span>
                    The signing link is not available right now. Reload the page to
                    fetch it.
                  </span>
                </div>
              )}
              <div className="inline-note">
                <FilePenLine size={15} />
                <span>
                  One signer at a time.{" "}
                  {emailMode === "live"
                    ? `When ${firstName(activeSigner.name)} signs, DocuSlate emails the next signer automatically.`
                    : `After ${firstName(activeSigner.name)} signs, come back here to copy the link for the next signer.`}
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

          {envelope.status === "awaiting" && !activeSigner && (
            <div className="side-card">
              <div className="side-card-eyebrow">Awaiting signature</div>
              <h3 className="side-card-title">All signers are up to date.</h3>
              <p className="side-card-text">
                Reload this page if the status does not update.
              </p>
            </div>
          )}

          {envelope.status === "draft" && (
            <div className="side-card side-card-draft">
              <div className="side-card-eyebrow">Draft</div>
              <h3 className="side-card-title">Not shared yet.</h3>
              <p className="side-card-text">
                Keep filling in the details, then send it for signature. Drafts are
                only visible in your private workspace.
              </p>
              <button
                type="button"
                className="btn btn-dark btn-full"
                onClick={() => go(preparePath(envelope.templateId, envelope.id))}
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

          {envelope.status === "completed" && (
            <div className="side-card side-card-done">
              <div className="done-mark">
                <CheckCircle2 size={28} />
              </div>
              <div className="side-card-eyebrow">Complete</div>
              <h3 className="side-card-title">Signed by everyone.</h3>
              <p className="side-card-text">
                Completed {formatDateTime(envelope.completedAt)}. The signed copy and
                its audit trail are stored in your private workspace. Print or save
                a PDF with all signatures and the certificate of completion.
              </p>
              <button
                type="button"
                className="btn btn-dark btn-full"
                onClick={printDocument}
              >
                <Printer size={16} /> Print / Save PDF
              </button>
            </div>
          )}

          {envelope.status === "declined" && (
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
                onClick={() =>
                  go(
                    envelope.templateId === "custom"
                      ? "/build"
                      : `/prepare/${envelope.templateId}`,
                  )
                }
              >
                Use template again <ArrowRight size={15} />
              </button>
            </div>
          )}

          {envelope.status === "voided" && (
            <div className="side-card side-card-draft">
              <div className="side-card-eyebrow">Voided</div>
              <h3 className="side-card-title">This document is void.</h3>
              <p className="side-card-text">
                Voided {formatDateTime(envelope.voidedAt)}. Signing links for this
                document no longer work. Start a fresh copy if you still need
                signatures.
              </p>
              <button
                type="button"
                className="btn btn-dark btn-full"
                onClick={() =>
                  go(
                    envelope.templateId === "custom"
                      ? "/build"
                      : `/prepare/${envelope.templateId}`,
                  )
                }
              >
                Use template again <ArrowRight size={15} />
              </button>
            </div>
          )}

          <div className="side-card">
            <div className="side-card-head">
              <h3>Signers</h3>
              <span className="side-card-count">
                {signedCount} of {envelope.signers.length} signed
              </span>
            </div>
            {envelope.signers.length === 0 ? (
              <p className="side-card-text">No signers have been added yet.</p>
            ) : (
              <div className="detail-signer-list">
                {envelope.signers.map((signer, index) => {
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
                            envelope.status === "awaiting" && (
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
              <span className="side-card-count">
                {envelope.audit.length} events
              </span>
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
                      <span
                        className="timeline-meta"
                        title={formatDateTime(event.at)}
                      >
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
                Stored with this document in your private workspace. Completed
                documents include this trail when printed.
              </span>
            </div>
          </div>
        </aside>
      </div>

      <Modal
        open={confirmAction !== null}
        onClose={() => {
          if (!busy) setConfirmAction(null);
        }}
        eyebrow="Please confirm"
        title={
          confirmAction === "void"
            ? "Void this document?"
            : "Delete this draft?"
        }
        size="sm"
      >
        <p className="confirm-text">
          {confirmAction === "void"
            ? "Voiding stops the signing process. Any signing link already shared will no longer work, and this cannot be undone."
            : "This draft will be permanently removed from your workspace. This cannot be undone."}
        </p>
        <div className="confirm-actions">
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => setConfirmAction(null)}
            disabled={busy !== null}
          >
            {confirmAction === "void" ? "Keep document" : "Keep draft"}
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={confirmAction === "void" ? voidDocument : deleteDraft}
            disabled={busy !== null}
          >
            {confirmAction === "void" ? (
              <>
                <Ban size={16} /> {busy === "void" ? "Voiding…" : "Void document"}
              </>
            ) : (
              <>
                <Trash2 size={16} />{" "}
                {busy === "delete" ? "Deleting…" : "Delete draft"}
              </>
            )}
          </button>
        </div>
      </Modal>

      {envelope.status === "completed" && <PrintPortal envelope={envelope} />}
    </div>
  );
}
