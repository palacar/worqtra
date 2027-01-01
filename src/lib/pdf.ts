import fs from "fs";
import PDFDocument from "pdfkit";
import { resolveUpload } from "@/lib/storage";

export type PdfPayload = {
  brandColor: string;
  companyName: string;
  companyLines: string[];
  logoPath?: string | null;
  docType: "ESTIMATE" | "INVOICE";
  number: string;
  status: string;
  title: string;
  descriptionOfWork?: string;
  billTo: string[];
  site: string[];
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
  terms: string;
  customFields?: { label: string; value: string }[];
  paymentLines?: string[];
  signature?: { name: string; signedAt: string; dataUrl: string | null } | null;
};

function safeColor(hex: string) {
  return /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : "#9a3412";
}

export function renderPdf(payload: PdfPayload) {
  return new Promise<Buffer>((resolve, reject) => {
    const docLabel = payload.docType === "ESTIMATE" ? "Estimate" : "Invoice";
    const pdf = new PDFDocument({
      size: "LETTER",
      margin: 48,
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

    const brand = safeColor(payload.brandColor);
    const left = 48;
    const right = 564;
    const width = right - left;

    pdf.rect(0, 0, 612, 12).fill(brand);
    let y = 36;

    if (payload.logoPath) {
      const logo = resolveUpload(payload.logoPath);
      if (logo && fs.existsSync(logo) && !logo.endsWith(".pdf")) {
        try {
          pdf.image(logo, left, y, { fit: [120, 42] });
          y += 50;
        } catch {
          y += 0;
        }
      }
    }

    pdf.fillColor(brand).font("Helvetica-Bold").fontSize(20).text(payload.companyName, left, y, { width: 320 });
    pdf.fillColor("#78716c").font("Helvetica").fontSize(9);
    let infoY = y + 26;
    for (const line of payload.companyLines) {
      pdf.text(line, left, infoY, { width: 280 });
      infoY += 12;
    }

    pdf.fillColor(brand).font("Helvetica-Bold").fontSize(12).text(payload.docType, 360, y, { width: 204, align: "right" });
    pdf.fillColor("#1c1915").fontSize(16).text(payload.number, 360, y + 16, { width: 204, align: "right" });
    pdf.font("Helvetica").fontSize(9).fillColor("#57534e").text(payload.status, 360, y + 38, { width: 204, align: "right" });

    y = Math.max(infoY + 16, y + 78);
    pdf.fillColor("#1c1915").font("Helvetica-Bold").fontSize(13).text(payload.title, left, y, { width });
    y += 28;

    const boxTop = y;
    pdf.font("Helvetica-Bold").fontSize(8).fillColor("#78716c").text("BILL TO", left, boxTop);
    pdf.font("Helvetica").fontSize(10).fillColor("#1c1915");
    let by = boxTop + 14;
    for (const line of payload.billTo) {
      pdf.text(line, left, by, { width: 230 });
      by += 13;
    }
    pdf.font("Helvetica-Bold").fontSize(8).fillColor("#78716c").text("SERVICE ADDRESS", 320, boxTop);
    pdf.font("Helvetica").fontSize(10).fillColor("#1c1915");
    let sy = boxTop + 14;
    const site = payload.site.length ? payload.site : ["Same as billing"];
    for (const line of site) {
      pdf.text(line, 320, sy, { width: 244 });
      sy += 13;
    }
    y = Math.max(by, sy) + 8;

    for (const row of payload.meta) {
      pdf.font("Helvetica").fontSize(9).fillColor("#78716c").text(row.label, left, y, { width: 120 });
      pdf.fillColor("#1c1915").text(row.value, left + 120, y, { width: 200 });
      y += 14;
    }
    y += 8;

    const cols = [left, 360, 420, 490];
    pdf.rect(left, y, width, 20).fill("#f8fafc");
    pdf.fillColor("#44403c").font("Helvetica-Bold").fontSize(8);
    pdf.text("ITEM", cols[0] + 6, y + 6, { width: 280 });
    if (!payload.hideQty) pdf.text("QTY", cols[1], y + 6, { width: 50, align: "right" });
    if (!payload.hideUnitPrice) pdf.text("RATE", cols[2], y + 6, { width: 60, align: "right" });
    if (!payload.hideLineTotal) pdf.text("AMOUNT", cols[3], y + 6, { width: 68, align: "right" });
    y += 24;

    pdf.font("Helvetica").fontSize(9).fillColor("#1c1915");
    for (const line of payload.lines) {
      const details = line.details?.trim() ?? "";
      pdf.font("Helvetica-Bold").fontSize(9);
      const nameHeight = pdf.heightOfString(line.description, { width: 290 });
      pdf.font("Helvetica").fontSize(8);
      const detailsHeight = details ? pdf.heightOfString(details, { width: 290 }) + 4 : 0;
      const h = Math.max(16, nameHeight + detailsHeight + 8);
      if (y + h > 720) {
        pdf.addPage();
        y = 48;
      }
      pdf.font("Helvetica-Bold").fontSize(9).fillColor("#1c1915").text(line.description, cols[0] + 6, y, { width: 290 });
      if (details) {
        pdf.font("Helvetica").fontSize(8).fillColor("#57534e").text(details, cols[0] + 6, y + nameHeight + 2, { width: 290 });
      }
      pdf.font("Helvetica").fontSize(9).fillColor("#1c1915");
      if (!payload.hideQty) pdf.text(line.quantity, cols[1], y, { width: 50, align: "right" });
      if (!payload.hideUnitPrice) pdf.text(line.rate, cols[2], y, { width: 60, align: "right" });
      if (!payload.hideLineTotal) pdf.text(line.amount, cols[3], y, { width: 68, align: "right" });
      y += h;
      const thumbs = line.images ?? [];
      if (thumbs.length) {
        const size = 90;
        const gap = 8;
        const perRow = 4;
        for (let index = 0; index < thumbs.length; index += perRow) {
          if (y + size > 720) {
            pdf.addPage();
            y = 48;
          }
          thumbs.slice(index, index + perRow).forEach((image, offset) => {
            try {
              pdf.image(image, left + offset * (size + gap), y, { fit: [size, size] });
            } catch {
              // Skip a photo the PDF engine cannot draw.
            }
          });
          y += size + gap;
        }
      }
      pdf.moveTo(left, y).lineTo(right, y).strokeColor("#e7e5e4").stroke();
      y += 4;
    }

    y += 8;
    if (payload.images?.length) {
      const size = 90;
      const gap = 8;
      pdf.font("Helvetica-Bold").fontSize(8).fillColor("#78716c").text("IMAGES", left, y);
      y += 14;
      for (let index = 0; index < payload.images.length; index += 4) {
        if (y + size > 720) {
          pdf.addPage();
          y = 48;
        }
        payload.images.slice(index, index + 4).forEach((image, offset) => {
          try {
            pdf.image(image, left + offset * (size + gap), y, { fit: [size, size] });
          } catch {
            // Skip a photo the PDF engine cannot draw.
          }
        });
        y += size + gap;
      }
    }
    if (payload.depositLabel) {
      pdf.font("Helvetica").fontSize(10).fillColor("#44403c").text(payload.depositLabel, left, y);
      y += 16;
    }
    for (const total of payload.hideTotals ? [] : payload.totals) {
      pdf.font(total.emphasis ? "Helvetica-Bold" : "Helvetica").fontSize(total.emphasis ? 12 : 10);
      pdf.fillColor(total.emphasis ? brand : "#44403c");
      pdf.text(total.label, 340, y, { width: 120, align: "right" });
      pdf.text(total.value, 470, y, { width: 94, align: "right" });
      y += total.emphasis ? 20 : 16;
    }

    const writeBlock = (label: string, body: string) => {
      if (!body.trim()) return;
      if (y > 680) {
        pdf.addPage();
        y = 48;
      }
      y += 10;
      pdf.font("Helvetica-Bold").fontSize(8).fillColor("#78716c").text(label, left, y);
      y += 12;
      pdf.font("Helvetica").fontSize(9).fillColor("#1c1915").text(body.trim(), left, y, { width });
      y += pdf.heightOfString(body.trim(), { width }) + 6;
    };
    writeBlock("DESCRIPTION OF WORK", payload.descriptionOfWork ?? "");
    for (const field of payload.customFields ?? []) writeBlock(field.label.toUpperCase(), field.value);
    writeBlock("NOTES", payload.notes);
    writeBlock("TERMS", payload.terms);
    writeBlock("PAYMENT OPTIONS", (payload.paymentLines ?? []).join("\n"));
    if (payload.signature) {
      if (y > 620) {
        pdf.addPage();
        y = 48;
      }
      y += 10;
      pdf.font("Helvetica-Bold").fontSize(8).fillColor("#78716c").text("SIGNED APPROVAL", left, y);
      y += 14;
      pdf.font("Helvetica").fontSize(10).fillColor("#0f172a").text(`${payload.signature.name} · ${payload.signature.signedAt}`, left, y, { width });
      y += 16;
      const png = payload.signature.dataUrl?.startsWith("data:image/png;base64,")
        ? Buffer.from(payload.signature.dataUrl.slice("data:image/png;base64,".length), "base64")
        : null;
      if (png) {
        try {
          pdf.image(png, left, y, { fit: [220, 70] });
          y += 78;
        } catch {
          pdf.font("Helvetica").fontSize(9).fillColor("#64748b").text("Signature image could not be drawn.", left, y);
          y += 14;
        }
      }
    }

    if (y < 708) {
      pdf.font("Helvetica").fontSize(8).fillColor("#a8a29e");
      pdf.text(`Thank you for considering ${payload.companyName}.`, left, 728, { width, align: "center" });
    }
    pdf.end();
  });
}
