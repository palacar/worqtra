import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import { AuthError, ForbiddenError } from "@/lib/guards";

export type ActionResult<T extends object = Record<string, never>> =
  | ({ ok: true } & T)
  | { ok: false; error: string };

export function asActionError(error: unknown): { ok: false; error: string } | null {
  if (error instanceof AuthError) return { ok: false, error: error.message };
  if (error instanceof ZodError) {
    return { ok: false, error: error.issues.map((issue) => issue.message).join(" ") };
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return { ok: false, error: "That email or number is already in use." };
  }
  return null;
}

export function actionFailure(error: unknown, fallback: string) {
  if (error instanceof ForbiddenError) return { error: error.message || "Forbidden", status: 403 };
  const known = asActionError(error);
  if (known) return { error: known.error, status: 400 };
  return { error: fallback, status: 500 };
}
