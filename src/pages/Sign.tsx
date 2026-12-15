import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Ban,
  CheckCircle2,
  FileText,
  Info,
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
import { api, ApiRequestError } from "../api";
import { Brand } from "../components/Brand";
import { DocumentPaper, PrintPortal } from "../components/DocumentPaper";
import { Modal } from "../components/Modal";
import { SignaturePad, type SignaturePadHandle } from "../components/SignaturePad";
import type {
  EmailDelivery,
  Envelope,
  Notify,
  Signer,
  SigningContext,
} from "../types";
import {
  avatarColor,
  cx,
  firstName,
  formatDateTime,
  getSignedCount,
  go,
  initials,
  templateFor,
} from "../utils";

type View = "review" | "sign";

interface SignedOutcome {
  nextSigner: { name: string; email: string } | null;
  emailDelivery: EmailDelivery | null;
}

function errorCard(message: string, title: string) {
  return (
    <div className="sign-shell">
      <SignTopBar />
      <div className="sign-missing">
        <div className="done-card">
          <div className="done-icon danger">
            <XCircle size={32} />
          </div>
          <div className="eyebrow">Signing link</div>
          <h1 className="done-title">{title}</h1>
          <p className="done-text">{message}</p>
          <button type="button" className="btn btn-dark" onClick={() => go("/")}>
            Go to DocuSlate
          </button>
        </div>
      </div>
    </div>
  );
}

