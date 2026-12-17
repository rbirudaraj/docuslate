function isProductionRuntime() {
  return Boolean(
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
      process.env.NETLIFY === "true" ||
      process.env.NETLIFY_BLOBS_CONTEXT ||
      process.env.NODE_ENV === "production",
  );
}

/**
 * live: Brevo key + sender set.
 * console: local development; codes and links print to the server log and
 *          verification codes are returned to the local UI.
 * off: deployed without email; account verification is skipped and senders
 *      copy signing links themselves.
 */
export function emailState() {
  const hasBrevo = Boolean(
    process.env.BREVO_API_KEY && process.env.EMAIL_FROM,
  );
  if (hasBrevo) return { mode: "live", production: isProductionRuntime() };
  if (process.env.EMAIL_MODE === "console") {
    return { mode: "console", production: isProductionRuntime() };
  }
  if (!isProductionRuntime()) return { mode: "console", production: false };
  return { mode: "off", production: true };
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function layout({ heading, intro, bodyHtml, footer }) {
  return `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#f2efe6;font-family:Arial,Helvetica,sans-serif;color:#16241e;">
    <div style="max-width:560px;margin:0 auto;background:#fffcf6;border:1px solid #e3ded1;border-radius:18px;padding:32px;">
      <div style="font-size:13px;letter-spacing:0.12em;text-transform:uppercase;color:#6d776f;font-weight:700;">DocuSlate</div>
      <h1 style="font-size:26px;line-height:1.2;margin:14px 0 12px;color:#14251f;">${escapeHtml(heading)}</h1>
      <p style="font-size:15px;line-height:1.6;margin:0 0 18px;color:#35443c;">${intro}</p>
      ${bodyHtml}
      <p style="font-size:12px;line-height:1.5;margin:24px 0 0;color:#6d776f;">${footer}</p>
    </div>
  </body>
</html>`;
}

async function sendEmail({ to, toName, subject, text, html }) {
  const state = emailState();
  if (state.mode === "off") {
    console.warn(`[email:off] skipped "${subject}" to ${to} (email is not configured)`);
    return { mode: "off", delivered: false };
  }
  if (state.mode === "console") {
    console.log(
      `[email:console] to=${to} subject=${JSON.stringify(subject)}\n${text}`,
    );
    return { mode: "console", delivered: false };
  }
  const fromEmail = String(process.env.EMAIL_FROM || "").trim();
  if (!/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/.test(fromEmail)) {
    throw new Error(
      "EMAIL_FROM is not an email address. Set it in Netlify to the sender email you verified in Brevo, for example name@yourdomain.com, then redeploy.",
    );
  }
  const fromName = String(process.env.EMAIL_FROM_NAME || "DocuSlate").trim();
  let response;
  try {
    response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        "api-key": process.env.BREVO_API_KEY,
      },
      body: JSON.stringify({
        sender: { name: fromName, email: fromEmail },
        to: [{ email: to, ...(toName ? { name: toName } : {}) }],
        subject,
        htmlContent: html,
        textContent: text,
      }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    const offline =
      error instanceof TypeError ||
      (error instanceof Error && /abort|timeout/i.test(error.name));
    throw new Error(
      offline
        ? "The email service is not reachable. Check your connection."
        : "The email service could not be reached.",
    );
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail =
      body?.message || body?.error || `email service answered ${response.status}`;
    throw new Error(`The email service refused the message: ${detail}`);
  }
  return { mode: "live", delivered: true, id: body?.messageId ?? null };
}

export async function sendVerificationCode({ to, name, code, purpose }) {
  const isReset = purpose === "reset_password";
  const heading = isReset ? "Reset your password" : "Verify your email";
  const text = isReset
    ? `Hi ${name || "there"},\n\nYour DocuSlate password reset code is ${code}.\nIt expires in 10 minutes. If you did not ask for this, you can ignore this email.\n`
    : `Hi ${name || "there"},\n\nYour DocuSlate verification code is ${code}.\nIt expires in 10 minutes.\n`;
  const html = layout({
    heading,
    intro: isReset
      ? "Use this code to choose a new password. It expires in 10 minutes."
      : "Use this code to finish setting up your DocuSlate account. It expires in 10 minutes.",
    bodyHtml: `<div style="font-size:34px;letter-spacing:0.24em;font-weight:700;background:#e4f0dd;color:#14251f;border-radius:14px;padding:18px 20px;text-align:center;">${escapeHtml(code)}</div>`,
    footer: isReset
      ? "If you did not ask for a password reset, ignore this email. Your password stays the same."
      : "If you did not create a DocuSlate account, ignore this email.",
  });
  return sendEmail({
    to,
    toName: name,
    subject: isReset
      ? "Your DocuSlate password reset code"
      : "Your DocuSlate verification code",
    text,
    html,
  });
}

export async function sendSigningEmail({
  to,
  name,
  title,
  senderName,
  link,
  message,
}) {
  const intro = `${escapeHtml(senderName || "A sender")} asked you to review and sign <strong>${escapeHtml(title)}</strong>.`;
  const note = message
    ? `<p style="font-size:14px;line-height:1.6;margin:0 0 18px;padding:14px 16px;background:#f2efe6;border-radius:12px;color:#35443c;"><strong>Message from the sender:</strong><br>${escapeHtml(message)}</p>`
    : "";
  const html = layout({
    heading: "Please review and sign",
    intro,
    bodyHtml: `${note}<div style="margin:22px 0;"><a href="${escapeHtml(link)}" style="display:inline-block;background:#14251f;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:14px 22px;border-radius:999px;">Open the signing room</a></div><p style="font-size:13px;line-height:1.5;margin:0;color:#6d776f;">Or copy this link into your browser:<br><span style="word-break:break-all;color:#35443c;">${escapeHtml(link)}</span></p>`,
    footer:
      "This link is private and expires in 30 days. If you were not expecting this document, contact the sender. DocuSlate does not provide legal advice.",
  });
  const text = `Hi ${name || "there"},\n\n${senderName || "A sender"} asked you to review and sign "${title}".\n\nOpen the signing room:\n${link}\n\n${message ? `Message from the sender: ${message}\n\n` : ""}This link is private and expires in 30 days.\n`;
  return sendEmail({
    to,
    toName: name,
    subject: `Please sign: ${title}`,
    text,
    html,
  });
}

export async function sendDeclineNotice({
  to,
  ownerName,
  signerName,
  title,
  reason,
}) {
  const html = layout({
    heading: "A signer declined",
    intro: `<strong>${escapeHtml(signerName)}</strong> declined to sign <strong>${escapeHtml(title)}</strong>. The signing request is now closed.`,
    bodyHtml: reason
      ? `<p style="font-size:14px;line-height:1.6;margin:0;padding:14px 16px;background:#f2efe6;border-radius:12px;color:#35443c;"><strong>Reason given:</strong><br>${escapeHtml(reason)}</p>`
      : "",
    footer:
      "Open the document in DocuSlate to see the audit trail, or start a fresh copy from the same template.",
  });
  const text = `Hi ${ownerName || "there"},\n\n${signerName} declined to sign "${title}".\n${reason ? `Reason: ${reason}\n` : ""}\nOpen DocuSlate to view the audit trail or start a new copy.\n`;
  return sendEmail({
    to,
    toName: ownerName,
    subject: `Declined: ${title}`,
    text,
    html,
  });
}

export async function sendCompletionNotice({
  to,
  ownerName,
  title,
  link,
}) {
  const html = layout({
    heading: "Everyone has signed",
    intro: `<strong>${escapeHtml(title)}</strong> is complete. Open it in DocuSlate to print or save a PDF with the certificate of completion.`,
    bodyHtml: `<div style="margin:22px 0;"><a href="${escapeHtml(link)}" style="display:inline-block;background:#14251f;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:14px 22px;border-radius:999px;">Open the completed document</a></div>`,
    footer:
      "For your security, this link opens your signed-in DocuSlate workspace.",
  });
  const text = `Hi ${ownerName || "there"},\n\nEveryone has signed "${title}".\n\nOpen DocuSlate to print or save the completed PDF:\n${link}\n`;
  return sendEmail({
    to,
    toName: ownerName,
    subject: `Completed: ${title}`,
    text,
    html,
  });
}
