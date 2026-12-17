# DocuSlate

**Sign it. Send it. Skip the invoice.**

DocuSlate is a free, open-source alternative to DocuSign. It has ready-to-use agreement templates, a live document builder, sequential signing with private links, a clean audit trail, secure accounts, and AI template review. You can run it locally or host it yourself for free with Netlify Functions and Netlify Blobs.

Built with React, TypeScript, Vite, and Netlify Functions.

## What you can do

- **Create a private account** — sign up with your email and a 6-digit code, or sign in with Google or GitHub when OAuth is configured. Sessions use a secure HttpOnly cookie.
- **Start from a real template** — fill in the blanks and watch the document update live.
- **Build a custom document** — use a step-by-step builder to set up the page, add pages, text, tables, container boxes, and fillable fields with `{{token}}` placeholders, choose signer roles and their order, then fill in details and send it like any template document.
- **Collect signatures in order** — send one active signing link at a time. With email configured, DocuSlate emails each signer when it is their turn. You can also copy the active link from the document page.
- **Draw or type a signature** — includes electronic-records consent and a signature acknowledgement.
- **Track every event** — created, sent, viewed, signed, completed, declined, and voided events are logged with times and actors.
- **Print or save as PDF** — completed documents include all signatures and a certificate of completion with the audit trail.
- **Review your own templates with AI** — paste text or upload a PDF, DOCX, TXT, or Markdown file to find missing clauses, risks, signer roles, editable fields, and a section outline. Each account gets 5 reviews per day.
- **Decline, void, and save drafts** — signers can decline with a reason, senders can void before completion, and drafts can be edited or deleted.

## Included templates

| Template | Category | Signers | What it covers |
| --- | --- | --- | --- |
| **Mutual NDA** | Confidentiality | Company, Counterparty | Purpose, confidential information, exclusions, term, return/destruction, remedies, governing law |
| **Founders Vesting Agreement** | Equity | Company, Founder | Share vesting, cliff, monthly schedule, repurchase of unvested shares, acceleration, transfer restrictions, 83(b) reminder |
| **Startup Advisor Agreement** | Advisory | Company, Advisor | Services, term, equity grant with vesting, independent contractor status, confidentiality, IP |
| **Independent Contractor Agreement** | Hiring | Company, Contractor | Scope, term, compensation, taxes, confidentiality, work-product assignment, warranties, indemnification |
| **Employment Offer Letter** | Hiring | Company, Candidate | Role, start date, salary, benefits, at-will employment, confidentiality, governing law |
| **Website & Digital Asset Sale Agreement** | Sales | Seller, Buyer | Website, domain, content, customer list, and account transfer; price and payment schedule; handover deadline; as-is sale; data rules |
| **High-Ticket Coaching & Consulting Agreement** | Sales | Provider, Client | Program and services, payment plan, refund policy, client responsibilities, no income guarantee, materials license, liability |
| **Real Estate Auction Purchase Agreement** | Real Estate | Seller, Buyer | Winning bid, deposit, buyer's premium, closing date, as-is condition, financing choice, title and default remedies, local-law warning |
| **Influencer Brand Collaboration Agreement** | Creator | Brand, Creator | Campaign, deliverables, posting window, approval process, compensation, paid-ad disclosure, usage rights, exclusivity |
| **Digital Product Resale License** | Sales | Licensor, Licensee | Limited resale, master resale, and private label license types; delivery, permitted channels, pricing rules, refunds, chargebacks, support |

The Founders Vesting Agreement generates its vesting table automatically from the share count, vesting term, and cliff. Its acceleration clause also changes with your selection (none, single trigger, or double trigger).

Templates are general starting points, **not legal advice**. Laws change and every deal is different. Have a qualified attorney review important agreements before signing.

## How it works

