import { money } from "@/lib/format";
import { escapeHtml } from "@/lib/mail";

export type WorkOrderEmailDetails = {
  id: string;
  title: string;
  description: string;
  trades: string[];
  propertyAddress: string;
  city: string;
  state: string;
  zip: string;
  payoutCents: number | null;
  pricingMode: string;
  expiresAt: Date;
};

export function workOrderAddress(order: Pick<WorkOrderEmailDetails, "propertyAddress" | "city" | "state" | "zip">) {
  return `${order.propertyAddress}, ${order.city}, ${order.state} ${order.zip}`.replace(/\s+/g, " ").trim();
}

export function workOrderLink(baseUrl: string, id: string) {
  return `${baseUrl.replace(/\/$/, "")}/opportunities/${id}`;
}

export function formatAcceptDeadline(expiresAt: Date, timeZone: string, now = new Date()) {
  const remainingMs = Math.max(0, expiresAt.getTime() - now.getTime());
  const hours = Math.floor(remainingMs / 3_600_000);
  const minutes = Math.floor((remainingMs % 3_600_000) / 60_000);
  const when = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(expiresAt);
  return `${when} (${hours}h ${minutes}m remaining)`;
}

function payoutLabel(order: WorkOrderEmailDetails) {
  if (order.pricingMode === "FIXED_PAYOUT") return money(order.payoutCents ?? 0);
  return order.payoutCents != null ? money(order.payoutCents) : "Quote requested";
}

export function workOrderOfferEmail(order: WorkOrderEmailDetails, input: { baseUrl: string; timeZone: string; now?: Date }) {
  const address = workOrderAddress(order);
  const link = workOrderLink(input.baseUrl, order.id);
  const deadline = formatAcceptDeadline(order.expiresAt, input.timeZone, input.now);
  const subject = `Work order available: ${order.title} – ${address}`;
  const intro = `Work order ${address} / ${order.title} is now available for you to accept! Review the work order details below and click "Accept or decline work order" to provide your response.`;
  const details = [
    `Title: ${order.title}`,
    `Property address: ${address}`,
    `Description of work: ${order.description || "—"}`,
    `Service category: ${order.trades.join(", ") || "Any trade"}`,
    `Vendor contract price: ${payoutLabel(order)}`,
    `Accept deadline: ${deadline}`,
  ];
  const html = `<div style="font-family:Georgia,serif;color:#0f172a;line-height:1.5">
    <p>${escapeHtml(intro)}</p>
    <ul>${details.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}</ul>
    <p style="margin:20px 0"><a href="${escapeHtml(link)}" style="display:inline-block;background:#9a3412;color:#ffffff;text-decoration:none;padding:14px 22px;border-radius:8px;font-size:16px;font-weight:700">Accept or decline work order</a></p>
    <p style="font-size:13px;color:#666">Or copy this link:<br>${escapeHtml(link)}</p>
    <p style="font-size:12px;color:#888">Worqtra</p>
  </div>`;
  const text = `${intro}\n\n${details.join("\n")}\n\nAccept or decline work order: ${link}`;
  return { subject, html, text, link };
}

export function workOrderNoticeEmail(input: {
  subject: string;
  message: string;
  link: string;
  buttonLabel?: string;
}) {
  const label = input.buttonLabel || "Open work order";
  const html = `<div style="font-family:Georgia,serif;color:#0f172a;line-height:1.5">
    <p>${escapeHtml(input.message).replaceAll("\n", "<br>")}</p>
    <p style="margin:20px 0"><a href="${escapeHtml(input.link)}" style="display:inline-block;background:#9a3412;color:#ffffff;text-decoration:none;padding:14px 22px;border-radius:8px;font-size:16px;font-weight:700">${escapeHtml(label)}</a></p>
    <p style="font-size:13px;color:#666">Or copy this link:<br>${escapeHtml(input.link)}</p>
    <p style="font-size:12px;color:#888">Worqtra</p>
  </div>`;
  const text = `${input.message}\n\n${label}: ${input.link}`;
  return { html, text };
}
