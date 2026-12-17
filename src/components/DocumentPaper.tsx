import { useMemo, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { PenLine } from "lucide-react";
import type {
  AuditEvent,
  Block,
  Envelope,
  Signer,
  TemplateDef,
  TemplateField,
} from "../types";
import {
  cx,
  formatDateLong,
  formatDateShort,
  formatDateTime,
  templateFor,
} from "../utils";

function buildDocContext(
  template: TemplateDef,
  fields: Record<string, string>,
): Record<string, string> {
  const ctx: Record<string, string> = { ...fields };

  for (const field of template.fields) {
    if (field.type === "date") {
      ctx[field.key] = formatDateLong(fields[field.key]);
    }
  }

  if (template.id === "founders-vesting") {
    const acceleration = (fields.acceleration || "None").toLowerCase();
    if (acceleration.startsWith("single")) {
      ctx.accelerationClause =
        "If a Change of Control occurs, 100% of the then-unvested Covered Shares will vest immediately before the closing of the Change of Control, subject to Founder's continuous service through that date.";
    } else if (acceleration.startsWith("double")) {
      ctx.accelerationClause =
        "If a Change of Control occurs and, within twelve (12) months after the closing, the Company or its successor terminates Founder's service without Cause or Founder resigns for Good Reason, 100% of the then-unvested Covered Shares will vest as of the termination date. No acceleration applies merely because the Change of Control closes.";
    } else {
      ctx.accelerationClause =
        "No acceleration applies. Any unvested Covered Shares remain subject to the vesting schedule in Section 1 when a Change of Control occurs.";
    }
  }

  return ctx;
}

function renderText(
  text: string,
  ctx: Record<string, string>,
  fieldByKey: Map<string, TemplateField>,
): ReactNode[] {
  const parts = text.split(/(\{\{[a-zA-Z0-9_]+\}\})/g);
  return parts.map((part, index) => {
    const match = part.match(/^\{\{([a-zA-Z0-9_]+)\}\}$/);
    if (!match) return part;
    const key = match[1];
    const value = ctx[key];
    if (value !== undefined && String(value).trim() !== "") {
      return (
        <span key={`${key}-${index}`} className="doc-value">
          {value}
        </span>
      );
    }
    const field = fieldByKey.get(key);
    const fallback = field?.placeholder || field?.label || key;
    return (
      <span
        key={`${key}-${index}`}
        className="doc-blank"
        title="This field is empty"
      >
        [{fallback}]
      </span>
    );
  });
}

function formatPercent(value: number): string {
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 1,
  }).format(value);
}

function vestingRows(fields: Record<string, string>): string[][] {
  const totalYears = Math.max(
    1,
    Math.round(Number(fields.totalVestingYears) || 4),
  );
  const totalMonths = totalYears * 12;
  const cliff = Math.max(
    0,
    Math.min(totalMonths, Math.round(Number(fields.cliffMonths) || 0)),
  );
  const sharesRaw = Number(String(fields.shares || "").replace(/[^0-9.]/g, ""));
  const hasShares = Number.isFinite(sharesRaw) && sharesRaw > 0;

  const rowFor = (month: number, label: string): string[] => {
    const pct = totalMonths > 0 ? Math.min(100, (month / totalMonths) * 100) : 0;
    const shares = hasShares ? Math.floor((sharesRaw * month) / totalMonths) : null;
    return [
      label,
      `${formatPercent(pct)}%`,
      shares !== null ? shares.toLocaleString("en-US") : "—",
    ];
  };

  const rows: string[][] = [];
  if (cliff > 0) {
    rows.push(rowFor(cliff, `At cliff (month ${cliff})`));
  }
  for (let year = 1; year <= totalYears; year += 1) {
    const month = year * 12;
    if (month > cliff) {
      rows.push(rowFor(month, `Year ${year} (month ${month})`));
    }
  }
  if (rows.length === 0) {
    rows.push(["At signing", "0%", "0"]);
  }
  return rows;
}

export function SignatureDisplay({
  signer,
  className,
}: {
  signer?: Signer;
  className?: string;
}) {
  const signature = signer?.signature;
  if (!signature) return null;
  if (signature.type === "draw") {
    return (
      <img
        className={cx("sig-image", className)}
        src={signature.value}
        alt={`${signer?.name || "Signer"} signature`}
      />
    );
  }
  return (
    <span className={cx("sig-typed", className)}>{signature.value}</span>
  );
}

