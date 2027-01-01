import { prisma } from "@/lib/db";
import { hookServerErrors } from "@/server/error-hook";

export async function GET() {
  hookServerErrors();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
