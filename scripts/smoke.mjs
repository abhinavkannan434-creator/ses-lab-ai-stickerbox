import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";

// Use a fresh loopback port and sanitized environment, never an installed instance.
const probe = createServer();
probe.listen(0, "127.0.0.1");
await once(probe, "listening");
const { port } = probe.address();
await new Promise((resolve) => probe.close(resolve));
const url = `http://127.0.0.1:${port}`;
const child = spawn(process.execPath, ["--import", "tsx", "src/server/main.ts"], {
  env: {
    PATH: process.env.PATH, ...(process.platform === "win32" && { SystemRoot: process.env.SystemRoot }),
    PORT: String(port), IMAGE_PROVIDER: "mock", ASR_PROVIDER: "unavailable",
    CLOUD_ENABLED: "false", ALLOW_PAID_APIS: "false", PRINT_ENABLED: "false",
    AUTO_PRINT: "false", HISTORY_ENABLED: "false",
  },
  stdio: ["ignore", "pipe", "inherit"],
});
const exited = once(child, "exit");
const get = (path) => fetch(new URL(path, url), { redirect: "error", signal: AbortSignal.timeout(2000) });
try {
  // Only test after *our* child reports that it bound the port.
  await Promise.race([
    once(child.stdout, "data"),
    exited.then(() => { throw Error("Server exited before startup"); }),
    sleep(15000, undefined, { ref: false }).then(() => { throw Error("Server startup timed out"); }),
  ]);
  const health = await get("/api/health");
  assert.equal(health.status, 200);
  const body = await health.json();
  assert.equal(body.imageProvider, "mock");
  assert.equal(body.printing.physicalOutput, false);
  const home = await get("/");
  assert.equal(home.status, 200);
  const script = (await home.text()).match(/<script\b[^>]*\bsrc="(\/assets\/[^"]+\.js)"/)?.[1];
  assert.ok(script, "Production index must reference a built JavaScript asset");
  const asset = await get(script);
  assert.equal(asset.status, 200);
  assert.match(asset.headers.get("content-type") ?? "", /javascript/);
  console.log("PASS: fresh loopback server, mock health, built kiosk page and JavaScript asset");
} finally {
  if (child.exitCode === null && child.signalCode === null) child.kill();
  await exited;
}
