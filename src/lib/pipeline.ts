import { estimateDisplayStatus, invoiceDisplayStatus, type EstimateStoredStatus, type InvoiceStoredStatus } from "@/lib/billing-math";

export const PIPELINE_COLUMNS = [
  { id: "requests", label: "Requests", hint: "New work, not quoted yet" },
  { id: "estimates", label: "Estimates", hint: "Waiting on a decision" },
  { id: "jobs", label: "Jobs", hint: "Won, not started" },
  { id: "active", label: "In progress", hint: "Crew is on the work" },
  { id: "close", label: "To collect", hint: "Invoice or close out" },
  { id: "paid", label: "Paid", hint: "Recently collected" },
] as const;

export type PipelineColumnId = (typeof PIPELINE_COLUMNS)[number]["id"];

export type PipelineRequest = {
  id: string;
  number: string;
  title: string;
  status: string;
  clientName: string;
  updatedAt: string;
};

export type PipelineEstimate = {
  id: string;
  requestId: string | null;
  number: string;
  title: string;
  status: EstimateStoredStatus;
  expiryDate: Date | null;
  totalCents: number;
  clientName: string;
  updatedAt: string;
};

export type PipelineJob = {
  id: string;
  requestId: string | null;
  estimateId: string | null;
  number: string;
  title: string;
  status: "UNSCHEDULED" | "SCHEDULED" | "IN_PROGRESS" | "COMPLETED" | "CANCELED";
  clientName: string;
  updatedAt: string;
};

export type PipelineInvoice = {
  id: string;
  jobId: string | null;
  estimateId: string | null;
  number: string;
  status: InvoiceStoredStatus;
  dueDate: Date;
  totalCents: number;
  balanceCents: number;
  clientName: string;
  updatedAt: string;
};

export type PipelineCard = {
  key: string;
  kind: "request" | "estimate" | "job" | "invoice";
  id: string;
  column: PipelineColumnId;
  title: string;
  clientName: string;
  meta: string;
  amountCents: number | null;
  status: string;
  href: string;
  updatedAt: string;
};

type Thread = {
  request?: PipelineRequest;
  estimate?: PipelineEstimate;
  job?: PipelineJob;
  invoice?: PipelineInvoice;
};

function preferInvoice(current: PipelineInvoice | undefined, next: PipelineInvoice) {
  if (!current) return next;
  if (current.balanceCents <= 0 && next.balanceCents > 0) return next;
  if (next.updatedAt > current.updatedAt && next.balanceCents > 0) return next;
  if (current.balanceCents <= 0 && next.updatedAt > current.updatedAt) return next;
  return current;
}

export function buildPipeline(input: {
  requests: PipelineRequest[];
  estimates: PipelineEstimate[];
  jobs: PipelineJob[];
  invoices: PipelineInvoice[];
  now?: Date;
}): PipelineCard[] {
  const now = input.now ?? new Date();
  const threads: Thread[] = [];
  const byRequest = new Map<string, Thread>();
  const byEstimate = new Map<string, Thread>();
  const byJob = new Map<string, Thread>();

  for (const request of input.requests) {
    if (request.status === "LOST") continue;
    const thread: Thread = { request };
    threads.push(thread);
    byRequest.set(request.id, thread);
  }

  for (const estimate of input.estimates) {
    let thread = estimate.requestId ? byRequest.get(estimate.requestId) : undefined;
    if (!thread) {
      thread = {};
      threads.push(thread);
    }
    if (!thread.estimate || estimate.updatedAt > thread.estimate.updatedAt) thread.estimate = estimate;
    byEstimate.set(estimate.id, thread);
    if (estimate.requestId) byRequest.set(estimate.requestId, thread);
  }

  for (const job of input.jobs) {
    if (job.status === "CANCELED") continue;
    let thread =
      (job.estimateId ? byEstimate.get(job.estimateId) : undefined) ||
      (job.requestId ? byRequest.get(job.requestId) : undefined);
    if (!thread) {
      thread = {};
      threads.push(thread);
    }
    thread.job = job;
    byJob.set(job.id, thread);
    if (job.estimateId) byEstimate.set(job.estimateId, thread);
    if (job.requestId) byRequest.set(job.requestId, thread);
  }

  for (const invoice of input.invoices) {
    if (invoice.status === "VOID") continue;
    let thread =
      (invoice.jobId ? byJob.get(invoice.jobId) : undefined) ||
      (invoice.estimateId ? byEstimate.get(invoice.estimateId) : undefined);
    if (!thread) {
      thread = {};
      threads.push(thread);
    }
    thread.invoice = preferInvoice(thread.invoice, invoice);
    if (invoice.jobId) byJob.set(invoice.jobId, thread);
  }

  const cards = threads.map((thread) => toCard(thread, now)).filter((card): card is PipelineCard => Boolean(card));
  const paid = cards
    .filter((card) => card.column === "paid")
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
    .slice(0, 8);
  const rest = cards.filter((card) => card.column !== "paid");
  return [...rest, ...paid];
}

