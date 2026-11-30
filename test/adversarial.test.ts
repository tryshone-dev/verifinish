import assert from "node:assert/strict";
import test from "node:test";
import * as publicApi from "../src/index.js";
import {
  CompletionEngine,
  createApprovalReceipt,
  type Executor,
  type ExternalVerificationResult,
  type TrustedEvidenceAuthority,
} from "../src/index.js";
import { NOW, approval, evidence, proposal, verifier } from "./helpers.js";

const confirmed: ExternalVerificationResult = {
  status: "CONFIRMED",
  verifiedAt: NOW,
  evidenceReference: "provider-read://provider-1",
  providerReference: "provider-1",
};

function hardenedEngine(input: {
  evidenceAuthorities?: readonly TrustedEvidenceAuthority[];
  approvalIds?: ReadonlySet<string>;
  approvalPolicy?: () => boolean;
  verifierResult?: ExternalVerificationResult;
} = {}) {
  const approvalIds = input.approvalIds ?? new Set<string>();
  return new CompletionEngine({
    trustedApproverIds: ["human-reviewer"],
    approvalPolicy: input.approvalPolicy,
    approvalAuthority: {
      async authenticate({ approval: receipt }) {
        return approvalIds.has(receipt.approvalId);
      },
    },
    trustedEvidenceAuthorities: input.evidenceAuthorities ?? [{
      issuerId: "account-reader",
      async validate(record) {
        return record.source.reference === "provider://accounts/demo"
          && record.contentHash === "sha256:synthetic-account-snapshot";
      },
    }],
    trustedVerifiers: input.verifierResult ? [verifier(input.verifierResult)] : [],
    maxEvidenceAgeMs: 60 * 60 * 1_000,
    now: () => new Date(NOW),
  });
}

function executor(counter: { calls: number }, result: unknown = {
  status: "ACCEPTED",
  providerReference: "provider-1",
  observedAt: NOW,
}): Executor {
  return {
    executorId: "provider",
    async execute() {
      counter.calls += 1;
      return result;
    },
  };
}

test("fabricated evidence is blocked unless a configured authority authenticates it", async () => {
  const fabricated = evidence({
    source: { kind: "PROVIDER", reference: "fabricated://agent-assertion" },
    contentHash: "invented",
  });
  const action = proposal(fabricated);
  const receipt = approval(action);
  const calls = { calls: 0 };
  const result = await hardenedEngine({ approvalIds: new Set([receipt.approvalId]) }).execute({
    proposal: action,
    evidence: [fabricated],
    approval: receipt,
    executor: executor(calls),
  });
  assert.equal(result.reason, "EVIDENCE_AUTHENTICATION_FAILED");
  assert.equal(calls.calls, 0);

  const unknownIssuer = evidence({ issuerId: "agent-selected-issuer" });
  const unknownAction = proposal(unknownIssuer, { proposalId: "unknown-issuer", idempotencyKey: "unknown-issuer" });
  const unknownApproval = approval(unknownAction);
  const unknown = await hardenedEngine({ approvalIds: new Set([unknownApproval.approvalId]) }).execute({
    proposal: unknownAction,
    evidence: [unknownIssuer],
    approval: unknownApproval,
    executor: executor(calls),
  });
  assert.equal(unknown.reason, "UNTRUSTED_EVIDENCE_ISSUER");
});

