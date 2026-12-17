import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";
import { Brand } from "./components/Brand";
import { Sidebar } from "./components/Sidebar";
import { TopBar } from "./components/TopBar";
import { ActivityPage } from "./pages/Activity";
import { AnalyzePage } from "./pages/Analyze";
import { AuthPage } from "./pages/AuthPage";
import { BuilderPage } from "./pages/Builder";
import { DashboardPage } from "./pages/Dashboard";
import { DocumentDetailPage } from "./pages/DocumentDetail";
import { DocumentsPage } from "./pages/Documents";
import { PreparePage } from "./pages/Prepare";
import { SignPage } from "./pages/Sign";
import { TemplateDetailPage } from "./pages/TemplateDetail";
import { TemplatesPage } from "./pages/Templates";
import { StoreProvider, useAppStore } from "./store";
import type { Notify } from "./types";
import { cx, go, parseRoute, uid } from "./utils";

interface Toast {
  id: string;
  message: string;
  tone: "default" | "success" | "danger";
}

function ToastViewport({ toasts }: { toasts: Toast[] }) {
  return (
    <div className="toast-viewport" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => {
        const Icon =
          toast.tone === "success"
            ? CheckCircle2
            : toast.tone === "danger"
              ? AlertCircle
              : Info;
        return (
          <div key={toast.id} className={cx("toast", `toast-${toast.tone}`)}>
            <Icon size={17} />
            <span>{toast.message}</span>
          </div>
        );
      })}
    </div>
  );
}

function AppLoading() {
  return (
    <div className="app-loading" role="status">
      <Brand />
      <span className="app-loading-text">Opening your workspace…</span>
    </div>
  );
}

function AppContent() {
  const { user, authReady } = useAppStore();
  const [hash, setHash] = useState(() => window.location.hash || "#/");
  const [menuOpen, setMenuOpen] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => {
    const handleHash = () => {
      setHash(window.location.hash || "#/");
      setMenuOpen(false);
    };
    window.addEventListener("hashchange", handleHash);
    return () => window.removeEventListener("hashchange", handleHash);
  }, []);

  const route = useMemo(() => parseRoute(hash), [hash]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [hash]);

  const notify = useCallback<Notify>((message, tone = "default") => {
    const id = uid("toast");
    setToasts((current) => [...current, { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id));
    }, 3600);
  }, []);

  if (route.page === "sign") {
    return (
      <>
        <SignPage key={route.token} token={route.token} notify={notify} />
        <ToastViewport toasts={toasts} />
      </>
    );
  }

  if (!authReady) {
    return (
      <>
        <AppLoading />
        <ToastViewport toasts={toasts} />
      </>
    );
  }

  if (!user) {
    return (
      <>
        <AuthPage notify={notify} />
        <ToastViewport toasts={toasts} />
      </>
    );
  }

  let page: ReactNode;
  switch (route.page) {
    case "dashboard":
      page = <DashboardPage />;
      break;
    case "documents":
      page = <DocumentsPage query={route.query} />;
      break;
    case "templates":
      page = <TemplatesPage query={route.query} />;
      break;
    case "template":
      page = <TemplateDetailPage key={route.id} id={route.id} />;
      break;
    case "prepare":
      page = (
        <PreparePage
          key={`${route.templateId}:${route.query.get("draft") ?? "new"}`}
          templateId={route.templateId}
          query={route.query}
          notify={notify}
        />
      );
      break;
    case "builder":
      page = (
        <BuilderPage
          key={route.query.get("draft") ?? "new"}
          query={route.query}
          notify={notify}
        />
      );
      break;
    case "document":
      page = (
        <DocumentDetailPage key={route.id} id={route.id} notify={notify} />
      );
      break;
    case "activity":
      page = <ActivityPage />;
      break;
    case "analyze":
      page = <AnalyzePage />;
      break;
    default:
      page = (
        <div className="page">
          <div className="empty-state panel">
            <div className="empty-orb">
              <Info size={24} />
            </div>
            <h2>That page is not here.</h2>
            <p>The link may be old, or the address may have a typo.</p>
            <button type="button" className="btn btn-dark" onClick={() => go("/")}>
              Back to your desk
            </button>
          </div>
        </div>
      );
  }

  return (
    <>
      <div className="app-shell">
        <Sidebar route={route} open={menuOpen} onClose={() => setMenuOpen(false)} />
        <div className="main-area">
          <TopBar onMenu={() => setMenuOpen(true)} />
          <main>{page}</main>
        </div>
      </div>
      <ToastViewport toasts={toasts} />
    </>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <AppContent />
    </StoreProvider>
  );
}
