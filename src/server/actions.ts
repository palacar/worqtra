"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { JobStatus, PaymentMethod, Plan, Role, SubscriptionStatus } from "@prisma/client";
import { verifyPassword } from "@/lib/password";
import { prisma } from "@/lib/db";
import { AuthError } from "@/lib/guards";
import { clearSessionCookie, setSessionCookie } from "@/lib/session";
import type { PipelineColumnId } from "@/lib/pipeline";
import { asActionError, type ActionResult } from "@/server/errors";
import { addProperty, archiveClient, archiveProperty, deleteClientContact, deleteProperty, propertyUsage, saveClient, saveClientContact, updateProperty } from "@/server/clients";
import { deleteClient } from "@/server/client-delete";
import { saveRequest } from "@/server/requests";
import { createExpense, reviewExpense } from "@/server/expenses";
import {
  decideEstimate,
  ensureEstimateForRequest,
  saveEstimate,
  sendEstimate,
} from "@/server/estimates";
import { decideEstimateByToken } from "@/server/estimates";
import { createJob, createJobFromEstimate, saveJobReferences, updateJob } from "@/server/jobs";
import {
  confirmCheckout,
  createInvoiceFromEstimate,
  createInvoiceFromJob,
  recordPayment,
  saveInvoice,
  setInvoiceCardPayments,
  sendInvoice,
  voidInvoice,
} from "@/server/invoices";
import { createTenant, deleteTenant, openSupportWorkspace, setTenantAccess, setTenantComped, setTenantPlan, setTenantSubscription } from "@/server/master";
import { createPromoCode, revokeCompanyDiscount, revokePromoCode, revokePromoDiscounts, updatePromoCode } from "@/server/promos";
import { startSignup } from "@/server/signup";
import { appBaseUrl } from "@/server/url";
import { setSupportTicketStatus, submitSupportTicket } from "@/server/support";
import { clearSupportCookie, setSupportCookie } from "@/lib/session";
import { movePipelineCard } from "@/server/pipeline-data";
import { createVisit, removeFromCalendar, rescheduleVisit, scheduleRequest, setVisitStatus } from "@/server/schedule";
import { resetEmailTemplate, saveCompanyLogo, updateEmailTemplates, updateSettings } from "@/server/settings";
import { deleteQuoteTemplate, saveEstimateAsTemplate, saveQuoteTemplate } from "@/server/quote-templates";
import { createMember, updateMember, updateOwnAccount } from "@/server/team";
import { clockIn, clockOut, deleteTimeEntry, reviewTimeEntry, updateTimeEntry } from "@/server/time";
import { declinePortalQuote, postPortalQuoteMessage, replyToQuote, signPortalQuote, submitPortalRequest } from "@/server/portal";
import { clearPortalSession, requestPortalMagicLink } from "@/server/portal-auth";
import { clearPortalSessionCookie, readPortalSessionCookie } from "@/lib/portal-session";
import { smtpConfigured } from "@/lib/mail";
import {
  archiveRequest,
  closeInvoice,
  collectEstimateSignature,
  collectJobSignature,
  createJobFromRequest,
  deleteEstimate,
  deleteInvoice,
  deleteJob,
  deleteRequest,
  duplicateEstimate,
  duplicateInvoice,
  duplicateJob,
  markEstimateAwaiting,
} from "@/server/record-actions";
import { requireViewer } from "@/server/viewer";

function refresh(...paths: string[]) {
  for (const path of paths) revalidatePath(path);
}

async function run<T extends object>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    const data = await fn();
    return { ok: true, ...data };
  } catch (error) {
    const known = asActionError(error);
    if (known) return known;
    throw error;
  }
}

export async function signupAction(input: unknown): Promise<ActionResult<{ checkoutUrl?: string }>> {
  try {
    const result = await startSignup(input, await appBaseUrl());
    if (result.checkoutUrl) return { ok: true, checkoutUrl: result.checkoutUrl };
    await setSessionCookie(result.user.id, result.user.role, result.user.sessionEpoch);
  } catch (error) {
    const known = asActionError(error);
    if (known) return known;
    throw error;
  }
  redirect("/dashboard");
}

