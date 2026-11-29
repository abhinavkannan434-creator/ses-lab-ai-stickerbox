import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { DailyQuota } from "../src/server/dailyQuota";

it("preserves caps across restart and fails closed on clock reversal or corrupt state", () => {
  const dir = mkdtempSync(join(tmpdir(), "sticker-quota-test-"));
  try {
    let day = "2026-01-03";
    const ledger = () => new DailyQuota(dir, () => day);
    expect(ledger().reserve("requests", "1")).toBe("reserved");
    expect(ledger().reserve("requests", "1")).toBe("limit");
    expect(ledger().reserve("prints", "0")).toBe("limit");
    day = "2026-01-02";
    expect(ledger().reserve("requests")).toBe("unavailable");
    day = "2026-01-04";
    expect(ledger().reserve("requests", "1")).toBe("reserved");
    writeFileSync(join(dir, "demo-counts.json"), "invalid");
    expect(ledger().reserve("requests")).toBe("unavailable");
  } finally { rmSync(dir, { recursive: true }); }
});
