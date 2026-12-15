import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  FileText,
  Menu,
  Plus,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { TEMPLATES } from "../templates";
import { useAppStore } from "../store";
import { go, templateFor } from "../utils";
import { StatusBadge } from "./StatusBadge";
import { TemplateGlyph } from "./TemplateGlyph";

export function TopBar({ onMenu }: { onMenu: () => void }) {
  const { envelopes } = useAppStore();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const trimmed = query.trim().toLowerCase();

  const templateResults = useMemo(() => {
    if (!trimmed) return [];
    return TEMPLATES.filter((template) =>
      [template.name, template.category, template.description]
        .join(" ")
        .toLowerCase()
        .includes(trimmed),
    ).slice(0, 3);
  }, [trimmed]);

  const documentResults = useMemo(() => {
    if (!trimmed) return [];
    return envelopes
      .filter((envelope) =>
        [
          envelope.title,
          templateFor(envelope).name,
          ...envelope.signers.map((signer) => `${signer.name} ${signer.email}`),
        ]
          .join(" ")
          .toLowerCase()
          .includes(trimmed),
      )
      .slice(0, 4);
  }, [envelopes, trimmed]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (event.key === "/" && !typing) {
        event.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);

  function choose(path: string) {
    setQuery("");
    setOpen(false);
    go(path);
  }

  const hasResults = templateResults.length > 0 || documentResults.length > 0;

  return (
    <header className="topbar">
      <button
        type="button"
        className="icon-btn topbar-menu"
        onClick={onMenu}
        aria-label="Open navigation"
      >
        <Menu size={20} />
      </button>

      <div className="global-search" ref={boxRef}>
        <Search size={17} className="search-icon" aria-hidden="true" />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setOpen(false);
              event.currentTarget.blur();
            }
            if (event.key === "Enter" && trimmed) {
              event.preventDefault();
              choose(`/documents?q=${encodeURIComponent(query.trim())}`);
            }
          }}
          placeholder="Search documents and templates…"
          aria-label="Search documents and templates"
        />
        {query ? (
          <button
            type="button"
            className="search-clear"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
          >
            <X size={14} />
          </button>
        ) : (
          <kbd className="search-kbd">/</kbd>
        )}

        {open && trimmed && (
          <div className="search-panel">
            {!hasResults && (
              <div className="search-empty">
                <Search size={18} />
                <span>No documents or templates match “{query.trim()}”.</span>
              </div>
            )}

            {templateResults.length > 0 && (
              <div className="search-group">
                <div className="search-group-label">Templates</div>
                {templateResults.map((template) => (
                  <button
                    key={template.id}
                    type="button"
                    className="search-row"
                    onClick={() => choose(`/template/${template.id}`)}
                  >
                    <span
                      className="mini-glyph"
                      style={{
                        background: template.tint,
                        color: template.ink,
                      }}
                    >
                      <TemplateGlyph id={template.id} size={16} />
                    </span>
                    <span className="search-row-copy">
                      <span className="search-row-title">{template.name}</span>
                      <span className="search-row-meta">
                        {template.category} · {template.minutes} min to prepare
                      </span>
                    </span>
                    <ArrowRight size={15} />
                  </button>
                ))}
              </div>
            )}

            {documentResults.length > 0 && (
              <div className="search-group">
                <div className="search-group-label">Documents</div>
                {documentResults.map((envelope) => {
                  const template = templateFor(envelope);
                  return (
                    <button
                      key={envelope.id}
                      type="button"
                      className="search-row"
                      onClick={() => choose(`/document/${envelope.id}`)}
                    >
                      <span
                        className="mini-glyph"
                        style={{ background: template.tint, color: template.ink }}
                      >
                        <FileText size={16} />
                      </span>
                      <span className="search-row-copy">
                        <span className="search-row-title">{envelope.title}</span>
                        <span className="search-row-meta">
                          {template.name}
                        </span>
                      </span>
                      <StatusBadge envelope={envelope} />
                    </button>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              className="search-all"
              onClick={() =>
                choose(`/documents?q=${encodeURIComponent(query.trim())}`)
              }
            >
              Search all documents for “{query.trim()}”
              <ArrowRight size={14} />
            </button>
          </div>
        )}
      </div>

      <div className="topbar-actions">
        <span
          className="local-pill"
          title="Only your signed-in account can see your documents"
        >
          <ShieldCheck size={14} />
          Private workspace
        </span>
        <button
          type="button"
          className="btn btn-dark btn-sm topbar-new"
          onClick={() => go("/templates")}
        >
          <Plus size={16} />
          <span>New document</span>
        </button>
      </div>
    </header>
  );
}
