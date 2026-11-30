import assert from "node:assert/strict";
import test from "node:test";
import {
  CompletionEngine,
  createActionProposal,
  type ActionProposal,
  type Executor,
  type ExternalVerificationResult,
} from "../src/index.js";
import { NOW, approval, engineWith, evidence, proposal, verifier } from "./helpers.js";

const confirmed: ExternalVerificationResult = {
  status: "CONFIRMED",
  verifiedAt: NOW,
  evidenceReference: "provider-read://messages/provider-1",
  providerReference: "provider-1",
};

function acceptedExecutor(counter = { value: 0 }): Executor {
  return {
    executorId: "synthetic-provider",
    async execute() {
      counter.value += 1;
      return { status: "ACCEPTED", providerReference: "provider-1", observedAt: NOW };
    },
  };
}

test("accepted execution remains incomplete until a trusted verifier confirms it", async () => {
  const record = evidence();
  const action = proposal(record);
  const engine = engineWith([verifier(confirmed)]);
  const execution = await engine.execute({ proposal: action, evidence: [record], approval: approval(action), executor: acceptedExecutor() });
  assert.equal(execution.decision, "EXECUTED");
  assert.equal(execution.completion.complete, false);
  assert.equal(execution.state, "EXECUTED_UNVERIFIED");

  const verification = await engine.verify(action, "trusted-provider-reader");
  assert.equal(verification.decision, "VERIFIED");
  assert.equal(verification.completion.complete, true);
  assert.equal(engine.status(action)?.state, "COMPLETE");
  assert.deepEqual(engine.auditHistory().map((event) => event.sequence), [1, 2, 3, 4]);

  const repeated = await engine.verify(action, "trusted-provider-reader");
  assert.equal(repeated.reason, "ALREADY_VERIFIED");
});

test("stale or missing evidence and missing approval block execution", async () => {
  let calls = 0;
  const executor = acceptedExecutor({ get value() { return calls; }, set value(value) { calls = value; } });
  const stale = evidence({ observedAt: "2026-01-15T09:00:00.000Z", expiresAt: "2026-01-15T10:00:00.000Z" });
  const staleAction = proposal(stale);
  const engine = engineWith();
  assert.match((await engine.execute({ proposal: staleAction, evidence: [stale], approval: approval(staleAction), executor })).reason, /STALE/);

  const fresh = evidence({ evidenceId: "fresh" });
  const action = proposal(fresh, { proposalId: "missing-approval", idempotencyKey: "missing-approval" });
  assert.equal((await engine.execute({ proposal: action, evidence: [fresh], executor })).reason, "APPROVAL_REQUIRED");
  assert.equal(calls, 0);
});

test("modified and expired proposals fail before execution", async () => {
  const record = evidence();
  const action = proposal(record);
  const modified = { ...action, parameters: { recipient: "changed@example.invalid" } } as ActionProposal;
  const engine = engineWith();
  assert.equal((await engine.execute({ proposal: modified, evidence: [record], approval: approval(action), executor: acceptedExecutor() })).reason, "PROPOSAL_INTEGRITY_FAILED");

  const expiredEngine = engineWith([], "2026-01-15T13:00:00.000Z");
  assert.equal((await expiredEngine.execute({ proposal: action, evidence: [record], approval: approval(action), executor: acceptedExecutor() })).reason, "PROPOSAL_NOT_CURRENT");
});

test("missing results and thrown errors become ambiguous and are never automatically retried", async () => {
  for (const mode of ["missing", "throw"] as const) {
    const record = evidence({ evidenceId: `evidence-${mode}` });
    const action = proposal(record, { proposalId: `proposal-${mode}`, idempotencyKey: `key-${mode}` });
    let calls = 0;
    const executor: Executor = {
      executorId: "uncertain-provider",
      async execute() {
        calls += 1;
        if (mode === "throw") throw new Error("simulated process failure after provider call");
        return undefined;
      },
    };
    const engine = engineWith();
    const first = await engine.execute({ proposal: action, evidence: [record], approval: approval(action), executor });
    assert.equal(first.decision, "AMBIGUOUS");
    assert.equal(first.completion.complete, false);
    const second = await engine.execute({ proposal: action, evidence: [record], approval: approval(action), executor });
    assert.equal(second.decision, "DUPLICATE");
    assert.equal(calls, 1);
  }
});

test("trusted verification can recover an ambiguous provider acceptance", async () => {
  const record = evidence();
  const action = proposal(record);
  const engine = engineWith([verifier(confirmed)]);
  const result = await engine.execute({
    proposal: action,
    evidence: [record],
    approval: approval(action),
    executor: {
      executorId: "crashing-provider",
      async execute() {
        throw new Error("provider accepted, local process failed before receipt");
      },
    },
  });
  assert.equal(result.state, "AMBIGUOUS");
  const recovered = await engine.verify(action, "trusted-provider-reader");
  assert.equal(recovered.completion.complete, true);
});

