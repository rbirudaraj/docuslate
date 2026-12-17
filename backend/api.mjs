import {
  createHash,
  randomBytes,
  randomInt,
  randomUUID,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import {
  analyzeDocument,
  aiState,
  cleanPastedText,
  extractUploadText,
  generateTemplateDraft,
} from "./ai.mjs";
import {
  emailState,
  sendCompletionNotice,
  sendDeclineNotice,
  sendSigningEmail,
  sendVerificationCode,
} from "./email.mjs";
import { ApiError } from "./errors.mjs";

const scrypt = promisify(scryptCallback);

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const SIGN_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const CODE_TTL_MS = 10 * 60 * 1000;
const CODE_COOLDOWN_MS = 60 * 1000;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILURES = 5;
const LOGIN_LOCK_MS = 15 * 60 * 1000;
const AI_WINDOW_MS = 24 * 60 * 60 * 1000;
const AI_MAX_REQUESTS = 5;
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const MAX_FILE_BYTES = 3 * 1024 * 1024;
const MAX_BODY_CHARS = 4_500_000;
const SESSION_COOKIE = "docuslate_session";

const OAUTH_PROVIDERS = {
  google: {
    label: "Google",
    authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: "https://oauth2.googleapis.com/token",
    profileUrl: "https://openidconnect.googleapis.com/v1/userinfo",
    scope: "openid email profile",
  },
  github: {
    label: "GitHub",
    authorizeUrl: "https://github.com/login/oauth/authorize",
    tokenUrl: "https://github.com/login/oauth/access_token",
    profileUrl: "https://api.github.com/user",
    emailsUrl: "https://api.github.com/user/emails",
    scope: "read:user user:email",
  },
};

const TEMPLATE_NAMES = {
  nda: "Mutual NDA",
  "founders-vesting": "Founders Vesting Agreement",
  advisor: "Startup Advisor Agreement",
  contractor: "Independent Contractor Agreement",
  "offer-letter": "Employment Offer Letter",
  "website-sale": "Website & Digital Asset Sale Agreement",
  "high-ticket-coaching": "High-Ticket Coaching & Consulting Agreement",
  "auction-property": "Real Estate Auction Purchase Agreement",
  "influencer-brand-deal": "Influencer Brand Collaboration Agreement",
  "digital-resale-license": "Digital Product Resale License",
  custom: "Custom document",
};

const CUSTOM_FIELD_TYPES = new Set(["text", "textarea", "date", "number", "select"]);

function cleanCustomString(value, max) {
  return String(value ?? "").slice(0, max);
}

function cleanCustomList(value, maxItems, maxLength) {
  if (!Array.isArray(value)) return [];
  return value
    .slice(0, maxItems)
    .map((item) => cleanCustomString(item, maxLength));
}

function cleanCustomColor(value, fallback) {
  const raw = String(value ?? "").trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(raw) ? raw : fallback;
}

function sanitizeCustomBlock(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const type = String(raw.type ?? "");
  const text = cleanCustomString(raw.text, 5000);
  switch (type) {
    case "title":
      return { type, text: text.slice(0, 200) };
    case "subtitle":
      return { type, text: text.slice(0, 300) };
    case "preamble":
    case "heading":
    case "para":
    case "note":
      return { type, text };
    case "list": {
      const items = cleanCustomList(raw.items, 40, 1000).filter((item) => item.trim());
      if (items.length === 0) return null;
      return raw.ordered ? { type, items, ordered: true } : { type, items };
    }
    case "table": {
      const headers = cleanCustomList(raw.headers, 8, 120);
      if (headers.length === 0) return null;
      const rows = (Array.isArray(raw.rows) ? raw.rows : [])
        .slice(0, 40)
        .map((row) => cleanCustomList(row, 8, 300));
      return { type, headers, rows };
    }
    case "box": {
      const title = cleanCustomString(raw.title, 200);
      const items = cleanCustomList(raw.items, 30, 500).filter((item) => item.trim());
      if (!title.trim() && !text.trim() && items.length === 0) return null;
      return items.length > 0
        ? { type, title, text, items }
        : { type, title, text };
    }
    case "spacer":
    case "signatures":
      return { type };
    default:
      return null;
  }
}

function sanitizeCustomField(raw, seenKeys) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const key = String(raw.key ?? "").trim();
  if (!/^[a-zA-Z0-9_]{1,40}$/.test(key) || seenKeys.has(key)) return null;
  seenKeys.add(key);
  const label = cleanCustomString(raw.label, 100).trim() || key;
  const type = CUSTOM_FIELD_TYPES.has(raw.type) ? raw.type : "text";
  const field = { key, label, type };
  if (raw.placeholder) field.placeholder = cleanCustomString(raw.placeholder, 160);
  if (raw.help) field.help = cleanCustomString(raw.help, 240);
  if (raw.defaultValue !== undefined && raw.defaultValue !== null) {
    field.defaultValue = cleanCustomString(raw.defaultValue, 500);
  }
  if (type === "select") {
    const options = cleanCustomList(raw.options, 20, 120)
      .map((item) => item.trim())
      .filter(Boolean);
    field.options = options.length > 0 ? options : ["Option 1"];
  }
  if (raw.required) field.required = true;
  if (raw.wide) field.wide = true;
  return field;
}

function sanitizeCustomTemplate(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new ApiError(
      400,
      "invalid_template",
      "Add at least one page to your custom template.",
    );
  }
  const pagesRaw = Array.isArray(raw.pages) ? raw.pages.slice(0, 30) : [];
  const pages = pagesRaw.map((page) =>
    Array.isArray(page)
      ? page
          .slice(0, 100)
          .map((block) => sanitizeCustomBlock(block))
          .filter(Boolean)
      : [],
  );
  if (pages.length === 0 || pages.every((page) => page.length === 0)) {
    throw new ApiError(
      400,
      "invalid_template",
      "Add at least one page with content to your custom template.",
    );
  }
  const seenFieldKeys = new Set();
  const fields = (Array.isArray(raw.fields) ? raw.fields : [])
    .slice(0, 40)
    .map((field) => sanitizeCustomField(field, seenFieldKeys))
    .filter(Boolean);
  const seenRoleKeys = new Set();
  const signerRoles = (Array.isArray(raw.signerRoles) ? raw.signerRoles : [])
    .slice(0, 8)
    .map((role, index) => {
      if (!role || typeof role !== "object") return null;
      let key = String(role.key ?? "");
      if (!/^[a-zA-Z0-9_-]{1,40}$/.test(key) || seenRoleKeys.has(key)) {
        key = `role${index + 1}`;
        while (seenRoleKeys.has(key)) key = `${key}x`;
      }
      seenRoleKeys.add(key);
      const label = cleanCustomString(role.label, 100).trim() || `Signer ${index + 1}`;
      return {
        key,
        label,
        capacity: cleanCustomString(role.capacity, 160).trim() || label,
        blurb: cleanCustomString(role.blurb, 200).trim(),
      };
    })
    .filter(Boolean);
  if (signerRoles.length === 0) {
    signerRoles.push({
      key: "signer1",
      label: "Signer",
      capacity: "Signer",
      blurb: "",
    });
  }
  const name =
    cleanCustomString(raw.name, 120).replace(/\s+/g, " ").trim() ||
    "Custom document";
  return {
    id: "custom",
    name,
    shortName: cleanCustomString(raw.shortName, 60).trim() || name.slice(0, 60),
    category: "Custom",
    description: cleanCustomString(raw.description, 500),
    longDescription: cleanCustomString(raw.longDescription, 1000),
    accent: cleanCustomColor(raw.accent, "#6E9F61"),
    tint: cleanCustomColor(raw.tint, "#E4F0DD"),
    ink: cleanCustomColor(raw.ink, "#213A26"),
    minutes: 3,
    defaultTitle: cleanCustomString(raw.defaultTitle, 140).trim() || name,
    signerRoles,
    fields,
    highlights: cleanCustomList(raw.highlights, 6, 160).filter((item) => item.trim()),
    pages,
  };
}

