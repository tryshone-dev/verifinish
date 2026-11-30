# Quick start

Verifinish `0.1.0-alpha.1` is publicly available under Apache-2.0 from its GitHub release. Install the published artifact:

```sh
npm install "https://github.com/tryshone-dev/verifinish/releases/download/v0.1.0-alpha.1/verifinish-0.1.0-alpha.1.tgz"
```

This command was verified in a clean Node.js 22 ESM project. Verifinish has not been published to the npm registry; `npm install verifinish` is not supported for this release. The release artifact SHA-256 is `31189d353f1f4795add8d35cdd3d7771765c1c360dfdacdf668f73ac6a55e379`.

```ts
import {
  CompletionEngine,
  bindEvidence,
  createActionProposal,
  createApprovalReceipt,
  createEvidenceRecord,
} from "verifinish";

const now = "2026-01-15T12:00:00.000Z";
const closedOperations = new Set<string>();
const validApprovalIds = new Set<string>();

const evidence = createEvidenceRecord({
  subject: "ticket-42",
  claim: "ticket is open",
  conclusion: "SUPPORTED",
  source: { kind: "PROVIDER", reference: "ticket-api://42" },
  issuerId: "ticket-reader",
  observedAt: "2026-01-15T11:59:00.000Z",
  expiresAt: "2026-01-15T12:05:00.000Z",
  contentHash: "sha256:synthetic-ticket-open",
});

const proposal = createActionProposal({
  actionType: "ticket.close",
  parameters: { ticketId: 42 },
  evidenceRequirements: [bindEvidence(evidence)],
  idempotencyKey: "ticket-close-42",
  createdAt: now,
  expiresAt: "2026-01-15T12:10:00.000Z",
});

const approval = createApprovalReceipt({
  proposal,
  approverId: "reviewer-1",
  approvedAt: now,
  expiresAt: "2026-01-15T12:05:00.000Z",
});
validApprovalIds.add(approval.approvalId);

const engine = new CompletionEngine({
  maxEvidenceAgeMs: 5 * 60_000,
  trustedApproverIds: ["reviewer-1"],
  now: () => new Date(now),
  trustedEvidenceAuthorities: [{
    issuerId: "ticket-reader",
    async validate(record) {
      // A real implementation reads an authenticated provider or signed store.
      return record.source.reference === "ticket-api://42";
    },
  }],
  approvalAuthority: {
    async authenticate({ approval: receipt }) {
      // A real implementation consults the host approval system.
      return validApprovalIds.has(receipt.approvalId);
    },
  },
  trustedVerifiers: [{
    verifierId: "ticket-provider-reader",
    async verify({ proposal: current }) {
      const reference = `close-${current.proposalId}`;
      return closedOperations.has(reference)
        ? {
            status: "CONFIRMED",
            verifiedAt: now,
            evidenceReference: `ticket-api://operations/${reference}`,
            providerReference: reference,
          }
        : {
            status: "NOT_CONFIRMED",
            verifiedAt: now,
            evidenceReference: "ticket-api://operations/missing",
            reason: "operation not found",
          };
    },
  }],
});

const execution = await engine.execute({
  proposal,
  evidence: [evidence],
  approval,
  executor: {
    executorId: "ticket-provider",
    async execute(current) {
      const providerReference = `close-${current.proposalId}`;
      closedOperations.add(providerReference);
      return { status: "ACCEPTED", providerReference, observedAt: now };
    },
  },
});

console.log(execution.state);               // EXECUTED_UNVERIFIED
console.log(execution.completion.complete); // false

const verified = await engine.verify(proposal, "ticket-provider-reader");
console.log(verified.state);                // COMPLETE
console.log(verified.completion.complete);  // true
```

The example is intentionally synthetic. Provider acceptance alone remains incomplete; only the later configured read can produce `complete: true`.
