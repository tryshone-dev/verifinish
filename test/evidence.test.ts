import assert from "node:assert/strict";
import test from "node:test";
import {
  bindEvidence,
  createEvidenceRecord,
  type EvidenceRecord,
} from "../src/index.js";
import { evaluateEvidence, verifyEvidenceIntegrity } from "../src/evidence.js";
import { HOUR, NOW, evidence } from "./helpers.js";

function check(record: EvidenceRecord, requirements = [bindEvidence(record)]) {
  return evaluateEvidence({ requirements, evidence: [record], now: NOW, maxAgeMs: HOUR });
}

test("accepts current evidence with an intact digest", () => {
  const record = evidence();
  assert.equal(verifyEvidenceIntegrity(record), true);
  assert.deepEqual(check(record), {
    accepted: true,
    checks: [{ evidenceId: record.evidenceId, code: "VALID" }],
  });
});

test("missing evidence remains unknown rather than becoming negative evidence", () => {
  const record = evidence();
  const result = evaluateEvidence({ requirements: [bindEvidence(record)], evidence: [], now: NOW, maxAgeMs: HOUR });
  assert.equal(result.accepted, false);
  assert.equal(result.checks[0]?.code, "MISSING");
});

test("rejects unknown, mismatched, future-dated, and stale evidence", () => {
  const unknown = evidence({ conclusion: "UNKNOWN", evidenceId: "unknown" });
  assert.equal(check(unknown).checks[0]?.code, "UNKNOWN");

  const refuted = evidence({ conclusion: "REFUTED", evidenceId: "refuted" });
  assert.equal(check(refuted).checks[0]?.code, "CONCLUSION_MISMATCH");

  const future = evidence({
    evidenceId: "future",
    observedAt: "2026-01-15T12:10:00.000Z",
    expiresAt: "2026-01-15T13:10:00.000Z",
  });
  assert.equal(check(future).checks[0]?.code, "FUTURE_DATED");

  const expired = evidence({
    evidenceId: "expired",
    observedAt: "2026-01-15T10:00:00.000Z",
    expiresAt: "2026-01-15T11:00:00.000Z",
  });
  assert.equal(check(expired).checks[0]?.code, "STALE");

  const tooOld = evidence({
    evidenceId: "too-old",
    observedAt: "2026-01-15T10:59:59.000Z",
    expiresAt: "2026-01-15T13:00:00.000Z",
  });
  assert.equal(check(tooOld).checks[0]?.code, "STALE");
});

test("rejects digest and identity mismatches", () => {
  const record = evidence();
  const tampered = { ...record, contentHash: "changed" } as EvidenceRecord;
  assert.equal(check(tampered).checks[0]?.code, "DIGEST_MISMATCH");
  assert.equal(verifyEvidenceIntegrity(tampered), false);

  const identityRequirement = { ...bindEvidence(record), claim: "different claim" };
  assert.equal(check(record, [identityRequirement]).checks[0]?.code, "IDENTITY_MISMATCH");
});

test("supports explicit negative evidence only when it is present and bound", () => {
  const record = evidence({ conclusion: "REFUTED", evidenceId: "negative-proof" });
  const requirement = bindEvidence(record, ["REFUTED"]);
  assert.equal(check(record, [requirement]).accepted, true);
});

test("evidence constructors fail closed on invalid inputs", () => {
  assert.throws(() => evidence({ expiresAt: "2026-01-15T11:00:00.000Z" }), /after observedAt/);
  assert.throws(() => evidence({ conclusion: "OTHER" as never }), /conclusion is unknown/);
  assert.throws(() => evidence({ source: { kind: "OTHER" as never, reference: "x" } }), /source.kind/);
  assert.throws(() => bindEvidence(evidence(), []), /acceptedConclusions/);
  assert.throws(
    () => evaluateEvidence({ requirements: [bindEvidence(evidence())], evidence: [], now: NOW, maxAgeMs: 0 }),
    /maxAgeMs/,
  );
  assert.throws(
    () => createEvidenceRecord({
      subject: "x",
      claim: "x",
      conclusion: "SUPPORTED",
      source: { kind: "DOCUMENT", reference: "" },
      issuerId: "issuer",
      observedAt: NOW,
      expiresAt: "2026-01-15T13:00:00.000Z",
      contentHash: "hash",
    }),
    /source.reference/,
  );
});