const nowIso = () => new Date().toISOString();
const hashHex = (value) => createHash("sha256").update(String(value)).digest("hex");
const newId = (prefix) => `${prefix}_${randomUUID()}`;
const newSecret = () => randomBytes(32).toString("base64url");

function json(data, status = 200, extraHeaders = {}) {
  const headers = new Headers({
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "strict-origin-when-cross-origin",
  });
  for (const [key, value] of Object.entries(extraHeaders)) {
    if (Array.isArray(value)) value.forEach((item) => headers.append(key, item));
    else if (value !== undefined) headers.set(key, value);
  }
  return new Response(JSON.stringify(data), { status, headers });
}

function empty(status = 204, extraHeaders = {}) {
  return new Response(null, { status, headers: extraHeaders });
}

function normalizeEmail(value) {
  return String(value ?? "").trim().toLowerCase();
}

function isValidEmail(value) {
  return (
    typeof value === "string" &&
    value.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim())
  );
}

function cleanName(value, label = "name", max = 100) {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  if (!text) throw new ApiError(400, "invalid_input", `Enter your ${label}.`);
  if (text.length > max) {
    throw new ApiError(400, "invalid_input", `The ${label} is too long.`);
  }
  return text;
}

function cleanText(value, max = 4000) {
  return String(value ?? "").slice(0, max);
}

function validatePassword(password) {
  const value = String(password ?? "");
  if (value.length < 8) {
    throw new ApiError(
      400,
      "weak_password",
      "Use a password with at least 8 characters.",
    );
  }
  if (value.length > 128) {
    throw new ApiError(
      400,
      "weak_password",
      "Use a password with 128 characters or fewer.",
    );
  }
  return value;
}

async function hashPassword(password) {
  const salt = randomBytes(16);
  const derived = await scrypt(password, salt, 64, {
    N: 16384,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024,
  });
  return `scrypt:${salt.toString("hex")}:${Buffer.from(derived).toString("hex")}`;
}

async function verifyPassword(password, stored) {
  try {
    const [scheme, saltHex, hashHexValue] = String(stored || "").split(":");
    if (scheme !== "scrypt" || !saltHex || !hashHexValue) return false;
    const expected = Buffer.from(hashHexValue, "hex");
    const derived = Buffer.from(
      await scrypt(password, Buffer.from(saltHex, "hex"), expected.length, {
        N: 16384,
        r: 8,
        p: 1,
        maxmem: 64 * 1024 * 1024,
      }),
    );
    return expected.length === derived.length && timingSafeEqual(expected, derived);
  } catch {
    return false;
  }
}

function parseCookies(req) {
  const header = req.headers.get("cookie") || "";
  const result = {};
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(value);
    } catch {
      result[key] = value;
    }
  }
  return result;
}