function toCard(thread: Thread, now: Date): PipelineCard | null {
  const { request, estimate, job, invoice } = thread;
  const clientName = job?.clientName || estimate?.clientName || invoice?.clientName || request?.clientName || "Client";
  let column: PipelineColumnId = "requests";
  if (job?.status === "IN_PROGRESS") column = "active";
  else if (job && (job.status === "SCHEDULED" || job.status === "UNSCHEDULED")) column = "jobs";
  else if (job?.status === "COMPLETED") {
    if (!invoice || invoice.status === "DRAFT" || invoice.balanceCents > 0) column = "close";
    else column = "paid";
  } else if (invoice && (invoice.status === "DRAFT" || invoice.balanceCents > 0)) column = "close";
  else if (invoice && invoice.balanceCents <= 0) column = "paid";
  else if (estimate) column = "estimates";
  else if (request) column = "requests";
  else return null;

  if (column === "requests" && request) {
    return {
      key: `request-${request.id}`,
      kind: "request",
      id: request.id,
      column,
      title: request.title,
      clientName,
      meta: request.number,
      amountCents: null,
      status: request.status,
      href: `/requests/${request.id}`,
      updatedAt: request.updatedAt,
    };
  }

  if (column === "estimates" && estimate) {
    return {
      key: `estimate-${estimate.id}`,
      kind: "estimate",
      id: estimate.id,
      column,
      title: estimate.title,
      clientName,
      meta: estimate.number,
      amountCents: estimate.totalCents,
      status: estimateDisplayStatus(estimate, now),
      href: `/estimates/${estimate.id}`,
      updatedAt: estimate.updatedAt,
    };
  }

  if ((column === "jobs" || column === "active") && job) {
    return {
      key: `job-${job.id}`,
      kind: "job",
      id: job.id,
      column,
      title: job.title,
      clientName,
      meta: job.number,
      amountCents: invoice && invoice.balanceCents > 0 ? invoice.balanceCents : estimate?.totalCents ?? null,
      status: job.status,
      href: `/jobs/${job.id}`,
      updatedAt: job.updatedAt,
    };
  }

  if (column === "close") {
    if (invoice && invoice.status !== "DRAFT") {
      return {
        key: `invoice-${invoice.id}`,
        kind: "invoice",
        id: invoice.id,
        column,
        title: job?.title || estimate?.title || invoice.number,
        clientName,
        meta: invoice.number,
        amountCents: invoice.balanceCents,
        status: invoiceDisplayStatus(invoice, now),
        href: `/invoices/${invoice.id}`,
        updatedAt: invoice.updatedAt,
      };
    }
    if (job) {
      return {
        key: `job-${job.id}`,
        kind: "job",
        id: job.id,
        column,
        title: job.title,
        clientName,
        meta: invoice ? `${invoice.number} draft` : "Needs an invoice",
        amountCents: invoice?.totalCents ?? estimate?.totalCents ?? null,
        status: invoice ? "DRAFT" : "COMPLETED",
        href: invoice ? `/invoices/${invoice.id}` : `/jobs/${job.id}`,
        updatedAt: job.updatedAt,
      };
    }
    if (invoice) {
      return {
        key: `invoice-${invoice.id}`,
        kind: "invoice",
        id: invoice.id,
        column,
        title: invoice.number,
        clientName,
        meta: invoice.number,
        amountCents: invoice.balanceCents,
        status: invoiceDisplayStatus(invoice, now),
        href: `/invoices/${invoice.id}`,
        updatedAt: invoice.updatedAt,
      };
    }
  }

  if (column === "paid" && invoice) {
    return {
      key: `invoice-${invoice.id}`,
      kind: "invoice",
      id: invoice.id,
      column,
      title: job?.title || invoice.number,
      clientName,
      meta: invoice.number,
      amountCents: invoice.totalCents,
      status: "PAID",
      href: `/invoices/${invoice.id}`,
      updatedAt: invoice.updatedAt,
    };
  }

  return null;
}

export function layoutVisits<T extends { startMin: number; endMin: number }>(visits: T[]) {
  const sorted = [...visits].sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);
  const columnEnds: number[] = [];
  const placed = sorted.map((visit) => {
    let col = columnEnds.findIndex((end) => end <= visit.startMin);
    if (col === -1) {
      col = columnEnds.length;
      columnEnds.push(visit.endMin);
    } else {
      columnEnds[col] = Math.max(columnEnds[col], visit.endMin);
    }
    return { ...visit, col };
  });
  const cols = Math.max(1, ...placed.map((visit) => visit.col + 1));
  return placed.map((visit) => ({ ...visit, cols }));
}