export function SignPage({
  token,
  notify,
}: {
  token: string;
  notify: Notify;
}) {
  const padRef = useRef<SignaturePadHandle>(null);
  const [context, setContext] = useState<SigningContext | null>(null);
  const [loadError, setLoadError] = useState<ApiRequestError | null>(null);
  const [checking, setChecking] = useState(true);
  const [view, setView] = useState<View>("review");
  const [signedEnvelope, setSignedEnvelope] = useState<Envelope | null>(null);
  const [outcome, setOutcome] = useState<SignedOutcome | null>(null);
  const [eConsent, setEConsent] = useState(false);
  const [sigMode, setSigMode] = useState<"draw" | "type">("draw");
  const [drawn, setDrawn] = useState("");
  const [typedName, setTypedName] = useState("");
  const [signConsent, setSignConsent] = useState(false);
  const [declineOpen, setDeclineOpen] = useState(false);
  const [declineReason, setDeclineReason] = useState("");
  const [busy, setBusy] = useState<"sign" | "decline" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setChecking(true);
    api
      .signGet(token)
      .then((ctx) => {
        if (cancelled) return;
        setContext(ctx);
        setLoadError(null);
        setChecking(false);
      })
      .catch((error) => {
        if (cancelled) return;
        setLoadError(
          error instanceof ApiRequestError
            ? error
            : new ApiRequestError(
                "We couldn't open this signing link. Check your connection and try again.",
                0,
                "network_error",
              ),
        );
        setChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function refetchContext() {
    try {
      const fresh = await api.signGet(token);
      setContext(fresh);
      setLoadError(null);
      setSignedEnvelope(null);
      setOutcome(null);
    } catch (error) {
      setContext(null);
      setLoadError(
        error instanceof ApiRequestError
          ? error
          : new ApiRequestError(
              "We couldn't open this signing link. Check your connection and try again.",
              0,
              "network_error",
            ),
      );
    }
  }

  if (checking && !context && !loadError) {
    return (
      <div className="sign-shell">
        <SignTopBar />
        <div className="sign-missing">
          <div className="done-card" role="status">
            <div className="sign-loading-spinner" aria-hidden="true" />
            <div className="eyebrow">Secure signing room</div>
            <h1 className="done-title">Opening your document…</h1>
            <p className="done-text">Checking your private signing link.</p>
          </div>
        </div>
      </div>
    );
  }

  if (loadError && !context) {
    const code = loadError.code;
    let title = "This signing link can't be opened.";
    if (code === "invalid_link" || code === "not_found") {
      title = "This signing link is not valid.";
    } else if (code === "link_expired") {
      title = "This signing link has expired.";
    } else if (code === "not_your_turn") {
      title = "This link is not active yet.";
    } else if (code === "link_used") {
      title = "This signing link has already been used.";
    }
    return errorCard(loadError.message, title);
  }

  const doc = signedEnvelope ?? context?.envelope ?? null;
  const signer =
    doc && context
      ? doc.signers.find((item) => item.id === context.signerId)
      : undefined;

  if (!doc || !signer) {
    return errorCard(
      "The link may be incomplete, or the document is no longer available. Ask the sender for a fresh link.",
      "This signing link is not valid.",
    );
  }

  // ---------- Declined ----------
  if (signer.status === "declined") {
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
  if (signer.status === "signed") {
    const allSigned = doc.status === "completed";
    const remainingSigner =
      doc.signers.find((item) => item.status === "pending") ?? null;
    const nextDelivery = outcome?.emailDelivery ?? null;
    const nextEmailed = Boolean(outcome?.nextSigner && nextDelivery?.delivered);
    const nextEmailFailed = Boolean(
      outcome?.nextSigner && nextDelivery?.mode === "live" && nextDelivery.error,
    );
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
                <div className="done-actions single">
                  <button
                    type="button"
                    className="btn btn-dark btn-lg"
                    onClick={() => window.print()}
                  >
                    <Printer size={17} /> Print / Save PDF
                  </button>
                </div>
                <p className="done-helper">
                  {outcome?.emailDelivery?.delivered
                    ? "We emailed the sender a completion notice. The completed copy is in their workspace."
                    : "The sender can see the completed copy in their workspace."}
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
                    {nextEmailed
                      ? `Your part is done. We emailed the next signing link to ${firstName(remainingSigner.name)} at ${remainingSigner.email}.`
                      : nextEmailFailed
                        ? `Your part is done. We could not email ${firstName(remainingSigner.name)} automatically. The sender will share the next signing link.`
                        : `Your part is done. The sender will send ${firstName(remainingSigner.name)} the next signing link.`}
                  </p>
                </div>
                <p className="done-helper">
                  Only the next signer needs to act now. You can close this page.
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
              <ShieldCheck size={14} /> A record of this signature is stored in the
              document's audit trail on the sender's workspace.
            </p>
          </div>
        </main>
        {doc.status === "completed" && <PrintPortal envelope={doc} />}
      </div>
    );
  }

  // ---------- Reviewable? ----------
  const activeSigner =
    doc.status === "awaiting"
      ? doc.signers.find((item) => item.status === "pending")
      : undefined;
  if (doc.status !== "awaiting" || activeSigner?.id !== signer.id) {
    let reason =
      "This signing request is no longer active. Ask the sender for a fresh link.";
    if (doc.status === "voided") {
      reason = "The sender voided this document. It can no longer be signed.";
    } else if (doc.status === "declined") {
      reason =
        "Another signer declined this document, so the signing request has closed.";
    } else if (doc.status === "completed") {
      reason = "This document is already complete and signed.";
    } else if (doc.status === "draft") {
      reason = "The sender has not shared this document for signature yet.";
    } else if (activeSigner && activeSigner.id !== signer.id) {
      reason =
        "It is not your turn to sign yet. The sender will share your link when it is your turn.";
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

  const envelope: Envelope = doc;
  const currentSigner: Signer = signer;
  const template = templateFor(envelope);
  const hasSignature =
    sigMode === "draw" ? Boolean(drawn) : Boolean(typedName.trim());
  const signedSoFar = getSignedCount(envelope);
  const isReview = view === "review";

  function switchMode(next: "draw" | "type") {
    if (next === sigMode) return;
    setSigMode(next);
    setDrawn("");
    setTypedName("");
    setActionError(null);
    padRef.current?.clear();
  }

  async function signDocument() {
    if (!hasSignature || !signConsent || !eConsent || busy) return;
    setActionError(null);
    setBusy("sign");
    const signature =
      sigMode === "draw"
        ? { type: "draw" as const, value: drawn }
        : { type: "type" as const, value: typedName.trim(), font: "caveat" as const };
    try {
      const response = await api.signSubmit(token, {
        eConsent,
        signConsent,
        signature,
      });
      setSignedEnvelope(response.envelope);
      setOutcome({
        nextSigner: response.nextSigner ?? null,
        emailDelivery: response.emailDelivery ?? null,
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      const message =
        error instanceof ApiRequestError
          ? error.message
          : "Could not sign the document. Try again.";
      setActionError(message);
      notify(message, "danger");
      if (
        error instanceof ApiRequestError &&
        [404, 409, 410].includes(error.status)
      ) {
        await refetchContext();
      }
    } finally {
      setBusy(null);
    }
  }

  async function declineDocument() {
    if (busy) return;
    setActionError(null);
    setBusy("decline");
    try {
      const response = await api.signDecline(token, declineReason.trim());
      setSignedEnvelope(response.envelope);
      setDeclineOpen(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      const message =
        error instanceof ApiRequestError
          ? error.message
          : "Could not record your response. Try again.";
      setActionError(message);
      notify(message, "danger");
      if (
        error instanceof ApiRequestError &&
        [404, 409, 410].includes(error.status)
      ) {
        setDeclineOpen(false);
        await refetchContext();
      }
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="sign-shell">
      <SignTopBar signer={currentSigner} />

      <div className="sign-progress">
        <div className="sign-progress-inner">
          <button
            type="button"
            className={cx("sign-step", isReview && "sign-step-active")}
            onClick={() => {
              if (!isReview) {
                setView("review");
                setActionError(null);
              }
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
                  setView("sign");
                  setActionError(null);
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
                onClick={() => {
                  setActionError(null);
                  setDeclineOpen(true);
                }}
              >
                Decline to sign
              </button>

              <div className="sign-privacy">
                <Lock size={14} />
                <span>
                  Signing happens in this secure browser session. No account is
                  needed.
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

              {actionError && (
                <div className="form-alert" role="alert">
                  <Info size={17} />
                  <span>{actionError}</span>
                </div>
              )}

              <button
                type="button"
                className="btn btn-lime btn-lg btn-full"
                disabled={!hasSignature || !signConsent || busy !== null}
                onClick={signDocument}
              >
                <PenLine size={18} />{" "}
                {busy === "sign" ? "Signing…" : "Sign document"}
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
                    setView("review");
                    setActionError(null);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                >
                  <ArrowLeft size={14} /> Back to review
                </button>
                <button
                  type="button"
                  className="link-danger"
                  onClick={() => {
                    setActionError(null);
                    setDeclineOpen(true);
                  }}
                >
                  Decline to sign
                </button>
              </div>

              <div className="sign-privacy">
                <Lock size={14} />
                <span>
                  Your signature and the time of signing are saved in the audit
                  trail on the sender's workspace.
                </span>
              </div>
            </div>
          )}
        </aside>
      </div>

      <Modal
        open={declineOpen}
        onClose={() => {
          if (!busy) setDeclineOpen(false);
        }}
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
        {actionError && (
          <div className="form-alert" role="alert">
            <Info size={17} />
            <span>{actionError}</span>
          </div>
        )}
        <div className="confirm-actions">
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => setDeclineOpen(false)}
            disabled={busy !== null}
          >
            Keep reviewing
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={declineDocument}
            disabled={busy !== null}
          >
            <XCircle size={16} />{" "}
            {busy === "decline" ? "Recording…" : "Decline to sign"}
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
