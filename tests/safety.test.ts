import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { readApprovedFixture, resolveSafeIntent, reviewedFixtures } from "../src/safety/fixtures";

describe("offline intent and fixture gate", () => {
  it("only resolves exact reviewed English and German demo intents", () => {
    expect(resolveSafeIntent("  A CAT  ", "en")).toMatchObject({ ok: true, fixture: { id: "cat" } });
    expect(resolveSafeIntent("eine Blume", "de")).toMatchObject({ ok: true, fixture: { id: "flower" } });
    expect(resolveSafeIntent("a friendly robot", "en")).toMatchObject({ ok: true, fixture: { id: "robot" } });
  });

  it.each([
    ["make me a cat with a knife", "en"],
    ["eine Katze und eine Waffe", "de"],
    ["cat my email is child@example.test", "en"],
    ["a cat at 123 Main Street", "en"],
    ["a unicorn", "en"],
    ["regenbogen und roboter", "de"],
    ["a cat https://example.test", "en"],
  ] as const)("fails closed for unsupported or unsafe input: %s", (prompt, lang) => {
    expect(resolveSafeIntent(prompt, lang).ok).toBe(false);
  });

  it("rejects empty and oversized input", () => {
    expect(resolveSafeIntent("", "en")).toMatchObject({ ok: false, reason: "invalid" });
    expect(resolveSafeIntent("a".repeat(121), "en")).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("approves only manifest entries with matching content hashes", () => {
    for (const fixture of reviewedFixtures) {
      const bytes = readApprovedFixture(fixture.id);
      expect(bytes).toBeDefined();
      expect(createHash("sha256").update(bytes!.toString("utf8").replace(/\r\n/g, "\n")).digest("hex")).toBe(fixture.sha256);
    }
    expect(readApprovedFixture("../index.html")).toBeUndefined();
  });
});
