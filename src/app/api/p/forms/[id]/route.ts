import { NextResponse } from "next/server";
import { AuthError } from "@/lib/guards";
import { submitPublicForm } from "@/server/forms";
import { asActionError } from "@/server/errors";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await context.params;
  try {
    const form = await request.formData();
    const answers = JSON.parse(String(form.get("answers") ?? "{}")) as Record<string, unknown>;
    const files = form.getAll("photos").filter((value): value is File => value instanceof File && value.size > 0);
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const result = await submitPublicForm(id, {
      honeypot: String(form.get("website") ?? ""),
      answers,
      ip,
      files,
    });
    return NextResponse.json(result);
  } catch (error) {
    const known = asActionError(error);
    if (known) return NextResponse.json(known, { status: 400 });
    if (error instanceof AuthError) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    throw error;
  }
}
