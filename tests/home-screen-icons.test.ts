import "dotenv/config";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import { companyIconMetadata, companyInitials, renderCompanyIcon } from "../src/lib/company-icons";
import { saveUpload } from "../src/lib/storage";

const tag = `icons-${Date.now()}`;
const companyIds: string[] = [];
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

function pngSize(buffer: Buffer) {
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20), colorType: buffer[25] };
}

let logoCompanyId = "";
let plainCompanyId = "";
let portalToken = "";
let estimateToken = "";

before(async () => {
  const passwordHash = await hash("icon-test", 4);
  const logoCompany = await prisma.company.create({
    data: {
      name: `Logo Brand ${tag}`,
      slug: `logo-brand-${tag}`,
      email: `logo@${tag}.test`,
      brandColor: "#9a3412",
      subscriptionStatus: "ACTIVE",
    },
  });
  const plainCompany = await prisma.company.create({
    data: {
      name: `Plain Brand ${tag}`,
      slug: `plain-brand-${tag}`,
      email: `plain@${tag}.test`,
      brandColor: "#1d4ed8",
      subscriptionStatus: "ACTIVE",
    },
  });
  companyIds.push(logoCompany.id, plainCompany.id);
  logoCompanyId = logoCompany.id;
  plainCompanyId = plainCompany.id;
  const logoPath = await saveUpload(logoCompany.id, new File([png], "logo.png", { type: "image/png" }), {
    prefix: "logo",
    maxBytes: 1_000_000,
    allowed: ["image/png"],
  });
  await prisma.company.update({ where: { id: logoCompany.id }, data: { logoPath } });
  const admin = await prisma.user.create({
    data: { companyId: logoCompany.id, name: "Icon Admin", email: `admin@${tag}.test`, passwordHash, role: "ADMIN" },
  });
  const client = await prisma.client.create({
    data: { companyId: logoCompany.id, name: "Pat Client", email: `pat@${tag}.test`, portalToken: `portal-${tag}` },
  });
  portalToken = client.portalToken;
  const estimate = await prisma.estimate.create({
    data: {
      companyId: logoCompany.id,
      clientId: client.id,
      number: "Q-ICON",
      title: "Icon quote",
      status: "SENT",
      publicToken: `estimate-${tag}`,
      issueDate: new Date(),
      subtotalCents: 1000,
      taxCents: 0,
      totalCents: 1000,
      createdById: admin.id,
    },
  });
  estimateToken = estimate.publicToken!;
});

after(async () => {
  await prisma.estimate.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.client.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.user.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.$disconnect();
});

describe("home screen icons", () => {
  it("ships opaque Worqtra apple and manifest icons", () => {
    const apple = readFileSync(path.join(process.cwd(), "public/apple-touch-icon.png"));
    const marketing = readFileSync(path.join(process.cwd(), "marketing/apple-touch-icon.png"));
    assert.deepEqual(pngSize(apple), { width: 180, height: 180, colorType: 2 });
    assert.deepEqual(pngSize(marketing), { width: 180, height: 180, colorType: 2 });
    const manifest = JSON.parse(readFileSync(path.join(process.cwd(), "marketing/manifest.webmanifest"), "utf8"));
    assert.equal(manifest.name, "Worqtra");
    assert.equal(manifest.short_name, "Worqtra");
    assert.equal(manifest.theme_color, "#0E1C36");
    assert.equal(manifest.background_color, "#ffffff");
    assert.equal(manifest.icons.some((icon: { sizes: string; purpose?: string }) => icon.sizes === "192x192"), true);
    assert.equal(manifest.icons.some((icon: { sizes: string; purpose?: string }) => icon.sizes === "512x512" && icon.purpose === "maskable"), true);
    const html = readFileSync(path.join(process.cwd(), "marketing/index.html"), "utf8");
    assert.match(html, /apple-touch-icon/);
    assert.match(html, /apple-mobile-web-app-title" content="Worqtra"/);
  });

  it("renders company logos and initials without a platform mark", async () => {
    assert.equal(companyInitials("Line Remodeling LLC"), "LR");
    const logoCompany = await prisma.company.findUniqueOrThrow({ where: { id: logoCompanyId } });
    const plainCompany = await prisma.company.findUniqueOrThrow({ where: { id: plainCompanyId } });
    const logoIcon = await renderCompanyIcon(logoCompany, 180);
    const initialsIcon = await renderCompanyIcon(plainCompany, 180);
    assert.deepEqual(pngSize(logoIcon), { width: 180, height: 180, colorType: 2 });
    assert.deepEqual(pngSize(initialsIcon), { width: 180, height: 180, colorType: 2 });
    const meta = companyIconMetadata(logoCompany);
    assert.equal(meta.appleWebApp.title, logoCompany.name);
    assert.match(JSON.stringify(meta), new RegExp(logoCompany.id));
    assert.doesNotMatch(JSON.stringify(meta), /worqtra/i);
  });

  it("serves Worqtra icons on the app and company icons on portal pages", async () => {
    const health = await fetch("http://127.0.0.1:43123/api/health").catch(() => null);
    if (!health?.ok) assert.fail("The app must be running on port 43123 to verify icons.");
    for (const url of ["/favicon.ico", "/favicon-16.png", "/favicon-32.png", "/icon.svg", "/apple-touch-icon.png", "/manifest.webmanifest", "/icon-192.png", "/icon-512.png", "/icon-512-maskable.png"]) {
      const response = await fetch(`http://127.0.0.1:43123${url}`);
      assert.equal(response.ok, true, url);
    }
    const manifest = await (await fetch("http://127.0.0.1:43123/manifest.webmanifest")).json();
    assert.equal(manifest.name, "Worqtra");
    const apple = Buffer.from(await (await fetch("http://127.0.0.1:43123/apple-touch-icon.png")).arrayBuffer());
    assert.equal(pngSize(apple).colorType, 2);

    const portal = await fetch(`http://127.0.0.1:43123/portal/${portalToken}`);
    const portalHtml = await portal.text();
    assert.match(portalHtml, new RegExp(`/api/p/icon/${logoCompanyId}/180`));
    assert.match(portalHtml, new RegExp(`/api/p/manifest/${logoCompanyId}`));
    assert.doesNotMatch(portalHtml, /apple-touch-icon\.png/);
    assert.doesNotMatch(portalHtml, /worqtra-icon|\/icon\.svg|\/manifest\.webmanifest/);
    assert.doesNotMatch(portalHtml, /href="\/favicon\.ico"/);
    assert.doesNotMatch(portalHtml, /apple-touch-icon\.png/);

    const estimate = await fetch(`http://127.0.0.1:43123/p/e/${estimateToken}`);
    const estimateHtml = await estimate.text();
    assert.match(estimateHtml, new RegExp(`/api/p/icon/${logoCompanyId}/180`));
    assert.doesNotMatch(estimateHtml, /worqtra/i);

    const companyManifest = await (await fetch(`http://127.0.0.1:43123/api/p/manifest/${logoCompanyId}`)).json();
    assert.equal(companyManifest.name, `Logo Brand ${tag}`);
    const icon = await fetch(`http://127.0.0.1:43123/api/p/icon/${plainCompanyId}/180`);
    assert.equal(icon.ok, true);
    assert.equal(icon.headers.get("content-type"), "image/png");
  });
});