- The frontend is a React + TypeScript single-page app built with Vite.
- `/api/*` is served by one Netlify Function v2 (`netlify/functions/api.mjs`).
- Data is stored in Netlify Blobs in production. Local development uses `backend/store-local.mjs` and writes to `.data/store.json` (ignored by git).
- Accounts use scrypt password hashing, an HttpOnly `docuslate_session` cookie, hashed session tokens, email verification codes, login rate limits, and password reset codes. Optional Google and GitHub OAuth 2.0 sign-in creates or links an account using the provider's verified email.
- Signing links use random 256-bit tokens. Only a SHA-256 hash is stored in Blobs. Links expire after 30 days and only the active signer's link is returned to the owner. After a signer signs, the next signer's link is emailed (or copied from the document page) and the previous signer cannot get the next link.
- AI review calls an OpenAI-compatible chat completions endpoint. Groq is the free-tier example (`AI_API_KEY`, `AI_API_URL`, `AI_MODEL`); Baseten variables are also supported. Uploaded files are parsed on the server with `unpdf` (PDF) and `mammoth` (DOCX). The file itself and the review are not stored. The per-account limit is 5 reviews per rolling 24 hours.
- Email verification and signing emails use Brevo's transactional email API.

## Run it locally

Requires Node.js 18 or newer for local development. Node 22 is recommended because the Netlify deploy uses Node 22.

```bash
npm install
npm run dev
```

Open <http://127.0.0.1:5173>.

Local development does not need any API keys:

- Email is in **console mode**. Verification and reset codes appear in the server log and are shown on the verification screen; signing emails are logged to the server console. No real email is sent.
- AI review returns a "not configured" message until you add an AI key.
- Google and GitHub sign-in buttons appear only when their client ID and secret are set.
- Data is saved to `.data/store.json`. Delete that file to reset your local data.
- Copy `.env.example` to `.env` to add real keys locally. The dev server loads `.env` without printing values.

To make a production build:

```bash
npm run build
npm run preview
```

The production files are written to `dist/`.

## Deploy for free with Netlify and GitHub

The repo works as a normal GitHub repository connected to Netlify. No separate database, server, or CLI is required.

1. Push this project to GitHub (for example, `https://github.com/rbirudaraj/docuslate`).
2. In Netlify, choose **Add new site → Import an existing project**, then pick **GitHub** and select the repository.
3. Keep the settings from `netlify.toml`:
   - Build command: `npm run build`
   - Publish directory: `dist`
   - Functions directory: `netlify/functions`
   - Node version: `22`
4. Add environment variables under **Site configuration → Environment variables** (see below). This is optional to start: without email keys, production runs in email-off mode; without an AI key, AI review stays disabled; without OAuth keys, the social buttons stay hidden.
5. Deploy. Every later push to the connected branch deploys automatically.

Netlify Blobs is available to the Function automatically; there is no database URL or bucket to create. The site URL is used to build signing links and OAuth callback URLs, so set your custom domain before sending real documents or enabling OAuth if you use one.

### Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `BREVO_API_KEY` | For email | Brevo API key with transactional email access |
| `EMAIL_FROM` | For email | Verified sender email in Brevo |
| `EMAIL_FROM_NAME` | No | Sender display name (default `DocuSlate`) |
| `AI_API_KEY` | For AI review | API key for Groq or another OpenAI-compatible provider |
| `AI_API_URL` | No | OpenAI-compatible base URL (for Groq: `https://api.groq.com/openai/v1`) |
| `AI_MODEL` | No | Model ID (for Groq: `openai/gpt-oss-120b`) |
| `BASETEN_API_KEY` | Alternative AI | Baseten API key; used when `AI_API_KEY` is not set |
| `BASETEN_MODEL_ID` | No | Baseten model ID (default `zai-org/GLM-5.3`) |
| `BASETEN_API_URL` | No | Baseten base URL (default `https://inference.baseten.co/v1`) |
| `GOOGLE_CLIENT_ID` | For Google sign-in | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | For Google sign-in | Google OAuth client secret |
| `GITHUB_CLIENT_ID` | For GitHub sign-in | GitHub OAuth app client ID |
| `GITHUB_CLIENT_SECRET` | For GitHub sign-in | GitHub OAuth app client secret |