export async function loginAction(input: { email: string; password: string; next?: string; totp?: string }): Promise<ActionResult> {
  const email = input.email.trim().toLowerCase();
  const { hitRateLimit, clearRateLimit } = await import("@/server/rate-limit");
  const { recordSecurityEvent } = await import("@/server/security-log");
  try {
    await hitRateLimit(`login:${email}`, 8, 15 * 60 * 1000, 15 * 60 * 1000);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Too many attempts. Try again later." };
  }
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    await recordSecurityEvent({ kind: "login_failed", email, detail: "unknown email" });
    return { ok: false, error: "Email or password is incorrect." };
  }
  if (!user.active) return { ok: false, error: "This account is disabled. Ask your admin." };
  const matches = await verifyPassword(input.password, user.passwordHash);
  if (!matches) {
    await recordSecurityEvent({ kind: "login_failed", email, userId: user.id, companyId: user.companyId });
    return { ok: false, error: "Email or password is incorrect." };
  }
  if (user.totpEnabled) {
    const { verifyTotp } = await import("@/lib/totp");
    if (!input.totp || !user.totpSecret || !verifyTotp(user.totpSecret, input.totp)) {
      return { ok: false, error: "Enter the 6-digit code from your authenticator app." };
    }
  }
  await clearRateLimit(`login:${email}`);
  await recordSecurityEvent({ kind: "login", email, userId: user.id, companyId: user.companyId });
  await setSessionCookie(user.id, user.role, user.sessionEpoch);
  const { safeNextPath } = await import("@/server/url");
  const next = safeNextPath(input.next);
  if (user.role === "MASTER") {
    const { firstMasterPath, resolveMasterPermissions } = await import("@/lib/master-permissions");
    redirect(next.startsWith("/master") ? next : firstMasterPath(resolveMasterPermissions(user)));
  }
  redirect(next || "/dashboard");
}

export async function logoutAction() {
  await clearSessionCookie();
  redirect("/login");
}

export async function signOutAllDevicesAction() {
  const viewer = await requireViewer();
  await prisma.user.update({ where: { id: viewer.userId }, data: { sessionEpoch: { increment: 1 } } });
  const { recordSecurityEvent } = await import("@/server/security-log");
  await recordSecurityEvent({ kind: "sign_out_all", email: viewer.email, userId: viewer.userId, companyId: viewer.companyId });
  await clearSessionCookie();
  redirect("/login");
}

export async function beginTotpAction(): Promise<ActionResult<{ secret: string; uri: string }>> {
  const viewer = await requireViewer();
  if (viewer.role !== "MASTER" && viewer.role !== "ADMIN") return { ok: false, error: "Two-factor authentication is for master admins and company admins." };
  const { newTotpSecret, totpUri } = await import("@/lib/totp");
  const secret = newTotpSecret();
  await prisma.user.update({ where: { id: viewer.userId }, data: { totpSecret: secret, totpEnabled: false } });
  return { ok: true, secret, uri: totpUri(viewer.email, secret) };
}

export async function confirmTotpAction(code: string): Promise<ActionResult> {
  const viewer = await requireViewer();
  const user = await prisma.user.findUnique({ where: { id: viewer.userId } });
  const { verifyTotp } = await import("@/lib/totp");
  if (!user?.totpSecret || !verifyTotp(user.totpSecret, code)) return { ok: false, error: "That code did not match." };
  await prisma.user.update({ where: { id: user.id }, data: { totpEnabled: true } });
  const { recordSecurityEvent } = await import("@/server/security-log");
  await recordSecurityEvent({ kind: "totp_enabled", email: viewer.email, userId: viewer.userId, companyId: viewer.companyId });
  return { ok: true };
}

export async function openWorkspaceAction(companyId: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await openSupportWorkspace(viewer, companyId);
    await setSupportCookie(companyId);
    return {};
  });
  if (!result.ok) return result;
  redirect("/dashboard");
}

export async function exitSupportModeAction(companyId?: string) {
  const viewer = await requireViewer();
  if (viewer.role !== "MASTER") redirect("/dashboard");
  await clearSupportCookie();
  redirect(companyId ? `/master/companies/${companyId}` : "/master");
}

export async function deleteCompanyAction(companyId: string, confirmName: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await deleteTenant(viewer, companyId, confirmName);
    return {};
  });
  if (!result.ok) return result;
  redirect("/master");
}

export async function submitSupportTicketAction(input: unknown) {
  const viewer = await requireViewer();
  return run(async () => {
    await submitSupportTicket(viewer, input);
    return {};
  });
}