function cookieFor(req, token, maxAgeSeconds) {
  const secure = new URL(req.url).protocol === "https:" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure}`;
}

function assertSameOrigin(req) {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return;
  const origin = req.headers.get("origin");
  if (!origin) return;
  try {
    const requestUrl = new URL(req.url);
    const originUrl = new URL(origin);
    if (originUrl.host !== requestUrl.host) {
      throw new ApiError(403, "bad_origin", "This request came from another site.");
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(403, "bad_origin", "This request came from another site.");
  }
}

async function readJson(req) {
  const text = await req.text();
  if (!text) return {};
  if (text.length > MAX_BODY_CHARS) {
    throw new ApiError(413, "too_large", "The request is too large.");
  }
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("not an object");
    }
    return parsed;
  } catch {
    throw new ApiError(400, "invalid_json", "The request body is not valid JSON.");
  }
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    emailVerified: Boolean(user.emailVerified),
    createdAt: user.createdAt,
  };
}

function publicConfig() {
  return {
    emailMode: emailState().mode,
    aiConfigured: aiState().configured,
  };
}

function oauthSettings(provider) {
  const definition = OAUTH_PROVIDERS[provider];
  if (!definition) return null;
  const prefix = provider === "google" ? "GOOGLE" : "GITHUB";
  const clientId = String(process.env[`${prefix}_CLIENT_ID`] || "").trim();
  const clientSecret = String(process.env[`${prefix}_CLIENT_SECRET`] || "").trim();
  return {
    ...definition,
    provider,
    clientId,
    clientSecret,
    configured: Boolean(clientId && clientSecret),
  };
}

function publicAuthProviders() {
  return {
    google: Boolean(oauthSettings("google")?.configured),
    github: Boolean(oauthSettings("github")?.configured),
  };
}

function redirectTo(location, extraHeaders = {}) {
  const headers = new Headers({
    location,
    "cache-control": "no-store",
    "referrer-policy": "strict-origin-when-cross-origin",
  });
  for (const [key, value] of Object.entries(extraHeaders)) {
    if (value !== undefined) headers.set(key, value);
  }
  return new Response(null, { status: 302, headers });
}

function authFailureRedirect(req, message) {
  const url = new URL("/", new URL(req.url).origin);
  url.searchParams.set("authError", message);
  url.hash = "/";
  return redirectTo(url.toString());
}

function oauthDisplayName(name, email, fallback) {
  const raw = String(name || "").replace(/\s+/g, " ").trim();
  if (raw) return raw.slice(0, 80);
  const guess = String(email || "")
    .split("@")[0]
    .replace(/[._-]+/g, " ")
    .trim();
  return (guess || fallback || "DocuSlate user").slice(0, 80);
}

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 12_000) {
  const response = await fetch(url, {
    ...options,
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = await response.json().catch(() => ({}));
  return { response, data };
}

async function fetchOAuthProfile(provider, settings, code, redirectUri) {
  if (provider === "google") {
    const { response: tokenResponse, data: tokenData } = await fetchJsonWithTimeout(
      settings.tokenUrl,
      {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          accept: "application/json",
        },
        body: new URLSearchParams({
          code,
          client_id: settings.clientId,
          client_secret: settings.clientSecret,
          redirect_uri: redirectUri,
          grant_type: "authorization_code",
        }).toString(),
      },
    );
    if (!tokenResponse.ok || !tokenData.access_token) {
      throw new Error("Google sign-in failed.");
    }
    const { response: infoResponse, data: info } = await fetchJsonWithTimeout(
      settings.profileUrl,
      {
        headers: {
          authorization: `Bearer ${tokenData.access_token}`,
          accept: "application/json",
        },
      },
    );
    if (!infoResponse.ok || !info.email) {
      throw new Error("Google did not share an email address for this account.");
    }
    if (info.email_verified === false) {
      throw new Error("Your Google email address is not verified.");
    }
    const email = normalizeEmail(info.email);
    if (!isValidEmail(email)) {
      throw new Error("Google did not share a valid email address.");
    }
    return {
      email,
      name: oauthDisplayName(info.name, email, "Google user"),
      providerId: String(info.sub || email),
    };
  }

  const { response: tokenResponse, data: tokenData } = await fetchJsonWithTimeout(
    settings.tokenUrl,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        client_id: settings.clientId,
        client_secret: settings.clientSecret,
        code,
        redirect_uri: redirectUri,
      }),
    },
  );
  if (!tokenResponse.ok || !tokenData.access_token || tokenData.error) {
    throw new Error("GitHub sign-in failed.");
  }
  const headers = {
    authorization: `Bearer ${tokenData.access_token}`,
    accept: "application/vnd.github+json",
    "user-agent": "DocuSlate",
    "x-github-api-version": "2022-11-28",
  };
  const [
    { response: userResponse, data: githubUser },
    { response: emailsResponse, data: emailsData },
  ] = await Promise.all([
    fetchJsonWithTimeout(settings.profileUrl, { headers }),
    fetchJsonWithTimeout(settings.emailsUrl, { headers }),
  ]);
  if (
    !userResponse.ok ||
    !githubUser ||
    (typeof githubUser.id !== "number" && typeof githubUser.id !== "string")
  ) {
    throw new Error("GitHub sign-in failed.");
  }
  const emails = Array.isArray(emailsData) ? emailsData : [];
  const verified = emails.filter(
    (entry) =>
      entry &&
      entry.verified === true &&
      typeof entry.email === "string" &&
      isValidEmail(normalizeEmail(entry.email)),
  );
  const primary = verified.find((entry) => entry.primary) || verified[0];
  if (!primary) {
    throw new Error(
      emailsResponse.ok
        ? "Your GitHub account needs a verified email address. Add one in GitHub settings and try again."
        : "GitHub did not share your email address. Check the email permission and try again.",
    );
  }
  const email = normalizeEmail(primary.email);
  return {
    email,
    name: oauthDisplayName(githubUser.name || githubUser.login, email, "GitHub user"),
    providerId: String(githubUser.id),
  };
}

function isRateLocked(record, now = Date.now()) {
  return Boolean(record && record.lockedUntil && record.lockedUntil > now);
}

async function recordLoginFailure(storage, emailLower) {
  const key = `fail:login:${hashHex(emailLower)}`;
  const now = Date.now();
  const current = (await storage.get(key)) || { count: 0, firstAt: now };
  if (now - current.firstAt > LOGIN_WINDOW_MS) {
    current.count = 0;
    current.firstAt = now;
  }
  current.count += 1;
  if (current.count >= LOGIN_MAX_FAILURES) {
    current.lockedUntil = now + LOGIN_LOCK_MS;
  }
  await storage.set(key, current);
}

async function clearLoginFailures(storage, emailLower) {
  await storage.delete(`fail:login:${hashHex(emailLower)}`);
}

function codeHash(salt, code) {
  return hashHex(`${salt}:${code}`);
}

async function issueEmailCode(storage, email, purpose, userId, { cooldown = true } = {}) {
  const emailLower = normalizeEmail(email);
  const key = `code:${purpose}:${hashHex(emailLower)}`;
  const now = Date.now();
  const existing = await storage.get(key);
  if (cooldown && existing && now - existing.lastSentAt < CODE_COOLDOWN_MS) {
    const wait = Math.ceil((CODE_COOLDOWN_MS - (now - existing.lastSentAt)) / 1000);
    throw new ApiError(
      429,
      "code_cooldown",
      `Please wait ${wait} second${wait === 1 ? "" : "s"} before asking for another code.`,
    );
  }
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const salt = randomBytes(16).toString("hex");
  const record = {
    salt,
    codeHash: codeHash(salt, code),
    expiresAt: now + CODE_TTL_MS,
    attempts: 0,
    lastSentAt: now,
    userId: userId ?? null,
  };
  await storage.set(key, record);
  try {
    const user = userId ? await storage.get(`user:${userId}`) : null;
    await sendVerificationCode({
      to: emailLower,
      name: user?.name || "",
      code,
      purpose,
    });
  } catch (error) {
    await storage.delete(key);
    throw new ApiError(
      502,
      "email_failed",
      error?.message || "We could not send the email. Try again.",
    );
  }
  return emailState().mode === "console" ? code : null;
}

async function verifyEmailCode(storage, email, purpose, rawCode) {
  const emailLower = normalizeEmail(email);
  const key = `code:${purpose}:${hashHex(emailLower)}`;
  const code = String(rawCode ?? "").trim();
  if (!/^\d{6}$/.test(code)) {
    throw new ApiError(400, "invalid_code", "Enter the 6-digit code from the email.");
  }
  const record = await storage.get(key);
  const now = Date.now();
  if (!record || !record.codeHash || record.expiresAt <= now) {
    await storage.delete(key);
    throw new ApiError(
      400,
      "invalid_code",
      "That code is invalid or has expired. Ask for a new code.",
    );
  }
  if ((record.attempts || 0) >= 5) {
    await storage.delete(key);
    throw new ApiError(
      429,
      "too_many_attempts",
      "Too many tries. Ask for a new code.",
    );
  }
  record.attempts = (record.attempts || 0) + 1;
  await storage.set(key, record);
  const candidate = Buffer.from(codeHash(record.salt, code), "hex");
  const expected = Buffer.from(record.codeHash, "hex");
  const ok = candidate.length === expected.length && timingSafeEqual(candidate, expected);
  if (!ok) {
    throw new ApiError(400, "invalid_code", "That code is not correct. Check it and try again.");
  }
  await storage.delete(key);
  return record;
}

async function createSession(storage, userId, req) {
  const token = newSecret();
  const now = Date.now();
  await storage.set(`session:${hashHex(token)}`, {
    userId,
    createdAt: new Date(now).toISOString(),
    expiresAt: now + SESSION_TTL_MS,
  });
  return {
    token,
    cookie: cookieFor(req, token, Math.floor(SESSION_TTL_MS / 1000)),
  };
}

async function deleteAllSessionsForUser(storage, userId) {
  const keys = await storage.list("session:");
  for (const key of keys) {
    const session = await storage.get(key);
    if (session?.userId === userId) await storage.delete(key);
  }
}

async function currentSession(req, storage) {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (!token) return null;
  const key = `session:${hashHex(token)}`;
  const session = await storage.get(key);
  if (!session) return null;
  if (session.expiresAt <= Date.now()) {
    await storage.delete(key);
    return null;
  }
  const user = await storage.get(`user:${session.userId}`);
  if (!user) {
    await storage.delete(key);
    return null;
  }
  return { token, session, user, key };
}

async function requireUser(req, storage) {
  const current = await currentSession(req, storage);
  if (!current) {
    throw new ApiError(401, "unauthorized", "Sign in to continue.");
  }
  return current;
}

async function getUserByEmail(storage, emailLower) {
  const userId = await storage.get(`email:${hashHex(emailLower)}`);
  if (!userId) return null;
  const user = await storage.get(`user:${userId}`);
  return user && user.email === emailLower ? user : null;
}

function activeSignerOf(envelope) {
  if (envelope.status !== "awaiting") return null;
  return envelope.signers.find((signer) => signer.status === "pending") || null;
}

function serializeEnvelope(
  envelope,
  { origin = "", includeSignatures = true, includeLinks = false } = {},
) {
  const copy = structuredClone(envelope);
  delete copy.ownerId;
  delete copy.signTokens;
  delete copy.emailDelivery;
  if (!includeSignatures) {
    for (const signer of copy.signers || []) delete signer.signature;
  }
  if (includeLinks && origin && copy.status === "awaiting") {
    const active = (copy.signers || []).find((signer) => signer.status === "pending");
    const rawToken = active ? envelope.signTokens?.[active.id] : null;
    if (active && rawToken) {
      copy.links = { [active.id]: `${origin}/#/sign/${rawToken}` };
    }
  }
  return copy;
}

