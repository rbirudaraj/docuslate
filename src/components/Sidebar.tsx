import {
  Activity,
  FilePlus2,
  Files,
  LayoutDashboard,
  Library,
  LogOut,
  ShieldCheck,
  Sparkles,
  X,
  type LucideIcon,
} from "lucide-react";
import { TEMPLATES } from "../templates";
import { useAppStore } from "../store";
import type { Route } from "../types";
import { cx, go, initials } from "../utils";
import { Brand } from "./Brand";

interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
  active: boolean;
  count?: number;
}

export function Sidebar({
  route,
  open,
  onClose,
}: {
  route: Route;
  open: boolean;
  onClose: () => void;
}) {
  const { user, config, envelopes, signOut } = useAppStore();

  const items: NavItem[] = [
    {
      label: "Overview",
      path: "/",
      icon: LayoutDashboard,
      active: route.page === "dashboard",
    },
    {
      label: "Documents",
      path: "/documents",
      icon: Files,
      active: route.page === "documents" || route.page === "document",
      count: envelopes.length,
    },
    {
      label: "Templates",
      path: "/templates",
      icon: Library,
      active:
        route.page === "templates" ||
        route.page === "template" ||
        route.page === "prepare",
      count: TEMPLATES.length,
    },
    {
      label: "Builder",
      path: "/build",
      icon: FilePlus2,
      active:
        route.page === "builder" ||
        (route.page === "prepare" && route.templateId === "custom"),
    },
    {
      label: "AI review",
      path: "/analyze",
      icon: Sparkles,
      active: route.page === "analyze",
    },
    {
      label: "Activity",
      path: "/activity",
      icon: Activity,
      active: route.page === "activity",
    },
  ];

  function navigate(path: string) {
    go(path);
    onClose();
  }

  async function handleSignOut() {
    onClose();
    await signOut();
    go("/");
  }

  return (
    <>
      {open && (
        <div className="sidebar-scrim" onClick={onClose} aria-hidden="true" />
      )}
      <aside className={cx("sidebar", open && "sidebar-open")} aria-label="Main navigation">
        <div className="sidebar-top">
          <button
            type="button"
            className="brand-button"
            onClick={() => navigate("/")}
            aria-label="DocuSlate home"
          >
            <Brand light />
          </button>
          <button
            type="button"
            className="icon-btn sidebar-close"
            onClick={onClose}
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>

        <div className="workspace-chip">
          <span className="workspace-mark">
            {initials(user?.name || user?.email || "You").slice(0, 1)}
          </span>
          <div className="workspace-copy">
            <span className="workspace-name">{user?.name || "Your workspace"}</span>
            <span className="workspace-meta" title={user?.email}>
              {user?.email || "Private account"}
            </span>
          </div>
        </div>

        <div className="nav-label">Workspace</div>
        <nav className="nav-list">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.path}
                type="button"
                className={cx("nav-item", item.active && "nav-item-active")}
                onClick={() => navigate(item.path)}
                aria-current={item.active ? "page" : undefined}
              >
                <Icon size={18} strokeWidth={1.9} />
                <span>{item.label}</span>
                {typeof item.count === "number" && (
                  <span className="nav-count">{item.count}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-spacer" />

        <div className="sidebar-note">
          <div className="sidebar-note-icon">
            <ShieldCheck size={17} />
          </div>
          <strong>Private by default</strong>
          <p>
            Documents, signatures, and audit trails are stored in your account —
            not in this browser.
            {config?.emailMode === "live"
              ? " Signing emails go out automatically."
              : config?.emailMode === "console"
                ? " Local dev: signing emails print to the server console instead of being sent."
                : " Email delivery is off, so share signing links from each document."}
          </p>
        </div>
        <button
          type="button"
          className="sidebar-signout"
          onClick={handleSignOut}
        >
          <LogOut size={16} />
          <span>Sign out</span>
        </button>
        <div className="sidebar-foot">
          <span>DocuSlate 1.2</span>
          <span>MIT License</span>
        </div>
      </aside>
    </>
  );
}
