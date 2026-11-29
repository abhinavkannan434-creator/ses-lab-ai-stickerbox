import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { deflateSync, gunzipSync } from "node:zlib";

export interface Label {
  widthMm: number; heightMm: number; marginMm: number; dpi: number;
  threshold: number; dither: boolean;
}
export const sha256 = (b: Uint8Array | string) => createHash("sha256").update(b).digest("hex");
const masters: Record<string, string> = {
  "6ac629033a0d98d948c49865b4b8859cd6c6f1344c250500b011df7704fa7ace": "eb1c4515b41dd18e5d526d60d827c101c16d88b19c281165b68d6cadb1c46b72",
  "f715102c3ee01190e273b314603b7de4c3222a004c4b00c83edb522da33d082d": "99aec7e37399c132859f64ab7a3554dc72af9245876e9f8b4695c1698b237e77",
  "3781dce2283cf509cb1615b0ae2eaee0ce9451745d55d1165baaac140b7ddc22": "17fe0fe1feb6601c8926b81724b277b3d21247c3dae0a1bfa5faaea47b3f55e0",
  c110fb9afb30b60ccd7092027d32aa1f8600245331c150bcf34693d52485bd76: "d5137b8eaee9305c29fb2eb85f276bfc83e17a2243bdecdebcf8c0d071197be1",
  ebb705511fdd457df05d239c9344e3bebbbc784e682253a3076db69208a3c26d: "cb1a007a4a1264a2c94b6354a0bbac633279ac650e729eaa3b2d8153679d6e3b",
  "8cf70e5197e5b5310983ab9d3835bbba35772058af8ee83b65e3f1d5007943c9": "301d5e5d3755b0904e8b00f5f44f33336a299aba2cef838a91d728ab118799b5",
  "32902af83844cbbc00a0c3552d24601c7d600cf9e2e8dd81607ca13ebdfeacbc": "99bc0a2fe4b5eb17cc0a6ae2587eeddc57afe7eae101cb2b37fcb9273d5fbb3f",
  "438dd075701a30958eeb16d97fd081a9cdcd8d843b26b3c970c34c4848c4aaf1": "5a2346fa9afe8530d995be73cab0286f6823c6bb48bff38609d2232f310d6dd4",
  "5c43e6b5cbd49ac126714283b2e89a9402d90ab407382b176c5e66a98abd0fc3": "73978dcb536c835e2d7b9c6fedd53e172eaa3894e96bdd0b44cce13c202ee363",
};

export function geometry(s: Label) {
  const valid = (n: number, low: number, high: number) => Number.isFinite(n) && n >= low && n <= high;
  if (!valid(s.widthMm, 15, 160) || !valid(s.heightMm, 15, 160) ||
      !valid(s.marginMm, 1, 16) || !valid(s.dpi, 100, 600) || !Number.isInteger(s.dpi) ||
      !Number.isInteger(s.threshold) || !valid(s.threshold, 32, 240) || typeof s.dither !== "boolean")
    throw new Error("invalid_geometry");
  const px = (mm: number) => Math.round(mm * s.dpi / 25.4);
  const width = px(s.widthMm), height = px(s.heightMm), side = Math.min(width, height) - 2 * px(s.marginMm);
  if (side < 32 || Math.max(width, height) > 2048 || width * height > 3_000_000) throw new Error("invalid_geometry");
  return { width, height, side };
}
export function renderLabel(bytes: Buffer, s: Label) {
  if (bytes.length > 8192) throw new Error("not_reviewed");
  const hash = sha256(bytes);
  if (!masters[hash]) throw new Error("not_reviewed");
  const file = new URL(`./masters/${hash}.gray.gz`, import.meta.url);
  if (statSync(file).size > 20000) throw new Error("invalid_master");
  const master = gunzipSync(readFileSync(file), { maxOutputLength: 640 * 640 });
  if (master.length !== 640 * 640 || sha256(master) !== masters[hash]) throw new Error("invalid_master");
  return renderGrayMaster(master,s);
}

