import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { normalizeLang } from "@/lib/i18n";
import { getViewer } from "@/server/viewer";

export const runtime = "nodejs";

export async function PATCH(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const viewer = await getViewer();
  if (!viewer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { language?: string } | null;
  const language = normalizeLang(body?.language);
  if (body?.language !== "en" && body?.language !== "es") {
    return NextResponse.json({ error: "Choose English or Español." }, { status: 400 });
  }
  await prisma.user.update({
    where: { id: viewer.userId },
    data: { preferredLanguage: language },
  });
  return NextResponse.json({ language });
}
