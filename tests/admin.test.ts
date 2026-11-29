import { randomBytes, randomInt, scryptSync } from "node:crypto";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { createAdminRoutes } from "../src/server/adminAuth";

const pin = String(randomInt(10000000, 99999999));
const salt = randomBytes(16);
const digest = scryptSync(pin, salt, 32, { N: 32768, r: 8, p: 1, maxmem: 67108864 });
const record = `s1:${salt.toString("hex")}:${digest.toString("hex")}`;
const origin = "http://localhost";
function setup(initial: string | undefined) {
  let time = 0, current = initial;
  const app = new Hono();
  app.route("/api/admin", createAdminRoutes(() => current, () => time));
  const send = (path: string, method: string, data?: string, cookie = "", site = origin) =>
    app.request(`${origin}/api/admin/${path}`, { method, body: data,
      headers: { origin: site, cookie, "content-type": "text/plain", "x-stickerbox-admin": "1" } });
  return { send, rotate: () => { current = undefined; }, advance: () => { time += 300001; } };
}
describe("adult sessions", () => {
  it("fails closed without provisioning or a matching origin", async () => {
    const { send } = setup(undefined);
    expect((await send("login", "POST", pin)).status).toBe(503);
    expect((await send("login", "POST", pin, "", "https://example.test")).status).toBe(403);
    expect((await send("session", "GET")).status).toBe(401);
  });
  for (const reason of ["timeout", "rotation", "logout"]) {
    it(`revokes a valid cookie on ${reason}`, async () => {
      const { send, rotate, advance } = setup(record);
      const r = await send("login", "POST", pin);
      expect(r.status).toBe(200);
      const header = r.headers.get("set-cookie") ?? "";
      expect(header).toMatch(/HttpOnly/i);
      const cookie = header.split(";")[0];
      expect((await send("session", "GET", undefined, cookie)).status).toBe(200);
      if (reason === "rotation") rotate();
      else if (reason === "timeout") advance();
      else expect((await send("logout", "POST", undefined, cookie)).status).toBe(200);
      expect((await send("session", "GET", undefined, cookie)).status).toBe(401);
    });
  }
  it("throttles failed attempts independently of client identity", async () => {
    const { send, advance } = setup(record);
    for (let i = 0; i < 5; i++) expect((await send("login", "POST", "0".repeat(8))).status).toBe(401);
    expect((await send("login", "POST", pin)).status).toBe(429);
    advance();
    expect((await send("login", "POST", pin)).status).toBe(200);
  });
});
