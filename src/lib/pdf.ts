import fs from "fs";
import PDFDocument from "pdfkit";
import { companyHeaderLines, descriptionBlocks, DOC_CHARCOAL, isOptionalLine } from "@/lib/document-brand";
import { resolveUpload } from "@/lib/storage";

export type PdfPayload = {
  brandColor: string;
  companyName: string;
  companyLines: string[];
  company?: {
    addressLine?: string | null;
    city?: string | null;
    state?: string | null;
    postalCode?: string | null;
    phone?: string | null;
    email?: string | null;
    website?: string | null;
  };
  logoPath?: string | null;
  docType: "ESTIMATE" | "INVOICE";
  number: string;
  status: string;
  title: string;
  descriptionOfWork?: string;
  billTo: string[];
  site: string[];
  recipientName?: string;
  billingLines?: string[];
  serviceLines?: string[];
  sentLabel?: string;
  sentValue?: string;
  dueValue?: string;
  workOrder?: string;
  propertyLabel?: string;
  meta: { label: string; value: string }[];
  lines: { description: string; details?: string | null; quantity: string; rate: string; amount: string; images?: Buffer[] }[];
  images?: Buffer[];
  hideQty?: boolean;
  hideUnitPrice?: boolean;
  hideLineTotal?: boolean;
  hideTotals?: boolean;
  depositLabel?: string;
  totals: { label: string; value: string; emphasis?: boolean }[];
  notes: string;
  clientMessage?: string;
  terms: string;
  customFields?: { label: string; value: string }[];
  paymentLines?: string[];
  paid?: boolean;
  signature?: { name: string; signedAt: string; dataUrl: string | null } | null;
};

const LEFT = 40;
const RIGHT = 572;
const WIDTH = RIGHT - LEFT;
const PAGE_BOTTOM = 740;