test("evidence authority and approval authority failures fail closed", async () => {
  const record = evidence();
  const action = proposal(record);
  const receipt = approval(action);
  const calls = { calls: 0 };
  const throwingAuthority: TrustedEvidenceAuthority = {
    issuerId: "account-reader",
    async validate() { throw new Error("authority unavailable"); },
  };
  const evidenceFailure = await hardenedEngine({
    evidenceAuthorities: [throwingAuthority],
    approvalIds: new Set([receipt.approvalId]),
  }).execute({ proposal: action, evidence: [record], approval: receipt, executor: executor(calls) });
  assert.equal(evidenceFailure.reason, "EVIDENCE_AUTHENTICATION_FAILED");

  const approvalFailure = await hardenedEngine().execute({
    proposal: action,
    evidence: [record],
    approval: receipt,
    executor: executor(calls),
  });
  assert.equal(approvalFailure.reason, "APPROVAL_AUTHENTICATION_FAILED");
  assert.equal(calls.calls, 0);

  const noApprovalAuthority = new CompletionEngine({
    trustedApproverIds: ["human-reviewer"],
    trustedEvidenceAuthorities: [{ issuerId: "account-reader", async validate() { return true; } }],
    trustedVerifiers: [],
    maxEvidenceAgeMs: 60 * 60 * 1_000,
    now: () => new Date(NOW),
  });
  assert.equal((await noApprovalAuthority.execute({
    proposal: action,
    evidence: [record],
    approval: receipt,
    executor: executor(calls),
  })).reason, "APPROVAL_AUTHORITY_REQUIRED");

  const throwingApproval = new CompletionEngine({
    trustedApproverIds: ["human-reviewer"],
    approvalAuthority: { async authenticate() { throw new Error("approval service unavailable"); } },
    trustedEvidenceAuthorities: [{ issuerId: "account-reader", async validate() { return true; } }],
    trustedVerifiers: [],
    maxEvidenceAgeMs: 60 * 60 * 1_000,
    now: () => new Date(NOW),
  });
  assert.equal((await throwingApproval.execute({
    proposal: action,
    evidence: [record],
    approval: receipt,
    executor: executor(calls),
  })).reason, "APPROVAL_AUTHENTICATION_FAILED");
});

test("approval requirements are host policy and cannot be disabled by proposal parameters", async () => {
  const record = evidence();
  const action = proposal(record, { parameters: { requiresApproval: false, account: "demo" } });
  const calls = { calls: 0 };
  const blocked = await hardenedEngine().execute({ proposal: action, evidence: [record], executor: executor(calls) });
  assert.equal(blocked.reason, "APPROVAL_REQUIRED");
  assert.equal(calls.calls, 0);

  const hostAllows = await hardenedEngine({ approvalPolicy: () => false }).execute({
    proposal: action,
    evidence: [record],
    executor: executor(calls),
  });
  assert.equal(hostAllows.decision, "EXECUTED");

  const policyFailure = hardenedEngine({ approvalPolicy: () => { throw new Error("policy failure"); } });
  assert.equal((await policyFailure.execute({ proposal: action, evidence: [record], executor: executor(calls) })).reason, "APPROVAL_POLICY_FAILED");
});

test("stale verification from before the attempt cannot establish completion", async () => {
  const record = evidence();
  const action = proposal(record);
  const receipt = approval(action);
  const stale = { ...confirmed, verifiedAt: "2020-01-01T00:00:00.000Z" };
  const engine = hardenedEngine({ approvalIds: new Set([receipt.approvalId]), verifierResult: stale });
  await engine.execute({ proposal: action, evidence: [record], approval: receipt, executor: executor({ calls: 0 }) });
  const result = await engine.verify(action, "trusted-provider-reader");
  assert.equal(result.reason, "STALE_VERIFICATION");
  assert.equal(result.completion.complete, false);
});

test("verification cannot race ahead of the execution receipt", async () => {
  const record = evidence();
  const action = proposal(record);
  const receipt = approval(action);
  const approvals = new Set([receipt.approvalId]);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const engine = hardenedEngine({ approvalIds: approvals, verifierResult: confirmed });
  const pending = engine.execute({
    proposal: action,
    evidence: [record],
    approval: receipt,
    executor: {
      executorId: "provider",
      async execute() {
        await gate;
        return { status: "ACCEPTED", providerReference: "provider-1", observedAt: NOW };
      },
    },
  });
  await new Promise((resolve) => setImmediate(resolve));
  const early = await engine.verify(action, "trusted-provider-reader");
  assert.equal(early.reason, "NO_EXECUTION_RECEIPT");
  release();
  await pending;
});

test("invalid executor identity is rejected before the external call", async () => {
  const record = evidence();
  const action = proposal(record);
  const receipt = approval(action);
  const calls = { calls: 0 };
  const invalid = executor(calls);
  const result = await hardenedEngine({ approvalIds: new Set([receipt.approvalId]) }).execute({
    proposal: action,
    evidence: [record],
    approval: receipt,
    executor: { ...invalid, executorId: "" },
  });
  assert.equal(result.reason, "EXECUTOR_ID_REQUIRED");
  assert.equal(calls.calls, 0);
});

