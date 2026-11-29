import { constants, openSync, fstatSync, closeSync, readFileSync, lstatSync } from "node:fs";
import { geometry, type Label } from "../imaging/raster";

export interface Commission extends Label {
  commissioned: true; queue: string; media: string; deviceUri: string; maxDailyPrints: number;
}
export function parseCommission(v: Commission): Commission {
  if (!v || v.commissioned !== true || typeof v.queue !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/.test(v.queue) ||
      typeof v.media !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,95}$/.test(v.media) ||
      typeof v.deviceUri !== "string" || !/^usb:\/\/[!-~]{1,496}$/.test(v.deviceUri) ||
      !Number.isInteger(v.maxDailyPrints) || v.maxDailyPrints < 1 || v.maxDailyPrints > 50)
    throw new Error("not_commissioned");
  geometry(v);
  return v;
}
export function trustedDir(path: string, uid: number, privateDir = false) {
  const s = lstatSync(path);
  if (!s.isDirectory() || s.uid !== uid || (s.mode & (privateDir ? 0o077 : 0o022)))
    throw new Error("unsafe_directory");
}
export function configuration(): Commission {
  if (process.platform !== "linux" || !process.getuid?.()) throw new Error("unprivileged_linux_required");
  trustedDir("/etc", 0); trustedDir("/etc/ai-stickerbox", 0);
  const fd = openSync("/etc/ai-stickerbox/printer.json", constants.O_NOFOLLOW | constants.O_RDONLY | constants.O_NONBLOCK);
  try {
    const s = fstatSync(fd);
    if (!s.isFile() || s.uid !== 0 || (s.mode & 0o022) || s.size > 4096) throw new Error("not_commissioned");
    return parseCommission(JSON.parse(readFileSync(fd,"utf8")));
  } finally { closeSync(fd); }
}
export function enabledCap(c: Commission) {
  const e = process.env;
  if (e.PRINT_ENABLED !== "true" || e.AUTO_PRINT !== "false" || !/^(?:[1-9]|[1-4]\d|50)$/.test(e.MAX_DAILY_PRINTS ?? ""))
    throw new Error("printing_disabled");
  return Math.min(Number(e.MAX_DAILY_PRINTS), c.maxDailyPrints);
}
