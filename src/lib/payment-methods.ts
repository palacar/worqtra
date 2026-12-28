export type CompanyPaymentMethods = {
  paypalLink?: string | null;
  venmoHandle?: string | null;
  cashAppTag?: string | null;
  zelleInfo?: string | null;
  paymentInstructions?: string | null;
  stripeConnectStatus?: string | null;
  stripeConnectChargesEnabled?: boolean | null;
  acceptCash?: boolean | null;
  acceptCheck?: boolean | null;
  checkPayableTo?: string | null;
};

export function normalizePaypal(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const handle = trimmed
    .replace(/^https?:\/\/(www\.)?paypal\.me\//i, "")
    .replace(/^@/, "")
    .replace(/\/+$/, "");
  if (!/^[A-Za-z0-9._-]+$/.test(handle)) throw new Error("Enter a PayPal.me link or username.");
  return `https://paypal.me/${handle}`;
}

export function normalizeVenmo(value: string) {
  const trimmed = value.trim().replace(/^https?:\/\/(www\.)?venmo\.com\/(u\/)?/i, "");
  const handle = trimmed.replace(/^@/, "").replace(/\/+$/, "");
  if (!handle) return null;
  if (!/^[A-Za-z0-9._-]+$/.test(handle)) throw new Error("Enter a Venmo handle such as @company-name.");
  return handle;
}

export function venmoUrl(handle: string) {
  return `https://venmo.com/u/${handle.replace(/^@/, "")}`;
}

export function normalizeCashApp(value: string) {
  const trimmed = value.trim().replace(/^https?:\/\/(www\.)?cash\.app\//i, "");
  const tag = trimmed.replace(/^\$/, "");
  if (!tag) return null;
  if (!/^[A-Za-z0-9]+$/.test(tag)) throw new Error("Enter a Cash App tag such as $CompanyName.");
  return `$${tag}`;
}

export function cashAppUrl(tag: string) {
  return `https://cash.app/${tag.startsWith("$") ? tag : `$${tag}`}`;
}

export function normalizeZelle(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > 160) throw new Error("Zelle details are too long.");
  return trimmed;
}

export function paymentMethodLines(company: CompanyPaymentMethods, portalPayUrl?: string, allowCardPayments = true) {
  const lines: string[] = [];
  if (company.acceptCash !== false) lines.push("Cash accepted");
  if (company.acceptCheck !== false) {
    lines.push(company.checkPayableTo ? `Check: Make checks payable to ${company.checkPayableTo}` : "Check accepted");
  }
  if (company.paypalLink) lines.push(`PayPal: ${company.paypalLink}`);
  if (company.venmoHandle) lines.push(`Venmo: ${venmoUrl(company.venmoHandle)}`);
  if (company.cashAppTag) lines.push(`Cash App: ${cashAppUrl(company.cashAppTag)}`);
  if (company.zelleInfo) lines.push(`Zelle: ${company.zelleInfo}`);
  if (company.paymentInstructions) lines.push(company.paymentInstructions);
  if (allowCardPayments && company.stripeConnectChargesEnabled && portalPayUrl) lines.push(`Pay online: ${portalPayUrl}`);
  return lines;
}

export function connectReady(company: CompanyPaymentMethods) {
  return company.stripeConnectStatus === "CONNECTED" && Boolean(company.stripeConnectChargesEnabled);
}

export function cardCheckoutAllowed(company: CompanyPaymentMethods, allowCardPayments = true) {
  return allowCardPayments && connectReady(company);
}