export async function setSupportTicketStatusAction(id: string, status: "OPEN" | "RESOLVED") {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await setSupportTicketStatus(viewer, id, status);
    return {};
  });
  if (result.ok) refresh("/master/support", "/master");
  return result;
}

export async function saveClientAction(input: unknown, id?: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    const client = await saveClient(viewer, input, id);
    if (!client) throw new Error("Missing client");
    return { id: client.id };
  });
  if (result.ok) refresh("/clients", `/clients/${result.id}`);
  return result;
}

export async function saveClientContactAction(input: unknown) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    const contact = await saveClientContact(viewer, input);
    return { id: contact.id, clientId: contact.clientId };
  });
  if (result.ok) refresh("/clients", `/clients/${result.clientId}`);
  return result;
}

export async function deleteClientContactAction(clientId: string, contactId: string, promoteNext = false) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await deleteClientContact(viewer, clientId, contactId, { promoteNext });
    return { id: contactId };
  });
  if (result.ok) refresh("/clients", `/clients/${clientId}`);
  return result;
}

export async function deleteClientAction(id: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    const deleted = await deleteClient(viewer, id);
    return { id: deleted.id, name: deleted.name };
  });
  if (result.ok) refresh("/clients");
  return result;
}

export async function archiveClientAction(id: string, archived: boolean) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    const client = await archiveClient(viewer, id, archived);
    if (!client) throw new Error("Missing client");
    return { id: client.id };
  });
  if (result.ok) refresh("/clients", `/clients/${id}`);
  return result;
}

export async function propertyUsageAction(propertyId: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    const { assertCan, assertCompany } = await import("@/lib/guards");
    const companyId = assertCompany(viewer);
    assertCan(viewer, "clients.manage");
    return propertyUsage(companyId, propertyId);
  });
  return result;
}

export async function updatePropertyAction(propertyId: string, input: unknown) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    const property = await updateProperty(viewer, propertyId, input);
    if (!property) throw new Error("Missing property");
    return { id: property.id, clientId: property.clientId };
  });
  if (result.ok) refresh(`/clients/${result.clientId}`);
  return result;
}

export async function deletePropertyAction(propertyId: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    const deleted = await deleteProperty(viewer, propertyId);
    if (!deleted) throw new Error("Missing property");
    return deleted;
  });
  if (result.ok) refresh(`/clients/${result.clientId}`);
  return result;
}

export async function archivePropertyAction(propertyId: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    const property = await archiveProperty(viewer, propertyId);
    if (!property) throw new Error("Missing property");
    return { id: property.id, clientId: property.clientId };
  });
  if (result.ok) refresh(`/clients/${result.clientId}`);
  return result;
}

export async function addPropertyAction(clientId: string, input: unknown) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    const property = await addProperty(viewer, clientId, input);
    if (!property) return { missing: true as const };
    return { id: property.id };
  });
  if (result.ok) refresh(`/clients/${clientId}`);
  return result;
}

export async function saveRequestAction(input: unknown, id?: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    const request = await saveRequest(viewer, input, id);
    if (!request) throw new Error("Missing request");
    return { id: request.id };
  });
  if (result.ok) refresh("/requests", "/pipeline", `/requests/${result.id}`);
  return result;
}

export async function saveEstimateAction(input: unknown, id?: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    const estimate = await saveEstimate(viewer, input, id);
    if (!estimate) throw new Error("Missing estimate");
    return { id: estimate.id };
  });
  if (result.ok) refresh("/estimates", "/pipeline", `/estimates/${result.id}`);
  return result;
}

export async function sendEstimateAction(id: string, input: { to: string; note?: string }) {
  const viewer = await requireViewer();
  const baseUrl = await appBaseUrl();
  const result = await run(() => sendEstimate(viewer, id, { ...input, baseUrl }));
  if (result.ok) refresh(`/estimates/${id}`, "/estimates", "/pipeline");
  return result;
}

export async function decideEstimateAction(id: string, decision: "APPROVED" | "DECLINED", note = "") {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await decideEstimate(viewer, id, decision, note);
    return {};
  });
  if (result.ok) refresh(`/estimates/${id}`, "/pipeline");
  return result;
}

export async function estimateFromRequestAction(requestId: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    const estimate = await ensureEstimateForRequest(viewer, requestId);
    return { id: estimate.id };
  });
  if (result.ok) refresh("/estimates", "/pipeline", `/requests/${requestId}`);
  return result;
}