Notes:
- Do **not** set `EMAIL_MODE=console` in production. It is only for local development.
- In Netlify, mark only real secrets as **Contains secret values** (`BREVO_API_KEY`, `AI_API_KEY` or `BASETEN_API_KEY`, `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_SECRET`). Do not mark URLs, model IDs, client IDs, or email addresses as secret. Netlify fails a deploy if a secret value appears in your code or build output. Client IDs are not secret; keep them as normal variables.
- If you use Groq, do not set `BASETEN_API_KEY` or the other Baseten variables. `BASETEN_API_KEY` takes priority over `AI_API_KEY`. If you switch to Baseten, remove the `AI_*` variables and set `BASETEN_API_KEY` instead.
- You can skip optional variables that already have defaults (for example `EMAIL_FROM_NAME`, `AI_API_URL`, `AI_MODEL` for Baseten).

Email modes are automatic:

- **live** — `BREVO_API_KEY` and `EMAIL_FROM` are set. Verification, reset, signing, decline, and completion emails are sent through Brevo.
- **console** — local development. Codes and emails print to the server log; no real email is sent.
- **off** — deployed without email keys. Email verification is skipped, no emails are sent, and the sender copies each active signing link from the document page.

### Email with Brevo (free tier)

1. Create a Brevo account and verify your sender email or domain.
2. Create an API key in Brevo (API Keys, not the SMTP key).
3. Set `BREVO_API_KEY` and `EMAIL_FROM` in Netlify, then redeploy.
4. Brevo's free plan has daily send limits (currently 300 emails per day) and no time limit. Check the Brevo dashboard for current limits.

### AI review with Groq (free tier)

1. Create a Groq account and an API key at `console.groq.com/keys`.
2. Set in Netlify: `AI_API_KEY` (secret), `AI_API_URL=https://api.groq.com/openai/v1` (normal), `AI_MODEL=openai/gpt-oss-120b` (normal). Do not mark the URL or model as secret.
3. Redeploy and open the AI review page.

Groq's free plan is not unlimited. Current published limits for models like `openai/gpt-oss-120b` are about 30 requests per minute and 1,000 requests per day, with about 200,000 tokens per day shared across the whole app. Check your exact limits in the Groq console. DocuSlate also caps each account at 5 reviews per rolling 24 hours. If Groq's daily limit is reached, the page shows an AI error message and you can try again later.

### AI review with Baseten (alternative)

1. Create a Baseten account with access to a chat model through the OpenAI-compatible API. New workspaces get test credits, then usage is billed.
2. Set `BASETEN_API_KEY` in Netlify, then redeploy. Optional: `BASETEN_MODEL_ID`, `BASETEN_API_URL`.
3. The AI review page shows a setup message when no key is present instead of failing silently.

### Sign in with Google and GitHub (optional, free)

Both providers are optional. If their variables are not set, the buttons stay hidden and email/password sign-in still works. Apple sign-in is not included because it needs a paid Apple Developer account.

**Callback URL format:** `https://YOUR-SITE.netlify.app/api/auth/oauth/google/callback` or `https://YOUR-SITE.netlify.app/api/auth/oauth/github/callback`. For local testing, use `http://127.0.0.1:5173/api/auth/oauth/.../callback`.

**Google:**
1. Open Google Cloud Console → APIs & Services → OAuth consent screen. Choose External, fill in the app name and support email, and add your own email as a test user if the app is in testing mode.
2. Go to Credentials → Create Credentials → OAuth client ID → Web application.
3. Add the callback URL above under **Authorized redirect URIs**.
4. Copy the Client ID and Client Secret.
5. In Netlify, add `GOOGLE_CLIENT_ID` (normal variable) and `GOOGLE_CLIENT_SECRET` (secret), then redeploy.

**GitHub:**
1. Open GitHub → Settings → Developer settings → OAuth Apps → New OAuth App.
2. Set the Homepage URL to your site URL and the **Authorization callback URL** to the GitHub callback URL above.
3. Register the app, then generate and copy a client secret.
4. In Netlify, add `GITHUB_CLIENT_ID` (normal variable) and `GITHUB_CLIENT_SECRET` (secret), then redeploy.

If you change your Netlify site name or custom domain, update the callback URLs in both providers.

### Free-tier notes

Netlify, Brevo, Groq, and Baseten each have their own free-plan limits and can change them. This project avoids paid add-ons and separate databases, but check each provider's current limits before relying on it for heavy or business-critical use. You can also run the app locally or host the built frontend and Function elsewhere with small changes.

## Privacy, security, and limitations

