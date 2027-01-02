"use client";

import { useState } from "react";
import {
  Archive,
  Briefcase,
  CheckCircle2,
  Copy,
  Eye,
  FileText,
  LayoutTemplate,
  Mail,
  PenLine,
  Printer,
  Receipt,
  Trash2,
} from "lucide-react";
import { CollectSignature } from "@/components/collect-signature";
import { MoreMenu } from "@/components/more-menu";
import { SendDialog } from "@/components/send-dialog";
import { PdfPreview } from "@/components/pdf-preview";
import {
  archiveRequestAction,
  closeInvoiceAction,
  collectEstimateSignatureAction,
  collectJobSignatureAction,
  completeJobAction,
  decideEstimateAction,
  deleteEstimateAction,
  deleteInvoiceAction,
  deleteJobAction,
  deleteRequestAction,
  duplicateEstimateAction,
  saveEstimateAsTemplateAction,
  duplicateInvoiceAction,
  duplicateJobAction,
  estimateFromRequestAction,
  invoiceFromJobAction,
  jobFromEstimateAction,
  jobFromRequestAction,
  markEstimateAwaitingAction,
  voidInvoiceAction,
} from "@/server/actions";

export function RequestMoreMenu({ requestId, createsBlocked = false }: { requestId: string; createsBlocked?: boolean }) {
  return (
    <MoreMenu
      items={[
        ...(createsBlocked
          ? []
          : [
              { label: "Convert to Quote", icon: FileText, tone: "copper" as const, run: () => estimateFromRequestAction(requestId), hrefPrefix: "/estimates/" },
              { label: "Convert to Job", icon: Briefcase, tone: "moss" as const, run: () => jobFromRequestAction(requestId), hrefPrefix: "/jobs/" },
            ]),
        { label: "Archive", icon: Archive, dividerBefore: true, run: () => archiveRequestAction(requestId) },
        { label: "Print", icon: Printer, href: `/requests/${requestId}/print`, external: true },
        { label: "Delete", icon: Trash2, tone: "danger", dividerBefore: true, confirm: "Delete this request? Linked quotes and jobs stay on file.", run: () => deleteRequestAction(requestId), hrefPrefix: "/requests" },
      ]}
    />
  );
}

export function EstimateMoreMenu({
  estimateId,
  portalHref,
  email,
  createsBlocked = false,
}: {
  estimateId: string;
  portalHref: string;
  createsBlocked?: boolean;
  email: {
    number: string;
    clientName: string;
    defaultTo: string;
    recipients?: { email: string; label: string; primary: boolean }[];
    defaultSubject: string;
    defaultMessage: string;
  };
}) {
  const [signing, setSigning] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [pdfOpen, setPdfOpen] = useState(false);
  return (
    <>
      <MoreMenu
        items={[
          {
            label: "Send as...",
            icon: Mail,
            children: [{ label: "Email", onSelect: async () => { setEmailOpen(true); return { ok: true as const }; } }],
          },
          ...(createsBlocked
            ? []
            : [
                { label: "Convert to Job", icon: Briefcase, tone: "moss" as const, run: () => jobFromEstimateAction(estimateId), hrefPrefix: "/jobs/" },
                { label: "Create Similar Quote", icon: Copy, run: () => duplicateEstimateAction(estimateId), hrefPrefix: "/estimates/" },
              ]),
          { label: "Save as Template", icon: LayoutTemplate, run: () => saveEstimateAsTemplateAction(estimateId), hrefPrefix: "/estimates/templates/" },
          {
            label: "Mark as...",
            icon: CheckCircle2,
            children: [
              { label: "Awaiting Response", onSelect: () => markEstimateAwaitingAction(estimateId) },
              { label: "Approved", onSelect: () => decideEstimateAction(estimateId, "APPROVED", "") },
            ],
          },
          {
            label: "Copy link",
            icon: Copy,
            run: async () => {
              const response = await fetch(`/api/estimates/${estimateId}/link`, { method: "POST" });
              const body = (await response.json()) as { ok?: boolean; link?: string; error?: string };
              if (!body.ok || !body.link) return { ok: false as const, error: body.error ?? "The quote link could not be created." };
              try {
                await navigator.clipboard.writeText(body.link);
              } catch {
                const area = document.createElement("textarea");
                area.value = body.link;
                document.body.appendChild(area);
                area.select();
                document.execCommand("copy");
                area.remove();
              }
              return { ok: true as const, message: "Link copied" };
            },
          },
          { label: "Preview as Client", icon: Eye, href: portalHref, external: true, dividerBefore: true },
          { label: "Collect Signature", icon: PenLine, tone: "copper", run: async () => { setSigning(true); return { ok: true as const }; } },
          { label: "View PDF", icon: Printer, onPick: () => setPdfOpen(true) },
          { label: "Delete", icon: Trash2, tone: "danger", dividerBefore: true, confirm: "Delete this quote?", run: () => deleteEstimateAction(estimateId), hrefPrefix: "/estimates" },
        ]}
      />
      <CollectSignature
        open={signing}
        onOpenChange={setSigning}
        title="Collect signature"
        save={(name, signatureData) => collectEstimateSignatureAction(estimateId, name, signatureData)}
      />
      <SendDialog kind="estimate" id={estimateId} open={emailOpen} onOpenChange={setEmailOpen} showTrigger={false} {...email} />
      {pdfOpen ? <PdfPreview href={`/api/estimates/${estimateId}/pdf`} title={`Quote #${email.number}`} onClose={() => setPdfOpen(false)} /> : null}
    </>
  );
}

