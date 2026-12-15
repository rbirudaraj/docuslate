import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Ban,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Info,
  Link2,
  Lock,
  MessageSquareText,
  PenLine,
  PenTool,
  Printer,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Type,
  XCircle,
} from "lucide-react";
import { Brand } from "../components/Brand";
import { DocumentPaper, PrintPortal } from "../components/DocumentPaper";
import { Modal } from "../components/Modal";
import { SignaturePad, type SignaturePadHandle } from "../components/SignaturePad";
import { useAppStore } from "../store";
import type { Envelope, Notify, Signature, Signer } from "../types";
import {
  avatarColor,
  copyText,
  cx,
  decodeEnvelopePayload,
  firstName,
  formatDateTime,
  getSignedCount,
  go,
  initials,
  makeAudit,
  makeDocumentLink,
  makeSignLink,
  templateFor,
} from "../utils";

type Stage = "review" | "sign" | "done" | "declined" | "unavailable";

function initialStageFor(
  envelope: Envelope | undefined,
  signer: Signer | undefined,
): Stage {
  if (!envelope || !signer) return "unavailable";
  if (signer.status === "signed") return "done";
  if (signer.status === "declined") return "declined";
  if (envelope.status === "awaiting") return "review";
  return "unavailable";
}

function newer(a: Envelope, b: Envelope | undefined): boolean {
  if (!b) return true;
  return new Date(a.updatedAt).getTime() > new Date(b.updatedAt).getTime();
}

