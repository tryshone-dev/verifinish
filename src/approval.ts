import { deepFreeze, newId, parseInstant, requireNonEmpty } from "./canonical.js";
import { verifyProposalIntegrity } from "./proposal.js";
import type { ActionProposal, ApprovalReceipt } from "./types.js";

export function createApprovalReceipt(input: {
  readonly proposal: ActionProposal;
  readonly approverId: string;
  readonly approvedAt: string;
  readonly expiresAt: string;
  readonly approvalId?: string;
}): ApprovalReceipt {
  if (!verifyProposalIntegrity(input.proposal)) throw new TypeError("cannot approve a modified proposal");
  const approved = parseInstant(input.approvedAt, "approvedAt");
  const expires = parseInstant(input.expiresAt, "expiresAt");
  if (expires <= approved) throw new RangeError("approval expiresAt must be after approvedAt");
  return deepFreeze({
    version: 1,
    approvalId: input.approvalId ? requireNonEmpty(input.approvalId, "approvalId") : newId("approval"),
    proposalId: input.proposal.proposalId,
    proposalHash: input.proposal.proposalHash,
    approverId: requireNonEmpty(input.approverId, "approverId"),
    decision: "APPROVED",
    approvedAt: input.approvedAt,
    expiresAt: input.expiresAt,
  });
}

export type ApprovalValidation =
  | { readonly accepted: true }
  | { readonly accepted: false; readonly reason: string };

export function validateApproval(input: {
  readonly proposal: ActionProposal;
  readonly approval?: ApprovalReceipt;
  readonly required: boolean;
  readonly trustedApproverIds: ReadonlySet<string>;
  readonly now: string;
}): ApprovalValidation {
  if (!input.required) return { accepted: true };
  if (!input.approval) return { accepted: false, reason: "APPROVAL_REQUIRED" };
  if (input.approval.decision !== "APPROVED") return { accepted: false, reason: "APPROVAL_NOT_APPROVED" };
  if (!input.trustedApproverIds.has(input.approval.approverId)) {
    return { accepted: false, reason: "UNTRUSTED_APPROVER" };
  }
  if (
    input.approval.proposalId !== input.proposal.proposalId
    || input.approval.proposalHash !== input.proposal.proposalHash
  ) {
    return { accepted: false, reason: "APPROVAL_PROPOSAL_MISMATCH" };
  }
  const now = parseInstant(input.now, "now");
  const approved = parseInstant(input.approval.approvedAt, "approval.approvedAt");
  const expires = parseInstant(input.approval.expiresAt, "approval.expiresAt");
  const proposalCreated = parseInstant(input.proposal.createdAt, "proposal.createdAt");
  if (approved < proposalCreated || approved > now || expires <= now) {
    return { accepted: false, reason: "APPROVAL_NOT_CURRENT" };
  }
  return { accepted: true };
}
