import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const root = process.cwd();
const svg = readFileSync(path.join(root, "public/worqtra-icon.svg"));
const navy = "#0E1C36";

function squareSvg(size, pad = 0) {
  const inner = size - pad * 2;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <rect width="${size}" height="${size}" fill="${navy}"/>
    <svg x="${pad}" y="${pad}" width="${inner}" height="${inner}" viewBox="0 0 512 512">${svg.toString().replace(/^<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "")}</svg>
  </svg>`);
}

async function png(size, { opaque = false, pad = 0 } = {}) {
  const input = opaque || pad ? squareSvg(size, pad) : svg;
  let image = sharp(input).resize(size, size);
  if (opaque) image = image.flatten({ background: navy });
  return image.png().toBuffer();
}

function ico(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  const entries = [];
  let offset = 6 + images.length * 16;
  for (const image of images) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(image.size === 256 ? 0 : image.size, 0);
    entry.writeUInt8(image.size === 256 ? 0 : image.size, 1);
    entry.writeUInt8(0, 2);
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(image.buffer.length, 8);
    entry.writeUInt32LE(offset, 12);
    entries.push(entry);
    offset += image.buffer.length;
  }
  return Buffer.concat([header, ...entries, ...images.map((image) => image.buffer)]);
}

const outputs = {
  "favicon-16.png": await png(16),
  "favicon-32.png": await png(32),
  "apple-touch-icon.png": await png(180, { opaque: true }),
  "icon-192.png": await png(192, { opaque: true }),
  "icon-512.png": await png(512, { opaque: true }),
  "icon-512-maskable.png": await png(512, { opaque: true, pad: 64 }),
};
outputs["favicon.ico"] = ico([
  { size: 16, buffer: outputs["favicon-16.png"] },
  { size: 32, buffer: outputs["favicon-32.png"] },
]);

const manifest = {
  name: "Worqtra",
  short_name: "Worqtra",
  description: "Estimates, scheduling, and books for home-service companies.",
  start_url: "/",
  display: "standalone",
  background_color: "#ffffff",
  theme_color: navy,
  icons: [
    { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
    { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    { src: "/icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ],
};

for (const dir of ["public", "marketing"]) {
  mkdirSync(path.join(root, dir), { recursive: true });
  for (const [name, buffer] of Object.entries(outputs)) {
    if (dir === "public" && name === "favicon.ico") continue;
    writeFileSync(path.join(root, dir, name), buffer);
  }
  writeFileSync(path.join(root, dir, "favicon.svg"), svg);
  if (dir === "marketing") {
    writeFileSync(path.join(root, dir, "icon.svg"), svg);
    writeFileSync(path.join(root, dir, "manifest.webmanifest"), `${JSON.stringify(manifest, null, 2)}\n`);
  }
}

writeFileSync(path.join(root, "src/app/favicon.ico"), outputs["favicon.ico"]);
writeFileSync(path.join(root, "src/app/icon.svg"), svg);
console.log("Generated Worqtra icons");
