import assert from "node:assert/strict";
import test from "node:test";
import { determineCompletion } from "../src/completion.js";
import type { ActionSnapshot, ExecutionReceipt, VerificationReceipt } from "../src/index.js";
import { evidence, proposal } from "./helpers.js";

function snapshot(overrides: Partial<ActionSnapshot> = {}): ActionSnapshot {
  const action = proposal(evidence());
  const execution: ExecutionReceipt = {
    version: 1,
    receiptId: "execution_1",
    proposalId: action.proposalId,
    proposalHash: action.proposalHash,
    executorId: "executor",
    status: "ACCEPTED",
    observedAt: "2026-01-15T12:00:00.000Z",
    providerReference: "provider:1",
  };
  const verification: VerificationReceipt = {
    version: 1,
    receiptId: "verification_1",
    proposalId: action.proposalId,
    proposalHash: action.proposalHash,
    verifierId: "trusted",
    trusted: true,
    status: "CONFIRMED",
    verifiedAt: "2026-01-15T12:00:00.000Z",
    evidenceReference: "provider-read:1",
    providerReference: "provider:1",
  };
  return {
    proposal: action,
    state: "COMPLETE",
    reservedAt: "2026-01-15T12:00:00.000Z",
    updatedAt: "2026-01-15T12:00:00.000Z",
    execution,
    verification,
    ...overrides,
  };
}

test("completion requires eligible execution and accepted trusted verification", () => {
  assert.deepEqual(determineCompletion(snapshot()), { complete: true, reason: "VERIFIED" });
  assert.deepEqual(determineCompletion(snapshot({ execution: { ...snapshot().execution!, status: "AMBIGUOUS", reason: "crash" } })), {
    complete: true,
    reason: "VERIFIED",
  });
});

test("unknown and incomplete states fail closed", () => {
  assert.equal(determineCompletion(undefined).reason, "UNKNOWN_STATE");
  assert.equal(determineCompletion({ state: "ALIEN" }).reason, "UNKNOWN_STATE");
  assert.equal(determineCompletion(snapshot({ execution: undefined })).reason, "NO_EXECUTION");
  assert.equal(determineCompletion(snapshot({ execution: { ...snapshot().execution!, status: "REJECTED", reason: "no" } })).reason, "EXECUTION_NOT_ELIGIBLE");
  assert.equal(determineCompletion(snapshot({ verification: undefined })).reason, "NO_VERIFICATION");
  assert.equal(determineCompletion(snapshot({ verification: { ...snapshot().verification!, trusted: false as true } })).reason, "UNTRUSTED_VERIFIER");
  assert.equal(determineCompletion(snapshot({ verification: { ...snapshot().verification!, status: "INCONCLUSIVE" } })).reason, "VERIFICATION_NOT_CONFIRMED");
  assert.equal(determineCompletion(snapshot({ verification: { ...snapshot().verification!, proposalHash: "wrong" } })).reason, "RECEIPT_MISMATCH");
  assert.equal(determineCompletion(snapshot({ verification: { ...snapshot().verification!, providerReference: "wrong" } })).reason, "RECEIPT_MISMATCH");
});
