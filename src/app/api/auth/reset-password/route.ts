import { NextResponse } from "next/server";
import { resetPasswordWithToken } from "@/server/password-reset";

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const body = (await request.json().catch(() => null)) as { token?: string; password?: string } | null;
  const result = await resetPasswordWithToken(String(body?.token ?? ""), String(body?.password ?? ""));
  if (!result.ok) return NextResponse.json(result, { status: 400 });
  return NextResponse.json({ ok: true });
}
