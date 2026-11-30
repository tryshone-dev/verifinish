import {
  CompletionEngine,
  bindEvidence,
  createActionProposal,
  createApprovalReceipt,
  createEvidenceRecord,
  type ActionProposal,
  type ApprovalReceipt,
  type EvidenceInput,
  type EvidenceRecord,
  type ExternalVerificationResult,
  type TrustedVerifier,
} from "../src/index.js";

export const NOW = "2026-01-15T12:00:00.000Z";
export const HOUR = 60 * 60 * 1_000;

export function evidence(overrides: Partial<EvidenceInput> = {}): EvidenceRecord {
  return createEvidenceRecord({
    evidenceId: "evidence_account_active",
    subject: "account_demo",
    claim: "account is active",
    conclusion: "SUPPORTED",
    source: { kind: "PROVIDER", reference: "provider://accounts/demo" },
    issuerId: "account-reader",
    observedAt: "2026-01-15T11:30:00.000Z",
    expiresAt: "2026-01-15T13:30:00.000Z",
    contentHash: "sha256:synthetic-account-snapshot",
    ...overrides,
  });
}

export function proposal(
  record: EvidenceRecord,
  overrides: Partial<Parameters<typeof createActionProposal>[0]> = {},
): ActionProposal {
  return createActionProposal({
    proposalId: "proposal_demo",
    actionType: "synthetic.message.send",
    parameters: { recipient: "demo@example.invalid", body: "Synthetic hello" },
    evidenceRequirements: [bindEvidence(record)],
    idempotencyKey: "synthetic-send-demo",
    createdAt: "2026-01-15T11:45:00.000Z",
    expiresAt: "2026-01-15T12:45:00.000Z",
    ...overrides,
  });
}

export function approval(action: ActionProposal, approverId = "human-reviewer"): ApprovalReceipt {
  return createApprovalReceipt({
    proposal: action,
    approverId,
    approvedAt: "2026-01-15T11:50:00.000Z",
    expiresAt: "2026-01-15T12:30:00.000Z",
    approvalId: `approval_${action.proposalId}`,
  });
}

export function verifier(
  result: ExternalVerificationResult | undefined,
  verifierId = "trusted-provider-reader",
): TrustedVerifier {
  return {
    verifierId,
    async verify() {
      return result;
    },
  };
}

export function engineWith(
  verifiers: readonly TrustedVerifier[] = [],
  now = NOW,
): CompletionEngine {
  return new CompletionEngine({
    trustedApproverIds: ["human-reviewer"],
    approvalAuthority: {
      async authenticate({ approval: receipt }) {
        return receipt.approvalId.startsWith("approval_");
      },
    },
    trustedEvidenceAuthorities: [{
      issuerId: "account-reader",
      async validate(record) {
        return record.source.kind === "PROVIDER" && record.source.reference.startsWith("provider://accounts/");
      },
    }],
    trustedVerifiers: verifiers,
    maxEvidenceAgeMs: HOUR,
    now: () => new Date(now),
  });
}
