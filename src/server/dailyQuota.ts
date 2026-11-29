import { randomUUID } from "node:crypto";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

type Usage = { day: string; requests: number; prints: number };
type Counter = "requests" | "prints";
type Result = "reserved" | "limit" | "unavailable";

// One local backend process owns this ledger. Never store job IDs, prompts or audio.
export class DailyQuota {
  private last?: Usage;
  constructor(private directory?: string, private today = () => new Date().toISOString().slice(0, 10)) {}
  reserve(counter: Counter, configured = "10"): Result {
    if (!/^(?:0|[1-9]\d?)$/.test(configured)) return "unavailable";
    const day = this.today();
    const file = this.directory && join(this.directory, "demo-counts.json");
    try {
      let usage = this.last;
      if (file) {
        try { usage = JSON.parse(readFileSync(file, "utf8")); }
        catch (error) {
          if (!(error instanceof Error && "code" in error && error.code === "ENOENT" && !this.last))
            return "unavailable";
        }
      }
      if (usage !== undefined && (!usage || typeof usage.day !== "string" ||
          !/^\d{4}-\d{2}-\d{2}$/.test(usage.day) || usage.day > day ||
          ![usage.requests, usage.prints].every(n => Number.isSafeInteger(n) && n >= 0))) return "unavailable";
      if (!usage || usage.day < day) usage = { day, requests: 0, prints: 0 };
      if (usage[counter] >= Number(configured)) return "limit";
      const next = { ...usage, [counter]: usage[counter] + 1 };
      if (file) {
        const tmp = `${file}.${randomUUID()}`;
        writeFileSync(tmp, JSON.stringify(next), { mode: 0o600, flag: "wx" });
        renameSync(tmp, file);
      }
      this.last = next;
      return "reserved";
    } catch { return "unavailable"; }
  }
}