// Low-level rasterizer only; callers MUST establish approval before any release.
// This also permits isolated research on synthetic and quarantined images.
export function renderGrayMaster(master: Buffer, s: Label) {
  const { width, height, side } = geometry(s);
  if (master.length !== 640 * 640) throw new Error("invalid_master");
  const stride = Math.ceil(width / 8), bits = Buffer.alloc(stride * height, 255);
  const left = Math.floor((width - side) / 2), top = Math.floor((height - side) / 2);
  const bayer = [0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
  let ink = 0;
  for (let y = 0; y < side; y++) {
    const row = Math.floor((y + 0.5) * 640 / side) * 640;
    for (let x = 0; x < side; x++) {
      const tone = master[row + Math.floor((x + 0.5) * 640 / side)];
      const threshold = s.threshold + (s.dither ? (bayer[(y % 4) * 4 + x % 4] - 7.5) * 4 : 0);
      if (tone < Math.max(1, Math.min(254, threshold))) {
        bits[(top + y) * stride + ((left + x) >> 3)] &= ~(128 >> ((left + x) & 7));
        ink++;
      }
    }
  }
  if (ink < 10 || ink > side * side / 2) throw new Error("invalid_ink_coverage");
  return { bits, width, height, stride };
}

type Raster = ReturnType<typeof renderLabel>;
function chunk(type: string, data: Buffer) {
  const t = Buffer.from(type), n = Buffer.alloc(4), crc = Buffer.alloc(4);
  n.writeUInt32BE(data.length);
  let c = -1;
  for (const byte of Buffer.concat([t, data])) {
    c ^= byte;
    for (let i = 0; i < 8; i++) c = (c >>> 1) ^ ((c & 1) ? 0xedb88320 : 0);
  }
  crc.writeUInt32BE((~c) >>> 0);
  return Buffer.concat([n,t,data,crc]);
}
export function png(r: Raster) {
  const hdr = Buffer.alloc(13), rows = Buffer.alloc((r.stride + 1) * r.height);
  hdr.writeUInt32BE(r.width); hdr.writeUInt32BE(r.height, 4); hdr[8] = 1;
  for (let y = 0; y < r.height; y++)
    r.bits.copy(rows, y * (r.stride + 1) + 1, y * r.stride, (y + 1) * r.stride);
  return Buffer.concat([Buffer.from("89504e470d0a1a0a","hex"),chunk("IHDR",hdr),chunk("IDAT",deflateSync(rows)),chunk("IEND",Buffer.alloc(0))]);
}

// One page, one non-interpolated 1-bit image, exact stock size. No active content or fonts.
export function labelPdf(r: Raster, s: Label) {
  const w = (s.widthMm * 72 / 25.4).toFixed(4), h = (s.heightMm * 72 / 25.4).toFixed(4);
  const image = deflateSync(r.bits);
  const commands = `q ${w} 0 0 ${h} 0 0 cm /Im Do Q\n`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im 4 0 R >> >> /Contents 5 0 R >>`,
    Buffer.concat([Buffer.from(`<< /Type /XObject /Subtype /Image /Width ${r.width} /Height ${r.height} /ColorSpace /DeviceGray /BitsPerComponent 1 /Interpolate false /Filter /FlateDecode /Length ${image.length} >>\nstream\n`),image,Buffer.from("\nendstream")]),
    `<< /Length ${commands.length} >>\nstream\n${commands}endstream`,
  ];
  const parts = [Buffer.from("%PDF-1.4\n")], offsets = [0];
  let pos = parts[0].length;
  objects.forEach((v, i) => {
    offsets.push(pos);
    const part = Buffer.concat([Buffer.from(`${i+1} 0 obj\n`),typeof v === "string" ? Buffer.from(v) : v,Buffer.from("\nendobj\n")]);
    parts.push(part); pos += part.length;
  });
  parts.push(Buffer.from(`xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map(n=>`${String(n).padStart(10,"0")} 00000 n \n`).join("")}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${pos}\n%%EOF\n`));
  return Buffer.concat(parts);
}
