import {
  Ban,
  CheckCircle2,
  Eye,
  FilePenLine,
  PenLine,
  Send,
  ShieldCheck,
} from "lucide-react";
import { useAppStore } from "../store";
import type { AuditType } from "../types";
import {
  formatDateShort,
  formatTime,
  go,
  lowerFirst,
  parseDateValue,
  relativeTime,
  templateFor,
} from "../utils";

const ICONS: Record<AuditType, typeof PenLine> = {
  created: FilePenLine,
  sent: Send,
  viewed: Eye,
  signed: PenLine,
  completed: CheckCircle2,
  declined: Ban,
  voided: Ban,
};

function dayLabel(iso: string): string {
  const date = parseDateValue(iso);
  if (!date) return "Earlier";
  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diff = Math.round(
    (startOfToday.getTime() - startOfDate.getTime()) / 86_400_000,
  );
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return formatDateShort(iso);
}

export function ActivityPage() {
  const { envelopes } = useAppStore();

  const events = envelopes
    .flatMap((envelope) => envelope.audit.map((event) => ({ event, envelope })))
    .sort((a, b) => new Date(b.event.at).getTime() - new Date(a.event.at).getTime());

  const groups: Array<{ label: string; items: typeof events }> = [];
  for (const item of events) {
    const label = dayLabel(item.event.at);
    const existing = groups.find((group) => group.label === label);
    if (existing) existing.items.push(item);
    else groups.push({ label, items: [item] });
  }

  const signedCount = events.filter((item) => item.event.type === "signed").length;
  const sentCount = events.filter((item) => item.event.type === "sent").length;

  return (
    <div className="page activity-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">Audit trail</div>
          <h1 className="page-title">Activity</h1>
          <p className="page-subtitle">
            A running record of every send, open, and signature in your workspace.
          </p>
        </div>
      </div>

      <div className="activity-summary">
        <div className="activity-summary-card">
          <span className="stat-icon tone-forest">
            <ShieldCheck size={18} />
          </span>
          <div>
            <strong>{events.length} logged events</strong>
            <span>
              {sentCount} sent · {signedCount} signature{signedCount === 1 ? "" : "s"}
            </span>
          </div>
        </div>
        <p className="activity-summary-note">
          Each document keeps its own audit trail. Completed documents include a
          certificate of completion when you print or save them as PDF.
        </p>
      </div>

      {groups.length === 0 ? (
        <div className="empty-state panel">
          <div className="empty-orb">
            <Send size={22} />
          </div>
          <h2>No activity yet.</h2>
          <p>Create a document from a template and its events will appear here.</p>
          <button
            type="button"
            className="btn btn-dark"
            onClick={() => go("/templates")}
          >
            Start from a template
          </button>
        </div>
      ) : (
        <div className="activity-groups">
          {groups.map((group) => (
            <section className="activity-group" key={group.label}>
              <h2 className="activity-day">{group.label}</h2>
              <div className="panel activity-list">
                {group.items.map(({ event, envelope }) => {
                  const Icon = ICONS[event.type];
                  return (
                    <button
                      key={event.id}
                      type="button"
                      className="activity-row"
                      onClick={() => go(`/document/${envelope.id}`)}
                    >
                      <span className={`timeline-icon audit-${event.type}`}>
                        <Icon size={16} />
                      </span>
                      <span className="activity-copy">
                        <span className="timeline-text">
                          <strong>{event.actor}</strong> {lowerFirst(event.detail)}
                        </span>
                        <span className="timeline-meta">
                          {envelope.title} · {templateFor(envelope).name}
                        </span>
                      </span>
                      <span className="activity-time">
                        <span>{formatTime(event.at)}</span>
                        <small>{relativeTime(event.at)}</small>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
