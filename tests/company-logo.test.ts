import "dotenv/config";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import { renderToStaticMarkup } from "react-dom/server";
import { CompanyBrandMark } from "../src/components/company-brand-mark";
import { prisma } from "../src/lib/db";
import { AuthError, type Viewer } from "../src/lib/guards";
import { companyLogoSrc, resolveUpload } from "../src/lib/storage";
import { GET as getPublicLogo } from "../src/app/api/p/logo/[companyId]/route";
import { saveCompanyLogo } from "../src/server/settings";

const tag = `logo-${Date.now()}`;
const companyName = `Logo Co ${tag}`;
const companyIds: string[] = [];
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

function viewer(userId: string, role: Viewer["role"], companyId: string, name: string): Viewer {
  return { userId, role, companyId, name, email: `${name}@${tag}.test` };
}

function logoFile(name: string) {
  return new File([png], name, { type: "image/png" });
}

let admin: Viewer;
let manager: Viewer;
let tech: Viewer;
let companyId = "";

before(async () => {
  const passwordHash = await hash("logo-test", 4);
  const company = await prisma.company.create({
    data: { name: companyName, slug: `logo-${tag}`, email: `office@${tag}.test`, subscriptionStatus: "ACTIVE" },
  });
  companyId = company.id;
  companyIds.push(company.id);
  await prisma.user.createMany({
    data: [
      { id: `${tag}-admin`, companyId, name: "Ada", email: `ada@${tag}.test`, passwordHash, role: "ADMIN" },
      { id: `${tag}-manager`, companyId, name: "Mo", email: `mo@${tag}.test`, passwordHash, role: "MANAGER" },
      { id: `${tag}-tech`, companyId, name: "Ty", email: `ty@${tag}.test`, passwordHash, role: "TECHNICIAN" },
    ],
  });
  admin = viewer(`${tag}-admin`, "ADMIN", companyId, "Ada");
  manager = viewer(`${tag}-manager`, "MANAGER", companyId, "Mo");
  tech = viewer(`${tag}-tech`, "TECHNICIAN", companyId, "Ty");
});

after(async () => {
  const company = await prisma.company.findUnique({ where: { id: companyId } });
  if (company?.logoPath) {
    const full = resolveUpload(company.logoPath);
    if (full) {
      const { rmSync } = await import("node:fs");
      rmSync(full, { force: true });
    }
  }
  await prisma.user.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.$disconnect();
});

describe("company logo branding", () => {
  it("renders the company name when no logo is set", () => {
    const html = renderToStaticMarkup(
      CompanyBrandMark({
        companyName,
        logoUrl: null,
        nameClassName: "font-serif text-2xl",
        logoClassName: "h-12 w-auto",
      }),
    );
    assert.match(html, new RegExp(companyName));
    assert.doesNotMatch(html, /<img /);
    assert.doesNotMatch(html, /worqtra/i);
  });

  it("renders only the logo image in the brand header when a logo is set", () => {
    const html = renderToStaticMarkup(
      CompanyBrandMark({
        companyName,
        logoUrl: `/api/p/logo/${companyId || "co"}?v=logo.png`,
        nameClassName: "font-serif text-2xl",
        logoClassName: "h-12 w-auto object-contain",
      }),
    );
    assert.match(html, /<img /);
    assert.match(html, new RegExp(`alt="${companyName}"`));
    assert.match(html, /object-contain/);
    assert.doesNotMatch(html, new RegExp(`>${companyName}<`));
    assert.doesNotMatch(html, /worqtra/i);

    const shell = readFileSync(path.join(process.cwd(), "src/components/portal-shell.tsx"), "utf8");
    assert.equal([...shell.matchAll(/<CompanyBrandMark/g)].length, 2);
    assert.match(shell, /logoUrl=\{logoUrl\}/);
  });

  it("lets an admin and manager upload, replace, and remove the logo, and serves it publicly", async () => {
    await assert.rejects(() => saveCompanyLogo(tech, logoFile("nope.png")), AuthError);

    const uploaded = await saveCompanyLogo(admin, logoFile("first.png"));
    assert.ok(uploaded.logoPath);
    assert.ok(resolveUpload(uploaded.logoPath));
    const firstPath = uploaded.logoPath;

    const replaced = await saveCompanyLogo(manager, logoFile("second.png"));
    assert.ok(replaced.logoPath);
    assert.notEqual(replaced.logoPath, firstPath);
    assert.equal(resolveUpload(firstPath!), null);
    assert.ok(resolveUpload(replaced.logoPath));

    const src = companyLogoSrc(replaced);
    assert.ok(src?.startsWith(`/api/p/logo/${companyId}`));

    const publicLogo = await getPublicLogo(new Request(`http://portal.test${src}`), {
      params: Promise.resolve({ companyId }),
    });
    assert.equal(publicLogo.status, 200);
    assert.equal(publicLogo.headers.get("Content-Type"), "image/png");
    assert.equal(Buffer.from(await publicLogo.arrayBuffer()).equals(png), true);

    const staffFiles = readFileSync(path.join(process.cwd(), "src/app/api/files/[companyId]/[file]/route.ts"), "utf8");
    assert.match(staffFiles, /getViewer/);
    assert.match(staffFiles, /viewer\.companyId !== companyId/);

    const removed = await saveCompanyLogo(manager, null, true);
    assert.equal(removed.logoPath, null);
    assert.equal(companyLogoSrc(removed), null);
    const missing = await getPublicLogo(new Request(`http://portal.test/api/p/logo/${companyId}`), {
      params: Promise.resolve({ companyId }),
    });
    assert.equal(missing.status, 404);
  });
});
