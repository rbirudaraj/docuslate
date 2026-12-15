import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  ChevronRight,
  FileText,
  Plus,
  Search,
} from "lucide-react";
import { StatusBadge } from "../components/StatusBadge";
import { TemplateGlyph } from "../components/TemplateGlyph";
import { useAppStore } from "../store";
import type { Envelope } from "../types";
import {
  avatarColor,
  cx,
  firstName,
  formatDateShort,
  getSignedCount,
  go,
  initials,
  relativeTime,
  sortByUpdated,
  statusLabel,
  templateFor,
} from "../utils";

type FilterKey = "all" | "awaiting" | "completed" | "draft" | "other";

const FILTERS: Array<{ key: FilterKey; label: string }> = [
  { key: "all", label: "All" },
  { key: "awaiting", label: "Awaiting" },
  { key: "completed", label: "Completed" },
  { key: "draft", label: "Drafts" },
  { key: "other", label: "Declined & voided" },
];

function matchesFilter(envelope: Envelope, filter: FilterKey): boolean {
  if (filter === "all") return true;
  if (filter === "other") {
    return envelope.status === "declined" || envelope.status === "voided";
  }
  return envelope.status === filter;
}

function progressText(envelope: Envelope): string {
  if (envelope.status === "draft") return "Not shared yet";
  if (envelope.status === "declined") return "Declined to sign";
  if (envelope.status === "voided") return "Voided";
  return `${getSignedCount(envelope)} of ${envelope.signers.length} signed`;
}

export function DocumentsPage({ query }: { query: URLSearchParams }) {
  const { envelopes } = useAppStore();
  const [filter, setFilter] = useState<FilterKey>("all");
  const [search, setSearch] = useState("");

  useEffect(() => {
    const nextFilter = (query.get("filter") ?? "all") as FilterKey;
    setFilter(FILTERS.some((item) => item.key === nextFilter) ? nextFilter : "all");
    setSearch(query.get("q") ?? "");
  }, [query]);

  const sorted = useMemo(() => sortByUpdated(envelopes), [envelopes]);

  const counts = useMemo(() => {
    const result: Record<FilterKey, number> = {
      all: envelopes.length,
      awaiting: 0,
      completed: 0,
      draft: 0,
      other: 0,
    };
    for (const envelope of envelopes) {
      if (envelope.status === "awaiting") result.awaiting += 1;
      else if (envelope.status === "completed") result.completed += 1;
      else if (envelope.status === "draft") result.draft += 1;
      else result.other += 1;
    }
    return result;
  }, [envelopes]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sorted.filter((envelope) => {
      if (!matchesFilter(envelope, filter)) return false;
      if (!q) return true;
      return [
        envelope.title,
        templateFor(envelope).name,
        statusLabel(envelope),
        ...envelope.signers.map((signer) => `${signer.name} ${signer.email}`),
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [sorted, filter, search]);

  const emptyBecauseFilter = envelopes.length > 0 && visible.length === 0;

  return (
    <div className="page documents-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">Workspace</div>
          <h1 className="page-title">Documents</h1>
          <p className="page-subtitle">
            Every agreement in your private workspace — drafted, sent, or signed — in one tidy place.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-dark"
          onClick={() => go("/templates")}
        >
          <Plus size={17} /> New document
        </button>
      </div>

      <div className="doc-toolbar panel">
        <div className="filter-pills" role="tablist" aria-label="Filter documents">
          {FILTERS.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={filter === item.key}
              className={cx("filter-pill", filter === item.key && "filter-pill-active")}
              onClick={() => setFilter(item.key)}
            >
              {item.label}
              <span className="filter-count">{counts[item.key]}</span>
            </button>
          ))}
        </div>
        <div className="toolbar-search">
          <Search size={16} />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by title or signer…"
            aria-label="Search documents"
          />
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="empty-state panel">
          <div className="empty-orb">
            <FileText size={24} />
          </div>
          <h2>
            {emptyBecauseFilter
              ? "Nothing in this view."
              : "Your workspace is empty."}
          </h2>
          <p>
            {emptyBecauseFilter
              ? "Try another filter, or clear the search to see all documents."
              : "Pick a template, fill in the details, and share it for signature in minutes."}
          </p>
          {emptyBecauseFilter ? (
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => {
                setFilter("all");
                setSearch("");
              }}
            >
              Show all documents
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-dark"
              onClick={() => go("/templates")}
            >
              <Plus size={16} /> Start from a template
            </button>
          )}
        </div>
      ) : (
        <div className="doc-list panel">
          <div className="doc-list-head" aria-hidden="true">
            <span>Document</span>
            <span>Signers</span>
            <span>Progress</span>
            <span>Status</span>
            <span>Updated</span>
            <span />
          </div>
          {visible.map((envelope) => {
            const template = templateFor(envelope);
            const signed = getSignedCount(envelope);
            const total = envelope.signers.length || 1;
            const pct = Math.round((signed / total) * 100);
            const showBar =
              envelope.status === "awaiting" || envelope.status === "completed";
            return (
              <button
                key={envelope.id}
                type="button"
                className="doc-row"
                onClick={() => go(`/document/${envelope.id}`)}
              >
                <span className="doc-cell doc-main">
                  <span
                    className="doc-glyph"
                    style={{ background: template.tint, color: template.ink }}
                  >
                    <TemplateGlyph id={envelope.templateId} />
                  </span>
                  <span className="doc-main-copy">
                    <span className="doc-title">{envelope.title}</span>
                    <span className="doc-sub">
                      {template.name} · Created {formatDateShort(envelope.createdAt)}
                    </span>
                  </span>
                </span>

                <span className="doc-cell doc-signers">
                  {envelope.signers.length > 0 ? (
                    <>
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
                      <span className="signer-names">
                        {envelope.signers
                          .slice(0, 2)
                          .map((signer) => firstName(signer.name) || "Unassigned")
                          .join(", ")}
                      </span>
                    </>
                  ) : (
                    <span className="muted">No signers yet</span>
                  )}
                </span>

                <span className="doc-cell doc-progress">
                  {showBar && (
                    <span className="progress-track" aria-hidden="true">
                      <span
                        className={cx(
                          "progress-fill",
                          envelope.status === "completed" && "progress-fill-done",
                        )}
                        style={{ width: `${pct}%` }}
                      />
                    </span>
                  )}
                  <span className="progress-label">{progressText(envelope)}</span>
                </span>

                <span className="doc-cell doc-status">
                  <StatusBadge
                    envelope={envelope}
                    label={
                      envelope.status === "awaiting"
                        ? "Awaiting"
                        : envelope.status === "completed"
                          ? "Completed"
                          : undefined
                    }
                  />
                </span>

                <span className="doc-cell doc-updated">
                  {relativeTime(envelope.updatedAt)}
                </span>

                <span className="doc-cell doc-chevron">
                  <ChevronRight size={18} />
                </span>
              </button>
            );
          })}
          <div className="doc-list-foot">
            <span>
              {visible.length} document{visible.length === 1 ? "" : "s"} shown
            </span>
            <button
              type="button"
              className="text-link"
              onClick={() => go("/templates")}
            >
              Start another <ArrowRight size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