test("same idempotency key with different action parameters is a conflict", async () => {
  const record = evidence();
  const first = proposal(record);
  const second = createActionProposal({
    ...first,
    proposalId: "proposal-conflict",
    parameters: { recipient: "different@example.invalid" },
  });
  const engine = engineWith();
  await engine.execute({ proposal: first, evidence: [record], approval: approval(first), executor: acceptedExecutor() });
  const conflict = await engine.execute({ proposal: second, evidence: [record], approval: approval(second), executor: acceptedExecutor() });
  assert.equal(conflict.reason, "IDEMPOTENCY_KEY_REUSED");
});

test("reservation prevents concurrent duplicate calls", async () => {
  const record = evidence();
  const action = proposal(record);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  let calls = 0;
  const executor: Executor = {
    executorId: "slow-provider",
    async execute() {
      calls += 1;
      await gate;
      return { status: "ACCEPTED", providerReference: "provider-1", observedAt: NOW };
    },
  };
  const engine = engineWith();
  const firstPromise = engine.execute({ proposal: action, evidence: [record], approval: approval(action), executor });
  const duplicate = await engine.execute({ proposal: action, evidence: [record], approval: approval(action), executor });
  assert.equal(duplicate.decision, "DUPLICATE");
  release();
  assert.equal((await firstPromise).decision, "EXECUTED");
  assert.equal(calls, 1);
});

test("definitive rejection and pre-side-effect failure remain failed, not complete", async () => {
  for (const status of ["REJECTED", "FAILED_BEFORE_SIDE_EFFECT"] as const) {
    const record = evidence({ evidenceId: status });
    const action = proposal(record, { proposalId: status, idempotencyKey: status });
    const engine = engineWith();
    const result = await engine.execute({
      proposal: action,
      evidence: [record],
      approval: approval(action),
      executor: {
        executorId: "provider",
        async execute() { return { status, reason: "synthetic failure", observedAt: NOW }; },
      },
    });
    assert.equal(result.decision, "FAILED");
    assert.equal(result.completion.complete, false);
  }
});

test("verification is fail-closed for unknown, malformed, future, and mismatched verifiers", async () => {
  const cases = [
    { id: "invalid", result: undefined, expected: "INVALID_VERIFICATION_RESULT" },
    { id: "future", result: { ...confirmed, verifiedAt: "2026-01-15T12:01:00.000Z" }, expected: "FUTURE_DATED_VERIFICATION" },
    { id: "mismatch", result: { ...confirmed, providerReference: "wrong" }, expected: "PROVIDER_REFERENCE_MISMATCH" },
  ] as const;
  for (const item of cases) {
    const record = evidence({ evidenceId: `verify-${item.id}` });
    const action = proposal(record, { proposalId: `verify-${item.id}`, idempotencyKey: `verify-${item.id}` });
    const engine = engineWith([verifier(item.result, item.id)]);
    await engine.execute({ proposal: action, evidence: [record], approval: approval(action), executor: acceptedExecutor() });
    assert.equal((await engine.verify(action, item.id)).reason, item.expected);
  }

  const action = proposal(evidence());
  const emptyEngine = engineWith();
  assert.equal((await emptyEngine.verify(action, "missing")).reason, "NO_RESERVED_EXECUTION");
});

test("untrusted, inconclusive, and negative verification never complete", async () => {
  for (const status of ["INCONCLUSIVE", "NOT_CONFIRMED"] as const) {
    const record = evidence({ evidenceId: status });
    const action = proposal(record, { proposalId: status, idempotencyKey: status });
    const result: ExternalVerificationResult = {
      status,
      verifiedAt: NOW,
      evidenceReference: `provider-read:${status}`,
      reason: "synthetic verification result",
    };
    const engine = engineWith([verifier(result)]);
    await engine.execute({ proposal: action, evidence: [record], approval: approval(action), executor: acceptedExecutor() });
    const checked = await engine.verify(action, "trusted-provider-reader");
    assert.equal(checked.completion.complete, false);
    assert.equal(checked.decision, status === "NOT_CONFIRMED" ? "FAILED" : "BLOCKED");
  }

  const record = evidence({ evidenceId: "untrusted" });
  const action = proposal(record, { proposalId: "untrusted", idempotencyKey: "untrusted" });
  const engine = engineWith();
  await engine.execute({ proposal: action, evidence: [record], approval: approval(action), executor: acceptedExecutor() });
  assert.equal((await engine.verify(action, "agent-assertion")).reason, "UNTRUSTED_VERIFIER");
});

test("constructor rejects invalid policy configuration", () => {
  assert.throws(() => new CompletionEngine({ trustedEvidenceAuthorities: [], trustedVerifiers: [], maxEvidenceAgeMs: 0 }), /maxEvidenceAgeMs/);
  assert.throws(
    () => new CompletionEngine({
      trustedVerifiers: [verifier(confirmed, "same"), verifier(confirmed, "same")],
      trustedEvidenceAuthorities: [],
      maxEvidenceAgeMs: 1,
    }),
    /duplicate verifierId/,
  );
});
