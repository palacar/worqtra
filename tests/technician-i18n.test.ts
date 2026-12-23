import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import type { Viewer } from "../src/lib/guards";
import { messages, normalizeLang, statusText } from "../src/lib/i18n";
import { signSession, SESSION_COOKIE } from "../src/lib/jwt";
import { navFor } from "../src/lib/nav";
import { translatedOrNull, translationConfigured } from "../src/lib/translate";
import { saveClient } from "../src/server/clients";
import { createJob } from "../src/server/jobs";

const tag = `techi18n-${Date.now()}`;
const companyIds: string[] = [];

function viewer(userId: string, role: Viewer["role"], companyId: string, name: string): Viewer {
  return { userId, role, companyId, name, email: `${name}@${tag}.test` };
}

let admin: Viewer;
let techUserId = "";
let jobId = "";

before(async () => {
  const passwordHash = await hash("tech-i18n", 4);
  const company = await prisma.company.create({
    data: { name: `I18n ${tag}`, slug: `i18n-${tag}`, email: `office@${tag}.test`, plan: "GROWTH", subscriptionStatus: "ACTIVE" },
  });
  companyIds.push(company.id);
  await prisma.user.createMany({
    data: [
      { id: `${tag}-admin`, companyId: company.id, name: "Ada", email: `ada@${tag}.test`, passwordHash, role: "ADMIN" },
      { id: `${tag}-tech`, companyId: company.id, name: "Ty", email: `ty@${tag}.test`, passwordHash, role: "TECHNICIAN" },
    ],
  });
  admin = viewer(`${tag}-admin`, "ADMIN", company.id, "Ada");
  techUserId = `${tag}-tech`;
  const client = await saveClient(admin, { name: "I18n Client", email: "", phone: "", notes: "" });
  assert.ok(client);
  const job = await createJob(admin, { clientId: client.id, title: "Kitchen visit", description: "Replace the faucet." });
  await prisma.job.update({ where: { id: job.id }, data: { assignedTechnicianId: techUserId, status: "SCHEDULED" } });
  jobId = job.id;
});

after(async () => {
  await prisma.job.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.client.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.user.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.$disconnect();
});

async function requireApp() {
  const health = await fetch("http://127.0.0.1:43123/api/health").catch(() => null);
  if (!health?.ok) assert.fail("The app must be running on port 43123 to verify technician language pages.");
}

async function techCookie() {
  return `${SESSION_COOKIE}=${await signSession(techUserId, "TECHNICIAN")}`;
}

function visible(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>/g, "")
    .replace(/\$ACTION_ID_[a-zA-Z0-9]+/g, "")
    .replace(/\$L?\d+/g, "");
}

describe("technician language preference", () => {
  it("keeps Spanish navigation and status labels in the dictionary", () => {
    assert.equal(normalizeLang("es"), "es");
    assert.equal(normalizeLang("fr"), "en");
    assert.deepEqual(
      navFor("TECHNICIAN", "es").map((item) => item.label),
      ["Hoy", "Agenda", "Trabajos", "Horas", "Soporte"],
    );
    assert.equal(messages("es").searchAssigned, "Buscar trabajos asignados...");
    assert.equal(statusText("es", "IN_PROGRESS", "In progress"), "En progreso");
    assert.equal(statusText("es", "SCHEDULED", "Scheduled"), "Programado");
    assert.equal(statusText("es", "COMPLETED", "Completed"), "Completado");
    assert.equal(statusText("en", "IN_PROGRESS", "In progress"), "In progress");
  });

  it("falls back to the original job text when OpenAI is not configured", async () => {
    if (!translationConfigured()) {
      assert.equal(await translatedOrNull("Replace the faucet.", "es"), null);
    }
  });

  it("persists a technician language switch to Spanish and back to English", async () => {
    await requireApp();
    const cookie = await techCookie();
    const toSpanish = await fetch("http://127.0.0.1:43123/api/account/language", {
      method: "PATCH",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ language: "es" }),
    });
    assert.equal(toSpanish.status, 200);
    const spanishUser = await prisma.user.findUnique({ where: { id: techUserId } });
    assert.equal(spanishUser?.preferredLanguage, "es");

    const toEnglish = await fetch("http://127.0.0.1:43123/api/account/language", {
      method: "PATCH",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ language: "en" }),
    });
    assert.equal(toEnglish.status, 200);
    const englishUser = await prisma.user.findUnique({ where: { id: techUserId } });
    assert.equal(englishUser?.preferredLanguage, "en");
  });

  it("renders Spanish technician pages and keeps pricing hidden", async () => {
    await requireApp();
    await prisma.user.update({ where: { id: techUserId }, data: { preferredLanguage: "es" } });
    const cookie = await techCookie();
    const pages: [string, string[]][] = [
      ["/dashboard", ["Hoy", "Visitas de hoy", "Buscar trabajos asignados...", "Cerrar sesión"]],
      ["/jobs", ["Mis trabajos", "Trabajos asignados a ti.", "Programado"]],
      [`/jobs/${jobId}`, ["Visitas", "Notas de campo", "Registrar llegada", "Agregar nota", "Fotos", "Registro de llegadas"]],
      ["/timesheets", ["Hojas de tiempo", "Semana anterior", "Esta semana", "Semana siguiente", "Persona", "Horas"]],
      ["/schedule", ["Agenda", "Anterior", "Día", "Semana"]],
      ["/settings", ["Soporte", "Envía una nota de soporte si necesitas ayuda con la app."]],
      ["/account", ["Cuenta", "Idioma"]],
    ];
    for (const [route, labels] of pages) {
      const response = await fetch(`http://127.0.0.1:43123${route}`, { headers: { cookie } });
      assert.equal(response.status, 200, `${route} should stay open for technicians`);
      const html = await response.text();
      for (const label of labels) assert.match(html, new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")), `${route} missing ${label}`);
      assert.doesNotMatch(html, /Worqtra plan/);
      assert.doesNotMatch(html, /hourlyCostCents/);
      assert.doesNotMatch(visible(html), /\$\d+\.\d{2}/);
    }

    await prisma.user.update({ where: { id: techUserId }, data: { preferredLanguage: "en" } });
    const english = await fetch("http://127.0.0.1:43123/dashboard", { headers: { cookie } });
    const englishHtml = await english.text();
    assert.match(englishHtml, /Today/);
    assert.match(englishHtml, /Today's visits/);
    assert.match(englishHtml, /Search assigned jobs\.\.\./);
    assert.doesNotMatch(visible(englishHtml), /\$\d+\.\d{2}/);
  });
});