export async function jobFromEstimateAction(estimateId: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    const job = await createJobFromEstimate(viewer, estimateId);
    return { id: job.id };
  });
  if (result.ok) refresh(`/estimates/${estimateId}`, "/jobs", "/pipeline", `/jobs/${result.id}`);
  return result;
}

export async function saveInvoiceAction(input: unknown, id?: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    const invoice = await saveInvoice(viewer, input, id);
    if (!invoice) throw new Error("Missing invoice");
    return { id: invoice.id };
  });
  if (result.ok) refresh("/invoices", "/pipeline", "/bookkeeping", `/invoices/${result.id}`);
  return result;
}

export async function invoiceFromEstimateAction(estimateId: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    const invoice = await createInvoiceFromEstimate(viewer, estimateId);
    if (!invoice) throw new Error("Missing invoice");
    return { id: invoice.id };
  });
  if (result.ok) refresh("/invoices", `/estimates/${estimateId}`, "/pipeline");
  return result;
}

export async function invoiceFromJobAction(jobId: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    const invoice = await createInvoiceFromJob(viewer, jobId);
    if (!invoice) throw new Error("Missing invoice");
    return { id: invoice.id };
  });
  if (result.ok) refresh("/invoices", `/jobs/${jobId}`, "/pipeline");
  return result;
}

export async function completeJobAction(jobId: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await updateJob(viewer, jobId, { status: "COMPLETED" });
    return { id: jobId };
  });
  if (result.ok) refresh(`/jobs/${jobId}`, "/jobs", "/pipeline");
  return result;
}

export async function completeAndInvoiceAction(jobId: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await updateJob(viewer, jobId, { status: "COMPLETED" });
    const invoice = await createInvoiceFromJob(viewer, jobId);
    if (!invoice) throw new Error("Missing invoice");
    return { id: invoice.id };
  });
  if (result.ok) refresh("/invoices", `/jobs/${jobId}`, "/jobs", "/pipeline");
  return result;
}

export async function replyToQuoteAction(estimateId: string, body: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await replyToQuote(viewer, estimateId, body);
    return {};
  });
  if (result.ok) refresh(`/estimates/${estimateId}`, "/estimates", "/dashboard");
  return result;
}

export async function signPortalQuoteAction(token: string, estimateId: string, name: string, signatureData: string) {
  const result = await run(async () => {
    await signPortalQuote(token, estimateId, { name, signatureData });
    return {};
  });
  if (result.ok) refresh(`/portal/${token}`, `/portal/${token}/quotes/${estimateId}`);
  return result;
}

export async function declinePortalQuoteAction(token: string, estimateId: string, reason: string) {
  const result = await run(async () => {
    await declinePortalQuote(token, estimateId, reason);
    return {};
  });
  if (result.ok) refresh(`/portal/${token}`, `/portal/${token}/quotes/${estimateId}`);
  return result;
}

export async function requestPortalLoginAction(email: string) {
  const baseUrl = await appBaseUrl();
  const result = await requestPortalMagicLink(email, baseUrl);
  return {
    ok: true as const,
    notice: result.notice,
    demo: result.demo || !smtpConfigured(),
  };
}

export async function logoutPortalAction() {
  const sessionToken = await readPortalSessionCookie();
  await clearPortalSession(sessionToken);
  await clearPortalSessionCookie();
  redirect("/portal/login");
}

export async function submitPortalRequestAction(
  token: string,
  input: { title: string; description: string; propertyId?: string | null; preferredDate?: string | null },
) {
  const result = await run(async () => {
    const request = await submitPortalRequest(token, input);
    return { id: request.id };
  });
  if (result.ok) refresh(`/portal/${token}/requests`, "/requests", "/pipeline", "/dashboard");
  return result;
}

export async function portalQuoteMessageAction(token: string, estimateId: string, body: string, requestChanges: boolean) {
  const result = await run(async () => {
    await postPortalQuoteMessage(token, estimateId, body, requestChanges);
    return {};
  });
  if (result.ok) refresh(`/portal/${token}`, `/portal/${token}/quotes/${estimateId}`, "/dashboard", "/estimates");
  return result;
}

export async function sendInvoiceAction(id: string, input: { to: string; note?: string }) {
  const viewer = await requireViewer();
  const baseUrl = await appBaseUrl();
  const result = await run(() => sendInvoice(viewer, id, { ...input, baseUrl }));
  if (result.ok) refresh(`/invoices/${id}`, "/invoices", "/pipeline");
  return result;
}

