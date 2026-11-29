import { createHash } from "node:crypto";
import { readApprovedFixture } from "./fixtures";

const POLICY = "reviewed-offline-v1";

export interface FixtureApproval {
  readonly policy: typeof POLICY;
  readonly requestId: string;
  readonly fixtureId: string;
  readonly sha256: string;
}

function readVerified(fixtureId: string) {
  try {
    return readApprovedFixture(fixtureId);
  } catch {
    return undefined;
  }
}

const digest = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

export function approveOfflineFixture(fixtureId: string, requestId: string): FixtureApproval | undefined {
  const bytes = readVerified(fixtureId);
  if (!bytes) return undefined;
  return Object.freeze({ policy: POLICY, requestId, fixtureId, sha256: digest(bytes) });
}

export function readApprovedPreview(approval: FixtureApproval, requestId: string) {
  if (approval.policy !== POLICY || approval.requestId !== requestId) return undefined;
  const bytes = readVerified(approval.fixtureId);
  return bytes && digest(bytes) === approval.sha256 ? bytes : undefined;
}

export interface IndependentClassifier {
  classify(bytes: Uint8Array, signal: AbortSignal): Promise<"allow" | "deny" | "uncertain">;
}

// No validated model is installed. This is intentionally not configurable.
export function getValidatedClassifier(): IndependentClassifier | undefined {
  return undefined;
}

export async function screenQuarantinedBytes(bytes: Uint8Array, classifier: IndependentClassifier) {
  // Restrict classifier input to bounded PNG candidates. Header checks are not a
  // decoder or a release decision; even a positive verdict stays quarantined.
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < 33 || bytes.byteLength > 8 * 1024 * 1024) {
    return { status: "blocked", reason: "invalid-image" } as const;
  }
  const header = Buffer.from(bytes.buffer, bytes.byteOffset, 33);
  const width = header.readUInt32BE(16), height = header.readUInt32BE(20);
  if (header.subarray(0, 16).toString("hex") !== "89504e470d0a1a0a0000000d49484452" ||
      width === 0 || height === 0 || width > 4096 || height > 4096 || width * height > 4194304) {
    return { status: "blocked", reason: "invalid-image" } as const;
  }
  const controller = new AbortController();
  let deadline: ReturnType<typeof setTimeout> | undefined;
  try {
    const verdict = await Promise.race([
      new Promise<"timeout">((resolve) => {
        deadline = setTimeout(() => {
          resolve("timeout");
          controller.abort();
        }, 2000);
      }),
      classifier.classify(bytes, controller.signal),
    ]);
    // A verdict alone cannot release a live image: there is no approved live raster path.
    if (verdict === "allow") return { status: "quarantined" } as const;
    return { status: "blocked", reason: verdict === "timeout" ? "classifier-timeout" : "not-approved" } as const;
  } catch {
    return { status: "blocked", reason: "classifier-error" } as const;
  } finally {
    clearTimeout(deadline);
  }
}