- Documents, signer details, signatures, and audit events are stored per account in Netlify Blobs (production) or `.data/store.json` (local). The API checks the signed-in owner on every document request.
- Passwords are hashed with scrypt. Session and signing tokens are stored hashed. The session cookie is HttpOnly, SameSite=Lax, and Secure when served over HTTPS.
- OAuth sign-in uses a one-time state value that expires in 10 minutes. Accounts are linked only through verified email addresses from Google or GitHub. Unverified GitHub emails are rejected.
- Email verification codes expire in 10 minutes with 5 attempts and a 60-second resend cooldown. Login locks for 15 minutes after 5 failed attempts. Signing links expire after 30 days.
- AI review sends the extracted document text to the configured AI provider. DocuSlate does not store the uploaded file, extracted text, or review. Check your provider's data-use terms before uploading sensitive documents. Do not upload documents you are not allowed to send to that provider.
- Limits: 3 MB per upload, 45,000 characters sent to the AI model, 5 AI reviews per rolling 24 hours per account, up to 8 signers per document, 1,000-character signer message.
- Scanned PDFs need OCR before AI review; text-based PDFs and DOCX files work best.
- Signing is sequential (one active signer at a time) and each account has a single private workspace. There are no team roles, identity verification, notarization, knowledge-based authentication (KBA), or payment collection.
- Email-off mode skips verification in production and requires the sender to share signing links. Use live email mode for a real deployment.
- The audit trail records application events and timestamps from the server. It is not a third-party identity verification or notarization service.
- Electronic signatures may be legally binding in many jurisdictions, but requirements differ. Check the law that applies to your agreement and consult a lawyer.

## Project structure

```text
backend/
  api.mjs                  API router, auth, OAuth, envelopes, signing, AI review
  ai.mjs                   OpenAI-compatible AI client, PDF/DOCX extraction, JSON cleanup
  email.mjs                Brevo email sender and console/off modes
  errors.mjs               API error type
  store-local.mjs          Local JSON file store for development
  store-blobs.mjs          Netlify Blobs store for production
netlify/functions/
  api.mjs                  Netlify Function v2 entry at /api/*
scripts/
  dev.mjs                  Local Vite + API dev server
netlify.toml               Build, functions, Node 22, security headers
.env.example               Environment variable names
src/
  App.tsx                  Hash routing, auth gate, public signing route, toasts
  api.ts                   Typed fetch client for /api
  custom.ts                Custom document builder defaults, palettes, and template builder
  templates.ts             Template content, fields, and signer roles
  types.ts                 Shared types
  store.tsx                Session and envelope store backed by the API
  utils.ts                 Formatting, routing, validation helpers
  styles.css               App, auth, AI review, document, responsive, print styles
  components/
    Brand.tsx              Logo and wordmark
    DocumentPaper.tsx      Document renderer, audit certificate, print portal
    Modal.tsx              Accessible modal
    Sidebar.tsx            Main navigation, account chip, sign out
    SignaturePad.tsx       Canvas signature pad
    StatusBadge.tsx        Document status pill
    TemplateGlyph.tsx      Template icons
    TopBar.tsx             Global search and actions
  pages/
    Activity.tsx           Workspace-wide audit feed
    Analyze.tsx            AI template review (paste text or upload a file)
    AuthPage.tsx           Sign up, verify, sign in, OAuth buttons, forgot/reset password
    Builder.tsx            Step-by-step custom document builder
    Dashboard.tsx          Overview and template shelf
    DocumentDetail.tsx     Sharing, signers, audit trail, void/delete, print
    Documents.tsx          Document list with filters and search
    Prepare.tsx            Document builder with live preview and sending
    Sign.tsx               Public signing room, signature capture, completion
    TemplateDetail.tsx     Template preview and details
    Templates.tsx          Template library and AI review entry point
```

## Scripts

- `npm run dev` — local Vite + API server at `http://127.0.0.1:5173`
- `npm run build` — TypeScript check and production build to `dist/`
- `npm run preview` — preview the production build
- `npm run typecheck` — run `tsc --noEmit`
- `npm run check:backend` — syntax-check the backend and Function files

## License

MIT. See [LICENSE](LICENSE).