test("old or future executor timestamps are ambiguous rather than accepted", async () => {
  for (const observedAt of ["2020-01-01T00:00:00.000Z", "2030-01-01T00:00:00.000Z"]) {
    const record = evidence({ evidenceId: `timestamp-${observedAt}` });
    const action = proposal(record, { proposalId: `timestamp-${observedAt}`, idempotencyKey: `timestamp-${observedAt}` });
    const receipt = approval(action);
    const result = await hardenedEngine({ approvalIds: new Set([receipt.approvalId]) }).execute({
      proposal: action,
      evidence: [record],
      approval: receipt,
      executor: executor({ calls: 0 }, { status: "ACCEPTED", providerReference: "provider-1", observedAt }),
    });
    assert.equal(result.decision, "AMBIGUOUS");
  }
});

test("malformed executor objects and non-Error throws remain ambiguous", async () => {
  const malformedResults: readonly unknown[] = [
    { status: "ACCEPTED", providerReference: "", observedAt: NOW },
    { status: "ALIEN", observedAt: NOW },
    { status: "REJECTED", reason: "", observedAt: NOW },
    { status: "ACCEPTED", providerReference: "provider-1", observedAt: "not-a-date" },
  ];
  for (let index = 0; index < malformedResults.length; index += 1) {
    const record = evidence({ evidenceId: `malformed-${index}` });
    const action = proposal(record, { proposalId: `malformed-${index}`, idempotencyKey: `malformed-${index}` });
    const receipt = approval(action);
    const result = await hardenedEngine({ approvalIds: new Set([receipt.approvalId]) }).execute({
      proposal: action,
      evidence: [record],
      approval: receipt,
      executor: executor({ calls: 0 }, malformedResults[index]),
    });
    assert.equal(result.decision, "AMBIGUOUS");
  }

  const record = evidence({ evidenceId: "non-error-throw" });
  const action = proposal(record, { proposalId: "non-error-throw", idempotencyKey: "non-error-throw" });
  const receipt = approval(action);
  const thrown = await hardenedEngine({ approvalIds: new Set([receipt.approvalId]) }).execute({
    proposal: action,
    evidence: [record],
    approval: receipt,
    executor: { executorId: "provider", async execute() { throw "non-error"; } },
  });
  assert.equal(thrown.decision, "AMBIGUOUS");
});

test("the supported public API does not export raw state mutation or trust predicates", () => {
  assert.equal("InMemoryCompletionStore" in publicApi, false);
  assert.equal("determineCompletion" in publicApi, false);
  assert.equal("evaluateEvidence" in publicApi, false);
  assert.equal("validateApproval" in publicApi, false);
});

test("proposal immutability resists direct nested mutation", () => {
  const action = proposal(evidence(), { parameters: { nested: { amount: 1 }, list: [1, 2, 3] } });
  assert.throws(() => {
    ((action.parameters.nested as Record<string, number>).amount) = 999;
  }, TypeError);
  assert.throws(() => {
    (action.parameters.list as number[]).push(4);
  }, TypeError);
});

test("new process/store loses the prototype idempotency reservation", async () => {
  const record = evidence();
  const action = proposal(record);
  const receipt = createApprovalReceipt({
    proposal: action,
    approverId: "human-reviewer",
    approvedAt: "2026-01-15T11:50:00.000Z",
    expiresAt: "2026-01-15T12:30:00.000Z",
    approvalId: "approval_restart",
  });
  const calls = { calls: 0 };
  for (let process = 0; process < 2; process += 1) {
    const freshProcess = hardenedEngine({ approvalIds: new Set([receipt.approvalId]) });
    await freshProcess.execute({ proposal: action, evidence: [record], approval: receipt, executor: executor(calls) });
  }
  assert.equal(calls.calls, 2, "documented in-memory limitation: restart permits a replay");
});

test("constructor rejects duplicate evidence authorities", () => {
  assert.throws(() => new CompletionEngine({
    trustedEvidenceAuthorities: [
      { issuerId: "duplicate", async validate() { return true; } },
      { issuerId: "duplicate", async validate() { return true; } },
    ],
    trustedVerifiers: [],
    maxEvidenceAgeMs: 1,
  }), /duplicate issuerId/);
});
