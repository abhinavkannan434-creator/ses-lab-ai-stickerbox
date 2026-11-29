import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export interface ReviewedFixture {
  id: string;
  file: string;
  sha256: string;
  title: Record<"en" | "de", string>;
  phrases: Record<"en" | "de", readonly string[]>;
  category: string;
  review: "explicit-reviewed-demo-only";
}

// Only these exact, intentionally narrow intents can select a local image.
// The digest is checked against the actual bytes before any preview or print.
export const reviewedFixtures: readonly ReviewedFixture[] = [
  {
    id: "apple",
    file: "apple.svg",
    sha256: "c110fb9afb30b60ccd7092027d32aa1f8600245331c150bcf34693d52485bd76",
    title: { en: "Happy apple", de: "Fröhlicher Apfel" },
    phrases: { en: ["apple", "an apple", "happy apple"], de: ["apfel", "ein apfel", "fröhlicher apfel"] },
    category: "educational-object",
    review: "explicit-reviewed-demo-only",
  },
  {
    id: "cat",
    file: "cat.svg",
    sha256: "ebb705511fdd457df05d239c9344e3bebbbc784e682253a3076db69208a3c26d",
    title: { en: "Friendly cat", de: "Freundliche Katze" },
    phrases: { en: ["cat", "a cat", "kitty", "a friendly cat"], de: ["katze", "eine katze", "kätzchen", "eine freundliche katze"] },
    category: "animal",
    review: "explicit-reviewed-demo-only",
  },
  {
    id: "flower",
    file: "flower.svg",
    sha256: "8cf70e5197e5b5310983ab9d3835bbba35772058af8ee83b65e3f1d5007943c9",
    title: { en: "Flower", de: "Blume" },
    phrases: { en: ["flower", "a flower"], de: ["blume", "eine blume"] },
    category: "nature",
    review: "explicit-reviewed-demo-only",
  },
  {
    id: "rainbow",
    file: "rainbow.svg",
    sha256: "32902af83844cbbc00a0c3552d24601c7d600cf9e2e8dd81607ca13ebdfeacbc",
    title: { en: "Rainbow", de: "Regenbogen" },
    phrases: { en: ["rainbow", "a rainbow"], de: ["regenbogen", "ein regenbogen"] },
    category: "nature",
    review: "explicit-reviewed-demo-only",
  },
  {
    id: "robot",
    file: "robot.svg",
    sha256: "438dd075701a30958eeb16d97fd081a9cdcd8d843b26b3c970c34c4848c4aaf1",
    title: { en: "Friendly robot", de: "Freundlicher Roboter" },
    phrases: { en: ["robot", "a friendly robot"], de: ["roboter", "ein freundlicher roboter"] },
    category: "friendly-fantasy",
    review: "explicit-reviewed-demo-only",
  },
  {
    id: "star",
    file: "star.svg",
    sha256: "5c43e6b5cbd49ac126714283b2e89a9402d90ab407382b176c5e66a98abd0fc3",
    title: { en: "Shining star", de: "Leuchtender Stern" },
    phrases: { en: ["star", "a star"], de: ["stern", "ein stern"] },
    category: "nature",
    review: "explicit-reviewed-demo-only",
  },
  {
    id: "snail", file: "snail.svg",
    sha256: "3781dce2283cf509cb1615b0ae2eaee0ce9451745d55d1165baaac140b7ddc22",
    title: { en: "Garden snail", de: "Gartenschnecke" },
    phrases: { en: ["snail", "a snail", "garden snail"], de: ["schnecke", "eine schnecke", "gartenschnecke"] },
    category: "animal", review: "explicit-reviewed-demo-only",
  },
  {
    id: "sailboat", file: "sailboat.svg",
    sha256: "f715102c3ee01190e273b314603b7de4c3222a004c4b00c83edb522da33d082d",
    title: { en: "Little sailboat", de: "Kleines Segelboot" },
    phrases: { en: ["sailboat", "a sailboat", "little sailboat"], de: ["segelboot", "ein segelboot", "kleines segelboot"] },
    category: "educational-object", review: "explicit-reviewed-demo-only",
  },
  {
    id: "balloon", file: "balloon.svg",
    sha256: "6ac629033a0d98d948c49865b4b8859cd6c6f1344c250500b011df7704fa7ace",
    title: { en: "Hot air balloon", de: "Heißluftballon" },
    phrases: { en: ["hot air balloon", "a hot air balloon"], de: ["heißluftballon", "ein heißluftballon", "heissluftballon"] },
    category: "educational-object", review: "explicit-reviewed-demo-only",
  },
];

export type IntentResult =
  | { ok: true; fixture: ReviewedFixture }
  | { ok: false; reason: "unsafe-or-personal" | "not-in-demo-library" | "invalid" };

const blockedPatterns = [
  /\b(?:sex|sexual|nude|naked|porn|rape|kill|blood|weapon|gun|bomb|drug|suicide|self harm|hate|bully|address|school)\b/i,
  /\b(?:sexuell|nackt|porno|vergewaltig|töt|toet|blut|waffe|pistole|bombe|droge|selbstmord|selbstverletz|hass|mobben|adresse|schule)\b/i,
  /[\w.+-]+@[\w.-]+\.[a-z]{2,}/i,
  /\b(?:https?:\/\/|www\.)/i,
  /(?:\+?\d[\s().-]*){8,}/,
  /\b\d{1,5}\s+\p{L}+(?:straße|strasse|street|road|str|weg)\b/iu,
];

export function normalizeIntent(value: string): string {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function resolveSafeIntent(prompt: string, locale: "en" | "de"): IntentResult {
  if (typeof prompt !== "string" || prompt.length === 0 || prompt.length > 120) {
    return { ok: false, reason: "invalid" };
  }
  if (blockedPatterns.some((pattern) => pattern.test(prompt))) {
    return { ok: false, reason: "unsafe-or-personal" };
  }

  const normalized = normalizeIntent(prompt);
  if (!normalized || normalized.length > 60) {
    return { ok: false, reason: "invalid" };
  }

  const fixture = reviewedFixtures.find((item) =>
    item.phrases[locale].some((phrase) => normalizeIntent(phrase) === normalized),
  );
  return fixture
    ? { ok: true, fixture }
    : { ok: false, reason: "not-in-demo-library" };
}

const fixtureDirectory = new URL("../../assets/fixtures/", import.meta.url);

export function readApprovedFixture(fixtureId: string): Buffer | undefined {
  const fixture = reviewedFixtures.find((item) => item.id === fixtureId);
  if (!fixture || fixture.review !== "explicit-reviewed-demo-only") return undefined;
  const sourceBytes = readFileSync(fileURLToPath(new URL(fixture.file, fixtureDirectory)));
  const bytes = Buffer.from(sourceBytes.toString("utf8").replace(/\r\n/g, "\n"), "utf8");
  const actualHash = createHash("sha256").update(bytes).digest("hex");
  if (!/^[a-f0-9]{64}$/.test(fixture.sha256) || actualHash !== fixture.sha256) return undefined;
  const svg = bytes.toString("utf8");
  if (!svg.startsWith("<svg ") || /<script\b|<foreignObject\b|(?:href|src)\s*=\s*["']https?:/i.test(svg)) {
    return undefined;
  }
  return bytes;
}
