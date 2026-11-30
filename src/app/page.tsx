import { redirect } from "next/navigation";
import { getViewer } from "@/server/viewer";

export default async function HomePage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  redirect(viewer.role === "MASTER" ? "/master" : "/dashboard");
}
