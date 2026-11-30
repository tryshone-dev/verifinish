import assert from "node:assert/strict";
import test from "node:test";
import {
  bindEvidence,
  createActionProposal,
  createApprovalReceipt,
  type ActionProposal,
} from "../src/index.js";
import { validateApproval } from "../src/approval.js";
import { proposalIsCurrent, verifyProposalIntegrity } from "../src/proposal.js";
import { NOW, approval, evidence, proposal } from "./helpers.js";

test("proposals are deeply immutable and integrity-protected", () => {
  const action = proposal(evidence());
  assert.equal(Object.isFrozen(action), true);
  assert.equal(Object.isFrozen(action.parameters), true);
  assert.equal(Object.isFrozen(action.evidenceRequirements), true);
  assert.equal(verifyProposalIntegrity(action), true);
  assert.throws(() => {
    (action.parameters as Record<string, unknown>).recipient = "attacker@example.invalid";
  }, TypeError);
});

test("proposal hashes are independent of JSON object insertion order", () => {
  const record = evidence();
  const first = proposal(record, { parameters: { alpha: 1, beta: 2 } });
  const second = proposal(record, { parameters: { beta: 2, alpha: 1 } });
  assert.equal(first.proposalHash, second.proposalHash);
});

test("modified action parameters invalidate both proposal integrity and prior approval", () => {
  const record = evidence();
  const original = proposal(record);
  const priorApproval = approval(original);
  const modified = createActionProposal({
    proposalId: original.proposalId,
    actionType: original.actionType,
    parameters: { ...original.parameters, recipient: "changed@example.invalid" },
    evidenceRequirements: original.evidenceRequirements,
    idempotencyKey: original.idempotencyKey,
    createdAt: original.createdAt,
    expiresAt: original.expiresAt,
  });
  const validation = validateApproval({
    proposal: modified,
    approval: priorApproval,
    required: true,
    trustedApproverIds: new Set(["human-reviewer"]),
    now: NOW,
  });
  assert.deepEqual(validation, { accepted: false, reason: "APPROVAL_PROPOSAL_MISMATCH" });

  const forged = { ...original, parameters: modified.parameters } as ActionProposal;
  assert.equal(verifyProposalIntegrity(forged), false);
  assert.throws(
    () => createApprovalReceipt({ proposal: forged, approverId: "human-reviewer", approvedAt: NOW, expiresAt: original.expiresAt }),
    /modified proposal/,
  );
});

test("approval validation rejects missing, untrusted, expired, future, and non-approved receipts", () => {
  const action = proposal(evidence());
  const trusted = new Set(["human-reviewer"]);
  assert.deepEqual(validateApproval({ proposal: action, required: true, trustedApproverIds: trusted, now: NOW }), {
    accepted: false,
    reason: "APPROVAL_REQUIRED",
  });
  assert.deepEqual(validateApproval({ proposal: action, approval: approval(action, "intruder"), required: true, trustedApproverIds: trusted, now: NOW }), {
    accepted: false,
    reason: "UNTRUSTED_APPROVER",
  });
  const expired = { ...approval(action), expiresAt: "2026-01-15T11:59:00.000Z" };
  assert.deepEqual(validateApproval({ proposal: action, approval: expired, required: true, trustedApproverIds: trusted, now: NOW }), {
    accepted: false,
    reason: "APPROVAL_NOT_CURRENT",
  });
  const future = { ...approval(action), approvedAt: "2026-01-15T12:01:00.000Z" };
  assert.equal(validateApproval({ proposal: action, approval: future, required: true, trustedApproverIds: trusted, now: NOW }).accepted, false);
  const denied = { ...approval(action), decision: "DENIED" as never };
  assert.deepEqual(validateApproval({ proposal: action, approval: denied, required: true, trustedApproverIds: trusted, now: NOW }), {
    accepted: false,
    reason: "APPROVAL_NOT_APPROVED",
  });
});

test("host policy, rather than proposal authors, decides whether approval is required", () => {
  const action = proposal(evidence());
  assert.deepEqual(validateApproval({ proposal: action, required: false, trustedApproverIds: new Set(), now: NOW }), { accepted: true });
});

test("proposal time bounds are deterministic", () => {
  const action = proposal(evidence());
  assert.equal(proposalIsCurrent(action, NOW), true);
  assert.equal(proposalIsCurrent(action, "2026-01-15T11:00:00.000Z"), false);
  assert.equal(proposalIsCurrent(action, action.expiresAt), false);
});

test("proposal and approval constructors reject malformed contracts", () => {
  const record = evidence();
  const base = {
    actionType: "x",
    parameters: { value: true },
    evidenceRequirements: [bindEvidence(record)],
    idempotencyKey: "key",
    createdAt: NOW,
    expiresAt: "2026-01-15T13:00:00.000Z",
  } as const;
  assert.throws(() => createActionProposal({ ...base, evidenceRequirements: [] }), /at least one/);
  assert.throws(() => createActionProposal({ ...base, expiresAt: NOW }), /after createdAt/);
  assert.throws(() => createActionProposal({ ...base, parameters: { invalid: Number.NaN } }), /finite/);
  assert.throws(() => createActionProposal({ ...base, parameters: { invalid: undefined } as never }), /undefined/);
  assert.throws(() => createActionProposal({ ...base, parameters: { invalid: new Date() } as never }), /plain JSON object/);
  assert.throws(() => createActionProposal({ ...base, parameters: { invalid: () => true } as never }), /not JSON-compatible/);
  assert.doesNotThrow(() => createActionProposal({ ...base, parameters: { list: [1, "two", null] } }));
  const action = proposal(record);
  assert.throws(
    () => createApprovalReceipt({ proposal: action, approverId: "human-reviewer", approvedAt: NOW, expiresAt: NOW }),
    /after approvedAt/,
  );
});
