import {
  compressToEncodedURIComponent,
  decompressFromEncodedURIComponent,
} from "lz-string";
import { TEMPLATE_MAP, isTemplateId } from "./templates";
import type {
  AuditEvent,
  AuditType,
  Envelope,
  Route,
  SharePayload,
  Signer,
  TemplateDef,
  TemplateId,
} from "./types";

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export function uid(prefix = "id"): string {
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${random}`;
}

export function todayISO(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

export function dateDaysAgoISO(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

export function isoDaysAgo(days: number, hour = 10, minute = 0): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
}

export function parseDateValue(value?: string): Date | null {
  if (!value) return null;
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = new Date(dateOnly ? `${value}T12:00:00` : value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDateLong(value?: string): string {
  const date = parseDateValue(value);
  if (!date) return "";
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(date);
}

export function formatDateShort(value?: string): string {
  const date = parseDateValue(value);
  if (!date) return "—";
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
}

export function formatDateTime(value?: string): string {
  const date = parseDateValue(value);
  if (!date) return "—";
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function relativeTime(value?: string): string {
  const date = parseDateValue(value);
  if (!date) return "";
  const diff = Date.now() - date.getTime();
  if (diff < 45_000) return "just now";
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "yesterday";
  if (days < 7) return `${days}d ago`;
  return formatDateShort(value);
}

export function formatTime(value?: string): string {
  const date = parseDateValue(value);
  if (!date) return "—";
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function initials(name: string): string {
  const clean = name.trim();
  if (!clean) return "?";
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || "there";
}

export function lowerFirst(text: string): string {
  return text ? text.charAt(0).toLowerCase() + text.slice(1) : text;
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}

const AVATAR_COLORS = [
  "#E4F0DD",
  "#FBE6DD",
  "#E8ECFB",
  "#FBF0D8",
  "#DDF3EE",
  "#EFE4F5",
];

export function avatarColor(seed: string): { background: string; color: string } {
  const sum = Array.from(seed).reduce((acc, char) => acc + char.charCodeAt(0), 0);
  const background = AVATAR_COLORS[sum % AVATAR_COLORS.length];
  return { background, color: "#1B2C24" };
}

export function templateFor(env: Envelope): TemplateDef {
  return TEMPLATE_MAP[env.templateId];
}

export function getSignedCount(env: Envelope): number {
  return env.signers.filter((signer) => signer.status === "signed").length;
}

export function getActiveSigner(env: Envelope): Signer | undefined {
  if (env.status !== "awaiting") return undefined;
  return env.signers.find((signer) => signer.status === "pending");
}

export function statusLabel(env: Envelope): string {
  switch (env.status) {
    case "draft":
      return "Draft";
    case "awaiting":
      return "Awaiting signature";
    case "completed":
      return "Completed";
    case "declined":
      return "Declined";
    case "voided":
      return "Voided";
  }
}

export type StatusTone = "neutral" | "blue" | "lime" | "red" | "amber";

export function statusTone(status: Envelope["status"]): StatusTone {
  switch (status) {
    case "awaiting":
      return "blue";
    case "completed":
      return "lime";
    case "declined":
      return "red";
    case "voided":
      return "neutral";
    default:
      return "amber";
  }
}

export function makeAudit(
  type: AuditType,
  actor: string,
  detail: string,
  signerId?: string,
): AuditEvent {
  return {
    id: uid("evt"),
    at: new Date().toISOString(),
    type,
    actor,
    detail,
    ...(signerId ? { signerId } : {}),
  };
}

export function sortByUpdated(envelopes: Envelope[]): Envelope[] {
  return [...envelopes].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
}

export function encodeEnvelope(envelope: Envelope): string {
  const payload: SharePayload = { v: 1, envelope };
  return compressToEncodedURIComponent(JSON.stringify(payload));
}

export function decodeEnvelopePayload(data: string | null): SharePayload | null {
  if (!data) return null;
  try {
    const json = decompressFromEncodedURIComponent(data);
    if (!json) return null;
    const parsed = JSON.parse(json) as SharePayload;
    if (!parsed || parsed.v !== 1 || !parsed.envelope?.id) return null;
    if (!Array.isArray(parsed.envelope.signers)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function appBase(): string {
  return window.location.href.split("#")[0];
}

export function makeSignLink(envelope: Envelope, signerId: string): string {
  const data = encodeURIComponent(encodeEnvelope(envelope));
  return `${appBase()}#/sign/${encodeURIComponent(envelope.id)}/${encodeURIComponent(signerId)}?d=${data}`;
}

export function makeDocumentLink(envelope: Envelope): string {
  const data = encodeURIComponent(encodeEnvelope(envelope));
  return `${appBase()}#/document/${encodeURIComponent(envelope.id)}?d=${data}`;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the legacy copy path.
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "true");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    area.style.top = "0";
    document.body.appendChild(area);
    area.focus();
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export function initFields(
  template: TemplateDef,
  existing?: Record<string, string>,
): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const field of template.fields) {
    if (existing && typeof existing[field.key] === "string") {
      fields[field.key] = existing[field.key];
    } else if (field.defaultValue === "today") {
      fields[field.key] = todayISO();
    } else {
      fields[field.key] = field.defaultValue ?? "";
    }
  }
  return fields;
}

export function initSigners(
  template: TemplateDef,
  existing?: Signer[],
): Signer[] {
  return template.signerRoles.map((role, index) => {
    const prior = existing?.[index];
    if (prior) {
      return {
        ...prior,
        id: prior.id || uid("sig"),
        roleKey: role.key,
        roleLabel: role.label,
        capacity: role.capacity,
      };
    }
    return {
      id: uid("sig"),
      roleKey: role.key,
      roleLabel: role.label,
      capacity: role.capacity,
      name: role.defaultName ?? "",
      email: role.defaultEmail ?? "",
      status: "pending",
    };
  });
}

function cleanSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export function parseRoute(hash: string): Route {
  const raw = hash.replace(/^#\/?/, "");
  const [pathPart, queryPart = ""] = raw.split("?");
  const query = new URLSearchParams(queryPart);
  const segments = pathPart.split("/").filter(Boolean).map(cleanSegment);

  if (segments.length === 0) return { page: "dashboard" };

  switch (segments[0]) {
    case "documents":
      return { page: "documents", query };
    case "templates":
      return { page: "templates", query };
    case "template": {
      const id = segments[1];
      if (isTemplateId(id)) return { page: "template", id, query };
      return { page: "not-found" };
    }
    case "prepare": {
      const templateId = segments[1];
      if (isTemplateId(templateId)) {
        return { page: "prepare", templateId, query };
      }
      return { page: "not-found" };
    }
    case "document": {
      const id = segments[1];
      if (id) return { page: "document", id, query };
      return { page: "not-found" };
    }
    case "sign": {
      const envelopeId = segments[1];
      const signerId = segments[2];
      if (envelopeId && signerId) {
        return { page: "sign", envelopeId, signerId, query };
      }
      return { page: "not-found" };
    }
    case "activity":
      return { page: "activity" };
    default:
      return { page: "not-found" };
  }
}

export function go(path: string): void {
  const hash = path.startsWith("#")
    ? path
    : `#${path.startsWith("/") ? "" : "/"}${path}`;
  if (window.location.hash === hash) {
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  } else {
    window.location.hash = hash;
  }
  window.scrollTo({ top: 0, behavior: "auto" });
}

export function templatePath(id: TemplateId): string {
  return `/template/${id}`;
}

export function preparePath(id: TemplateId, draftId?: string): string {
  return `/prepare/${id}${draftId ? `?draft=${encodeURIComponent(draftId)}` : ""}`;
}
