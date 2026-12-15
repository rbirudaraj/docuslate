# DocuSlate

**Sign it. Send it. Skip the invoice.**

DocuSlate is a free, open-source alternative to DocuSign. It has ready-to-use agreement templates, a live document builder, sequential signing with private links, a clean audit trail, secure accounts, and AI template review. You can run it locally or host it yourself for free with Netlify Functions and Netlify Blobs.

Built with React, TypeScript, Vite, and Netlify Functions.

## What you can do

- **Create a private account** — sign up with your email, verify with a 6-digit code, and sign in with a secure HttpOnly session cookie.
- **Start from a real template** — fill in the blanks and watch the document update live.
- **Collect signatures in order** — send one active signing link at a time. With email configured, DocuSlate emails each signer when it is their turn. You can also copy the active link from the document page.
- **Draw or type a signature** — includes electronic-records consent and a signature acknowledgement.
- **Track every event** — created, sent, viewed, signed, completed, declined, and voided events are logged with times and actors.
- **Print or save as PDF** — completed documents include all signatures and a certificate of completion with the audit trail.
- **Review your own templates with AI** — paste text or upload a PDF, DOCX, TXT, or Markdown file to find missing clauses, risks, signer roles, editable fields, and a section outline.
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
- Accounts use scrypt password hashing, an HttpOnly `docuslate_session` cookie, hashed session tokens, email verification codes, login rate limits, and password reset codes.
- Signing links use random 256-bit tokens. Only a SHA-256 hash is stored in Blobs. Links expire after 30 days and only the active signer's link is returned to the owner. After a signer signs, the next signer's link is emailed (or copied from the document page) and the previous signer cannot get the next link.
- AI review calls an OpenAI-compatible chat completions endpoint (Baseten by default). Uploaded files are parsed on the server with `unpdf` (PDF) and `mammoth` (DOCX). The file itself and the review are not stored.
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
- AI review returns a "not configured" message until you add a Baseten key.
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
4. Add environment variables under **Site configuration → Environment variables** (see below). This is optional to start: without email keys, production runs in email-off mode, and without an AI key, AI review stays disabled.
5. Deploy. Every later push to the connected branch deploys automatically.

Netlify Blobs is available to the Function automatically; there is no database URL or bucket to create. The site URL is used to build signing links, so set your custom domain before sending real documents if you use one.

### Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `BREVO_API_KEY` | For email | Brevo API key with transactional email access |
| `EMAIL_FROM` | For email | Verified sender email in Brevo |
| `EMAIL_FROM_NAME` | No | Sender display name (default `DocuSlate`) |
| `BASETEN_API_KEY` | For AI review | Baseten API key |
| `BASETEN_MODEL_ID` | No | Model ID (default `zai-org/GLM-5.3`) |
| `BASETEN_API_URL` | No | OpenAI-compatible base URL (default `https://inference.baseten.co/v1`) |

Do **not** set `EMAIL_MODE=console` in production. It is only for local development.

Email modes are automatic:

- **live** — `BREVO_API_KEY` and `EMAIL_FROM` are set. Verification, reset, signing, decline, and completion emails are sent through Brevo.
- **console** — local development. Codes and emails print to the server log; no real email is sent.
- **off** — deployed without email keys. Email verification is skipped, no emails are sent, and the sender copies each active signing link from the document page.

### Email with Brevo (free tier)

1. Create a Brevo account and verify your sender email or domain.
2. Create an API key in Brevo.
3. Set `BREVO_API_KEY` and `EMAIL_FROM` (and optionally `EMAIL_FROM_NAME`) in Netlify, then redeploy.
4. Brevo's free plan has daily send limits (currently 300 emails per day). Check the Brevo dashboard for current limits.

### AI review with Baseten

1. Create a Baseten account with access to a chat model through the OpenAI-compatible API.
2. Set `BASETEN_API_KEY` (and optionally `BASETEN_MODEL_ID` / `BASETEN_API_URL`) in Netlify, then redeploy.
3. The AI review page shows a setup message when no key is present instead of failing silently.

### Free-tier notes

Netlify, Brevo, and Baseten each have their own free-plan limits and can change them. This project avoids paid add-ons and separate databases, but check each provider's current limits before relying on it for heavy or business-critical use. You can also run the app locally or host the built frontend and Function elsewhere with small changes.

## Privacy, security, and limitations

- Documents, signer details, signatures, and audit events are stored per account in Netlify Blobs (production) or `.data/store.json` (local). The API checks the signed-in owner on every document request.
- Passwords are hashed with scrypt. Session and signing tokens are stored hashed. The session cookie is HttpOnly, SameSite=Lax, and Secure when served over HTTPS.
- Email verification codes expire in 10 minutes with 5 attempts and a 60-second resend cooldown. Login locks for 15 minutes after 5 failed attempts. Signing links expire after 30 days.
- AI review sends the extracted document text to the configured AI provider. DocuSlate does not store the uploaded file, extracted text, or review. Do not upload documents you are not allowed to send to that provider.
- Limits: 3 MB per upload, 45,000 characters sent to the AI model, 20 AI reviews per hour per account, up to 8 signers per document, 1,000-character signer message.
- Scanned PDFs need OCR before AI review; text-based PDFs and DOCX files work best.
- Signing is sequential (one active signer at a time) and each account has a single private workspace. There are no team roles, identity verification, notarization, knowledge-based authentication (KBA), or payment collection.
- Email-off mode skips verification in production and requires the sender to share signing links. Use live email mode for a real deployment.
- The audit trail records application events and timestamps from the server. It is not a third-party identity verification or notarization service.
- Electronic signatures may be legally binding in many jurisdictions, but requirements differ. Check the law that applies to your agreement and consult a lawyer.

## Project structure

```text
backend/
  api.mjs                  API router, auth, envelopes, signing, AI review
  ai.mjs                   Baseten client, PDF/DOCX text extraction, JSON cleanup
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
    AuthPage.tsx           Sign up, verify, sign in, forgot/reset password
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
