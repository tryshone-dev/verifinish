import { deepFreeze, newId, parseInstant, requireNonEmpty, sha256 } from "./canonical.js";
import type {
  EvidenceConclusion,
  EvidenceRecord,
  EvidenceRequirement,
  JsonObject,
} from "./types.js";

export interface EvidenceInput {
  readonly evidenceId?: string;
  readonly subject: string;
  readonly claim: string;
  readonly conclusion: EvidenceConclusion;
  readonly source: EvidenceRecord["source"];
  readonly issuerId: string;
  readonly observedAt: string;
  readonly expiresAt: string;
  readonly contentHash: string;
}

function evidenceBody(input: Omit<EvidenceRecord, "digest">): JsonObject {
  return {
    version: input.version,
    evidenceId: input.evidenceId,
    subject: input.subject,
    claim: input.claim,
    conclusion: input.conclusion,
    source: { kind: input.source.kind, reference: input.source.reference },
    issuerId: input.issuerId,
    observedAt: input.observedAt,
    expiresAt: input.expiresAt,
    contentHash: input.contentHash,
  };
}

export function createEvidenceRecord(input: EvidenceInput): EvidenceRecord {
  const observed = parseInstant(input.observedAt, "observedAt");
  const expires = parseInstant(input.expiresAt, "expiresAt");
  if (expires <= observed) throw new RangeError("expiresAt must be after observedAt");
  if (!["SUPPORTED", "REFUTED", "UNKNOWN"].includes(input.conclusion)) {
    throw new TypeError("conclusion is unknown and therefore cannot be trusted");
  }
  if (!["DOCUMENT", "PROVIDER", "OBSERVATION"].includes(input.source.kind)) {
    throw new TypeError("source.kind is unknown");
  }
  const body: Omit<EvidenceRecord, "digest"> = {
    version: 1,
    evidenceId: input.evidenceId ? requireNonEmpty(input.evidenceId, "evidenceId") : newId("evidence"),
    subject: requireNonEmpty(input.subject, "subject"),
    claim: requireNonEmpty(input.claim, "claim"),
    conclusion: input.conclusion,
    source: {
      kind: input.source.kind,
      reference: requireNonEmpty(input.source.reference, "source.reference"),
    },
    issuerId: requireNonEmpty(input.issuerId, "issuerId"),
    observedAt: input.observedAt,
    expiresAt: input.expiresAt,
    contentHash: requireNonEmpty(input.contentHash, "contentHash"),
  };
  return deepFreeze({ ...body, digest: sha256(evidenceBody(body)) });
}

export function verifyEvidenceIntegrity(record: EvidenceRecord): boolean {
  const { digest: _digest, ...body } = record;
  return record.digest === sha256(evidenceBody(body));
}

export function bindEvidence(
  record: EvidenceRecord,
  acceptedConclusions: readonly Exclude<EvidenceConclusion, "UNKNOWN">[] = ["SUPPORTED"],
): EvidenceRequirement {
  if (acceptedConclusions.length === 0 || acceptedConclusions.some((item) => !["SUPPORTED", "REFUTED"].includes(item))) {
    throw new TypeError("acceptedConclusions must contain a known, non-UNKNOWN conclusion");
  }
  return deepFreeze({
    evidenceId: record.evidenceId,
    digest: record.digest,
    subject: record.subject,
    claim: record.claim,
    acceptedConclusions: [...acceptedConclusions],
  });
}

export type EvidenceCheckCode =
  | "VALID"
  | "MISSING"
  | "DIGEST_MISMATCH"
  | "IDENTITY_MISMATCH"
  | "UNKNOWN"
  | "CONCLUSION_MISMATCH"
  | "FUTURE_DATED"
  | "STALE";

export interface EvidenceCheck {
  readonly evidenceId: string;
  readonly code: EvidenceCheckCode;
}

export interface EvidenceEvaluation {
  readonly accepted: boolean;
  readonly checks: readonly EvidenceCheck[];
}

export function evaluateEvidence(input: {
  readonly requirements: readonly EvidenceRequirement[];
  readonly evidence: readonly EvidenceRecord[];
  readonly now: string;
  readonly maxAgeMs: number;
}): EvidenceEvaluation {
  const now = parseInstant(input.now, "now");
  if (!Number.isFinite(input.maxAgeMs) || input.maxAgeMs <= 0) throw new RangeError("maxAgeMs must be positive");
  const records = new Map(input.evidence.map((record) => [record.evidenceId, record]));
  const checks = input.requirements.map((requirement): EvidenceCheck => {
    const record = records.get(requirement.evidenceId);
    if (!record) return { evidenceId: requirement.evidenceId, code: "MISSING" };
    if (!verifyEvidenceIntegrity(record) || record.digest !== requirement.digest) {
      return { evidenceId: requirement.evidenceId, code: "DIGEST_MISMATCH" };
    }
    if (record.subject !== requirement.subject || record.claim !== requirement.claim) {
      return { evidenceId: requirement.evidenceId, code: "IDENTITY_MISMATCH" };
    }
    if (record.conclusion === "UNKNOWN") return { evidenceId: requirement.evidenceId, code: "UNKNOWN" };
    if (!requirement.acceptedConclusions.includes(record.conclusion)) {
      return { evidenceId: requirement.evidenceId, code: "CONCLUSION_MISMATCH" };
    }
    const observed = parseInstant(record.observedAt, "evidence.observedAt");
    const expires = parseInstant(record.expiresAt, "evidence.expiresAt");
    if (observed > now) return { evidenceId: requirement.evidenceId, code: "FUTURE_DATED" };
    if (expires <= now || now - observed > input.maxAgeMs) {
      return { evidenceId: requirement.evidenceId, code: "STALE" };
    }
    return { evidenceId: requirement.evidenceId, code: "VALID" };
  });
  return deepFreeze({ accepted: checks.length > 0 && checks.every((check) => check.code === "VALID"), checks });
}
