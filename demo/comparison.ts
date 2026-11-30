import assert from "node:assert/strict";
import {
  CompletionEngine,
  bindEvidence,
  createActionProposal,
  createApprovalReceipt,
  createEvidenceRecord,
  type ActionProposal,
  type EvidenceRecord,
  type JsonObject,
} from "../src/index.js";

const NOW = "2026-01-15T12:00:00.000Z";
const MAX_AGE_MS = 60 * 60 * 1_000;

function makeEvidence(id: string, stale = false): EvidenceRecord {
  return createEvidenceRecord({
    evidenceId: `evidence_${id}`,
    subject: `synthetic-account-${id}`,
    claim: "account is eligible for the synthetic action",
    conclusion: "SUPPORTED",
    source: { kind: "PROVIDER", reference: `synthetic://accounts/${id}` },
    issuerId: "synthetic-account-reader",
    observedAt: stale ? "2026-01-15T09:00:00.000Z" : "2026-01-15T11:45:00.000Z",
    expiresAt: stale ? "2026-01-15T10:00:00.000Z" : "2026-01-15T12:30:00.000Z",
    contentHash: `sha256:synthetic-${id}`,
  });
}

function makeProposal(
  id: string,
  record: EvidenceRecord,
  parameters: JsonObject = { accountId: id },
): ActionProposal {
  return createActionProposal({
    proposalId: `proposal_${id}`,
    actionType: "synthetic.account.update",
    parameters,
    evidenceRequirements: [bindEvidence(record)],
    idempotencyKey: `synthetic-action-${id}`,
    createdAt: "2026-01-15T11:50:00.000Z",
    expiresAt: "2026-01-15T12:20:00.000Z",
  });
}

function approve(proposal: ActionProposal) {
  return createApprovalReceipt({
    proposal,
    approverId: "synthetic-human-reviewer",
    approvedAt: "2026-01-15T11:55:00.000Z",
    expiresAt: "2026-01-15T12:10:00.000Z",
  });
}

function engine(providerLedger = new Set<string>()) {
  return new CompletionEngine({
    trustedApproverIds: ["synthetic-human-reviewer"],
    approvalAuthority: {
      async authenticate({ approval: receipt }) {
        return receipt.approverId === "synthetic-human-reviewer";
      },
    },
    trustedEvidenceAuthorities: [{
      issuerId: "synthetic-account-reader",
      async validate(record) {
        return record.source.reference.startsWith("synthetic://accounts/");
      },
    }],
    trustedVerifiers: [{
      verifierId: "synthetic-provider-reader",
      async verify({ proposal }) {
        const providerReference = `provider-${proposal.proposalId}`;
        return providerLedger.has(providerReference)
          ? {
              status: "CONFIRMED",
              verifiedAt: NOW,
              evidenceReference: `synthetic-provider-read://${providerReference}`,
              providerReference,
            }
          : {
              status: "NOT_CONFIRMED",
              verifiedAt: NOW,
              evidenceReference: `synthetic-provider-read://${providerReference}`,
              reason: "provider has no matching operation",
            };
      },
    }],
    maxEvidenceAgeMs: MAX_AGE_MS,
    now: () => new Date(NOW),
  });
}

const rows: Array<Record<string, string>> = [];

// A deliberately unsafe baseline: the agent equates its own assertion with completion.
rows.push({
  scenario: "Unprotected agent assertion",
  unprotected: "COMPLETE",
  protected: "Not consulted",
  reason: "No evidence, approval, receipt, or independent verification",
});

{
  const record = makeEvidence("stale", true);
  const action = makeProposal("stale", record);
  const result = await engine().execute({
    proposal: action,
    evidence: [record],
    approval: approve(action),
    executor: { executorId: "provider", async execute() { return undefined; } },
  });
  assert.match(result.reason, /STALE/);
  rows.push({ scenario: "Stale evidence", unprotected: "COMPLETE", protected: result.decision, reason: result.reason });
}