function validateEnvelopeInput(body) {
  const templateId = String(body.templateId || "");
  if (!(templateId in TEMPLATE_NAMES)) {
    throw new ApiError(400, "invalid_template", "Choose a valid template.");
  }
  const send = Boolean(body.send);
  let customTemplate;
  if (templateId === "custom" && body.customTemplate) {
    customTemplate = sanitizeCustomTemplate(body.customTemplate);
  }
  const title = String(body.title ?? "").replace(/\s+/g, " ").trim();
  if (!title) throw new ApiError(400, "invalid_input", "Give this document a name.");
  if (title.length > 140) {
    throw new ApiError(400, "invalid_input", "The document name is too long.");
  }

  const rawFields =
    body.fields && typeof body.fields === "object" && !Array.isArray(body.fields)
      ? body.fields
      : {};
  const fields = {};
  let count = 0;
  for (const [key, value] of Object.entries(rawFields)) {
    if (count >= 80) break;
    if (!/^[a-zA-Z0-9_-]{1,60}$/.test(key)) continue;
    fields[key] = typeof value === "string" ? value.slice(0, 5000) : String(value ?? "").slice(0, 5000);
    count += 1;
  }

  if (!Array.isArray(body.signers) || body.signers.length === 0) {
    throw new ApiError(400, "invalid_signers", "Add at least one signer.");
  }
  if (body.signers.length > 8) {
    throw new ApiError(400, "invalid_signers", "This template has too many signers.");
  }
  const seenIds = new Set();
  const signers = body.signers.map((raw) => {
    const name = String(raw?.name ?? "").replace(/\s+/g, " ").trim();
    const email = normalizeEmail(raw?.email);
    if (send && !name) {
      throw new ApiError(400, "invalid_signers", "Enter a name for every signer.");
    }
    if (name.length > 100) {
      throw new ApiError(400, "invalid_signers", "A signer name is too long.");
    }
    if (email && !isValidEmail(email)) {
      throw new ApiError(400, "invalid_signers", "Enter a valid email for every signer.");
    }
    if (send && !email) {
      throw new ApiError(400, "invalid_signers", "Enter a valid email for every signer.");
    }
    let id =
      typeof raw?.id === "string" && /^sig_[a-zA-Z0-9-]{6,64}$/.test(raw.id)
        ? raw.id
        : newId("sig");
    if (seenIds.has(id)) id = newId("sig");
    seenIds.add(id);
    return {
      id,
      roleKey: cleanText(raw?.roleKey, 60),
      roleLabel: cleanText(raw?.roleLabel || "Signer", 100),
      capacity: cleanText(raw?.capacity || "Signer", 160),
      name,
      email,
      status: "pending",
    };
  });

  return {
    templateId,
    ...(customTemplate ? { customTemplate } : {}),
    title,
    fields,
    signers,
    message: cleanText(body.message, 1000).trim(),
    send,
  };
}

function envelopeKey(ownerId, envelopeId) {
  return `envelope:${ownerId}:${envelopeId}`;
}

async function getOwnedEnvelope(storage, userId, envelopeId) {
  const envelope = await storage.get(envelopeKey(userId, envelopeId));
  if (!envelope || envelope.ownerId !== userId) {
    throw new ApiError(404, "not_found", "We couldn't find that document.");
  }
  return envelope;
}

async function createSignTokens(storage, envelope, now = Date.now()) {
  envelope.signTokens = envelope.signTokens || {};
  for (const signer of envelope.signers) {
    if (envelope.signTokens[signer.id]) continue;
    const raw = newSecret();
    envelope.signTokens[signer.id] = raw;
    await storage.set(`signtoken:${hashHex(raw)}`, {
      envelopeId: envelope.id,
      ownerId: envelope.ownerId,
      signerId: signer.id,
      createdAt: new Date(now).toISOString(),
      expiresAt: now + SIGN_TOKEN_TTL_MS,
      usedAt: null,
    });
  }
}

async function deliverSigningEmail(storage, envelope, signer, origin) {
  const user = await storage.get(`user:${envelope.ownerId}`);
  const raw = envelope.signTokens?.[signer.id];
  if (!raw) {
    return { mode: emailState().mode, delivered: false, to: signer.email };
  }
  const link = `${origin}/#/sign/${raw}`;
  try {
    const result = await sendSigningEmail({
      to: signer.email,
      name: signer.name,
      title: envelope.title,
      senderName: user?.name || "DocuSlate user",
      link,
      message: envelope.message,
    });
    return { ...result, to: signer.email };
  } catch (error) {
    console.error(`Signing email failed: ${error.message}`);
    return {
      mode: emailState().mode,
      delivered: false,
      error: error.message,
      to: signer.email,
    };
  }
}

async function getSignRecord(storage, rawToken) {
  const token = String(rawToken || "");
  if (token.length < 20 || token.length > 200) {
    throw new ApiError(404, "invalid_link", "This signing link is not valid.");
  }
  const key = `signtoken:${hashHex(token)}`;
  const record = await storage.get(key);
  if (!record) {
    throw new ApiError(404, "invalid_link", "This signing link is not valid.");
  }
  if (record.expiresAt <= Date.now()) {
    throw new ApiError(
      410,
      "link_expired",
      "This signing link has expired. Ask the sender for a new link.",
    );
  }
  return { key, record };
}

async function signContext(storage, rawToken) {
  const { key, record } = await getSignRecord(storage, rawToken);
  const envelope = await storage.get(
    envelopeKey(record.ownerId, record.envelopeId),
  );
  if (!envelope) {
    throw new ApiError(404, "not_found", "This document is no longer available.");
  }
  const signer = envelope.signers.find((item) => item.id === record.signerId);
  if (!signer) {
    throw new ApiError(404, "not_found", "This signer is no longer on the document.");
  }
  return { tokenKey: key, record, envelope, signer };
}

function buildEnvelopeBody(input, user, existing) {
  const now = nowIso();
  const actor = user.name;
  const sourceLabel =
    input.templateId === "custom"
      ? "your custom template"
      : `the ${TEMPLATE_NAMES[input.templateId]} template`;
  const customTemplate =
    input.templateId === "custom"
      ? input.customTemplate || existing?.customTemplate
      : undefined;
  const id = existing?.id ?? newId("env");
  const audit = existing?.audit
    ? [...existing.audit]
    : [
        {
          id: newId("evt"),
          at: now,
          type: "created",
          actor,
          detail: `Created ${input.send ? "" : "the draft "}from ${sourceLabel}.`,
        },
      ];
  if (input.send) {
    audit.push({
      id: newId("evt"),
      at: now,
      type: "sent",
      actor,
      detail: `Sent the document to ${input.signers[0].name} for signature.`,
      signerId: input.signers[0].id,
    });
  }
  return {
    id,
    ownerId: user.id,
    templateId: input.templateId,
    ...(customTemplate ? { customTemplate } : {}),
    title: input.title,
    status: input.send ? "awaiting" : "draft",
    fields: input.fields,
    signers: input.signers.map((signer) => ({
      ...signer,
      status: "pending",
    })),
    message: input.message,
    createdAt: existing?.createdAt ?? now,
    sentAt: input.send ? now : undefined,
    updatedAt: now,
    audit,
  };
}

