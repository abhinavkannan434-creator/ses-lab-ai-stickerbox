import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

const serverCli = resolve("node_modules/tsx/dist/cli.mjs");
const viteCli = resolve("node_modules/vite/bin/vite.js");
if (!existsSync(serverCli) || !existsSync(viteCli)) {
  throw new Error("Development dependencies are missing; run npm install first.");
}

const children: ChildProcess[] = [
  spawn(process.execPath, [serverCli, "src/server/main.ts"], { stdio: "inherit" }),
  spawn(process.execPath, [viteCli, "--host", "127.0.0.1"], { stdio: "inherit" }),
];

let stopping = false;
function stop(exitCode: number): void {
  if (stopping) return;
  stopping = true;
  process.exitCode = exitCode;
  for (const child of children) {
    if (child.exitCode === null && !child.killed) child.kill("SIGTERM");
  }
}

for (const child of children) {
  child.on("error", () => {
    console.error("A local development process failed to start.");
    stop(1);
  });
  child.on("close", (code) => {
    if (!stopping) stop(code ?? 1);
  });
}

process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
