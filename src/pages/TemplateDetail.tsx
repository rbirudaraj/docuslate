import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock3,
  FileText,
  Info,
  ShieldCheck,
  Users,
} from "lucide-react";
import { DocumentPaper } from "../components/DocumentPaper";
import { TemplateGlyph } from "../components/TemplateGlyph";
import { TEMPLATE_MAP } from "../templates";
import type { BuiltInTemplateId } from "../types";
import { formatDateShort, go, initFields, initSigners } from "../utils";

export function TemplateDetailPage({ id }: { id: BuiltInTemplateId }) {
  const template = TEMPLATE_MAP[id];
  const previewFields = initFields(template);
  const previewSigners = initSigners(template);

  return (
    <div className="page template-detail-page">
      <button
        type="button"
        className="back-link"
        onClick={() => go("/templates")}
      >
        <ArrowLeft size={16} /> All templates
      </button>

      <div className="template-detail-grid">
        <div className="preview-column">
          <div className="preview-topbar">
            <span className="preview-label">
              <FileText size={15} /> Template preview
            </span>
            <span className="preview-pages">
              {template.pages.length} page{template.pages.length === 1 ? "" : "s"} ·
              blanks are highlighted
            </span>
          </div>
          <div className="paper-viewport">
            <DocumentPaper
              template={template}
              fields={previewFields}
              signers={previewSigners}
            />
          </div>
        </div>

        <aside className="detail-rail">
          <div className="detail-card">
            <div className="detail-card-top">
              <span
                className="doc-glyph"
                style={{ background: template.tint, color: template.ink }}
              >
                <TemplateGlyph id={id} size={24} />
              </span>
              <div className="detail-tags">
                <span
                  className="category-pill"
                  style={{ background: template.tint, color: template.ink }}
                >
                  {template.category}
                </span>
                {template.badge && (
                  <span className="soft-pill">{template.badge}</span>
                )}
              </div>
            </div>

            <h1 className="detail-title">{template.name}</h1>
            <p className="detail-desc">{template.longDescription}</p>

            <div className="detail-facts">
              <div className="detail-fact">
                <Users size={16} />
                <div>
                  <strong>{template.signerRoles.length} signers</strong>
                  <span>Sequential signing</span>
                </div>
              </div>
              <div className="detail-fact">
                <Clock3 size={16} />
                <div>
                  <strong>About {template.minutes} minutes</strong>
                  <span>To fill in and review</span>
                </div>
              </div>
              <div className="detail-fact">
                <FileText size={16} />
                <div>
                  <strong>{template.fields.length} editable fields</strong>
                  <span>Live document preview</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-dark btn-lg btn-full"
              onClick={() => go(`/prepare/${id}`)}
            >
              Use this template <ArrowRight size={17} />
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-full"
              onClick={() => go("/templates")}
            >
              Browse other templates
            </button>
          </div>

          <div className="detail-card">
            <h2 className="rail-title">What's inside</h2>
            <ul className="check-list">
              {template.highlights.map((highlight) => (
                <li key={highlight}>
                  <CheckCircle2 size={17} />
                  <span>{highlight}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="detail-card">
            <h2 className="rail-title">Who signs</h2>
            <div className="role-list">
              {template.signerRoles.map((role, index) => (
                <div className="role-row" key={role.key}>
                  <span className="role-number">{index + 1}</span>
                  <div>
                    <strong>{role.label}</strong>
                    <p>{role.blurb}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="rail-note">
              <ShieldCheck size={16} />
              <span>
                Each signer gets a private signing link by email when it is their
                turn. Signatures and events are recorded in the document's audit
                trail.
              </span>
            </div>
          </div>

          <div className="disclaimer-card">
            <Info size={16} />
            <p>
              This is a general template, not legal advice. Laws change and every
              deal is different. Have a qualified attorney review before signing.
              Last updated {formatDateShort("2026-12-15")}.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
