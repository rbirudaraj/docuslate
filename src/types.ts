export type BuiltInTemplateId =
  | "nda"
  | "founders-vesting"
  | "advisor"
  | "contractor"
  | "offer-letter"
  | "website-sale"
  | "high-ticket-coaching"
  | "auction-property"
  | "influencer-brand-deal"
  | "digital-resale-license";

export type TemplateId = BuiltInTemplateId | "custom";

export type EnvelopeStatus = "draft" | "awaiting" | "completed" | "declined" | "voided";
export type SignerStatus = "pending" | "signed" | "declined";
export type FieldType = "text" | "textarea" | "date" | "number" | "select";

export interface TemplateField {
  key: string;
  label: string;
  type: FieldType;
  placeholder?: string;
  help?: string;
  defaultValue?: string;
  options?: string[];
  required?: boolean;
  wide?: boolean;
}

export interface SignerRoleDef {
  key: string;
  label: string;
  capacity: string;
  blurb: string;
  defaultName?: string;
  defaultEmail?: string;
}

export type Block =
  | { type: "title"; text: string }
  | { type: "subtitle"; text: string }
  | { type: "preamble"; text: string }
  | { type: "heading"; text: string }
  | { type: "para"; text: string }
  | { type: "list"; items: string[]; ordered?: boolean }
  | { type: "table"; headers: string[]; rows: string[][] }
  | { type: "box"; title?: string; text: string; items?: string[] }
  | { type: "vestingSchedule" }
  | { type: "signatures" }
  | { type: "note"; text: string }
  | { type: "spacer" };

export type TemplateCategory =
  | "Confidentiality"
  | "Equity"
  | "Advisory"
  | "Hiring"
  | "Sales"
  | "Real Estate"
  | "Creator"
  | "Custom";

export interface TemplateDef {
  id: TemplateId;
  name: string;
  shortName: string;
  category: TemplateCategory;
  description: string;
  longDescription: string;
  accent: string;
  tint: string;
  ink: string;
  badge?: string;
  featured?: boolean;
  minutes: number;
  defaultTitle: string;
  signerRoles: SignerRoleDef[];
  fields: TemplateField[];
  highlights: string[];
  pages: Block[][];
}

export interface Signature {
  type: "draw" | "type";
  value: string;
  font?: "caveat";
  signedAt: string;
}

export interface Signer {
  id: string;
  roleKey: string;
  roleLabel: string;
  capacity: string;
  name: string;
  email: string;
  status: SignerStatus;
  signedAt?: string;
  signature?: Signature;
  declinedAt?: string;
  declineReason?: string;
}

export type AuditType =
  | "created"
  | "sent"
  | "viewed"
  | "signed"
  | "completed"
  | "declined"
  | "voided";

export interface AuditEvent {
  id: string;
  at: string;
  type: AuditType;
  actor: string;
  detail: string;
  signerId?: string;
}

export interface Envelope {
  id: string;
  templateId: TemplateId;
  customTemplate?: TemplateDef;
  title: string;
  status: EnvelopeStatus;
  fields: Record<string, string>;
  signers: Signer[];
  message?: string;
  createdAt: string;
  updatedAt: string;
  sentAt?: string;
  completedAt?: string;
  voidedAt?: string;
  audit: AuditEvent[];
  links?: Record<string, string>;
}

export interface User {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  createdAt: string;
}

export interface AuthConfig {
  emailMode: "live" | "console" | "off";
  aiConfigured: boolean;
}

export interface AuthProviders {
  google: boolean;
  github: boolean;
}

export interface EmailDelivery {
  mode: "live" | "console" | "off";
  delivered: boolean;
  to?: string;
  error?: string;
}

export interface EnvelopeResponse {
  envelope: Envelope;
  emailDelivery?: EmailDelivery | null;
  nextSigner?: { name: string; email: string } | null;
}

export interface SigningContext {
  envelope: Envelope;
  signerId: string;
  expiresAt: string;
}

export interface AiAnalysis {
  documentType: string;
  summary: string;
  missingClauses: Array<{ clause: string; why: string }>;
  risks: Array<{ clause: string; issue: string; severity: "low" | "medium" | "high" }>;
  signers: Array<{ role: string; reason: string }>;
  fields: Array<{ label: string; type: string }>;
  outline: Array<{ heading: string; summary: string }>;
  meta: {
    model: string;
    truncated: boolean;
    characters: number;
    pages?: number | null;
    notes?: string[];
  };
  disclaimer: string;
}

export type Route =
  | { page: "dashboard" }
  | { page: "documents"; query: URLSearchParams }
  | { page: "templates"; query: URLSearchParams }
  | { page: "template"; id: BuiltInTemplateId; query: URLSearchParams }
  | { page: "prepare"; templateId: TemplateId; query: URLSearchParams }
  | { page: "builder"; query: URLSearchParams }
  | { page: "document"; id: string; query: URLSearchParams }
  | { page: "sign"; token: string }
  | { page: "activity" }
  | { page: "analyze" }
  | { page: "not-found" };

export type Notify = (message: string, tone?: "default" | "success" | "danger") => void;
