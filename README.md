# DocuSlate

**Sign it. Send it. Skip the invoice.**

DocuSlate is a free, open-source, local-first alternative to DocuSign. It comes with ready-to-use agreement templates, a live document builder, on-screen signatures, and a clean audit trail. No account. No cloud. No subscription.

Built with React, TypeScript, and Vite.

## What you can do

- **Start from a real template** — fill in the blanks and watch the document update live.
- **Collect signatures in order** — share a private signing link with one signer at a time.
- **Draw or type a signature** — includes electronic-records consent and a signature acknowledgement.
- **Track every event** — created, sent, viewed, signed, completed, declined, and voided events are logged with times and actors.
- **Print or save as PDF** — completed documents include all signatures and a certificate of completion with the audit trail.
- **Keep it local** — documents are stored in your browser's `localStorage`. Nothing is uploaded to a server.
- **Decline or void** — signers can decline with a reason, and senders can void a document before completion.

## Included templates

| Template | Category | Signers | What it covers |
| --- | --- | --- | --- |
| **Mutual NDA** | Confidentiality | Company, Counterparty | Purpose, confidential information, exclusions, term, return/destruction, remedies, governing law |
| **Founders Vesting Agreement** | Equity | Company, Founder | Share vesting, cliff, monthly schedule, repurchase of unvested shares, acceleration, transfer restrictions, 83(b) reminder |
| **Startup Advisor Agreement** | Advisory | Company, Advisor | Services, term, equity grant with vesting, independent contractor status, confidentiality, IP |
| **Independent Contractor Agreement** | Hiring | Company, Contractor | Scope, term, compensation, taxes, confidentiality, work-product assignment, warranties, indemnification |
| **Employment Offer Letter** | Hiring | Company, Candidate | Role, start date, salary, benefits, at-will employment, confidentiality, governing law |

The Founders Vesting Agreement generates its vesting table automatically from the share count, vesting term, and cliff. Its acceleration clause also changes with your selection (none, single trigger, or double trigger).

Templates are general starting points, **not legal advice**. Laws change and every deal is different. Have a qualified attorney review important agreements before signing.

## Run it locally

Requires Node.js 18 or newer.

```bash
npm install
npm run dev
```

Open <http://127.0.0.1:5173>.

To make a production build:

```bash
npm run build
npm run preview
```

The production files are written to `dist/`.

## How signing links work

DocuSlate has no backend, so it uses self-contained signing links:

1. Create a document from a template and select **Send for signature**.
2. Copy the link for the first signer and send it to them yourself. DocuSlate does not send email.
3. The signer opens the link, reviews the document, consents to electronic signatures, and signs on screen.
4. After signing, the next signer's link appears. Copy it and send it to the next person.
5. When the final signer signs, the document is marked **Completed**. Print or save it as a PDF with its certificate of completion.

A signing link contains a compressed snapshot of the document, so it works across devices without a server. After a signer finishes, they can copy an "updated copy" link back to the sender so the sender's local copy shows the new signature. A link can be reused in a different browser, so treat signing links as private.

## Privacy and limitations

- All documents, signer details, signatures, and audit events stay in the browser's local storage on the device where they were created or opened.
- Clearing browser data removes local documents. Use **Print / Save PDF** to keep a permanent copy.
- There is no email delivery, user account, cloud sync, server-side access control, identity verification, notarization, or payment collection.
- Signatures are drawn on an HTML canvas or typed in a handwriting font. The audit trail records app events and timestamps from the local device.
- Electronic signatures may be legally binding in many jurisdictions, but requirements differ. Check the law that applies to your agreement and consult a lawyer.

## Project structure

```text
src/
  App.tsx                  Hash-based routing and toasts
  templates.ts             Template content, fields, and signer roles
  types.ts                 Shared types
  store.tsx                localStorage store and demo data
  utils.ts                 Formatting, share links, validation helpers
  styles.css               App, document, responsive, and print styles
  components/
    Brand.tsx              Logo and wordmark
    DocumentPaper.tsx      Document renderer, audit certificate, print portal
    Modal.tsx              Accessible modal
    Sidebar.tsx            Main navigation
    SignaturePad.tsx       Canvas signature pad
    StatusBadge.tsx        Document status pill
    TemplateGlyph.tsx      Template icons
    TopBar.tsx             Global search and actions
  pages/
    Activity.tsx           Workspace-wide audit feed
    Dashboard.tsx          Overview and template shelf
    DocumentDetail.tsx     Sharing, signers, audit trail, void/delete, print
    Documents.tsx          Document list with filters and search
    Prepare.tsx            Document builder with live preview
    Sign.tsx               Signing room, signature capture, completion
    TemplateDetail.tsx     Template preview and details
    Templates.tsx          Template library
```

## License

MIT. See [LICENSE](LICENSE).
