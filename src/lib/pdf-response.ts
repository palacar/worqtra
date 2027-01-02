export function pdfFileResponse(request: Request, pdf: Buffer, filename: string) {
  const download = new URL(request.url).searchParams.get("download") === "1";
  const safeName = filename.replace(/[^A-Za-z0-9._-]+/g, "-");
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${safeName}"`,
      "Cache-Control": "private, no-store",
      "X-Frame-Options": "SAMEORIGIN",
    },
  });
}
