import type { JobStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { PipelineColumnId } from "@/lib/pipeline";
import { buildPipeline } from "@/lib/pipeline";
import { AuthError, assertCan, assertCompany, type Viewer } from "@/lib/guards";
import { ensureEstimateForRequest } from "@/server/estimates";
import { createJobFromEstimate, updateJob } from "@/server/jobs";
import { requireActiveCompany } from "@/server/scope";

export async function getPipeline(viewer: Viewer) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "pipeline.view");
  const [requests, estimates, jobs, invoices] = await Promise.all([
    prisma.request.findMany({ where: { companyId }, include: { client: true } }),
    prisma.estimate.findMany({ where: { companyId }, include: { client: true } }),
    prisma.job.findMany({ where: { companyId }, include: { client: true, visits: { where: { status: "SCHEDULED" } } } }),
    prisma.invoice.findMany({ where: { companyId }, include: { client: true } }),
  ]);
  return buildPipeline({
    requests: requests.map((request) => ({
      id: request.id,
      number: request.number,
      title: request.title,
      status: request.status,
      clientName: request.client.name,
      updatedAt: request.updatedAt.toISOString(),
    })),
    estimates: estimates.map((estimate) => ({
      id: estimate.id,
      requestId: estimate.requestId,
      number: estimate.number,
      title: estimate.title,
      status: estimate.status,
      expiryDate: estimate.expiryDate,
      totalCents: estimate.totalCents,
      clientName: estimate.client.name,
      updatedAt: estimate.updatedAt.toISOString(),
    })),
    jobs: jobs.map((job) => ({
      id: job.id,
      requestId: job.requestId,
      estimateId: job.estimateId,
      number: job.number,
      title: job.title,
      status: job.status,
      clientName: job.client.name,
      updatedAt: job.updatedAt.toISOString(),
    })),
    invoices: invoices.map((invoice) => ({
      id: invoice.id,
      jobId: invoice.jobId,
      estimateId: invoice.estimateId,
      number: invoice.number,
      status: invoice.status,
      dueDate: invoice.dueDate,
      totalCents: invoice.totalCents,
      balanceCents: invoice.balanceCents,
      clientName: invoice.client.name,
      updatedAt: invoice.updatedAt.toISOString(),
    })),
  });
}

export async function movePipelineCard(
  viewer: Viewer,
  input: { kind: "request" | "estimate" | "job" | "invoice"; id: string; column: PipelineColumnId },
) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "pipeline.write");
  await requireActiveCompany(companyId, viewer);
  if (input.column === "paid") {
    throw new AuthError("Record a payment on the invoice to move this into Paid.");
  }
  if (input.kind === "request" && input.column === "estimates") {
    const request = await prisma.request.findFirst({ where: { id: input.id, companyId } });
    if (!request) throw new AuthError("That card is not in your company.");
    return ensureEstimateForRequest(viewer, request.id);
  }
  if (input.kind === "estimate" && input.column === "jobs") {
    const estimate = await prisma.estimate.findFirst({ where: { id: input.id, companyId } });
    if (!estimate) throw new AuthError("That card is not in your company.");
    return createJobFromEstimate(viewer, estimate.id);
  }
  if (input.kind === "job" && (input.column === "jobs" || input.column === "active" || input.column === "close")) {
    const job = await prisma.job.findFirst({
      where: { id: input.id, companyId },
      include: { visits: { where: { status: "SCHEDULED" } } },
    });
    if (!job) throw new AuthError("That card is not in your company.");
    let status: JobStatus = "UNSCHEDULED";
    if (input.column === "active") status = "IN_PROGRESS";
    else if (input.column === "close") status = "COMPLETED";
    else status = job.visits.length ? "SCHEDULED" : "UNSCHEDULED";
    return updateJob(viewer, job.id, { status });
  }
  throw new AuthError("Open the card to make that change. Drag is only for the next step in the workflow.");
}