export async function setInvoiceCardPaymentsAction(invoiceId: string, allowCardPayments: boolean) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await setInvoiceCardPayments(viewer, invoiceId, allowCardPayments);
    return {};
  });
  if (result.ok) refresh(`/invoices/${invoiceId}`);
  return result;
}

export async function recordPaymentAction(
  invoiceId: string,
  input: { amountCents: number; method: PaymentMethod; receivedAt: string; reference?: string; note?: string },
) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await recordPayment(viewer, invoiceId, input);
    return {};
  });
  if (result.ok) refresh(`/invoices/${invoiceId}`, "/invoices", "/bookkeeping", "/reports", "/pipeline");
  return result;
}

export async function voidInvoiceAction(invoiceId: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await voidInvoice(viewer, invoiceId);
    return {};
  });
  if (result.ok) refresh(`/invoices/${invoiceId}`, "/invoices", "/bookkeeping", "/pipeline");
  return result;
}

export async function updateJobAction(
  id: string,
  input: { status?: JobStatus; assignedTechnicianId?: string | null; internalNote?: string },
) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await updateJob(viewer, id, input);
    return {};
  });
  if (result.ok) refresh(`/jobs/${id}`, "/jobs", "/pipeline", "/schedule");
  return result;
}

export async function saveJobReferencesAction(
  id: string,
  input: { clientWorkOrder: string; customFields?: { fieldId?: string; label?: string; value: string; remove?: boolean }[] },
) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await saveJobReferences(viewer, id, input);
    return {};
  });
  if (result.ok) refresh(`/jobs/${id}`, `/jobs/${id}/print`);
  return result;
}

export async function createVisitAction(input: {
  jobId: string;
  technicianId?: string | null;
  date: string;
  start: string;
  end: string;
  notes?: string;
}) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await createVisit(viewer, input);
    return {};
  });
  if (result.ok) refresh("/schedule", `/jobs/${input.jobId}`, "/pipeline");
  return result;
}

export async function rescheduleVisitAction(
  visitId: string,
  input: { date: string; start: string; end: string; technicianId?: string | null },
) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await rescheduleVisit(viewer, visitId, input);
    return {};
  });
  if (result.ok) refresh("/schedule", "/jobs");
  return result;
}

export async function setVisitStatusAction(visitId: string, status: "COMPLETED" | "CANCELED", jobId: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await setVisitStatus(viewer, visitId, status);
    return {};
  });
  if (result.ok) refresh("/schedule", jobId ? `/jobs/${jobId}` : "/requests");
  return result;
}

export async function removeFromCalendarAction(visitId: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await removeFromCalendar(viewer, visitId);
    return {};
  });
  if (result.ok) refresh("/schedule", "/jobs", "/requests", "/pipeline", "/dashboard");
  return result;
}

export async function scheduleExistingRequestAction(input: {
  requestId: string;
  technicianId?: string | null;
  date: string;
  start: string;
  end: string;
}) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await scheduleRequest(viewer, input);
    return {};
  });
  if (result.ok) refresh("/schedule", `/requests/${input.requestId}`, "/requests", "/pipeline");
  return result;
}

export async function createScheduledRequestAction(input: {
  clientId: string;
  propertyId?: string | null;
  title: string;
  description?: string;
  technicianId?: string | null;
  date: string;
  start: string;
  end: string;
}) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    const request = await saveRequest(viewer, {
      clientId: input.clientId,
      propertyId: input.propertyId,
      title: input.title,
      description: input.description,
    });
    if (!request) throw new AuthError("The request could not be created.");
    await scheduleRequest(viewer, {
      requestId: request.id,
      technicianId: input.technicianId,
      date: input.date,
      start: input.start,
      end: input.end,
    });
    return { id: request.id };
  });
  if (result.ok) refresh("/schedule", "/requests", "/pipeline");
  return result;
}

export async function createJobAction(input: { clientId: string; propertyId?: string | null; title: string; description?: string; lines?: { description: string; details?: string | null; quantity: number; unitPriceCents: number; taxable: boolean; kind?: string }[]; clientMessage?: string; terms?: string; clientWorkOrder?: string; customFields?: { fieldId?: string; label?: string; value: string; remove?: boolean }[]; hideQty?: boolean; hideUnitPrice?: boolean; hideLineTotal?: boolean; hideTotals?: boolean }) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    const job = await createJob(viewer, input);
    return { id: job.id };
  });
  if (result.ok) refresh("/jobs", "/pipeline");
  return result;
}

