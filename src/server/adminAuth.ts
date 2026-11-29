import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { closeSync, constants, fstatSync, openSync, readFileSync } from "node:fs";
import { Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";

const COOKIE = "stickerbox_adult";
const ttl = 5 * 60_000;
const recordPattern = /^s1:([a-f0-9]{32}):([a-f0-9]{64})$/;

function credential(): string | undefined {
  let fd: number | undefined;
  try {
    fd = openSync("/etc/ai-stickerbox/admin-pin", constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.uid !== 0 || (stat.mode & 0o777) !== 0o640 || stat.size !== 101) return;
    const record = readFileSync(fd, "ascii").trimEnd();
    return recordPattern.test(record) ? record : undefined;
  } catch {
    return undefined; // Missing, unreadable or unsafe credentials always lock admin mode.
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

export function createAdminRoutes(readRecord = credential, now = Date.now, onSessionEnd = () => {}) {
  const router = new Hono<{ Variables: { adultAuthorized: boolean; adultSessionValid: () => boolean } }>();
  let session: { token: string; expires: number; record: string } | undefined;
  let failures = 0, retryAt = 0, verifying = false;
  let expiry: NodeJS.Timeout | undefined;
  function endSession() {
    clearTimeout(expiry);
    session = undefined;
    onSessionEnd();
  }
  router.use("*", async (c, next) => {
    if (c.req.method !== "GET" && (c.req.header("origin") !== new URL(c.req.url).origin ||
        c.req.header("x-stickerbox-admin") !== "1")) {
      return c.json({ error: "same_origin_required" }, 403);
    }
    if (c.req.path === "/api/admin/login" && c.req.method === "POST") return next();
    if (session && (session.expires <= now() || readRecord() !== session.record)) endSession();
    if (!session ||
        getCookie(c, COOKIE) !== session.token) return c.json({ error: "adult_session_required" }, 401);
    const accepted = session;
    // Capture the exact authorized session, not a mutable boolean. Long-running
    // printer operations must recheck it immediately before physical dispatch.
    const valid = () => {
      if (session !== accepted) return false;
      if (accepted.expires <= now() || readRecord() !== accepted.record) {
        endSession();
        return false;
      }
      return true;
    };
    c.set("adultAuthorized", true);
    c.set("adultSessionValid", valid);
    await next();
  });
  router.post("/login", async (c) => {
    const record = readRecord(), parts = record?.match(recordPattern);
    if (!record || !parts) return c.json({ error: "admin_not_provisioned" }, 503);
    if (verifying || now() < retryAt) return c.json({ error: "try_later" }, 429);
    if (c.req.header("content-type") !== "text/plain" || !c.req.raw.body)
      return c.json({ error: "pin_required" }, 400);
    verifying = true;
    const reader = c.req.raw.body.getReader();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      void reader.cancel().catch(() => undefined);
    }, 3000);
    try {
      let pin = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value.length > 16 - pin.length) {
          await reader.cancel();
          return c.json({ error: "pin_required" }, 400);
        }
        pin += new TextDecoder().decode(value);
      }
      if (timedOut || !/^[0-9]{8,16}$/.test(pin)) return c.json({ error: "pin_required" }, 400);
      const digest = await new Promise<Buffer>((resolve, reject) =>
        scrypt(pin, Buffer.from(parts[1], "hex"), 32, { N: 32768, r: 8, p: 1, maxmem: 67108864 },
          (error, bytes) => error ? reject(error) : resolve(bytes)));
      if (!timingSafeEqual(digest, Buffer.from(parts[2], "hex")) || readRecord() !== record) {
        if (++failures >= 5) { retryAt = now() + ttl; failures = 0; }
        return c.json({ error: "incorrect_pin" }, 401);
      }
      failures = 0;
      endSession();
      session = { token: randomBytes(32).toString("hex"), expires: now() + ttl, record };
      expiry = setTimeout(endSession, ttl);
      expiry.unref();
      setCookie(c, COOKIE, session.token, { httpOnly: true, sameSite: "Strict", path: "/api/admin", maxAge: 300 });
      return c.json({ authorized: true, expiresInSeconds: 300 });
    } finally { clearTimeout(timer); reader.releaseLock(); verifying = false; }
  });
  router.get("/session", (c) => c.json({ authorized: true, cloud: "disabled", history: "off" }));
  router.post("/logout", (c) => {
    endSession();
    deleteCookie(c, COOKIE, { path: "/api/admin" });
    return c.json({ authorized: false });
  });
  return router;
}
