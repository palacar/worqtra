import { prisma } from "../src/lib/db";
import { signSession } from "../src/lib/jwt";

async function hit(cookie: string, path: string) {
  const response = await fetch(`http://127.0.0.1:43123${path}`, {
    headers: { cookie },
    redirect: "manual",
  });
  const text = await response.text();
  const bad = response.status >= 500 || text.includes("Application error") || text.includes("Something went wrong");
  console.log(`${response.status} ${bad ? "BAD" : "ok "} ${path} (${text.length})`);
  if (bad) console.log(text.slice(0, 800));
}

async function main() {
  const admin = await prisma.user.findUniqueOrThrow({ where: { email: "carlos@lineremodeling.test" } });
  const tech = await prisma.user.findUniqueOrThrow({ where: { email: "jake.ortiz@lineremodeling.test" } });
  const master = await prisma.user.findUniqueOrThrow({ where: { email: "carlos.palacios@fieldline.test" } });
  const harbor = await prisma.user.findUniqueOrThrow({ where: { email: "dana.cho@harborlight.test" } });
  const estimate = await prisma.estimate.findFirstOrThrow({ where: { number: "EST-2210", companyId: admin.companyId! } });
  const invoice = await prisma.invoice.findFirstOrThrow({ where: { number: "INV-3188", companyId: admin.companyId! } });
  const job = await prisma.job.findFirstOrThrow({ where: { number: "JOB-4102", companyId: admin.companyId! } });

  const adminCookie = `fieldline_session=${await signSession(admin.id, admin.role)}`;
  for (const path of [
    "/dashboard",
    "/pipeline",
    "/schedule",
    "/schedule?view=day",
    "/timesheets",
    "/estimates",
    `/estimates/${estimate.id}`,
    `/estimates/${estimate.id}/edit`,
    "/invoices",
    `/invoices/${invoice.id}`,
    "/jobs",
    `/jobs/${job.id}`,
    "/clients",
    "/requests",
    "/expenses",
    "/bookkeeping",
    "/reports",
    "/team",
    "/settings",
    `/api/estimates/${estimate.id}/pdf`,
    `/api/reports/export?report=revenue`,
  ]) {
    await hit(adminCookie, path);
  }

  const techCookie = `fieldline_session=${await signSession(tech.id, tech.role)}`;
  await hit(techCookie, "/dashboard");
  await hit(techCookie, "/schedule");
  await hit(techCookie, "/reports");
  await hit(techCookie, `/jobs/${job.id}`);

  const masterCookie = `fieldline_session=${await signSession(master.id, master.role)}`;
  await hit(masterCookie, "/master");
  const company = await prisma.company.findUniqueOrThrow({ where: { slug: "harborlight-electric" } });
  await hit(masterCookie, `/master/companies/${company.id}`);
  await hit(masterCookie, "/dashboard");

  const harborCookie = `fieldline_session=${await signSession(harbor.id, harbor.role)}`;
  await hit(harborCookie, `/estimates/${estimate.id}`);
  await prisma.$disconnect();
}

main();