export function JobMoreMenu({ jobId, jobNumber, createsBlocked = false }: { jobId: string; jobNumber?: string; createsBlocked?: boolean }) {
  const [signing, setSigning] = useState(false);
  const [pdfOpen, setPdfOpen] = useState(false);
  return (
    <>
      <MoreMenu
        items={[
          { label: "Close Job", icon: CheckCircle2, tone: "moss", run: () => completeJobAction(jobId) },
          ...(createsBlocked
            ? []
            : [
                { label: "Create Similar Job", icon: Copy, run: () => duplicateJobAction(jobId), hrefPrefix: "/jobs/" },
                { label: "Create Invoice", icon: Receipt, tone: "copper" as const, run: () => invoiceFromJobAction(jobId), hrefPrefix: "/invoices/" },
              ]),
          { label: "Collect Signature", icon: PenLine, dividerBefore: true, run: async () => { setSigning(true); return { ok: true as const }; } },
          { label: "View PDF", icon: Printer, onPick: () => setPdfOpen(true) },
          { label: "Delete", icon: Trash2, tone: "danger", dividerBefore: true, confirm: "Delete this job?", run: () => deleteJobAction(jobId), hrefPrefix: "/jobs" },
        ]}
      />
      <CollectSignature
        open={signing}
        onOpenChange={setSigning}
        title="Collect customer signature"
        save={(name, signatureData) => collectJobSignatureAction(jobId, name, signatureData)}
      />
      {pdfOpen ? <PdfPreview href={`/api/jobs/${jobId}/pdf`} title={`Job #${jobNumber || ""}`} onClose={() => setPdfOpen(false)} /> : null}
    </>
  );
}

export function InvoiceMoreMenu({
  invoiceId,
  portalHref,
  email,
  createsBlocked = false,
}: {
  invoiceId: string;
  portalHref: string;
  createsBlocked?: boolean;
  email: {
    number: string;
    clientName: string;
    defaultTo: string;
    recipients?: { email: string; label: string; primary: boolean }[];
    defaultSubject: string;
    defaultMessage: string;
  };
}) {
  const [emailOpen, setEmailOpen] = useState(false);
  const [pdfOpen, setPdfOpen] = useState(false);
  return (
    <>
    <MoreMenu
      items={[
        {
          label: "Send as...",
          icon: Mail,
          children: [{ label: "Email", onSelect: async () => { setEmailOpen(true); return { ok: true as const }; } }],
        },
        ...(createsBlocked ? [] : [{ label: "Create Similar Invoice", icon: Copy, run: () => duplicateInvoiceAction(invoiceId), hrefPrefix: "/invoices/" }]),
        { label: "Preview as Client", icon: Eye, href: portalHref, external: true },
        { label: "View PDF", icon: Printer, onPick: () => setPdfOpen(true) },
        { label: "Close Invoice", icon: CheckCircle2, tone: "moss", dividerBefore: true, confirm: "Close this invoice and mark the remaining balance paid?", run: () => closeInvoiceAction(invoiceId) },
        { label: "Void Invoice", icon: Archive, confirm: "Void this invoice?", run: () => voidInvoiceAction(invoiceId) },
        { label: "Delete", icon: Trash2, tone: "danger", dividerBefore: true, confirm: "Delete this invoice?", run: () => deleteInvoiceAction(invoiceId), hrefPrefix: "/invoices" },
      ]}
    />
    <SendDialog kind="invoice" id={invoiceId} open={emailOpen} onOpenChange={setEmailOpen} showTrigger={false} {...email} />
    {pdfOpen ? <PdfPreview href={`/api/invoices/${invoiceId}/pdf`} title={`Invoice #${email.number}`} onClose={() => setPdfOpen(false)} /> : null}
    </>
  );
}
