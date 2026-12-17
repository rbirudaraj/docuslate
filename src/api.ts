import type { CustomBuilderState } from "./custom";
import type {
  AiAnalysis,
  AuthConfig,
  AuthProviders,
  EmailDelivery,
  Envelope,
  EnvelopeResponse,
  SigningContext,
  TemplateDef,
  User,
} from "./types";

export class ApiRequestError extends Error {
  status: number;
  code: string;
  extra: Record<string, unknown>;

  constructor(
    message: string,
    status: number,
    code = "request_failed",
    extra: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

interface HealthResponse {
  ok: boolean;
  service: string;
  version: string;
  emailMode: "live" | "console" | "off";
  aiConfigured: boolean;
}

interface MeResponse {
  user: User;
  config: AuthConfig;
}

interface AuthProvidersResponse {
  providers: AuthProviders;
}

interface RegisterResponse {
  user?: User;
  config?: AuthConfig;
  needsVerification?: boolean;
  email?: string;
  devCode?: string;
  emailSkipped?: boolean;
  message?: string;
}

interface MessageResponse {
  sent?: boolean;
  ok?: boolean;
  devCode?: string;
  message?: string;
}

interface ListEnvelopesResponse {
  envelopes: Envelope[];
}

interface SignResponse {
  envelope: Envelope;
  nextSigner?: { name: string; email: string } | null;
  emailDelivery?: EmailDelivery | null;
}

export interface EnvelopeInput {
  templateId: string;
  customTemplate?: TemplateDef;
  title: string;
  fields: Record<string, string>;
  signers: Array<{
    id: string;
    roleKey: string;
    roleLabel: string;
    capacity: string;
    name: string;
    email: string;
  }>;
  message: string;
  send: boolean;
}

type AnalyzePayload =
  | { text: string }
  | { filename: string; mimeType: string; dataBase64: string };

async function request<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  const { method = "GET", body, signal } = options;
  const hasBody = body !== undefined;
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      credentials: "same-origin",
      headers: hasBody ? { "content-type": "application/json" } : undefined,
      body: hasBody ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiRequestError(
      "The server is not reachable. Check your connection and try again.",
      0,
      "network_error",
    );
  }
  let data: Record<string, unknown> = {};
  try {
    data = (await response.json()) as Record<string, unknown>;
  } catch {
    data = {};
  }
  if (!response.ok) {
    throw new ApiRequestError(
      typeof data.message === "string"
        ? data.message
        : "Something went wrong. Try again.",
      response.status,
      typeof data.error === "string" ? data.error : "request_failed",
      data,
    );
  }
  return data as T;
}

export const api = {
  health: () => request<HealthResponse>("/health"),

  register: (input: { name: string; email: string; password: string }) =>
    request<RegisterResponse>("/auth/register", {
      method: "POST",
      body: input,
    }),

  verify: (input: { email: string; code: string }) =>
    request<MeResponse>("/auth/verify", { method: "POST", body: input }),

  resendCode: (input: { email: string; purpose?: "verify_email" | "reset_password" }) =>
    request<MessageResponse>("/auth/resend-code", {
      method: "POST",
      body: input,
    }),

  login: (input: { email: string; password: string }) =>
    request<MeResponse>("/auth/login", { method: "POST", body: input }),

  logout: () => request<{ ok: boolean }>("/auth/logout", { method: "POST" }),

  forgotPassword: (input: { email: string }) =>
    request<MessageResponse>("/auth/forgot-password", {
      method: "POST",
      body: input,
    }),

  resetPassword: (input: { email: string; code: string; password: string }) =>
    request<MessageResponse>("/auth/reset-password", {
      method: "POST",
      body: input,
    }),

  me: () => request<MeResponse>("/auth/me"),

  authProviders: () => request<AuthProvidersResponse>("/auth/providers"),

  listEnvelopes: () => request<ListEnvelopesResponse>("/envelopes"),

  getEnvelope: (id: string) =>
    request<{ envelope: Envelope }>(`/envelopes/${encodeURIComponent(id)}`),

  createEnvelope: (input: EnvelopeInput) =>
    request<EnvelopeResponse>("/envelopes", { method: "POST", body: input }),

  updateEnvelope: (id: string, input: EnvelopeInput) =>
    request<EnvelopeResponse>(`/envelopes/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: input,
    }),

  voidEnvelope: (id: string) =>
    request<{ envelope: Envelope }>(`/envelopes/${encodeURIComponent(id)}/void`, {
      method: "POST",
    }),

  deleteEnvelope: (id: string) =>
    request<{ ok: boolean }>(`/envelopes/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),

  signGet: (token: string) =>
    request<SigningContext>(`/sign/${encodeURIComponent(token)}`),

  signSubmit: (
    token: string,
    input: {
      eConsent: boolean;
      signConsent: boolean;
      signature: { type: "draw" | "type"; value: string; font?: "caveat" };
    },
  ) =>
    request<SignResponse>(`/sign/${encodeURIComponent(token)}/sign`, {
      method: "POST",
      body: input,
    }),

  signDecline: (token: string, reason: string) =>
    request<SignResponse>(`/sign/${encodeURIComponent(token)}/decline`, {
      method: "POST",
      body: { reason },
    }),

  analyze: (input: AnalyzePayload) =>
    request<{ analysis: AiAnalysis }>("/ai/analyze", {
      method: "POST",
      body: input,
    }),

  generateTemplate: (input: { description: string }) =>
    request<{ draft: CustomBuilderState }>("/ai/generate-template", {
      method: "POST",
      body: input,
    }),
};