export async function createScheduledJobAction(input: {
  clientId: string;
  propertyId?: string | null;
  title: string;
  technicianId?: string | null;
  date: string;
  start: string;
  end: string;
}) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    const job = await createJob(viewer, {
      clientId: input.clientId,
      propertyId: input.propertyId,
      title: input.title,
    });
    await createVisit(viewer, {
      jobId: job.id,
      technicianId: input.technicianId,
      date: input.date,
      start: input.start,
      end: input.end,
    });
    return { id: job.id };
  });
  if (result.ok) refresh("/schedule", "/jobs", "/pipeline");
  return result;
}

export async function clockInAction(jobId?: string | null, location?: { lat?: number | null; lng?: number | null; accuracy?: number | null; capturedAt?: string | null; unavailableReason?: string | null }) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await clockIn(viewer, jobId, location);
    return {};
  });
  if (result.ok) refresh("/timesheets", "/dashboard");
  return result;
}

export async function updateTimeEntryAction(
  id: string,
  input: { clockIn: string; clockOut: string; notes: string; reason?: string },
) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await updateTimeEntry(viewer, id, {
      clockIn: new Date(input.clockIn),
      clockOut: input.clockOut ? new Date(input.clockOut) : null,
      notes: input.notes,
      reason: input.reason,
    });
    return {};
  });
  if (result.ok) refresh("/timesheets", "/bookkeeping", "/reports");
  return result;
}

export async function deleteTimeEntryAction(id: string, reason?: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await deleteTimeEntry(viewer, id, reason);
    return {};
  });
  if (result.ok) refresh("/timesheets", "/bookkeeping", "/reports");
  return result;
}

export async function clockOutAction(notes?: string, location?: { lat?: number | null; lng?: number | null; accuracy?: number | null; capturedAt?: string | null; unavailableReason?: string | null }) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await clockOut(viewer, notes, location);
    return {};
  });
  if (result.ok) refresh("/timesheets", "/dashboard");
  return result;
}

export async function reviewTimeAction(id: string, decision: "APPROVED" | "REJECTED", reviewNote = "") {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await reviewTimeEntry(viewer, id, decision, reviewNote);
    return {};
  });
  if (result.ok) refresh("/timesheets", "/bookkeeping", "/reports");
  return result;
}

export async function createExpenseAction(formData: FormData) {
  const viewer = await requireViewer();
  const dollars = Number(formData.get("amount"));
  const file = formData.get("receipt");
  const result = await run(async () => {
    await createExpense(
      viewer,
      {
        amountCents: Math.round(dollars * 100),
        category: String(formData.get("category") ?? ""),
        vendor: String(formData.get("vendor") ?? ""),
        description: String(formData.get("description") ?? ""),
        spentOn: String(formData.get("spentOn") ?? ""),
        jobId: String(formData.get("jobId") ?? "") || null,
      },
      file instanceof File ? file : null,
    );
    return {};
  });
  if (result.ok) refresh("/expenses", "/bookkeeping", "/reports");
  return result;
}

export async function reviewExpenseAction(id: string, decision: "APPROVED" | "REJECTED", reviewNote = "") {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await reviewExpense(viewer, id, decision, reviewNote);
    return {};
  });
  if (result.ok) refresh("/expenses", "/bookkeeping", "/reports");
  return result;
}

export async function moveCardAction(input: {
  kind: "request" | "estimate" | "job" | "invoice";
  id: string;
  column: PipelineColumnId;
}) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await movePipelineCard(viewer, input);
    return {};
  });
  if (result.ok) refresh("/pipeline", "/estimates", "/jobs", "/requests");
  return result;
}

export async function createMemberAction(input: {
  name: string;
  email: string;
  role: Role;
  password: string;
  phone?: string;
  hourlyCostCents: number;
}) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await createMember(viewer, input);
    return {};
  });
  if (result.ok) refresh("/team", "/settings/team");
  return result;
}

export async function updateMemberAction(
  userId: string,
  input: { active?: boolean; role?: Role; hourlyCostCents?: number; canEditTimesheets?: boolean; canDeleteClients?: boolean },
) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await updateMember(viewer, userId, input);
    return {};
  });
  if (result.ok) refresh("/team", "/settings/team");
  return result;
}

