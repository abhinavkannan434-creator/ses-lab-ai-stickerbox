import { createHash } from "node:crypto";
import { geometry, labelPdf, sha256 } from "../src/imaging/raster";
import { parseCommission } from "../src/printing/config";
import { localCups } from "../src/printing/cups";
import { productionLedger } from "../src/printing/ledger";

async function main() {
  const [queue, deviceUri, media, dpi, width, height, margin] = process.argv.slice(2);
  if (process.platform !== "linux" || !process.getuid?.() || process.env.STICKERBOX_ADULT_CALIBRATION !== "one") {
    throw Error("Use the supervised hardware test command.");
  }
  const config = parseCommission({ queue, deviceUri, media, dpi: Number(dpi), commissioned: true,
    widthMm: Number(width), heightMm: Number(height), marginMm: Number(margin),
    threshold: 128, dither: false, maxDailyPrints: 1 });
  const size = geometry(config);
  const stride = Math.ceil(size.width / 8);
  const bits = Buffer.alloc(stride * size.height, 255);
  const px = (mm: number) => Math.round(mm * config.dpi / 25.4);
  const left = px(config.marginMm), top = left;
  const right = size.width - left - 1, bottom = size.height - top - 1;
  const ink = (x: number, y: number) => { bits[y * stride + (x >> 3)] &= ~(128 >> (x & 7)); };
  for (let y = top; y <= bottom; y++) {
    ink(left, y); ink(right, y);
  }
  for (let x = left; x <= right; x++) {
    ink(x, top); ink(x, bottom);
  }
  for (let mm = 0; left + px(mm) <= right; mm += 5) {
    for (let dy = 0; dy < px(mm % 10 === 0 ? 3 : 1.5); dy++) ink(left + px(mm), top + dy);
  }
  const pdf = labelPdf({bits, stride, width: size.width, height: size.height}, config);
  const day = new Date().toISOString().slice(0, 10);
  const key = createHash("sha256").update("calibrate:" + day + ":" + queue).digest("hex").slice(0, 32);
  const id = [key.slice(0,8), key.slice(8,12), key.slice(12,16), key.slice(16,20), key.slice(20)].join("-");
  const ledger = productionLedger();
  await localCups.ready(config);
  const reservation = ledger.reserve(id, queue, sha256(pdf), 1);
  try {
    const cupsId = await localCups.submit(config, id, pdf);
    ledger.update(reservation, "submitted", cupsId);
    console.log(`CUPS accepted ${queue}-${cupsId}. Adult job ID ${id}. Inspect and measure the printed border and 5 mm ticks.`);
  } catch {
    ledger.update(reservation, "unknown");
    throw Error("Calibration submission is uncertain. Inspect the queue and paper before any further action.");
  }
}
main().catch(error => {
  const message = error instanceof Error ? error.message : "Calibration failed";
  console.error(message); process.exitCode = 1;
});
