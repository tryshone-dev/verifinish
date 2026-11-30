import {
  CompletionEngine,
  bindEvidence,
  createActionProposal,
  createApprovalReceipt,
  createEvidenceRecord,
} from "../src/index.js";

const now = "2026-01-15T12:00:00.000Z";
const evidence = createEvidenceRecord({
  subject: "synthetic-ticket-42",
  claim: "ticket is open",
  conclusion: "SUPPORTED",
  source: { kind: "PROVIDER", reference: "synthetic://tickets/42" },
  issuerId: "ticket-reader",
  observedAt: "2026-01-15T11:59:00.000Z",
  expiresAt: "2026-01-15T12:05:00.000Z",
  contentHash: "sha256:synthetic-ticket-state",
});

const proposal = createActionProposal({
  actionType: "synthetic.ticket.close",
  parameters: { ticketId: 42, resolution: "demonstrated" },
  evidenceRequirements: [bindEvidence(evidence)],
  idempotencyKey: "ticket-42",
  createdAt: now,
  expiresAt: "2026-01-15T12:10:00.000Z",
});

const approval = createApprovalReceipt({
  proposal,
  approverId: "demo-reviewer",
  approvedAt: now,
  expiresAt: "2026-01-15T12:05:00.000Z",
});

const engine = new CompletionEngine({
  maxEvidenceAgeMs: 5 * 60_000,
  trustedApproverIds: ["demo-reviewer"],
  approvalAuthority: {
    async authenticate({ approval: receipt }) {
      return receipt.approvalId === approval.approvalId;
    },
  },
  trustedEvidenceAuthorities: [{
    issuerId: "ticket-reader",
    async validate(record) {
      return record.source.reference === "synthetic://tickets/42";
    },
  }],
  trustedVerifiers: [{
    verifierId: "ticket-provider-reader",
    async verify() {
      return {
        status: "CONFIRMED",
        verifiedAt: now,
        evidenceReference: "synthetic-read://tickets/42/closed",
        providerReference: "synthetic-operation-42",
      };
    },
  }],
  now: () => new Date(now),
});

const execution = await engine.execute({
  proposal,
  evidence: [evidence],
  approval,
  executor: {
    executorId: "ticket-provider",
    async execute() {
      return { status: "ACCEPTED", providerReference: "synthetic-operation-42", observedAt: now };
    },
  },
});

console.log("After execution:", execution.completion); // complete: false
console.log("After verification:", (await engine.verify(proposal, "ticket-provider-reader")).completion); // complete: true