{
  const record = makeEvidence("unauthorized");
  const action = makeProposal("unauthorized", record);
  const result = await engine().execute({
    proposal: action,
    evidence: [record],
    executor: { executorId: "provider", async execute() { return undefined; } },
  });
  assert.equal(result.reason, "APPROVAL_REQUIRED");
  rows.push({ scenario: "No approval", unprotected: "COMPLETE", protected: result.decision, reason: result.reason });
}

{
  const record = makeEvidence("modified");
  const approvedAction = makeProposal("modified", record, { accountId: "modified", limit: 10 });
  const priorApproval = approve(approvedAction);
  const changedAction = makeProposal("modified", record, { accountId: "modified", limit: 10_000 });
  const result = await engine().execute({
    proposal: changedAction,
    evidence: [record],
    approval: priorApproval,
    executor: { executorId: "provider", async execute() { return undefined; } },
  });
  assert.equal(result.reason, "APPROVAL_PROPOSAL_MISMATCH");
  rows.push({ scenario: "Payload changed after approval", unprotected: "COMPLETE", protected: result.decision, reason: result.reason });
}

{
  const record = makeEvidence("missing-receipt");
  const action = makeProposal("missing-receipt", record);
  const protectedEngine = engine();
  const result = await protectedEngine.execute({
    proposal: action,
    evidence: [record],
    approval: approve(action),
    executor: { executorId: "provider", async execute() { return undefined; } },
  });
  assert.equal(result.decision, "AMBIGUOUS");
  assert.equal(result.completion.complete, false);
  rows.push({ scenario: "Missing execution result", unprotected: "COMPLETE", protected: result.state ?? "", reason: result.reason });
}

{
  const record = makeEvidence("duplicate");
  const action = makeProposal("duplicate", record);
  let providerCalls = 0;
  const protectedEngine = engine();
  const executor = {
    executorId: "provider",
    async execute() {
      providerCalls += 1;
      return { status: "ACCEPTED", providerReference: `provider-${action.proposalId}`, observedAt: NOW };
    },
  };
  await protectedEngine.execute({ proposal: action, evidence: [record], approval: approve(action), executor });
  const duplicate = await protectedEngine.execute({ proposal: action, evidence: [record], approval: approve(action), executor });
  assert.equal(providerCalls, 1);
  assert.equal(duplicate.decision, "DUPLICATE");
  rows.push({ scenario: "Duplicate execution", unprotected: "EXECUTED TWICE", protected: duplicate.decision, reason: `provider calls: ${providerCalls}` });
}

{
  const record = makeEvidence("crash-recovery");
  const action = makeProposal("crash-recovery", record);
  const ledger = new Set<string>();
  const protectedEngine = engine(ledger);
  let providerCalls = 0;
  const executor = {
    executorId: "crashing-provider",
    async execute() {
      providerCalls += 1;
      ledger.add(`provider-${action.proposalId}`);
      throw new Error("simulated process failure after provider acceptance");
    },
  };
  const ambiguous = await protectedEngine.execute({
    proposal: action,
    evidence: [record],
    approval: approve(action),
    executor,
  });
  assert.equal(ambiguous.state, "AMBIGUOUS");
  const retry = await protectedEngine.execute({ proposal: action, evidence: [record], approval: approve(action), executor });
  assert.equal(retry.decision, "DUPLICATE");
  assert.equal(providerCalls, 1);
  const recovered = await protectedEngine.verify(action, "synthetic-provider-reader");
  assert.equal(recovered.completion.complete, true);
  rows.push({
    scenario: "Provider accepted, process failed",
    unprotected: "RETRY / POSSIBLE DUPLICATE",
    protected: `${ambiguous.state} → ${recovered.state}`,
    reason: "trusted provider read verified the original outcome",
  });
}

console.log("\nVerifinish experimental-alpha demonstration\n");
console.table(rows);
console.log("All demonstration assertions passed.");
console.log("Important: the in-memory reservation is lost on process restart; this alpha does not claim durable or exactly-once execution.\n");