export function SignPage({
  envelopeId,
  signerId,
  query,
  notify,
}: {
  envelopeId: string;
  signerId: string;
  query: URLSearchParams;
  notify: Notify;
}) {
  const { envelopes, upsertEnvelope } = useAppStore();
  const padRef = useRef<SignaturePadHandle>(null);
  const recordedView = useRef(false);

  const payload = useMemo(() => decodeEnvelopePayload(query.get("d")), [query]);
  const snapshotEnv: Envelope | null =
    payload && payload.envelope.id === envelopeId ? payload.envelope : null;
  const localEnv = envelopes.find((item) => item.id === envelopeId);
  const resolvedDoc: Envelope | undefined =
    localEnv && snapshotEnv
      ? newer(snapshotEnv, localEnv)
        ? snapshotEnv
        : localEnv
      : localEnv ?? snapshotEnv ?? undefined;
  const resolvedSigner = resolvedDoc?.signers.find(
    (item) => item.id === signerId,
  );

  const [stage, setStage] = useState<Stage>(() =>
    initialStageFor(resolvedDoc, resolvedSigner),
  );
  const [signedEnvelope, setSignedEnvelope] = useState<Envelope | null>(null);
  const [eConsent, setEConsent] = useState(false);
  const [sigMode, setSigMode] = useState<"draw" | "type">("draw");
  const [drawn, setDrawn] = useState("");
  const [typedName, setTypedName] = useState("");
  const [signConsent, setSignConsent] = useState(false);
  const [declineOpen, setDeclineOpen] = useState(false);
  const [declineReason, setDeclineReason] = useState("");
  const [copied, setCopied] = useState<"next" | "sender" | null>(null);

  // Log the first open of the signing room for this signer.
  useEffect(() => {
    if (recordedView.current) return;
    if (!resolvedDoc || !resolvedSigner) return;
    if (resolvedDoc.status !== "awaiting" || resolvedSigner.status !== "pending") {
      return;
    }
    recordedView.current = true;
    const alreadyViewed = resolvedDoc.audit.some(
      (event) => event.type === "viewed" && event.signerId === signerId,
    );
    if (alreadyViewed) return;
    const now = new Date().toISOString();
    upsertEnvelope({
      ...resolvedDoc,
      updatedAt: now,
      audit: [
        ...resolvedDoc.audit,
        makeAudit(
          "viewed",
          resolvedSigner.name,
          "Opened the signing room.",
          resolvedSigner.id,
        ),
      ],
    });
    // This should run once per opened signing link.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [envelopeId, signerId]);

  const doc = signedEnvelope ?? resolvedDoc;
  const signer = doc?.signers.find((item) => item.id === signerId);

  if (!doc || !signer) {
    return (
      <div className="sign-shell">
        <SignTopBar />
        <div className="sign-missing">
          <div className="done-card">
            <div className="done-icon danger">
              <XCircle size={32} />
            </div>
            <div className="eyebrow">Signing link</div>
            <h1 className="done-title">This signing link is not valid.</h1>
            <p className="done-text">
              The link may be incomplete, or the document was created in a
              different browser. Ask the sender for a fresh link.
            </p>
            <button
              type="button"
              className="btn btn-dark"
              onClick={() => go("/")}
            >
              Go to DocuSlate
            </button>
          </div>
        </div>
      </div>
    );
  }

  const envelope: Envelope = doc;
  const currentSigner: Signer = signer;
  const template = templateFor(envelope);
  const allSigned = envelope.signers.every((item) => item.status === "signed");
  const remainingSigner = doc.signers.find((item) => item.status === "pending");
  const nextLink = remainingSigner ? makeSignLink(doc, remainingSigner.id) : "";
  const completedLink = makeDocumentLink(doc);

  const hasSignature =
    sigMode === "draw" ? Boolean(drawn) : Boolean(typedName.trim());

  function switchMode(next: "draw" | "type") {
    if (next === sigMode) return;
    setSigMode(next);
    setDrawn("");
    setTypedName("");
    padRef.current?.clear();
  }

  function signDocument() {
    if (!hasSignature || !signConsent) return;
    const now = new Date().toISOString();
    const signature: Signature =
      sigMode === "draw"
        ? { type: "draw", value: drawn, signedAt: now }
        : {
            type: "type",
            value: typedName.trim(),
            font: "caveat",
            signedAt: now,
          };

    const nextSigners: Signer[] = envelope.signers.map((item) =>
      item.id === currentSigner.id
        ? { ...item, status: "signed", signedAt: now, signature }
        : item,
    );
    const everyoneSigned = nextSigners.every(
      (item) => item.status === "signed",
    );
    const audit = [
      ...envelope.audit,
      makeAudit(
        "signed",
        currentSigner.name,
        `Signed electronically as ${currentSigner.capacity}.`,
        currentSigner.id,
      ),
    ];
    if (everyoneSigned) {
      audit.push(
        makeAudit(
          "completed",
          "DocuSlate",
          "All parties signed. The agreement is complete.",
        ),
      );
    }

    const updated: Envelope = {
      ...envelope,
      signers: nextSigners,
      status: everyoneSigned ? "completed" : "awaiting",
      completedAt: everyoneSigned ? now : undefined,
      updatedAt: now,
      audit,
    };
    upsertEnvelope(updated);
    setSignedEnvelope(updated);
    setStage("done");
    setCopied(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function declineDocument() {
    const now = new Date().toISOString();
    const reason = declineReason.trim();
    const updated: Envelope = {
      ...envelope,
      status: "declined",
      updatedAt: now,
      signers: envelope.signers.map((item) =>
        item.id === currentSigner.id
          ? {
              ...item,
              status: "declined",
              declinedAt: now,
              declineReason: reason || undefined,
            }
          : item,
      ),
      audit: [
        ...envelope.audit,
        makeAudit(
          "declined",
          currentSigner.name,
          reason
            ? `Declined to sign. Reason: ${reason}`
            : "Declined to sign.",
          currentSigner.id,
        ),
      ],
    };
    upsertEnvelope(updated);
    setSignedEnvelope(updated);
    setDeclineOpen(false);
    setStage("declined");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function copyLink(kind: "next" | "sender", link: string, message: string) {
    const ok = await copyText(link);
    if (ok) {
      setCopied(kind);
      notify(message, "success");
      window.setTimeout(() => setCopied(null), 2400);
    } else {
      notify("Could not copy automatically. Select the link and copy it.", "danger");
    }
  }

  // ---------- Unavailable ----------
  if (stage === "unavailable") {
    let reason =
      "This signing request is no longer active. Ask the sender for a fresh link.";
    if (doc.status === "voided") {
      reason = "The sender voided this document. It can no longer be signed.";
    } else if (doc.status === "declined") {
      reason = "Another signer declined this document, so the signing request has closed.";
    } else if (doc.status === "completed") {
      reason = "This document is already complete and signed.";
    } else if (doc.status === "draft") {
      reason = "The sender has not shared this document for signature yet.";
    }
    return (
      <div className="sign-shell">
        <SignTopBar signer={signer} />
        <div className="sign-missing">
          <div className="done-card">
            <div className="done-icon danger">
              <Ban size={30} />
            </div>
            <div className="eyebrow">Signing link closed</div>
            <h1 className="done-title">This request is no longer active.</h1>
            <p className="done-text">{reason}</p>
            <button
              type="button"
              className="btn btn-dark"
              onClick={() => go("/")}
            >
              Go to DocuSlate
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ---------- Declined ----------
  if (stage === "declined") {
    return (
      <div className="sign-shell">
        <SignTopBar signer={signer} />
        <div className="sign-missing">
          <div className="done-card done-card-declined">
            <div className="done-icon danger">
              <XCircle size={32} />
            </div>
            <div className="eyebrow">Response recorded</div>
            <h1 className="done-title">You declined to sign.</h1>
            <p className="done-text">
              Your response has been added to the audit trail for{" "}
              <strong>{doc.title}</strong>. The sender can see that you declined.
            </p>
            <div className="done-actions single">
              <button
                type="button"
                className="btn btn-dark"
                onClick={() => go("/")}
              >
                Back to DocuSlate
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ---------- Done ----------
  if (stage === "done") {
    return (
      <div className="sign-shell">
        <SignTopBar signer={signer} />
        <main className="sign-done">
          <div className="done-card">
            <div className="done-sparkles" aria-hidden="true">
              <Sparkles size={18} />
              <Sparkles size={13} />
              <Sparkles size={15} />
            </div>
            <div className="done-icon">
              <CheckCircle2 size={34} />
            </div>
            <div className="eyebrow">
              Signed · {formatDateTime(signer.signedAt)}
            </div>
            <h1 className="done-title">
              {allSigned
                ? "You're all set. Everyone has signed."
                : `You're all set, ${firstName(signer.name)}.`}
            </h1>
            <p className="done-text">
              Your signature was added to <strong>{doc.title}</strong> as{" "}
              {signer.capacity}.
            </p>

            {allSigned ? (
              <>
                <div className="done-banner done-banner-success">
                  <CheckCircle2 size={20} />
                  <div>
                    <strong>Agreement complete</strong>
                    <span>
                      All {doc.signers.length} signers have signed. Print or save
                      the signed copy with its certificate of completion.
                    </span>
                  </div>
                </div>
                <div className="done-actions">
                  <button
                    type="button"
                    className="btn btn-dark btn-lg"
                    onClick={() => window.print()}
                  >
                    <Printer size={17} /> Print / Save PDF
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-lg"
                    onClick={() =>
                      copyLink(
                        "sender",
                        completedLink,
                        "Completed copy link copied.",
                      )
                    }
                  >
                    {copied === "sender" ? (
                      <Check size={17} />
                    ) : (
                      <Link2 size={17} />
                    )}
                    {copied === "sender"
                      ? "Copied"
                      : "Copy link for the sender"}
                  </button>
                </div>
                <p className="done-helper">
                  Send that copy link back to the sender so their local copy shows
                  the completed document and signatures.
                </p>
              </>
            ) : remainingSigner ? (
              <>
                <div className="done-next">
                  <div className="side-card-eyebrow">
                    <span className="pulse-dot" /> Up next
                  </div>
                  <div className="share-signer">
                    <span
                      className="avatar avatar-md"
                      style={avatarColor(
                        remainingSigner.name || remainingSigner.email,
                      )}
                    >
                      {initials(remainingSigner.name || remainingSigner.email)}
                    </span>
                    <div>
                      <strong>{remainingSigner.name}</strong>
                      <span>{remainingSigner.email}</span>
                      <small>{remainingSigner.capacity}</small>
                    </div>
                  </div>
                  <p className="side-card-text">
                    Your part is done. Send the next private signing link to{" "}
                    {firstName(remainingSigner.name)} to keep the document moving.
                  </p>
                  <div className="share-box compact">
                    <div className="share-box-label">
                      <Lock size={14} /> Next signing link for{" "}
                      {remainingSigner.name}
                    </div>
                    <div className="share-row">
                      <input
                        className="input share-input"
                        readOnly
                        value={nextLink}
                        onFocus={(event) => event.currentTarget.select()}
                        aria-label="Next signing link"
                      />
                      <button
                        type="button"
                        className={cx(
                          "btn btn-sm",
                          copied === "next" ? "btn-lime" : "btn-dark",
                        )}
                        onClick={() =>
                          copyLink(
                            "next",
                            nextLink,
                            "Next signing link copied.",
                          )
                        }
                      >
                        {copied === "next" ? (
                          <Check size={15} />
                        ) : (
                          <Copy size={15} />
                        )}
                        {copied === "next" ? "Copied" : "Copy"}
                      </button>
                    </div>
                  </div>
                </div>
                <div className="done-actions">
                  <button
                    type="button"
                    className="btn btn-outline btn-lg"
                    onClick={() =>
                      copyLink(
                        "sender",
                        completedLink,
                        "Updated copy link copied.",
                      )
                    }
                  >
                    {copied === "sender" ? (
                      <Check size={17} />
                    ) : (
                      <Link2 size={17} />
                    )}
                    {copied === "sender"
                      ? "Copied"
                      : "Copy updated copy for the sender"}
                  </button>
                </div>
                <p className="done-helper">
                  Send that link back to the sender so their local copy shows your
                  signature. The document becomes complete after every signer has
                  signed.
                </p>
              </>
            ) : (
              <div className="done-banner">
                <Info size={20} />
                <div>
                  <strong>Step recorded</strong>
                  <span>Your signature is saved in the document's audit trail.</span>
                </div>
              </div>
            )}

            <p className="done-foot">
              <ShieldCheck size={14} /> A record of this signature is stored in
              the document's audit trail.
            </p>
          </div>
        </main>
        {doc.status === "completed" && <PrintPortal envelope={doc} />}
      </div>
    );
  }

  // ---------- Review or sign ----------
  const isReview = stage === "review";
  const signedSoFar = getSignedCount(doc);

  return (
    <div className="sign-shell">
      <SignTopBar signer={signer} />

      <div className="sign-progress">
        <div className="sign-progress-inner">
          <button
            type="button"
            className={cx("sign-step", isReview && "sign-step-active")}
            onClick={() => {
              if (!isReview) setStage("review");
            }}
          >
            <span>1</span> Review
          </button>
          <span className="sign-step-line" aria-hidden="true" />
          <div className={cx("sign-step", !isReview && "sign-step-active")}>
            <span>2</span> Sign
          </div>
          <div className="sign-progress-meta">
            {signedSoFar} of {doc.signers.length} signatures in
          </div>
        </div>
      </div>

      <div className="sign-layout">
        <div className="sign-doc-column">
          <div className="sign-doc-toolbar">
            <div>
              <div className="eyebrow">Signing request</div>
              <h2>{doc.title}</h2>
            </div>
            <span className="soft-pill">
              <FileText size={13} /> {template.pages.length} pages
            </span>
          </div>

          {doc.message && (
            <div className="sign-message">
              <span className="sign-message-icon">
                <MessageSquareText size={17} />
              </span>
              <div>
                <span className="sign-message-label">Message from the sender</span>
                <p>“{doc.message}”</p>
              </div>
            </div>
          )}

          <div className="paper-viewport sign-paper">
            <DocumentPaper
              template={template}
              fields={doc.fields}
              signers={doc.signers}
              envelope={doc}
              highlightSignerId={isReview ? undefined : signer.id}
            />
          </div>
        </div>

        <aside className="sign-side">
          {isReview ? (
            <div className="sign-card">
              <div className="sign-card-step">Step 1 of 2 · Review</div>
              <h1 className="sign-card-title">Review before you sign.</h1>
              <p className="sign-card-text">
                You're signing as <strong>{signer.name}</strong> for{" "}
                <strong>{template.name}</strong>. Read the agreement on the left,
                then continue when you are ready.
              </p>

              <div className="sign-summary">
                <div className="sign-summary-row">
                  <span>Document</span>
                  <strong>{doc.title}</strong>
                </div>
                <div className="sign-summary-row">
                  <span>Signer</span>
                  <strong>{signer.name}</strong>
                </div>
                <div className="sign-summary-row">
                  <span>Email</span>
                  <strong>{signer.email}</strong>
                </div>
                <div className="sign-summary-row">
                  <span>Signing as</span>
                  <strong>{signer.capacity}</strong>
                </div>
              </div>

              <label className="check-row" htmlFor="econsent">
                <input
                  id="econsent"
                  type="checkbox"
                  checked={eConsent}
                  onChange={(event) => setEConsent(event.target.checked)}
                />
                <span>
                  I agree to use electronic records and signatures for this
                  document.
                </span>
              </label>
              <p className="sign-small-print">
                You can ask the sender for a paper copy, or withdraw this consent
                before signing.
              </p>

              <button
                type="button"
                className="btn btn-dark btn-lg btn-full"
                disabled={!eConsent}
                onClick={() => {
                  setStage("sign");
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              >
                Continue to sign <ArrowRight size={18} />
              </button>
              {!eConsent && (
                <p className="sign-disabled-hint">
                  Check the box above to continue.
                </p>
              )}

              <button
                type="button"
                className="link-danger sign-decline-link"
                onClick={() => setDeclineOpen(true)}
              >
                Decline to sign
              </button>

              <div className="sign-privacy">
                <Lock size={14} />
                <span>
                  Signing happens in this browser. No account is needed.
                </span>
              </div>
            </div>
          ) : (
            <div className="sign-card">
              <div className="sign-card-step">Step 2 of 2 · Signature</div>
              <h1 className="sign-card-title">Add your signature.</h1>
              <p className="sign-card-text">
                Draw or type your name exactly as it should appear on the
                document. Your signature will be placed in the signature block.
              </p>

              <div className="sig-tabs" role="tablist" aria-label="Signature method">
                <button
                  type="button"
                  role="tab"
                  aria-selected={sigMode === "draw"}
                  className={cx(
                    "sig-tab",
                    sigMode === "draw" && "sig-tab-active",
                  )}
                  onClick={() => switchMode("draw")}
                >
                  <PenTool size={15} /> Draw
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={sigMode === "type"}
                  className={cx(
                    "sig-tab",
                    sigMode === "type" && "sig-tab-active",
                  )}
                  onClick={() => switchMode("type")}
                >
                  <Type size={15} /> Type
                </button>
              </div>

              {sigMode === "draw" ? (
                <>
                  <SignaturePad
                    ref={padRef}
                    onChange={(dataUrl) => setDrawn(dataUrl)}
                  />
                  <div className="sig-pad-tools">
                    <span>Use your mouse, finger, or stylus.</span>
                    <button
                      type="button"
                      className="text-link"
                      onClick={() => {
                        padRef.current?.clear();
                        setDrawn("");
                      }}
                    >
                      <RotateCcw size={14} /> Clear
                    </button>
                  </div>
                </>
              ) : (
                <div className="sig-type-panel">
                  <label className="field-label" htmlFor="typed-signature">
                    Type your full name
                  </label>
                  <input
                    id="typed-signature"
                    className="input"
                    type="text"
                    value={typedName}
                    onChange={(event) => setTypedName(event.target.value)}
                    placeholder={signer.name}
                    autoComplete="off"
                  />
                  <div className="sig-type-preview">
                    <span className="sig-type-label">Your signature</span>
                    {typedName.trim() ? (
                      <span className="sig-typed">{typedName.trim()}</span>
                    ) : (
                      <span className="sig-type-placeholder">
                        Start typing to see it here
                      </span>
                    )}
                  </div>
                  <p className="sign-small-print">
                    Typed signatures use a handwriting-style font and are recorded
                    exactly as entered.
                  </p>
                </div>
              )}

              <label className="check-row" htmlFor="signconsent">
                <input
                  id="signconsent"
                  type="checkbox"
                  checked={signConsent}
                  onChange={(event) => setSignConsent(event.target.checked)}
                />
                <span>
                  I agree that my electronic signature is the legal equivalent of
                  my handwritten signature on this document.
                </span>
              </label>

              <button
                type="button"
                className="btn btn-lime btn-lg btn-full"
                disabled={!hasSignature || !signConsent}
                onClick={signDocument}
              >
                <PenLine size={18} /> Sign document
              </button>
              {(!hasSignature || !signConsent) && (
                <p className="sign-disabled-hint">
                  {!hasSignature
                    ? sigMode === "draw"
                      ? "Draw your signature in the box above."
                      : "Type your name above."
                    : "Check the box to confirm your electronic signature."}
                </p>
              )}

              <div className="sign-card-links">
                <button
                  type="button"
                  className="text-link"
                  onClick={() => {
                    setStage("review");
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                >
                  <ArrowLeft size={14} /> Back to review
                </button>
                <button
                  type="button"
                  className="link-danger"
                  onClick={() => setDeclineOpen(true)}
                >
                  Decline to sign
                </button>
              </div>

              <div className="sign-privacy">
                <Lock size={14} />
                <span>
                  Your signature and the time of signing are saved in the audit
                  trail.
                </span>
              </div>
            </div>
          )}
        </aside>
      </div>

      <Modal
        open={declineOpen}
        onClose={() => setDeclineOpen(false)}
        eyebrow="Before you decline"
        title="Decline to sign this document?"
        size="sm"
      >
        <p className="confirm-text">
          The sender will see that you declined, and this signing request will
          close. You can add an optional reason below.
        </p>
        <label className="field-label" htmlFor="decline-reason">
          Reason (optional)
        </label>
        <textarea
          id="decline-reason"
          className="input textarea"
          rows={3}
          value={declineReason}
          onChange={(event) => setDeclineReason(event.target.value)}
          placeholder="For example: I need to discuss a change to the payment terms first."
        />
        <div className="confirm-actions">
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => setDeclineOpen(false)}
          >
            Keep reviewing
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={declineDocument}
          >
            <XCircle size={16} /> Decline to sign
          </button>
        </div>
      </Modal>
    </div>
  );
}

function SignTopBar({ signer }: { signer?: Signer }) {
  return (
    <header className="sign-topbar">
      <button
        type="button"
        className="brand-button"
        onClick={() => go("/")}
        aria-label="DocuSlate home"
      >
        <Brand />
      </button>
      <div className="sign-topbar-center">
        <ShieldCheck size={15} />
        <span>Secure signing room</span>
      </div>
      {signer ? (
        <div className="sign-topbar-user">
          <span
            className="avatar avatar-sm"
            style={avatarColor(signer.name || signer.email)}
          >
            {initials(signer.name || signer.email)}
          </span>
          <div>
            <strong>{signer.name}</strong>
            <span>{signer.capacity}</span>
          </div>
        </div>
      ) : (
        <span className="sign-topbar-spacer" />
      )}
    </header>
  );
}
