import { useEffect, useMemo, useState, type CSSProperties } from "react";
import {
  ArrowRight,
  Check,
  Clock3,
  FilePlus2,
  Search,
  SlidersHorizontal,
  Sparkles,
  Users,
} from "lucide-react";
import { TemplateGlyph } from "../components/TemplateGlyph";
import { CATEGORIES, TEMPLATES } from "../templates";
import { go } from "../utils";

type Category = (typeof CATEGORIES)[number];

export function TemplatesPage({ query }: { query: URLSearchParams }) {
  const initialCategory = (query.get("category") ?? "All") as Category;
  const [category, setCategory] = useState<Category>(
    CATEGORIES.includes(initialCategory) ? initialCategory : "All",
  );
  const [search, setSearch] = useState(query.get("q") ?? "");

  useEffect(() => {
    const next = (query.get("category") ?? "All") as Category;
    setCategory(CATEGORIES.includes(next) ? next : "All");
    setSearch(query.get("q") ?? "");
  }, [query]);

  const visibleTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return TEMPLATES.filter((template) => {
      const matchesCategory = category === "All" || template.category === category;
      const matchesSearch =
        !q ||
        [template.name, template.category, template.description, template.longDescription]
          .join(" ")
          .toLowerCase()
          .includes(q);
      return matchesCategory && matchesSearch;
    });
  }, [category, search]);

  return (
    <div className="page templates-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">Template library</div>
          <h1 className="page-title">
            Start with the <em>good stuff.</em>
          </h1>
          <p className="page-subtitle">
            Practical starting points for the agreements founders, creators, and
            small teams actually sign. Edit every detail before you send.
          </p>
        </div>
        <div className="heading-chips">
          <span className="heading-chip">
            <Check size={14} /> {TEMPLATES.length} ready to use
          </span>
          <span className="heading-chip">No paywall, ever</span>
        </div>
      </div>

      <div className="analyze-cta panel builder-cta">
        <span className="analyze-cta-icon">
          <FilePlus2 size={20} />
        </span>
        <div className="analyze-cta-copy">
          <strong>Need something different?</strong>
          <span>
            Build a custom document from scratch with a step-by-step builder for
            page setup, containers, and fillable fields.
          </span>
        </div>
        <button
          type="button"
          className="btn btn-dark btn-sm"
          onClick={() => go("/build")}
        >
          <FilePlus2 size={15} /> Build a custom document
        </button>
      </div>

      <div className="analyze-cta panel">
        <span className="analyze-cta-icon">
          <Sparkles size={20} />
        </span>
        <div className="analyze-cta-copy">
          <strong>Already have your own template?</strong>
          <span>
            Let AI review an existing agreement for missing clauses, risks,
            signer roles, and editable fields.
          </span>
        </div>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => go("/analyze")}
        >
          <Sparkles size={15} /> Analyze a template
        </button>
      </div>

      <div className="template-toolbar">
        <div className="filter-pills" role="tablist" aria-label="Template categories">
          {CATEGORIES.map((item) => {
            const count =
              item === "All"
                ? TEMPLATES.length
                : TEMPLATES.filter((template) => template.category === item).length;
            return (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={category === item}
                className={`filter-pill ${category === item ? "filter-pill-active" : ""}`}
                onClick={() => setCategory(item)}
              >
                {item}
                <span className="filter-count">{count}</span>
              </button>
            );
          })}
        </div>
        <div className="toolbar-search">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Find a template…"
            aria-label="Search templates"
          />
        </div>
      </div>

      {visibleTemplates.length === 0 ? (
        <div className="empty-state panel">
          <div className="empty-orb">
            <SlidersHorizontal size={22} />
          </div>
          <h2>No templates match that.</h2>
          <p>Try a different category or a shorter search.</p>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => {
              setCategory("All");
              setSearch("");
            }}
          >
            Show all templates
          </button>
        </div>
      ) : (
        <div className="template-grid">
          {visibleTemplates.map((template) => (
            <article
              key={template.id}
              className={`tpl-card ${template.featured ? "tpl-featured" : ""}`}
              style={
                {
                  "--tpl-accent": template.accent,
                  "--tpl-tint": template.tint,
                  "--tpl-ink": template.ink,
                } as CSSProperties
              }
              role="link"
              tabIndex={0}
              onClick={() => go(`/template/${template.id}`)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  go(`/template/${template.id}`);
                }
              }}
              aria-label={`Preview ${template.name}`}
            >
              <div className="tpl-cover">
                <span className="tpl-cover-ring" aria-hidden="true" />
                {template.badge && <span className="tpl-badge">{template.badge}</span>}
                <span className="tpl-cover-icon">
                  <TemplateGlyph id={template.id} size={24} />
                </span>
                <div className="tpl-mini-paper" aria-hidden="true">
                  <span className="tpl-mini-kicker">{template.category}</span>
                  <span className="tpl-mini-title">{template.shortName}</span>
                  <span className="tpl-mini-line w-90" />
                  <span className="tpl-mini-line w-75" />
                  <span className="tpl-mini-line w-85" />
                  <svg className="tpl-mini-sig" viewBox="0 0 150 38">
                    <path
                      d="M6 25C20 8 30 32 44 20S64 5 77 22s24 10 38-7 17-3 29 1"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                  </svg>
                  <span className="tpl-mini-rule" />
                </div>
              </div>

              <div className="tpl-content">
                <div className="tpl-title-row">
                  <h2>{template.name}</h2>
                  <span className="tpl-time">
                    <Clock3 size={14} /> {template.minutes} min
                  </span>
                </div>
                <p className="tpl-desc">{template.description}</p>
                <div className="tpl-footer">
                  <span className="tpl-meta">
                    <Users size={15} />
                    {template.signerRoles.length} signers
                    <span className="meta-dot" />
                    {template.fields.length} fields
                  </span>
                  <div className="tpl-actions">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={(event) => {
                        event.stopPropagation();
                        go(`/template/${template.id}`);
                      }}
                    >
                      Preview
                    </button>
                    <button
                      type="button"
                      className="btn btn-dark btn-sm"
                      onClick={(event) => {
                        event.stopPropagation();
                        go(`/prepare/${template.id}`);
                      }}
                    >
                      Use template <ArrowRight size={14} />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <p className="legal-note centered">
        Templates are starting points, not legal advice. Have a qualified attorney
        review important agreements before signing.
      </p>
    </div>
  );
}
