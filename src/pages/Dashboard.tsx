import {
  ArrowRight,
  ArrowUpRight,
  Ban,
  CheckCircle2,
  Clock3,
  Eye,
  FilePenLine,
  FilePlus2,
  Library,
  PenLine,
  Plus,
  Send,
  Sparkles,
  Timer,
} from "lucide-react";
import { StatusBadge } from "../components/StatusBadge";
import { TemplateGlyph } from "../components/TemplateGlyph";
import { TEMPLATES } from "../templates";
import { useAppStore } from "../store";
import type { AuditEvent, AuditType, Envelope } from "../types";
import {
  avatarColor,
  firstName,
  formatDateShort,
  go,
  getActiveSigner,
  getSignedCount,
  initials,
  lowerFirst,
  relativeTime,
  sortByUpdated,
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

function greetingForNow(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function signerLine(envelope: Envelope): string {
  const active = getActiveSigner(envelope);
  if (active) {
    return `${getSignedCount(envelope)} of ${envelope.signers.length} signed · waiting on ${firstName(active.name)}`;
  }
  if (envelope.status === "completed") {
    return `${envelope.signers.length} of ${envelope.signers.length} signed`;
  }
  return `${envelope.signers.length} signer${envelope.signers.length === 1 ? "" : "s"}`;
}

export function DashboardPage() {
  const { envelopes, user } = useAppStore();
  const sorted = sortByUpdated(envelopes);
  const awaiting = sorted.filter((envelope) => envelope.status === "awaiting");
  const completed = sorted.filter((envelope) => envelope.status === "completed");
  const drafts = sorted.filter((envelope) => envelope.status === "draft");

  const recentEvents = envelopes
    .flatMap((envelope) =>
      envelope.audit.map((event) => ({ event, envelope })),
    )
    .sort((a, b) => new Date(b.event.at).getTime() - new Date(a.event.at).getTime())
    .slice(0, 5);

  const featuredTemplates = TEMPLATES.slice(0, 3);

  return (
    <div className="page dashboard-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            Overview · {formatDateShort(new Date().toISOString())}
          </div>
          <h1 className="page-title">
            {greetingForNow()}
            {user ? `, ${firstName(user.name)}` : ""}.
          </h1>
          <p className="page-subtitle">
            Your signing desk is ready. Here is what is moving today.
          </p>
        </div>
      </div>

      <section className="hero">
        <div className="hero-copy">
          <span className="hero-eyebrow">
            <Sparkles size={14} /> Free · Open source · Private workspace
          </span>
          <h2 className="hero-title">
            Sign it. Send it.
            <br />
            <em>Skip the invoice.</em>
          </h2>
          <p className="hero-text">
            Ready-to-use agreements, on-screen signatures, and a clean audit
            trail — stored in your private workspace. The price is always zero.
          </p>
          <div className="hero-actions">
            <button
              type="button"
              className="btn btn-lime btn-lg"
              onClick={() => go("/templates")}
            >
              Start with a template
              <ArrowUpRight size={18} />
            </button>
            <button
              type="button"
              className="btn btn-ghost-light btn-lg"
              onClick={() => go("/build")}
            >
              <FilePlus2 size={17} /> Build your own
            </button>
            <button
              type="button"
              className="btn btn-ghost-light btn-lg"
              onClick={() => go("/documents")}
            >
              View documents
            </button>
          </div>
        </div>

        <div className="hero-art" aria-hidden="true">
          <div className="hero-glow" />
          <div className="hero-paper hero-paper-back" />
          <div className="hero-paper hero-paper-front">
            <div className="hero-paper-top">
              <span className="hero-paper-dot" />
              <span>MUTUAL NDA</span>
            </div>
            <div className="hero-line w-70" />
            <div className="hero-line w-90" />
            <div className="hero-line w-80" />
            <div className="hero-line w-55" />
            <div className="hero-sig">
              <svg viewBox="0 0 190 54" aria-hidden="true">
                <path
                  d="M8 36C26 10 38 48 55 30S80 8 95 31s27 13 46-8 22-2 38 4"
                  fill="none"
                  stroke="#17251F"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
              </svg>
              <span>Signature</span>
            </div>
          </div>
          <div className="hero-chip hero-chip-one">
            <CheckCircle2 size={15} /> Signed
          </div>
          <div className="hero-chip hero-chip-two">
            <Timer size={15} /> 3 min
          </div>
        </div>
      </section>

      <section className="stats-grid" aria-label="Workspace summary">
        <button
          type="button"
          className="stat-card"
          onClick={() => go("/documents?filter=awaiting")}
        >
          <div className="stat-top">
            <span className="stat-icon tone-blue">
              <Clock3 size={18} />
            </span>
            <ArrowUpRight size={16} className="stat-arrow" />
          </div>
          <div className="stat-value">{awaiting.length}</div>
          <div className="stat-label">Awaiting signature</div>
          <div className="stat-note">
            {awaiting.length > 0
              ? `${firstName(getActiveSigner(awaiting[0])?.name || "Next signer")} is up next`
              : "Nothing waiting on you"}
          </div>
        </button>
        <button
          type="button"
          className="stat-card"
          onClick={() => go("/documents?filter=completed")}
        >
          <div className="stat-top">
            <span className="stat-icon tone-lime">
              <CheckCircle2 size={18} />
            </span>
            <ArrowUpRight size={16} className="stat-arrow" />
          </div>
          <div className="stat-value">{completed.length}</div>
          <div className="stat-label">Completed</div>
          <div className="stat-note">Signed, sealed, and ready to print</div>
        </button>
        <button
          type="button"
          className="stat-card"
          onClick={() => go("/documents?filter=draft")}
        >
          <div className="stat-top">
            <span className="stat-icon tone-amber">
              <FilePenLine size={18} />
            </span>
            <ArrowUpRight size={16} className="stat-arrow" />
          </div>
          <div className="stat-value">{drafts.length}</div>
          <div className="stat-label">Drafts</div>
          <div className="stat-note">Pick up where you left off</div>
        </button>
        <button
          type="button"
          className="stat-card"
          onClick={() => go("/templates")}
        >
          <div className="stat-top">
            <span className="stat-icon tone-forest">
              <Library size={18} />
            </span>
            <ArrowUpRight size={16} className="stat-arrow" />
          </div>
          <div className="stat-value">{TEMPLATES.length}</div>
          <div className="stat-label">Templates included</div>
          <div className="stat-note">Free to edit, free to send</div>
        </button>
      </section>

      <section className="dash-grid">
        <div className="panel attention-panel">
          <div className="panel-head">
            <div>
              <h2 className="section-title">Needs attention</h2>
              <p className="section-subtitle">Documents moving through the signing queue.</p>
            </div>
            <button
              type="button"
              className="text-link"
              onClick={() => go("/documents?filter=awaiting")}
            >
              View all <ArrowRight size={14} />
            </button>
          </div>

          {awaiting.length === 0 ? (
            <div className="empty-inline">
              <div className="empty-orb">
                <CheckCircle2 size={22} />
              </div>
              <div>
                <strong>Inbox zero on signatures.</strong>
                <p>Start from a template when you are ready to send something.</p>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => go("/templates")}
              >
                <Plus size={15} /> New document
              </button>
            </div>
          ) : (
            <div className="attention-list">
              {awaiting.slice(0, 3).map((envelope) => {
                const template = templateFor(envelope);
                const active = getActiveSigner(envelope);
                return (
                  <button
                    key={envelope.id}
                    type="button"
                    className="attention-row"
                    onClick={() => go(`/document/${envelope.id}`)}
                  >
                    <span
                      className="doc-glyph"
                      style={{ background: template.tint, color: template.ink }}
                    >
                      <TemplateGlyph id={envelope.templateId} />
                    </span>
                    <span className="attention-copy">
                      <span className="attention-title">{envelope.title}</span>
                      <span className="attention-meta">
                        {template.name} · {signerLine(envelope)}
                      </span>
                    </span>
                    <span className="signer-stack" aria-hidden="true">
                      {envelope.signers.slice(0, 2).map((signer) => (
                        <span
                          key={signer.id}
                          className="avatar avatar-sm"
                          style={avatarColor(signer.name || signer.email)}
                        >
                          {initials(signer.name || signer.email)}
                        </span>
                      ))}
                    </span>
                    <StatusBadge
                      envelope={envelope}
                      label={active ? `Waiting on ${firstName(active.name)}` : undefined}
                    />
                    <ArrowUpRight size={17} className="row-arrow" />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="panel activity-panel">
          <div className="panel-head">
            <div>
              <h2 className="section-title">Recent activity</h2>
              <p className="section-subtitle">The latest events in your workspace.</p>
            </div>
            <button
              type="button"
              className="text-link"
              onClick={() => go("/activity")}
            >
              View all <ArrowRight size={14} />
            </button>
          </div>

          {recentEvents.length === 0 ? (
            <div className="empty-inline compact">
              <div>
                <strong>No activity yet.</strong>
                <p>Your opens, sends, and signatures will show up here.</p>
              </div>
            </div>
          ) : (
            <div className="mini-timeline">
              {recentEvents.map(({ event, envelope }) => {
                const Icon = AUDIT_ICONS[event.type];
                return (
                  <button
                    key={event.id}
                    type="button"
                    className="timeline-row"
                    onClick={() => go(`/document/${envelope.id}`)}
                  >
                    <span className={`timeline-icon audit-${event.type}`}>
                      <Icon size={15} />
                    </span>
                    <span className="timeline-copy">
                      <span className="timeline-text">
                        <strong>{event.actor}</strong> {lowerFirst(event.detail)}
                      </span>
                      <span className="timeline-meta">
                        {envelope.title} · {relativeTime(event.at)}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <section className="shelf-section">
        <div className="panel-head shelf-head">
          <div>
            <div className="eyebrow">Template shelf</div>
            <h2 className="section-title">The paperwork founders actually sign.</h2>
          </div>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => go("/templates")}
          >
            Browse all {TEMPLATES.length} templates <ArrowRight size={15} />
          </button>
        </div>
        <div className="shelf-grid">
          {featuredTemplates.map((template) => (
            <button
              key={template.id}
              type="button"
              className="shelf-card"
              style={{
                background: template.tint,
                color: template.ink,
              }}
              onClick={() => go(`/template/${template.id}`)}
            >
              <div className="shelf-card-top">
                <span
                  className="shelf-glyph"
                  style={{ background: template.ink, color: "#FFFDF8" }}
                >
                  <TemplateGlyph id={template.id} size={20} />
                </span>
                <span className="shelf-category">{template.category}</span>
              </div>
              <span className="shelf-title">{template.name}</span>
              <span className="shelf-desc">{template.description}</span>
              <span className="shelf-meta">
                <span>
                  {template.signerRoles.length} signers · {template.minutes} min
                </span>
                <span className="shelf-go">
                  Preview <ArrowUpRight size={15} />
                </span>
              </span>
            </button>
          ))}
        </div>
        <p className="legal-note">
          Templates are starting points, not legal advice. Have a qualified
          attorney review important agreements before signing.
        </p>
      </section>
    </div>
  );
}