export async function updateAccountAction(input: unknown) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await updateOwnAccount(viewer, input);
    return {};
  });
  if (result.ok) refresh("/account");
  return result;
}

export async function updateSettingsAction(formData: FormData) {
  const viewer = await requireViewer();
  const logo = formData.get("logo");
  const result = await run(async () => {
    await updateSettings(
      viewer,
      {
        name: String(formData.get("name") ?? ""),
        email: String(formData.get("email") ?? ""),
        phone: String(formData.get("phone") ?? ""),
        website: String(formData.get("website") ?? ""),
        addressLine: String(formData.get("addressLine") ?? ""),
        city: String(formData.get("city") ?? ""),
        state: String(formData.get("state") ?? ""),
        postalCode: String(formData.get("postalCode") ?? ""),
        brandColor: String(formData.get("brandColor") ?? ""),
        defaultTaxPercent: Number(formData.get("defaultTaxPercent") ?? 0),
        estimateTerms: String(formData.get("estimateTerms") ?? ""),
        invoiceTerms: String(formData.get("invoiceTerms") ?? ""),
      },
      logo instanceof File ? logo : null,
    );
    return {};
  });
  if (result.ok) refresh("/settings");
  return result;
}

export async function saveCompanyLogoAction(formData: FormData) {
  const viewer = await requireViewer();
  const logo = formData.get("logo");
  const result = await run(async () => {
    await saveCompanyLogo(viewer, logo instanceof File ? logo : null, false);
    return {};
  });
  if (result.ok) refresh("/settings");
  return result;
}

export async function removeCompanyLogoAction() {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await saveCompanyLogo(viewer, null, true);
    return {};
  });
  if (result.ok) refresh("/settings");
  return result;
}

export async function updateEmailTemplatesAction(input: unknown) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await updateEmailTemplates(viewer, input);
    return {};
  });
  if (result.ok) refresh("/settings");
  return result;
}

export async function resetEmailTemplateAction(kind: "quote" | "invoice") {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await resetEmailTemplate(viewer, kind);
    return {};
  });
  if (result.ok) refresh("/settings");
  return result;
}

export async function createTenantAction(input: unknown) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    const company = await createTenant(viewer, input);
    return { id: company.id };
  });
  if (result.ok) refresh("/master");
  return result;
}

export async function setPlanAction(companyId: string, plan: Plan) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await setTenantPlan(viewer, companyId, plan);
    return {};
  });
  if (result.ok) refresh("/master", `/master/companies/${companyId}`);
  return result;
}

export async function setSubscriptionAction(companyId: string, status: SubscriptionStatus) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await setTenantSubscription(viewer, companyId, status);
    return {};
  });
  if (result.ok) refresh("/master", `/master/companies/${companyId}`);
  return result;
}

export async function setCompedAction(companyId: string, comped: boolean) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await setTenantComped(viewer, companyId, comped);
    return {};
  });
  if (result.ok) refresh("/master", `/master/companies/${companyId}`, "/settings");
  return result;
}

export async function revokeCompanyDiscountAction(companyId: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await revokeCompanyDiscount(viewer, companyId);
    return {};
  });
  if (result.ok) refresh("/master", `/master/companies/${companyId}`, "/master/promos", "/settings");
  return result;
}

export async function createPromoCodeAction(input: unknown) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    const promo = await createPromoCode(viewer, input);
    return { id: promo.id };
  });
  if (result.ok) refresh("/master/promos");
  return result;
}

export async function updatePromoCodeAction(id: string, input: unknown) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    const promo = await updatePromoCode(viewer, id, input);
    return { id: promo.id };
  });
  if (result.ok) refresh("/master/promos");
  return result;
}

export async function revokePromoCodeAction(id: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await revokePromoCode(viewer, id);
    return {};
  });
  if (result.ok) refresh("/master/promos");
  return result;
}

export async function revokePromoDiscountsAction(id: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await revokePromoDiscounts(viewer, id);
    return {};
  });
  if (result.ok) refresh("/master/promos", "/master");
  return result;
}

export async function setAccessAction(companyId: string, suspended: boolean) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await setTenantAccess(viewer, companyId, suspended);
    return {};
  });
  if (result.ok) refresh("/master", `/master/companies/${companyId}`);
  return result;
}