export function createApi(storage) {
  async function register(body, req) {
    const name = cleanName(body.name, "name", 80);
    const email = normalizeEmail(body.email);
    if (!isValidEmail(email)) {
      throw new ApiError(400, "invalid_email", "Enter a valid email address.");
    }
    const password = validatePassword(body.password);
    const passwordHash = await hashPassword(password);
    const mode = emailState().mode;
    const existing = await getUserByEmail(storage, email);
    if (existing && existing.emailVerified) {
      throw new ApiError(
        409,
        "email_in_use",
        "An account with this email already exists. Sign in instead.",
      );
    }
    const now = nowIso();
    let user = existing;
    if (!user) {
      const userId = newId("usr");
      user = {
        id: userId,
        name,
        email,
        passwordHash,
        emailVerified: mode === "off",
        createdAt: now,
        updatedAt: now,
      };
      await storage.set(`user:${userId}`, user);
      await storage.set(`email:${hashHex(email)}`, userId);
    } else {
      user.name = name;
      user.passwordHash = passwordHash;
      user.updatedAt = now;
      await storage.set(`user:${user.id}`, user);
    }

    if (mode === "off") {
      const session = await createSession(storage, user.id, req);
      return json(
        {
          user: publicUser(user),
          config: publicConfig(),
          emailSkipped: true,
          message:
            "Email delivery is not set up, so email verification was skipped.",
        },
        201,
        { "set-cookie": session.cookie },
      );
    }

    const devCode = await issueEmailCode(storage, email, "verify_email", user.id, {
      cooldown: false,
    });
    return json(
      {
        needsVerification: true,
        email,
        ...(devCode ? { devCode } : {}),
        message: "Enter the 6-digit code we sent to your email.",
      },
      201,
    );
  }

  async function verify(body, req) {
    const email = normalizeEmail(body.email);
    if (!isValidEmail(email)) {
      throw new ApiError(400, "invalid_email", "Enter a valid email address.");
    }
    const record = await verifyEmailCode(storage, email, "verify_email", body.code);
    const user = record.userId
      ? await storage.get(`user:${record.userId}`)
      : await getUserByEmail(storage, email);
    if (!user) {
      throw new ApiError(404, "not_found", "We couldn't find that account.");
    }
    user.emailVerified = true;
    user.updatedAt = nowIso();
    await storage.set(`user:${user.id}`, user);
    const session = await createSession(storage, user.id, req);
    return json(
      { user: publicUser(user), config: publicConfig() },
      200,
      { "set-cookie": session.cookie },
    );
  }

  async function resendCode(body) {
    const email = normalizeEmail(body.email);
    if (!isValidEmail(email)) {
      throw new ApiError(400, "invalid_email", "Enter a valid email address.");
    }
    const purpose = body.purpose === "reset_password" ? "reset_password" : "verify_email";
    if (emailState().mode === "off") {
      throw new ApiError(
        503,
        "email_not_configured",
        "Email delivery is not set up yet, so codes cannot be sent.",
      );
    }
    const user = await getUserByEmail(storage, email);
    if (!user) {
      return json({ sent: true, message: "If that account exists, a new code is on its way." });
    }
    if (purpose === "verify_email" && user.emailVerified) {
      return json({ sent: true, message: "That email is already verified. You can sign in." });
    }
    if (purpose === "reset_password" && !user.emailVerified) {
      return json({ sent: true, message: "If that account exists, a new code is on its way." });
    }
    const devCode = await issueEmailCode(storage, email, purpose, user.id);
    return json({
      sent: true,
      ...(devCode ? { devCode } : {}),
      message: "A new code is on its way.",
    });
  }

  async function login(body, req) {
    const email = normalizeEmail(body.email);
    const password = String(body.password ?? "");
    if (!isValidEmail(email) || !password) {
      throw new ApiError(401, "invalid_credentials", "Email or password is incorrect.");
    }
    const failKey = `fail:login:${hashHex(email)}`;
    const failures = await storage.get(failKey);
    if (isRateLocked(failures)) {
      const minutes = Math.max(1, Math.ceil((failures.lockedUntil - Date.now()) / 60_000));
      throw new ApiError(
        429,
        "login_locked",
        `Too many sign-in attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
      );
    }
    const user = await getUserByEmail(storage, email);
    const passwordOk = user ? await verifyPassword(password, user.passwordHash) : false;
    if (!user || !passwordOk) {
      await recordLoginFailure(storage, email);
      throw new ApiError(401, "invalid_credentials", "Email or password is incorrect.");
    }
    await clearLoginFailures(storage, email);

    if (!user.emailVerified) {
      if (emailState().mode === "off") {
        user.emailVerified = true;
        user.updatedAt = nowIso();
        await storage.set(`user:${user.id}`, user);
      } else {
        const devCode = await issueEmailCode(storage, email, "verify_email", user.id, {
          cooldown: false,
        });
        throw new ApiError(
          403,
          "email_not_verified",
          "Verify your email to sign in. We sent a new code.",
          {
            needsVerification: true,
            email,
            ...(devCode ? { devCode } : {}),
          },
        );
      }
    }

    const session = await createSession(storage, user.id, req);
    return json(
      { user: publicUser(user), config: publicConfig() },
      200,
      { "set-cookie": session.cookie },
    );
  }

  async function logout(req) {
    const current = await currentSession(req, storage);
    if (current) await storage.delete(current.key);
    return json(
      { ok: true },
      200,
      { "set-cookie": cookieFor(req, "", 0) },
    );
  }

  async function forgotPassword(body) {
    const email = normalizeEmail(body.email);
    if (!isValidEmail(email)) {
      throw new ApiError(400, "invalid_email", "Enter a valid email address.");
    }
    if (emailState().mode === "off") {
      throw new ApiError(
        503,
        "email_not_configured",
        "Email delivery is not set up yet, so password reset codes cannot be sent.",
      );
    }
    const user = await getUserByEmail(storage, email);
    if (!user || !user.emailVerified) {
      return json({
        sent: true,
        message: "If that account exists, a reset code is on its way.",
      });
    }
    const devCode = await issueEmailCode(storage, email, "reset_password", user.id);
    return json({
      sent: true,
      ...(devCode ? { devCode } : {}),
      message: "If that account exists, a reset code is on its way.",
    });
  }

  async function resetPassword(body, req) {
    const email = normalizeEmail(body.email);
    if (!isValidEmail(email)) {
      throw new ApiError(400, "invalid_email", "Enter a valid email address.");
    }
    const password = validatePassword(body.password);
    const record = await verifyEmailCode(
      storage,
      email,
      "reset_password",
      body.code,
    );
    const user = record.userId
      ? await storage.get(`user:${record.userId}`)
      : await getUserByEmail(storage, email);
    if (!user) {
      throw new ApiError(404, "not_found", "We couldn't find that account.");
    }
    user.passwordHash = await hashPassword(password);
    user.updatedAt = nowIso();
    await storage.set(`user:${user.id}`, user);
    await deleteAllSessionsForUser(storage, user.id);
    return json({ ok: true, message: "Password updated. Sign in with your new password." });
  }

  async function me(req) {
    const current = await currentSession(req, storage);
    if (!current) {
      return json(
        { error: "unauthorized", message: "Not signed in." },
        401,
      );
    }
    return json({ user: publicUser(current.user), config: publicConfig() });
  }

  async function listEnvelopes(req) {
    const { user } = await requireUser(req, storage);
    const keys = await storage.list(`envelope:${user.id}:`);
    const envelopes = [];
    for (const key of keys) {
      const envelope = await storage.get(key);
      if (envelope && envelope.ownerId === user.id) {
        envelopes.push(serializeEnvelope(envelope, { includeSignatures: false }));
      }
    }
    envelopes.sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );
    return json({ envelopes });
  }

  async function createEnvelope(req) {
    const { user } = await requireUser(req, storage);
    const body = await readJson(req);
    const input = validateEnvelopeInput(body);
    if (input.templateId === "custom" && !input.customTemplate) {
      throw new ApiError(
        400,
        "invalid_template",
        "Add at least one page to your custom template.",
      );
    }
    const origin = new URL(req.url).origin;
    const envelope = buildEnvelopeBody(input, user, null);
    let emailDelivery = null;
    if (input.send) {
      await createSignTokens(storage, envelope);
    }
    await storage.set(envelopeKey(user.id, envelope.id), envelope);
    if (input.send) {
      const active = activeSignerOf(envelope);
      if (active) emailDelivery = await deliverSigningEmail(storage, envelope, active, origin);
    }
    return json(
      {
        envelope: serializeEnvelope(envelope, {
          origin,
          includeSignatures: true,
          includeLinks: true,
        }),
        emailDelivery,
      },
      201,
    );
  }

  async function getEnvelope(req, envelopeId) {
    const { user } = await requireUser(req, storage);
    const origin = new URL(req.url).origin;
    const envelope = await getOwnedEnvelope(storage, user.id, envelopeId);
    return json({
      envelope: serializeEnvelope(envelope, {
        origin,
        includeSignatures: true,
        includeLinks: true,
      }),
    });
  }

  async function updateEnvelope(req, envelopeId) {
    const { user } = await requireUser(req, storage);
    const body = await readJson(req);
    const input = validateEnvelopeInput(body);
    const existing = await getOwnedEnvelope(storage, user.id, envelopeId);
    if (existing.status !== "draft") {
      throw new ApiError(
        409,
        "not_draft",
        "Only drafts can be edited. Create a new copy from the template instead.",
      );
    }
    const origin = new URL(req.url).origin;
    const envelope = buildEnvelopeBody(input, user, existing);
    // Keep the original created audit event wording when an existing draft is sent.
    if (input.send) {
      const firstSentIndex = envelope.audit.length - 1;
      if (firstSentIndex >= 0) {
        envelope.audit[firstSentIndex].signerId = input.signers[0]?.id;
      }
    }
    let emailDelivery = null;
    if (input.send) {
      envelope.signTokens = {};
      await createSignTokens(storage, envelope);
    }
    await storage.set(envelopeKey(user.id, envelope.id), envelope);
    if (input.send) {
      const active = activeSignerOf(envelope);
      if (active) emailDelivery = await deliverSigningEmail(storage, envelope, active, origin);
    }
    return json({
      envelope: serializeEnvelope(envelope, {
        origin,
        includeSignatures: true,
        includeLinks: true,
      }),
      emailDelivery,
    });
  }

  async function voidEnvelope(req, envelopeId) {
    const { user } = await requireUser(req, storage);
    const envelope = await getOwnedEnvelope(storage, user.id, envelopeId);
    if (envelope.status !== "awaiting") {
      throw new ApiError(
        409,
        "not_voidable",
        "Only a document waiting for signatures can be voided.",
      );
    }
    const now = nowIso();
    envelope.status = "voided";
    envelope.voidedAt = now;
    envelope.updatedAt = now;
    envelope.audit.push({
      id: newId("evt"),
      at: now,
      type: "voided",
      actor: user.name,
      detail: "Voided the document before all signatures were collected.",
    });
    await storage.set(envelopeKey(user.id, envelope.id), envelope);
    return json({
      envelope: serializeEnvelope(envelope, {
        origin: new URL(req.url).origin,
        includeSignatures: true,
        includeLinks: false,
      }),
    });
  }

  async function deleteEnvelope(req, envelopeId) {
    const { user } = await requireUser(req, storage);
    const envelope = await getOwnedEnvelope(storage, user.id, envelopeId);
    if (envelope.status !== "draft") {
      throw new ApiError(409, "not_draft", "Only drafts can be deleted.");
    }
    await storage.delete(envelopeKey(user.id, envelope.id));
    return json({ ok: true });
  }

  async function signGet(rawToken, req) {
    const { record, envelope, signer } = await signContext(storage, rawToken);
    const current = activeSignerOf(envelope);
    if (envelope.status === "awaiting" && signer.status === "pending") {
      if (!current || current.id !== signer.id) {
        throw new ApiError(
          409,
          "not_your_turn",
          "This signing link is not active yet. The sender will share it when it is your turn.",
        );
      }
      const alreadyViewed = envelope.audit.some(
        (event) => event.type === "viewed" && event.signerId === signer.id,
      );
      if (!alreadyViewed) {
        const now = nowIso();
        envelope.audit.push({
          id: newId("evt"),
          at: now,
          type: "viewed",
          actor: signer.name,
          detail: "Opened the signing room.",
          signerId: signer.id,
        });
        envelope.updatedAt = now;
        await storage.set(envelopeKey(record.ownerId, envelope.id), envelope);
      }
    }
    return json({
      envelope: serializeEnvelope(envelope, {
        includeSignatures: true,
        includeLinks: false,
      }),
      signerId: signer.id,
      expiresAt: new Date(record.expiresAt).toISOString(),
    });
  }

  async function signSubmit(rawToken, req) {
    const body = await readJson(req);
    const { tokenKey, record, envelope, signer } = await signContext(
      storage,
      rawToken,
    );
    if (record.usedAt) {
      throw new ApiError(
        409,
        "link_used",
        "This signing link has already been used.",
      );
    }
    if (envelope.status !== "awaiting") {
      throw new ApiError(
        409,
        "not_active",
        envelope.status === "completed"
          ? "This document is already complete."
          : "This signing request is no longer active.",
      );
    }
    if (signer.status !== "pending") {
      throw new ApiError(409, "already_responded", "You have already responded to this document.");
    }
    const current = activeSignerOf(envelope);
    if (!current || current.id !== signer.id) {
      throw new ApiError(
        409,
        "not_your_turn",
        "It is not your turn to sign yet. The sender will share this link when it is your turn.",
      );
    }
    if (body.eConsent !== true || body.signConsent !== true) {
      throw new ApiError(
        400,
        "consent_required",
        "Confirm both consent boxes before signing.",
      );
    }
    const signature = body.signature;
    let storedSignature;
    if (signature?.type === "draw") {
      const value = String(signature.value ?? "");
      if (!value.startsWith("data:image/png;base64,") || value.length > 400_000) {
        throw new ApiError(400, "invalid_signature", "Draw your signature again.");
      }
      storedSignature = { type: "draw", value, signedAt: nowIso() };
    } else if (signature?.type === "type") {
      const value = String(signature.value ?? "").trim();
      if (!value || value.length > 120) {
        throw new ApiError(400, "invalid_signature", "Type your full name as your signature.");
      }
      storedSignature = {
        type: "type",
        value,
        font: "caveat",
        signedAt: nowIso(),
      };
    } else {
      throw new ApiError(400, "invalid_signature", "Add your signature before signing.");
    }

    const now = nowIso();
    const updatedSigner = {
      ...signer,
      status: "signed",
      signedAt: storedSignature.signedAt,
      signature: storedSignature,
    };
    envelope.signers = envelope.signers.map((item) =>
      item.id === signer.id ? updatedSigner : item,
    );
    envelope.audit.push({
      id: newId("evt"),
      at: now,
      type: "signed",
      actor: signer.name,
      detail: `Signed electronically as ${signer.capacity}.`,
      signerId: signer.id,
    });
    envelope.updatedAt = now;
    const everyoneSigned = envelope.signers.every(
      (item) => item.status === "signed",
    );
    if (everyoneSigned) {
      envelope.status = "completed";
      envelope.completedAt = now;
      envelope.audit.push({
        id: newId("evt"),
        at: now,
        type: "completed",
        actor: "DocuSlate",
        detail: "All parties signed. The agreement is complete.",
      });
    }
    record.usedAt = now;
    await storage.set(tokenKey, record);
    await storage.set(envelopeKey(record.ownerId, envelope.id), envelope);

    const origin = new URL(req.url).origin;
    let emailDelivery = null;
    let nextSigner = null;
    try {
      if (everyoneSigned) {
        const owner = await storage.get(`user:${envelope.ownerId}`);
        if (owner && emailState().mode !== "off") {
          emailDelivery = await sendCompletionNotice({
            to: owner.email,
            ownerName: owner.name,
            title: envelope.title,
            link: `${origin}/#/document/${envelope.id}`,
          });
        }
      } else {
        nextSigner = activeSignerOf(envelope);
        if (nextSigner) {
          emailDelivery = await deliverSigningEmail(storage, envelope, nextSigner, origin);
        }
      }
    } catch (error) {
      console.error(`Post-sign email failed: ${error.message}`);
      emailDelivery = {
        mode: emailState().mode,
        delivered: false,
        error: error.message,
      };
    }

    return json({
      envelope: serializeEnvelope(envelope, {
        origin,
        includeSignatures: true,
        includeLinks: false,
      }),
      nextSigner: nextSigner
        ? { name: nextSigner.name, email: nextSigner.email }
        : null,
      emailDelivery,
    });
  }

  async function declineSubmit(rawToken, req) {
    const body = await readJson(req);
    const { tokenKey, record, envelope, signer } = await signContext(
      storage,
      rawToken,
    );
    if (record.usedAt) {
      throw new ApiError(409, "link_used", "This signing link has already been used.");
    }
    if (envelope.status !== "awaiting") {
      throw new ApiError(409, "not_active", "This signing request is no longer active.");
    }
    if (signer.status !== "pending") {
      throw new ApiError(409, "already_responded", "You have already responded to this document.");
    }
    const current = activeSignerOf(envelope);
    if (!current || current.id !== signer.id) {
      throw new ApiError(409, "not_your_turn", "It is not your turn to respond yet.");
    }
    const reason = cleanText(body.reason, 500).trim();
    const now = nowIso();
    envelope.signers = envelope.signers.map((item) =>
      item.id === signer.id
        ? {
            ...item,
            status: "declined",
            declinedAt: now,
            declineReason: reason || undefined,
          }
        : item,
    );
    envelope.status = "declined";
    envelope.updatedAt = now;
    envelope.audit.push({
      id: newId("evt"),
      at: now,
      type: "declined",
      actor: signer.name,
      detail: reason
        ? `Declined to sign. Reason: ${reason}`
        : "Declined to sign.",
      signerId: signer.id,
    });
    record.usedAt = now;
    await storage.set(tokenKey, record);
    await storage.set(envelopeKey(record.ownerId, envelope.id), envelope);

    let emailDelivery = null;
    try {
      const owner = await storage.get(`user:${envelope.ownerId}`);
      if (owner && emailState().mode !== "off") {
        emailDelivery = await sendDeclineNotice({
          to: owner.email,
          ownerName: owner.name,
          signerName: signer.name,
          title: envelope.title,
          reason,
        });
      }
    } catch (error) {
      console.error(`Decline email failed: ${error.message}`);
      emailDelivery = {
        mode: emailState().mode,
        delivered: false,
        error: error.message,
      };
    }
    return json({
      envelope: serializeEnvelope(envelope, {
        origin: new URL(req.url).origin,
        includeSignatures: true,
        includeLinks: false,
      }),
      emailDelivery,
    });
  }

  async function analyzeRequest(req) {
    const { user } = await requireUser(req, storage);
    if (!aiState().configured) {
      throw new ApiError(
        503,
        "ai_not_configured",
        "AI template review is not set up yet. Add AI_API_KEY to the server environment (for Groq or another OpenAI-compatible provider), or BASETEN_API_KEY for Baseten.",
      );
    }
    const rateKey = `rate:ai:${user.id}`;
    const now = Date.now();
    const usage = (await storage.get(rateKey)) || { windowStart: now, count: 0 };
    if (now - usage.windowStart > AI_WINDOW_MS) {
      usage.windowStart = now;
      usage.count = 0;
    }
    if (usage.count >= AI_MAX_REQUESTS) {
      throw new ApiError(
        429,
        "ai_limit",
        `You have reached the daily AI review limit (${AI_MAX_REQUESTS} reviews per day). Try again later.`,
      );
    }

    const body = await readJson(req);
    let extracted;
    let filename = "";
    if (body.dataBase64) {
      const raw = String(body.dataBase64 || "");
      const approximateBytes = Math.floor((raw.length * 3) / 4);
      if (approximateBytes > MAX_FILE_BYTES + 16) {
        throw new ApiError(
          413,
          "file_too_large",
          "The file is too large. The maximum size is 3 MB.",
        );
      }
      filename = cleanText(body.filename, 120);
      extracted = await extractUploadText({
        filename,
        mimeType: cleanText(body.mimeType, 120),
        dataBase64: raw,
      });
    } else {
      extracted = cleanPastedText(body.text);
    }

    const analysis = await analyzeDocument({
      text: extracted.text,
      filename,
      truncated: extracted.truncated,
      notes: extracted.notes,
    });
    if (extracted.pages) analysis.meta.pages = extracted.pages;
    usage.count += 1;
    await storage.set(rateKey, usage);
    return json({ analysis });
  }

  async function generateTemplateRequest(req) {
    const { user } = await requireUser(req, storage);
    if (!aiState().configured) {
      throw new ApiError(
        503,
        "ai_not_configured",
        "AI template creation is not set up yet. Add AI_API_KEY to the server environment (for Groq or another OpenAI-compatible provider), or BASETEN_API_KEY for Baseten.",
      );
    }
    const rateKey = `rate:ai:${user.id}`;
    const now = Date.now();
    const usage = (await storage.get(rateKey)) || { windowStart: now, count: 0 };
    if (now - usage.windowStart > AI_WINDOW_MS) {
      usage.windowStart = now;
      usage.count = 0;
    }
    if (usage.count >= AI_MAX_REQUESTS) {
      throw new ApiError(
        429,
        "ai_limit",
        `You have reached the daily AI limit (${AI_MAX_REQUESTS} requests per day). Try again later.`,
      );
    }
    const body = await readJson(req);
    const description = cleanText(body.description, 1500);
    if (description.length < 8) {
      throw new ApiError(
        422,
        "empty_description",
        "Describe the document in a few words first.",
      );
    }
    const generated = await generateTemplateDraft({ description });
    const palettes = [
      { name: "Sage", accent: "#6E9F61", tint: "#E4F0DD", ink: "#213A26" },
      { name: "Coral", accent: "#F06F4F", tint: "#FBE6DD", ink: "#5C2618" },
      { name: "Indigo", accent: "#6C7FE0", tint: "#E8ECFB", ink: "#263269" },
      { name: "Amber", accent: "#D99A2B", tint: "#FBF0D8", ink: "#5B3C09" },
      { name: "Plum", accent: "#9A6BB5", tint: "#F0E6F6", ink: "#3E234D" },
      { name: "Teal", accent: "#3D9C98", tint: "#DDF3EE", ink: "#153F3D" },
    ];
    const paletteIndex = Math.max(
      0,
      palettes.findIndex((palette) => palette.name === generated.palette),
    );
    const palette = palettes[paletteIndex] ?? palettes[0];
    const template = sanitizeCustomTemplate({
      name: generated.name,
      shortName: generated.name.slice(0, 60),
      defaultTitle: generated.name,
      accent: palette.accent,
      tint: palette.tint,
      ink: palette.ink,
      pages: generated.pages,
      fields: generated.fields,
      signerRoles: generated.roles,
    });
    usage.count += 1;
    await storage.set(rateKey, usage);
    return json({
      draft: {
        name: template.name,
        paletteIndex,
        pages: template.pages,
        fields: template.fields,
        roles: template.signerRoles.map((role) => ({
          key: role.key,
          label: role.label,
          capacity: role.capacity,
          blurb: role.blurb,
        })),
      },
    });
  }

  async function oauthStart(provider, req) {
    const settings = oauthSettings(provider);
    if (!settings) {
      throw new ApiError(404, "oauth_unavailable", "That sign-in provider is not available.");
    }
    if (!settings.configured) {
      throw new ApiError(
        503,
        "oauth_not_configured",
        `Sign in with ${settings.label} is not set up on this site yet.`,
      );
    }
    const origin = new URL(req.url).origin;
    const state = newSecret();
    await storage.set(`oauthstate:${hashHex(state)}`, {
      provider,
      expiresAt: Date.now() + OAUTH_STATE_TTL_MS,
    });
    const redirectUri = `${origin}/api/auth/oauth/${provider}/callback`;
    const authorize = new URL(settings.authorizeUrl);
    authorize.searchParams.set("client_id", settings.clientId);
    authorize.searchParams.set("redirect_uri", redirectUri);
    authorize.searchParams.set("response_type", "code");
    authorize.searchParams.set("scope", settings.scope);
    authorize.searchParams.set("state", state);
    if (provider === "google") {
      authorize.searchParams.set("access_type", "online");
      authorize.searchParams.set("prompt", "select_account");
    }
    return redirectTo(authorize.toString());
  }

  async function findOrCreateOAuthUser(provider, profile) {
    const providerKey = `oauth:${provider}:${hashHex(profile.providerId)}`;
    const linkedUserId = await storage.get(providerKey);
    let user = linkedUserId ? await storage.get(`user:${linkedUserId}`) : null;
    if (!user) user = await getUserByEmail(storage, profile.email);
    const now = nowIso();
    if (!user) {
      const userId = newId("usr");
      user = {
        id: userId,
        name: cleanName(profile.name || "DocuSlate user", "name", 80),
        email: profile.email,
        emailVerified: true,
        oauth: { [provider]: profile.providerId },
        createdAt: now,
        updatedAt: now,
      };
      await storage.set(`user:${userId}`, user);
      await storage.set(`email:${hashHex(profile.email)}`, userId);
    } else {
      user.oauth = { ...(user.oauth || {}), [provider]: profile.providerId };
      if (!user.emailVerified) user.emailVerified = true;
      if (!user.name) user.name = cleanName(profile.name || "DocuSlate user", "name", 80);
      user.updatedAt = now;
      await storage.set(`user:${user.id}`, user);
    }
    await storage.set(providerKey, user.id);
    return user;
  }

  async function oauthCallback(provider, req) {
    const settings = oauthSettings(provider);
    if (!settings) return authFailureRedirect(req, "That sign-in provider is not available.");
    if (!settings.configured) {
      return authFailureRedirect(req, `Sign in with ${settings.label} is not set up on this site yet.`);
    }
    const requestUrl = new URL(req.url);
    const providerError = requestUrl.searchParams.get("error");
    if (providerError) {
      return authFailureRedirect(
        req,
        providerError === "access_denied"
          ? `${settings.label} sign-in was cancelled.`
          : `${settings.label} sign-in did not complete. Try again.`,
      );
    }
    const code = requestUrl.searchParams.get("code") || "";
    const state = requestUrl.searchParams.get("state") || "";
    if (!code || !state) {
      return authFailureRedirect(req, "The sign-in response was incomplete. Try again.");
    }
    const stateKey = `oauthstate:${hashHex(state)}`;
    const saved = await storage.get(stateKey);
    await storage.delete(stateKey);
    if (!saved || saved.provider !== provider || saved.expiresAt <= Date.now()) {
      return authFailureRedirect(req, "The sign-in request expired. Try again.");
    }
    let profile;
    try {
      profile = await fetchOAuthProfile(
        provider,
        settings,
        code,
        `${requestUrl.origin}/api/auth/oauth/${provider}/callback`,
      );
    } catch (error) {
      console.error(
        `OAuth ${provider} callback failed:`,
        error instanceof Error ? error.message : error,
      );
      const safeMessage =
        error instanceof Error && /email address|email permission/i.test(error.message)
          ? error.message
          : `We could not complete ${settings.label} sign-in. Try again.`;
      return authFailureRedirect(req, safeMessage);
    }
    try {
      const user = await findOrCreateOAuthUser(provider, profile);
      const session = await createSession(storage, user.id, req);
      return redirectTo(`${requestUrl.origin}/#/`, {
        "set-cookie": session.cookie,
      });
    } catch (error) {
      console.error(`OAuth ${provider} account error:`, error);
      return authFailureRedirect(
        req,
        `We could not finish ${settings.label} sign-in. Try again.`,
      );
    }
  }

  return async function handle(req) {
    try {
      if (req.method === "OPTIONS") {
        return empty(204, {
          allow: "GET, POST, PUT, DELETE, OPTIONS",
        });
      }
      assertSameOrigin(req);
      const url = new URL(req.url);
      let pathname = url.pathname;
      if (pathname.startsWith("/.netlify/functions/api")) {
        pathname = pathname.slice("/.netlify/functions/api".length);
      } else if (pathname.startsWith("/api")) {
        pathname = pathname.slice("/api".length);
      }
      if (pathname.length > 1 && pathname.endsWith("/")) {
        pathname = pathname.slice(0, -1);
      }
      const method = req.method.toUpperCase();

      if (method === "GET" && (pathname === "/health" || pathname === "")) {
        return json({
          ok: true,
          service: "docuslate",
          version: "1.2.0",
          ...publicConfig(),
        });
      }

      if (method === "POST" && pathname === "/auth/register") {
        return await register(await readJson(req), req);
      }
      if (method === "POST" && pathname === "/auth/verify") {
        return await verify(await readJson(req), req);
      }
      if (method === "POST" && pathname === "/auth/resend-code") {
        return await resendCode(await readJson(req));
      }
      if (method === "POST" && pathname === "/auth/login") {
        return await login(await readJson(req), req);
      }
      if (method === "POST" && pathname === "/auth/logout") {
        return await logout(req);
      }
      if (method === "POST" && pathname === "/auth/forgot-password") {
        return await forgotPassword(await readJson(req));
      }
      if (method === "POST" && pathname === "/auth/reset-password") {
        return await resetPassword(await readJson(req), req);
      }
      if (method === "GET" && pathname === "/auth/me") {
        return await me(req);
      }
      if (method === "GET" && pathname === "/auth/providers") {
        return json({ providers: publicAuthProviders() });
      }
      const oauthStartMatch = pathname.match(/^\/auth\/oauth\/(google|github)\/start$/);
      if (oauthStartMatch && method === "GET") {
        return await oauthStart(oauthStartMatch[1], req);
      }
      const oauthCallbackMatch = pathname.match(
        /^\/auth\/oauth\/(google|github)\/callback$/,
      );
      if (oauthCallbackMatch && method === "GET") {
        return await oauthCallback(oauthCallbackMatch[1], req);
      }

      if (method === "GET" && pathname === "/envelopes") {
        return await listEnvelopes(req);
      }
      if (method === "POST" && pathname === "/envelopes") {
        return await createEnvelope(req);
      }
      const envelopeMatch = pathname.match(/^\/envelopes\/([a-zA-Z0-9_-]+)$/);
      if (envelopeMatch) {
        const id = envelopeMatch[1];
        if (method === "GET") return await getEnvelope(req, id);
        if (method === "PUT") return await updateEnvelope(req, id);
        if (method === "DELETE") return await deleteEnvelope(req, id);
      }
      const voidMatch = pathname.match(/^\/envelopes\/([a-zA-Z0-9_-]+)\/void$/);
      if (voidMatch && method === "POST") {
        return await voidEnvelope(req, voidMatch[1]);
      }

      const signGetMatch = pathname.match(/^\/sign\/([^/]+)$/);
      if (signGetMatch && method === "GET") {
        return await signGet(signGetMatch[1], req);
      }
      const signPostMatch = pathname.match(/^\/sign\/([^/]+)\/(sign|decline)$/);
      if (signPostMatch && method === "POST") {
        if (signPostMatch[2] === "sign") return await signSubmit(signPostMatch[1], req);
        return await declineSubmit(signPostMatch[1], req);
      }

      if (method === "POST" && pathname === "/ai/analyze") {
        return await analyzeRequest(req);
      }
      if (method === "POST" && pathname === "/ai/generate-template") {
        return await generateTemplateRequest(req);
      }

      throw new ApiError(404, "not_found", "That API route does not exist.");
    } catch (error) {
      if (error instanceof ApiError) {
        return json(
          { error: error.code, message: error.message, ...error.extra },
          error.status,
        );
      }
      console.error("Unexpected API error:", error);
      return json(
        {
          error: "server_error",
          message: "Something went wrong on the server. Try again.",
        },
        500,
      );
    }
  };
}
