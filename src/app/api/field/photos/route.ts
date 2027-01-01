import { revalidatePath } from "next/cache";
import type { FieldPhotoCategory } from "@prisma/client";
import { AuthError } from "@/lib/guards";
import { checkIn, checkOut, saveFieldPhoto } from "@/server/field";
import { getViewer } from "@/server/viewer";

export const runtime = "nodejs";

const CATEGORIES = new Set(["CHECK_IN", "PROGRESS", "CHECK_OUT", "OTHER"]);

function locationFrom(form: FormData) {
  const numberOrNull = (key: string) => {
    const raw = String(form.get(key) ?? "");
    if (!raw) return null;
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  };
  return {
    lat: numberOrNull("lat"),
    lng: numberOrNull("lng"),
    accuracy: numberOrNull("accuracy"),
    capturedAt: String(form.get("capturedAt") ?? "") || null,
    unavailableReason: String(form.get("unavailableReason") ?? "") || null,
  };
}

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  const viewer = await getViewer();
  if (!viewer) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const form = await request.formData();
    const jobId = String(form.get("jobId") ?? "") || null;
    const requestId = String(form.get("requestId") ?? "") || null;
    const intent = String(form.get("intent") ?? "photos");
    const note = String(form.get("note") ?? "");
    const target = { jobId, requestId };
    if (intent === "check-in") {
      const photo = form.get("photo");
      await checkIn(viewer, target, note, photo instanceof File ? photo : null, locationFrom(form));
    } else if (intent === "check-out") {
      const photo = form.get("photo");
      await checkOut(
        viewer,
        target,
        note,
        photo instanceof File ? photo : null,
        String(form.get("outcome") ?? ""),
        locationFrom(form),
      );
    } else {
      const categoryRaw = String(form.get("category") ?? "OTHER");
      const category = (CATEGORIES.has(categoryRaw) ? categoryRaw : "OTHER") as FieldPhotoCategory;
      const caption = String(form.get("caption") ?? "");
      const files = form.getAll("photos").filter((item): item is File => item instanceof File && item.size > 0);
      if (files.length === 0) throw new AuthError("Choose at least one photo.");
      for (const file of files) {
        await saveFieldPhoto(viewer, target, file, category, caption);
      }
    }
    revalidatePath(jobId ? `/jobs/${jobId}` : `/requests/${requestId}`);
    return Response.json({ ok: true });
  } catch (error) {
    const message = error instanceof AuthError ? error.message : "The photo could not be saved.";
    const status = error instanceof AuthError ? 403 : 400;
    return Response.json({ error: message }, { status });
  }
}
