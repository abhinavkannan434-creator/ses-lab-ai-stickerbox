// Developer-only. Use sharp 0.35.5 with librsvg 2.63.2. Inspect the resulting
// art and hashes before changing either approval manifest. No runtime rendering.
const fs = require("node:fs/promises");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { gzipSync } = require("node:zlib");
const sharp = require("sharp");

async function build() {
  for (const name of ["balloon", "sailboat", "snail"]) {
    const svg = await fs.readFile(path.join(__dirname, "../../assets/fixtures", name + ".svg"), "utf8");
    const bytes = Buffer.from(svg.replace(/\r\n/g, "\n"));
    const gray = await sharp(bytes).flatten({background: "white"}).greyscale().raw().toBuffer();
    if (gray.length !== 640 * 640) throw new Error("Expected a 640 × 640 grayscale master");
    const digest = bytes => createHash("sha256").update(bytes).digest("hex");
    const source = digest(bytes);
    await fs.writeFile(path.join(__dirname, "masters", source + ".gray.gz"), gzipSync(gray));
    console.log(name, source, digest(gray));
  }
}
build().catch(error => { console.error(error.message); process.exitCode = 1; });