function SignatureBlocks({
  template,
  signers,
  ctx,
  fieldByKey,
  highlightSignerId,
}: {
  template: TemplateDef;
  signers: Signer[];
  ctx: Record<string, string>;
  fieldByKey: Map<string, TemplateField>;
  highlightSignerId?: string;
}) {
  return (
    <div className="doc-signatures">
      {template.signerRoles.map((role, index) => {
        const signer =
          signers.find((item) => item.roleKey === role.key) ?? signers[index];
        const name = signer?.name?.trim();
        const highlight =
          Boolean(highlightSignerId) &&
          signer?.id === highlightSignerId &&
          signer?.status === "pending";
        return (
          <div
            className={cx("sig-block", highlight && "sig-block-active")}
            key={role.key}
          >
            {highlight && (
              <span className="sig-here">
                <PenLine size={13} /> Sign here
              </span>
            )}
            <div className="sig-space">
              <SignatureDisplay signer={signer} />
            </div>
            <div className="sig-rule" />
            <div className="sig-meta">
              <span className="sig-name">
                {name || (
                  <span className="doc-blank">[{role.label} name]</span>
                )}
              </span>
              <span className="sig-capacity">
                {renderText(role.capacity, ctx, fieldByKey)}
              </span>
              <span className="sig-date">
                {signer?.signedAt
                  ? `Signed ${formatDateShort(signer.signedAt)}`
                  : signer?.status === "declined"
                    ? "Declined to sign"
                    : "Signature and date"}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function BlockView({
  block,
  template,
  fields,
  signers,
  ctx,
  fieldByKey,
  highlightSignerId,
}: {
  block: Block;
  template: TemplateDef;
  fields: Record<string, string>;
  signers: Signer[];
  ctx: Record<string, string>;
  fieldByKey: Map<string, TemplateField>;
  highlightSignerId?: string;
}) {
  switch (block.type) {
    case "title":
      return <h1 className="doc-title">{renderText(block.text, ctx, fieldByKey)}</h1>;
    case "subtitle":
      return (
        <p className="doc-subtitle">{renderText(block.text, ctx, fieldByKey)}</p>
      );
    case "preamble":
      return (
        <p className="doc-preamble">{renderText(block.text, ctx, fieldByKey)}</p>
      );
    case "heading":
      return (
        <h2 className="doc-heading">{renderText(block.text, ctx, fieldByKey)}</h2>
      );
    case "para":
      return <p className="doc-para">{renderText(block.text, ctx, fieldByKey)}</p>;
    case "list": {
      const List = block.ordered ? "ol" : "ul";
      return (
        <List className="doc-list">
          {block.items
            .filter((item) => item.trim() !== "")
            .map((item, index) => (
              <li key={index}>{renderText(item, ctx, fieldByKey)}</li>
            ))}
        </List>
      );
    }
    case "table":
      return (
        <table className="doc-table">
          <thead>
            <tr>
              {block.headers.map((header, index) => (
                <th key={index}>{renderText(header, ctx, fieldByKey)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((cell, cellIndex) => (
                  <td key={cellIndex}>{renderText(cell, ctx, fieldByKey)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    case "vestingSchedule":
      return (
        <table className="doc-table doc-table-vesting">
          <thead>
            <tr>
              <th>Vesting milestone</th>
              <th>Cumulative vested</th>
              <th>Shares vested</th>
            </tr>
          </thead>
          <tbody>
            {vestingRows(fields).map((row, index) => (
              <tr key={index}>
                {row.map((cell, cellIndex) => (
                  <td key={cellIndex}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    case "box":
      return (
        <div className="doc-box">
          {block.title && block.title.trim() && (
            <h3 className="doc-box-title">
              {renderText(block.title, ctx, fieldByKey)}
            </h3>
          )}
          {block.text &&
            block.text
              .split(/\n{2,}/)
              .map((paragraph, index) =>
                paragraph.trim() ? (
                  <p className="doc-para" key={`p-${index}`}>
                    {renderText(paragraph, ctx, fieldByKey)}
                  </p>
                ) : null,
              )}
          {block.items && block.items.some((item) => item.trim() !== "") && (
            <ul className="doc-list">
              {block.items
                .filter((item) => item.trim() !== "")
                .map((item, index) => (
                  <li key={index}>{renderText(item, ctx, fieldByKey)}</li>
                ))}
            </ul>
          )}
        </div>
      );
    case "signatures":
      return (
        <SignatureBlocks
          template={template}
          signers={signers}
          ctx={ctx}
          fieldByKey={fieldByKey}
          highlightSignerId={highlightSignerId}
        />
      );
    case "note":
      return <p className="doc-note">{renderText(block.text, ctx, fieldByKey)}</p>;
    case "spacer":
      return <div className="doc-spacer" />;
    default:
      return null;
  }
}

export function DocumentPaper({
  template,
  fields,
  signers,
  envelope,
  className,
  highlightSignerId,
}: {
  template: TemplateDef;
  fields: Record<string, string>;
  signers: Signer[];
  envelope?: Envelope;
  className?: string;
  highlightSignerId?: string;
}) {
  const ctx = useMemo(
    () => buildDocContext(template, fields),
    [template, fields],
  );
  const fieldByKey = useMemo(
    () => new Map(template.fields.map((field) => [field.key, field])),
    [template],
  );
  const totalPages = template.pages.length;

  return (
    <div
      className={cx("doc-pages", className)}
      data-envelope={envelope?.id}
      aria-label={`${template.name} document preview`}
    >
      {template.pages.map((blocks, pageIndex) => (
        <article className="doc-page" key={pageIndex}>
          <div className="doc-body">
            {blocks.map((block, blockIndex) => (
              <BlockView
                key={blockIndex}
                block={block}
                template={template}
                fields={fields}
                signers={signers}
                ctx={ctx}
                fieldByKey={fieldByKey}
                highlightSignerId={highlightSignerId}
              />
            ))}
          </div>
          <footer className="doc-footer">
            <span>DocuSlate template · Not legal advice</span>
            <span>
              {template.shortName} · Page {pageIndex + 1} of {totalPages}
            </span>
          </footer>
        </article>
      ))}
    </div>
  );
}

const AUDIT_LABELS: Record<AuditEvent["type"], string> = {
  created: "Created",
  sent: "Sent",
  viewed: "Viewed",
  signed: "Signed",
  completed: "Completed",
  declined: "Declined",
  voided: "Voided",
};

export function AuditCertificate({
  envelope,
  template,
}: {
  envelope: Envelope;
  template: TemplateDef;
}) {
  return (
    <section className="audit-cert">
      <div className="cert-kicker">DocuSlate · Certificate of completion</div>
      <h2 className="cert-title">Certificate of Completion</h2>
      <p className="cert-intro">
        This certificate records the signing events stored with the following
        document. It is generated from the document's stored audit trail at the
        time of printing.
      </p>
      <table className="cert-table">
        <tbody>
          <tr>
            <th>Document</th>
            <td>{envelope.title}</td>
          </tr>
          <tr>
            <th>Template</th>
            <td>{template.name}</td>
          </tr>
          <tr>
            <th>Document ID</th>
            <td className="cert-mono">{envelope.id}</td>
          </tr>
          <tr>
            <th>Status</th>
            <td>{envelope.status}</td>
          </tr>
          <tr>
            <th>Created</th>
            <td>{formatDateTime(envelope.createdAt)}</td>
          </tr>
          <tr>
            <th>Sent</th>
            <td>{formatDateTime(envelope.sentAt)}</td>
          </tr>
          <tr>
            <th>Completed</th>
            <td>{formatDateTime(envelope.completedAt)}</td>
          </tr>
        </tbody>
      </table>

      <h3 className="cert-heading">Signers</h3>
      <table className="cert-table cert-signers">
        <thead>
          <tr>
            <th>Name</th>
            <th>Role</th>
            <th>Status</th>
            <th>Signed at</th>
            <th>Method</th>
          </tr>
        </thead>
        <tbody>
          {envelope.signers.map((signer) => (
            <tr key={signer.id}>
              <td>
                {signer.name}
                <div className="cert-sub">{signer.email}</div>
              </td>
              <td>{signer.capacity}</td>
              <td>{signer.status}</td>
              <td>{signer.signedAt ? formatDateTime(signer.signedAt) : "—"}</td>
              <td>
                {signer.signature
                  ? signer.signature.type === "draw"
                    ? "Drawn signature"
                    : "Typed signature"
                  : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3 className="cert-heading">Audit trail</h3>
      <table className="cert-table cert-audit">
        <thead>
          <tr>
            <th>Time</th>
            <th>Event</th>
            <th>Actor</th>
            <th>Details</th>
          </tr>
        </thead>
        <tbody>
          {envelope.audit.map((event) => (
            <tr key={event.id}>
              <td>{formatDateTime(event.at)}</td>
              <td>{AUDIT_LABELS[event.type]}</td>
              <td>{event.actor}</td>
              <td>{event.detail}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="cert-note">
        Generated by DocuSlate on {formatDateTime(new Date().toISOString())}.
        DocuSlate is a free, open-source signing tool. This certificate reflects
        the events stored with this document and is not a third-party identity
        verification or notarization service.
      </p>
    </section>
  );
}

export function PrintPortal({ envelope }: { envelope: Envelope }) {
  const template = templateFor(envelope);
  return createPortal(
    <div id="print-root">
      <DocumentPaper
        template={template}
        fields={envelope.fields}
        signers={envelope.signers}
        envelope={envelope}
      />
      <AuditCertificate envelope={envelope} template={template} />
    </div>,
    document.body,
  );
}

