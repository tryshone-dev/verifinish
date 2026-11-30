import type { ActionSnapshot, CompletionDecision } from "./types.js";

const KNOWN_STATES = new Set([
  "RESERVED",
  "EXECUTED_UNVERIFIED",
  "AMBIGUOUS",
  "FAILED",
  "VERIFICATION_REJECTED",
  "COMPLETE",
]);

export function determineCompletion(action: unknown): CompletionDecision {
  if (!action || typeof action !== "object") return { complete: false, reason: "UNKNOWN_STATE" };
  const candidate = action as Partial<ActionSnapshot>;
  if (!candidate.state || !KNOWN_STATES.has(candidate.state)) return { complete: false, reason: "UNKNOWN_STATE" };
  if (!candidate.execution) return { complete: false, reason: "NO_EXECUTION" };
  if (!["ACCEPTED", "AMBIGUOUS"].includes(candidate.execution.status)) {
    return { complete: false, reason: "EXECUTION_NOT_ELIGIBLE" };
  }
  if (!candidate.verification) return { complete: false, reason: "NO_VERIFICATION" };
  if (candidate.verification.trusted !== true) return { complete: false, reason: "UNTRUSTED_VERIFIER" };
  if (candidate.verification.status !== "CONFIRMED") {
    return { complete: false, reason: "VERIFICATION_NOT_CONFIRMED" };
  }
  if (
    candidate.verification.proposalId !== candidate.proposal?.proposalId
    || candidate.verification.proposalHash !== candidate.proposal?.proposalHash
    || candidate.execution.proposalHash !== candidate.proposal?.proposalHash
    || (
      candidate.execution.providerReference !== undefined
      && candidate.execution.providerReference !== candidate.verification.providerReference
    )
  ) {
    return { complete: false, reason: "RECEIPT_MISMATCH" };
  }
  return { complete: true, reason: "VERIFIED" };
}