export async function publicDecisionAction(
  token: string,
  decision: "APPROVED" | "DECLINED",
  name: string,
  note: string,
) {
  const result = await run(async () => {
    await decideEstimateByToken(token, decision, name, note);
    return {};
  });
  if (result.ok) refresh(`/p/e/${token}`);
  return result;
}

export async function rememberCheckoutAction(token: string, sessionId: string) {
  await confirmCheckout(token, sessionId);
  refresh(`/p/i/${token}`);
}

export async function jobFromRequestAction(requestId: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    const job = await createJobFromRequest(viewer, requestId);
    return { id: job.id };
  });
  if (result.ok) refresh(`/requests/${requestId}`, "/jobs", "/pipeline");
  return result;
}

export async function archiveRequestAction(requestId: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await archiveRequest(viewer, requestId);
    return {};
  });
  if (result.ok) refresh(`/requests/${requestId}`, "/requests", "/pipeline");
  return result;
}

export async function deleteRequestAction(requestId: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await deleteRequest(viewer, requestId);
    return {};
  });
  if (result.ok) {
    refresh("/requests", "/pipeline");
    redirect("/requests");
  }
  return result;
}

export async function saveQuoteTemplateAction(input: unknown, id?: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    const template = await saveQuoteTemplate(viewer, input, id);
    return { id: template.id };
  });
  if (result.ok) refresh("/estimates/templates", "/estimates/new");
  return result;
}

export async function deleteQuoteTemplateAction(id: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await deleteQuoteTemplate(viewer, id);
    return {};
  });
  if (result.ok) refresh("/estimates/templates", "/estimates/new");
  return result;
}

export async function saveEstimateAsTemplateAction(estimateId: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    const template = await saveEstimateAsTemplate(viewer, estimateId);
    return { id: template.id };
  });
  if (result.ok) refresh("/estimates/templates");
  return result;
}

export async function duplicateEstimateAction(estimateId: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    const estimate = await duplicateEstimate(viewer, estimateId);
    return { id: estimate.id };
  });
  if (result.ok) refresh("/estimates", "/pipeline");
  return result;
}

export async function markEstimateAwaitingAction(estimateId: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await markEstimateAwaiting(viewer, estimateId);
    return {};
  });
  if (result.ok) refresh(`/estimates/${estimateId}`, "/estimates", "/pipeline");
  return result;
}

export async function collectEstimateSignatureAction(estimateId: string, name: string, signatureData: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await collectEstimateSignature(viewer, estimateId, { name, signatureData });
    return {};
  });
  if (result.ok) refresh(`/estimates/${estimateId}`, "/estimates", "/pipeline");
  return result;
}

export async function deleteEstimateAction(estimateId: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await deleteEstimate(viewer, estimateId);
    return {};
  });
  if (result.ok) {
    refresh("/estimates", "/pipeline");
    redirect("/estimates");
  }
  return result;
}

export async function duplicateJobAction(jobId: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    const job = await duplicateJob(viewer, jobId);
    return { id: job.id };
  });
  if (result.ok) refresh("/jobs", "/pipeline");
  return result;
}

export async function collectJobSignatureAction(jobId: string, name: string, signatureData: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await collectJobSignature(viewer, jobId, { name, signatureData });
    return {};
  });
  if (result.ok) refresh(`/jobs/${jobId}`);
  return result;
}

export async function deleteJobAction(jobId: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await deleteJob(viewer, jobId);
    return {};
  });
  if (result.ok) {
    refresh("/jobs", "/pipeline", "/schedule");
    redirect("/jobs");
  }
  return result;
}

export async function duplicateInvoiceAction(invoiceId: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    const invoice = await duplicateInvoice(viewer, invoiceId);
    if (!invoice) throw new Error("Missing invoice");
    return { id: invoice.id };
  });
  if (result.ok) refresh("/invoices", "/pipeline");
  return result;
}

export async function closeInvoiceAction(invoiceId: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await closeInvoice(viewer, invoiceId);
    return {};
  });
  if (result.ok) refresh(`/invoices/${invoiceId}`, "/invoices", "/bookkeeping", "/pipeline");
  return result;
}

export async function deleteInvoiceAction(invoiceId: string) {
  const viewer = await requireViewer();
  const result = await run(async () => {
    await deleteInvoice(viewer, invoiceId);
    return {};
  });
  if (result.ok) {
    refresh("/invoices", "/pipeline", "/bookkeeping");
    redirect("/invoices");
  }
  return result;
}
