import nodemailer from "nodemailer";

export function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => {
    const map: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return map[char] ?? char;
  });
}

export function smtpConfigured() {
  return Boolean(process.env.SMTP_HOST);
}

export function mailboxAddress(from = process.env.SMTP_FROM) {
  const raw = from?.trim() || "noreply@localhost";
  const angled = raw.match(/<([^>]+)>/);
  return (angled?.[1] || raw).trim();
}

export function clientFromHeader(displayName: string) {
  const name = displayName.replace(/["\\]/g, "").trim() || "Client Portal";
  return `"${name}" <${mailboxAddress()}>`;
}

export async function deliverEmail(input: {
  to: string;
  cc?: string;
  subject: string;
  html: string;
  text: string;
  fromName?: string;
  from?: string;
  replyTo?: string;
  attachments?: { filename: string; content: Buffer; contentType?: string }[];
}) {
  const from = input.from || clientFromHeader(input.fromName || "Client Portal");
  if (!process.env.SMTP_HOST) {
    return { status: "STUBBED" as const, error: null as string | null };
  }
  try {
    const transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === "true",
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD || "" }
        : undefined,
    });
    await transport.sendMail({
      from,
      to: input.to,
      cc: input.cc || undefined,
      replyTo: input.replyTo || undefined,
      subject: input.subject,
      html: input.html,
      text: input.text,
      attachments: input.attachments?.map((file) => ({
        filename: file.filename,
        content: file.content,
        contentType: file.contentType,
      })),
    });
    return { status: "SENT" as const, error: null };
  } catch (error) {
    return {
      status: "FAILED" as const,
      error: error instanceof Error ? error.message : "Email could not be sent.",
    };
  }
}

export function parseEmailList(value: string) {
  const parts = value
    .split(",")
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);
  if (parts.length === 0) throw new Error("Enter at least one email address.");
  for (const part of parts) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(part)) throw new Error(`"${part}" is not a valid email address.`);
  }
  return [...new Set(parts)];
}

function emailButton(link: string, label: string, color = "#1f6b4a") {
  return `<p style="margin:20px 0"><a href="${escapeHtml(link)}" style="display:inline-block;background:${color};color:#ffffff;text-decoration:none;padding:14px 22px;border-radius:8px;font-size:16px;font-weight:700">${escapeHtml(label)}</a></p>`;
}

export function portalDocumentEmail(input: {
  message: string;
  link: string;
  buttonLabel: string;
  company: string;
  paymentLines?: string[];
  logoUrl?: string | null;
  payLink?: string | null;
}) {
  const paragraphs = input.message
    .trim()
    .split(/\n{2,}/)
    .map((block) => `<p>${escapeHtml(block).replaceAll("\n", "<br>")}</p>`)
    .join("");
  const payments = (input.paymentLines ?? []).length
    ? `<p style="font-size:13px;color:#444">${(input.paymentLines ?? []).map((line) => escapeHtml(line)).join("<br>")}</p>`
    : "";
  const logo = input.logoUrl
    ? `<p><img src="${escapeHtml(input.logoUrl)}" alt="${escapeHtml(input.company)}" height="48" style="height:48px;width:auto" /></p>`
    : "";
  const pay = input.payLink ? emailButton(input.payLink, "Pay invoice", "#9a3412") : "";
  const html = `<div style="font-family:Georgia,serif;color:#0f172a;line-height:1.5">
    ${logo}
    ${paragraphs}
    ${emailButton(input.link, input.buttonLabel)}
    ${pay}
    <p style="font-size:13px;color:#666">Or copy this link:<br>${escapeHtml(input.link)}</p>
    ${payments}
    <p style="font-size:12px;color:#888">${escapeHtml(input.company)}</p>
  </div>`;
  const text = `${input.message.trim()}\n\n${input.buttonLabel}: ${input.link}${input.payLink ? `\nPay invoice: ${input.payLink}` : ""}${(input.paymentLines ?? []).length ? `\n\n${(input.paymentLines ?? []).join("\n")}` : ""}\n\n${input.company}`;
  return { html, text };
}

export function portalAppointmentEmail(input: {
  company: string;
  message: string;
  link: string;
  logoUrl?: string | null;
}) {
  const logo = input.logoUrl
    ? `<p><img src="${escapeHtml(input.logoUrl)}" alt="${escapeHtml(input.company)}" height="48" style="height:48px;width:auto" /></p>`
    : "";
  const html = `<div style="font-family:Georgia,serif;color:#0f172a;line-height:1.5">
    ${logo}
    <p>${escapeHtml(input.message)}</p>
    ${emailButton(input.link, "View appointment")}
    <p style="font-size:13px;color:#666">Or copy this link:<br>${escapeHtml(input.link)}</p>
    <p style="font-size:12px;color:#888">${escapeHtml(input.company)}</p>
  </div>`;
  const text = `${input.message}\n\nView appointment: ${input.link}\n\n${input.company}`;
  return { html, text };
}

export function portalMagicLinkEmail(company: string, link: string) {
  const subject = `Sign in to your ${company} client portal`;
  const html = `<div style="font-family:Georgia,serif;color:#0f172a;line-height:1.5">
      <p>Use this link to open your ${escapeHtml(company)} client portal. It expires in 24 hours.</p>
      <p><a href="${escapeHtml(link)}" style="display:inline-block;background:#9a3412;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:8px">Open client portal</a></p>
      <p style="font-size:13px;color:#666">Or copy this link:<br>${escapeHtml(link)}</p>
      <p style="font-size:12px;color:#888">${escapeHtml(company)}</p>
    </div>`;
  const text = `Open your ${company} client portal:\n${link}\n\nThis link expires in 24 hours.\n\n${company}`;
  return { subject, html, text };
}

export function documentEmail(input: {
  company: string;
  docLabel: string;
  number: string;
  total: string;
  link: string;
  note?: string;
}) {
  const note = input.note?.trim()
    ? `<p style="margin:16px 0;color:#444">${escapeHtml(input.note.trim())}</p>`
    : "";
  const html = `<div style="font-family:Georgia,serif;color:#1c1915;line-height:1.5">
    <p>${escapeHtml(input.company)} sent you ${escapeHtml(input.docLabel)} <strong>${escapeHtml(input.number)}</strong> for ${escapeHtml(input.total)}.</p>
    ${note}
    <p><a href="${escapeHtml(input.link)}" style="display:inline-block;background:#9a3412;color:#fffaf5;text-decoration:none;padding:10px 16px;border-radius:8px">Open ${escapeHtml(input.docLabel)}</a></p>
    <p style="font-size:13px;color:#666">Or copy this link:<br>${escapeHtml(input.link)}</p>
    <p style="font-size:12px;color:#888">${escapeHtml(input.company)}</p>
  </div>`;
  const text = `${input.company} sent you ${input.docLabel} ${input.number} for ${input.total}.\n${input.note?.trim() ? `${input.note.trim()}\n` : ""}\n${input.link}\n\n${input.company}`;
  return { html, text };
}