export function renderPdf(payload: PdfPayload) {
  return new Promise<Buffer>((resolve, reject) => {
    const docLabel = payload.docType === "ESTIMATE" ? "Quote" : "Invoice";
    const pdf = new PDFDocument({
      size: "LETTER",
      margin: 36,
      bufferPages: true,
      info: {
        Title: `${docLabel} ${payload.number}`,
        Author: payload.companyName,
        Creator: payload.companyName,
        Producer: payload.companyName,
      },
    });
    const chunks: Buffer[] = [];
    pdf.on("data", (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
    pdf.on("end", () => resolve(Buffer.concat(chunks)));
    pdf.on("error", reject);

    const header = companyHeaderLines(payload.company ?? {});
    const drawHeader = () => {
      let textX = LEFT;
      const logo = payload.logoPath ? resolveUpload(payload.logoPath) : null;
      if (logo && fs.existsSync(logo) && !logo.endsWith(".pdf")) {
        try {
          pdf.image(logo, LEFT, 28, { fit: [180, 52] });
          textX = LEFT + 192;
        } catch {
          textX = LEFT;
        }
      }
      if (textX === LEFT) {
        pdf.fillColor("#1a1a1a").font("Helvetica-Bold").fontSize(14).text(payload.companyName, LEFT, 32, { width: 220 });
        textX = LEFT + 230;
      }
      pdf.fillColor("#444444").font("Helvetica").fontSize(8);
      if (header.address) pdf.text(header.address, textX, 34, { width: RIGHT - textX });
      if (header.contact) pdf.text(header.contact, textX, 48, { width: RIGHT - textX });
      pdf.moveTo(LEFT, 88).lineTo(RIGHT, 88).strokeColor("#e5e5e5").stroke();
    };

    pdf.on("pageAdded", () => drawHeader());
    drawHeader();
    let y = 104;

    const ensure = (height: number) => {
      if (y + height <= PAGE_BOTTOM) return;
      pdf.addPage();
      y = 104;
    };

    const recipient = payload.recipientName || payload.billTo[0] || "";
    const billing = payload.billingLines?.length ? payload.billingLines : payload.billTo.slice(1);
    pdf.fillColor(DOC_CHARCOAL).font("Helvetica-Bold").fontSize(8).text("RECIPIENT:", LEFT, y);
    pdf.fillColor("#1a1a1a").font("Helvetica-Bold").fontSize(16).text(recipient, LEFT, y + 14, { width: 280 });
    let leftY = y + 36;
    pdf.font("Helvetica").fontSize(9).fillColor("#333333");
    for (const line of billing) {
      pdf.text(line, LEFT, leftY, { width: 280 });
      leftY += 12;
    }
    const service = payload.serviceLines?.length ? payload.serviceLines : payload.site;
    if (service.length && service.join("|") !== billing.join("|")) {
      leftY += 4;
      pdf.font("Helvetica-Bold").fontSize(8).fillColor("#666666").text("Service address", LEFT, leftY);
      leftY += 12;
      pdf.font("Helvetica").fontSize(9).fillColor("#333333");
      for (const line of service) {
        pdf.text(line, LEFT, leftY, { width: 280 });
        leftY += 12;
      }
    }

    const boxX = 330;
    const boxW = RIGHT - boxX;
    const totalRow = payload.totals.find((row) => row.emphasis) ?? payload.totals[payload.totals.length - 1];
    pdf.rect(boxX, y, boxW, 22).fill(DOC_CHARCOAL);
    pdf.fillColor("#ffffff").font("Helvetica-Bold").fontSize(11).text(`${docLabel} #${payload.number.replace(/^#/, "")}`, boxX + 8, y + 6, { width: boxW - 16 });
    let boxY = y + 22;
    const lightRow = (label: string, value: string) => {
      pdf.rect(boxX, boxY, boxW, 18).fill("#f3f3f3");
      pdf.fillColor("#333333").font("Helvetica").fontSize(8).text(label, boxX + 8, boxY + 5, { width: 90 });
      pdf.text(value, boxX + 90, boxY + 5, { width: boxW - 98, align: "right" });
      boxY += 18;
    };
    if (payload.docType === "INVOICE") {
      lightRow("Issued", payload.sentValue || payload.meta.find((row) => row.label === "Issued")?.value || "");
      lightRow("Due", payload.dueValue || payload.meta.find((row) => row.label === "Due")?.value || "");
    } else {
      lightRow(payload.sentLabel || "Sent on", payload.sentValue || payload.meta.find((row) => row.label === "Issued")?.value || "");
    }
    if (payload.workOrder) lightRow("Work order #", payload.workOrder);
    if (payload.propertyLabel) lightRow("Property ID", payload.propertyLabel);
    for (const field of payload.customFields ?? []) {
      if (field.value.trim()) lightRow(field.label, field.value);
    }
    pdf.rect(boxX, boxY, boxW, 22).fill(DOC_CHARCOAL);
    pdf.fillColor("#ffffff").font("Helvetica-Bold").fontSize(10).text(payload.docType === "INVOICE" ? "Balance due" : "Total", boxX + 8, boxY + 6);
    const summaryAmount = payload.docType === "INVOICE"
      ? payload.totals.find((row) => row.label === "Balance due")?.value || totalRow?.value || ""
      : totalRow?.value || "";
    pdf.text(summaryAmount, boxX + 80, boxY + 6, { width: boxW - 88, align: "right" });
    boxY += 22;
    y = Math.max(leftY, boxY) + 18;

    const cols = { name: LEFT, desc: LEFT + 130, qty: 390, rate: 440, total: 510 };
    const drawTableHeader = () => {
      pdf.rect(LEFT, y, WIDTH, 20).fill(DOC_CHARCOAL);
      pdf.fillColor("#ffffff").font("Helvetica-Bold").fontSize(8);
      pdf.text("Product/Service", cols.name + 4, y + 6, { width: 120 });
      pdf.text("Description", cols.desc, y + 6, { width: 150 });
      if (!payload.hideQty) pdf.text("Qty.", cols.qty, y + 6, { width: 40, align: "right" });
      if (!payload.hideUnitPrice) pdf.text("Unit Price", cols.rate, y + 6, { width: 60, align: "right" });
      if (!payload.hideLineTotal) pdf.text("Total", cols.total, y + 6, { width: 58, align: "right" });
      y += 24;
    };
    drawTableHeader();

    for (const line of payload.lines) {
      const name = isOptionalLine(line.description, line.details) && !/\(optional\)/i.test(line.description)
        ? `${line.description} (Optional)`
        : line.description;
      const details = line.details?.trim() ?? "";
      pdf.font("Helvetica-Bold").fontSize(9);
      const nameH = pdf.heightOfString(name, { width: 122 });
      pdf.font("Helvetica").fontSize(8);
      const descH = details ? pdf.heightOfString(details, { width: 150 }) : 12;
      const thumbs = line.images ?? [];
      const thumbH = thumbs.length ? 58 : 0;
      const rowH = Math.max(28, nameH + 10, descH + thumbH + 12);
      if (y + rowH > PAGE_BOTTOM) {
        pdf.addPage();
        y = 104;
        drawTableHeader();
      }
      pdf.fillColor("#1a1a1a").font("Helvetica-Bold").fontSize(9).text(name, cols.name + 4, y, { width: 122 });
      pdf.font("Helvetica").fontSize(8).fillColor("#333333").text(details, cols.desc, y, { width: 150 });
      pdf.font("Helvetica").fontSize(8).fillColor("#1a1a1a");
      if (!payload.hideQty) pdf.text(line.quantity, cols.qty, y, { width: 40, align: "right" });
      if (!payload.hideUnitPrice) pdf.text(line.rate, cols.rate, y, { width: 60, align: "right" });
      if (!payload.hideLineTotal) pdf.text(line.amount, cols.total, y, { width: 58, align: "right" });
      thumbs.slice(0, 3).forEach((image, index) => {
        try {
          pdf.image(image, cols.desc + index * 52, y + descH + 4, { fit: [48, 48] });
        } catch {
          // Skip a photo the PDF engine cannot draw.
        }
      });
      y += rowH;
      pdf.moveTo(LEFT, y).lineTo(RIGHT, y).strokeColor("#e5e5e5").stroke();
      y += 6;
    }

    y += 6;
    pdf.moveTo(340, y).lineTo(RIGHT, y).strokeColor("#cccccc").stroke();
    y += 8;
    if (!payload.hideTotals) {
      for (const total of payload.totals) {
        if (!total.emphasis && /\$0\.00$/.test(total.value.replace("-", ""))) continue;
        if (total.emphasis && total.label === "Total") {
          pdf.rect(400, y - 2, 172, 20).strokeColor(DOC_CHARCOAL).stroke();
          pdf.fillColor("#1a1a1a").font("Helvetica-Bold").fontSize(10);
        } else {
          pdf.fillColor("#333333").font("Helvetica").fontSize(9);
        }
        pdf.text(total.label, 350, y, { width: 100, align: "right" });
        pdf.text(total.value, 456, y, { width: 108, align: "right" });
        y += total.emphasis ? 22 : 14;
      }
    }
    if (payload.depositLabel) {
      pdf.font("Helvetica").fontSize(9).fillColor("#333333").text(payload.depositLabel, 350, y, { width: 214, align: "right" });
      y += 16;
    }
    if (payload.paid) {
      pdf.save();
      pdf.rotate(-18, { origin: [460, y + 10] });
      pdf.fillColor("#1f7a4d").font("Helvetica-Bold").fontSize(22).text("PAID", 420, y, { width: 100, align: "center" });
      pdf.restore();
      y += 28;
    }

    const narrative = [
      payload.descriptionOfWork?.trim() ? { title: "Introduction", body: payload.descriptionOfWork } : null,
      payload.clientMessage?.trim() || payload.notes.trim() ? { title: "Client message", body: payload.clientMessage?.trim() || payload.notes } : null,
      payload.docType === "INVOICE" && payload.paymentLines?.length ? { title: "Payment instructions", body: payload.paymentLines.join("\n") } : null,
      payload.terms.trim() ? { title: "Contract / Disclaimer", body: payload.terms } : null,
    ].filter((item): item is { title: string; body: string } => Boolean(item));

    if (narrative.length || payload.images?.length || payload.signature) {
      pdf.addPage();
      y = 104;
    }

    const writeBody = (title: string, body: string) => {
      ensure(28);
      pdf.fillColor(DOC_CHARCOAL).font("Helvetica-Bold").fontSize(11).text(title, LEFT, y);
      y += 16;
      for (const block of descriptionBlocks(body)) {
        const text = block.text || " ";
        pdf.font(block.heading ? "Helvetica-Bold" : "Helvetica").fontSize(block.heading ? 11 : 9);
        const h = pdf.heightOfString(text, { width: WIDTH });
        ensure(h + 4);
        pdf.fillColor("#1a1a1a").text(text, LEFT, y, { width: WIDTH });
        y += h + 3;
      }
      y += 8;
    };

    if (payload.descriptionOfWork?.trim()) writeBody("Introduction", payload.descriptionOfWork);
    if (payload.images?.length) {
      ensure(70);
      pdf.fillColor(DOC_CHARCOAL).font("Helvetica-Bold").fontSize(11).text("Images", LEFT, y);
      y += 16;
      payload.images.forEach((image, index) => {
        const col = index % 3;
        if (col === 0 && index > 0) y += 110;
        ensure(110);
        try {
          pdf.image(image, LEFT + col * 170, y, { fit: [160, 100] });
        } catch {
          // Skip a photo the PDF engine cannot draw.
        }
      });
      y += 116;
    }
    const message = payload.clientMessage?.trim() || payload.notes.trim();
    if (message) writeBody("Client message", message);
    if (payload.docType === "INVOICE" && payload.paymentLines?.length) writeBody("Payment instructions", payload.paymentLines.join("\n"));
    if (payload.terms.trim()) writeBody("Contract / Disclaimer", payload.terms);
    if (payload.signature) {
      ensure(90);
      pdf.fillColor(DOC_CHARCOAL).font("Helvetica-Bold").fontSize(11).text("Approval", LEFT, y);
      y += 16;
      pdf.fillColor("#1a1a1a").font("Helvetica").fontSize(9).text(`${payload.signature.name} · ${payload.signature.signedAt}`, LEFT, y);
      y += 14;
      const png = payload.signature.dataUrl?.startsWith("data:image/png;base64,")
        ? Buffer.from(payload.signature.dataUrl.slice("data:image/png;base64,".length), "base64")
        : null;
      if (png) {
        try {
          pdf.image(png, LEFT, y, { fit: [180, 56] });
        } catch {
          // Signature image could not be drawn.
        }
      }
    }

    const range = pdf.bufferedPageRange();
    for (let i = 0; i < range.count; i += 1) {
      pdf.switchToPage(range.start + i);
      const bottom = pdf.page.margins.bottom;
      pdf.page.margins.bottom = 0;
      pdf.fillColor("#888888").font("Helvetica").fontSize(8).text(`${i + 1} of ${range.count} pages`, LEFT, 768, {
        width: WIDTH,
        align: "right",
        lineBreak: false,
      });
      pdf.page.margins.bottom = bottom;
    }
    pdf.end();
  });
}
