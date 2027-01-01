import { spawn } from "child_process";
import fs from "fs";
import path from "path";
import { createGzip } from "zlib";
import { pipeline } from "stream/promises";
import { prisma } from "@/lib/db";
import { uploadsRoot } from "@/lib/storage";
import { todayKey } from "@/lib/dates";

export function backupsDir() {
  return path.join(uploadsRoot(), "backups");
}

function chicagoWeekday(now = new Date()) {
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", weekday: "short" }).format(now);
}

export async function listBackups() {
  const dir = backupsDir();
  await fs.promises.mkdir(dir, { recursive: true });
  const names = (await fs.promises.readdir(dir)).filter((name) => name.endsWith(".sql.gz")).sort().reverse();
  const files = [];
  for (const name of names.slice(0, 40)) {
    const stat = await fs.promises.stat(path.join(dir, name));
    files.push({ name, bytes: stat.size, modifiedAt: stat.mtime });
  }
  const last = await prisma.backupRun.findFirst({ orderBy: { startedAt: "desc" } });
  return { files, last };
}

async function pruneBackups() {
  const dir = backupsDir();
  const names = (await fs.promises.readdir(dir)).filter((name) => name.endsWith(".sql.gz")).sort();
  const daily = names.filter((name) => name.includes("-daily-"));
  const weekly = names.filter((name) => name.includes("-weekly-"));
  for (const name of daily.slice(0, Math.max(0, daily.length - 7))) {
    await fs.promises.unlink(path.join(dir, name));
  }
  for (const name of weekly.slice(0, Math.max(0, weekly.length - 4))) {
    await fs.promises.unlink(path.join(dir, name));
  }
}

export async function runDatabaseBackup(force = false) {
  const dir = backupsDir();
  await fs.promises.mkdir(dir, { recursive: true });
  const today = todayKey();
  const existing = await prisma.backupRun.findFirst({
    where: { ok: true, filename: { contains: today } },
    orderBy: { startedAt: "desc" },
  });
  if (existing && !force) return existing;
  const weekly = chicagoWeekday() === "Sun";
  const filename = `worqtra-${weekly ? "weekly" : "daily"}-${today}.sql.gz`;
  const target = path.join(dir, filename);
  const run = await prisma.backupRun.create({ data: { filename, kind: weekly ? "weekly" : "daily" } });
  const url = process.env.DATABASE_URL;
  if (!url) {
    await prisma.backupRun.update({ where: { id: run.id }, data: { ok: false, error: "DATABASE_URL is not set.", finishedAt: new Date() } });
    throw new Error("DATABASE_URL is not set.");
  }
  try {
    const dump = spawn("pg_dump", ["--no-owner", "--no-acl", "--format=plain", url], { stdio: ["ignore", "pipe", "pipe"] });
    const gzip = createGzip();
    const output = fs.createWriteStream(target);
    let stderr = "";
    dump.stderr.on("data", (chunk) => {
      stderr += String(chunk).slice(0, 500);
    });
    const finished = new Promise<void>((resolve, reject) => {
      dump.on("error", reject);
      dump.on("close", (code) => (code === 0 ? resolve() : reject(new Error(stderr || `pg_dump exited ${code}`))));
    });
    await Promise.all([pipeline(dump.stdout, gzip, output), finished]);
    const stat = await fs.promises.stat(target);
    await pruneBackups();
    return prisma.backupRun.update({
      where: { id: run.id },
      data: { ok: true, bytes: stat.size, finishedAt: new Date(), error: "" },
    });
  } catch (error) {
    await fs.promises.unlink(target).catch(() => undefined);
    const message = error instanceof Error ? error.message : "Backup failed.";
    await prisma.backupRun.update({ where: { id: run.id }, data: { ok: false, error: message.slice(0, 500), finishedAt: new Date() } });
    throw error;
  }
}

export function backupFilePath(name: string) {
  if (!/^worqtra-(daily|weekly)-\d{4}-\d{2}-\d{2}\.sql\.gz$/.test(name)) return null;
  const full = path.join(backupsDir(), name);
  if (!full.startsWith(backupsDir())) return null;
  return full;
}
