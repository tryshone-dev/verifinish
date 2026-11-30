import { assertJsonValue, deepFreeze, newId, parseInstant, requireNonEmpty, sha256 } from "./canonical.js";
import type { ActionProposal, EvidenceRequirement, JsonObject } from "./types.js";

export interface ActionProposalInput {
  readonly proposalId?: string;
  readonly actionType: string;
  readonly parameters: JsonObject;
  readonly evidenceRequirements: readonly EvidenceRequirement[];
  readonly idempotencyKey: string;
  readonly createdAt: string;
  readonly expiresAt: string;
}

function proposalBody(proposal: Omit<ActionProposal, "proposalHash">): JsonObject {
  return {
    version: proposal.version,
    proposalId: proposal.proposalId,
    actionType: proposal.actionType,
    parameters: proposal.parameters,
    evidenceRequirements: proposal.evidenceRequirements.map((item) => ({
      evidenceId: item.evidenceId,
      digest: item.digest,
      subject: item.subject,
      claim: item.claim,
      acceptedConclusions: item.acceptedConclusions,
    })),
    idempotencyKey: proposal.idempotencyKey,
    createdAt: proposal.createdAt,
    expiresAt: proposal.expiresAt,
  };
}

export function createActionProposal(input: ActionProposalInput): ActionProposal {
  const created = parseInstant(input.createdAt, "createdAt");
  const expires = parseInstant(input.expiresAt, "expiresAt");
  if (expires <= created) throw new RangeError("expiresAt must be after createdAt");
  if (input.evidenceRequirements.length === 0) {
    throw new TypeError("at least one evidence requirement is required");
  }
  assertJsonValue(input.parameters);
  const body: Omit<ActionProposal, "proposalHash"> = {
    version: 1,
    proposalId: input.proposalId ? requireNonEmpty(input.proposalId, "proposalId") : newId("proposal"),
    actionType: requireNonEmpty(input.actionType, "actionType"),
    parameters: input.parameters,
    evidenceRequirements: input.evidenceRequirements.map((requirement) => deepFreeze({
      evidenceId: requireNonEmpty(requirement.evidenceId, "evidenceId"),
      digest: requireNonEmpty(requirement.digest, "evidence digest"),
      subject: requireNonEmpty(requirement.subject, "evidence subject"),
      claim: requireNonEmpty(requirement.claim, "evidence claim"),
      acceptedConclusions: [...requirement.acceptedConclusions],
    })),
    idempotencyKey: requireNonEmpty(input.idempotencyKey, "idempotencyKey"),
    createdAt: input.createdAt,
    expiresAt: input.expiresAt,
  };
  return deepFreeze({ ...body, proposalHash: sha256(proposalBody(body)) });
}

export function verifyProposalIntegrity(proposal: ActionProposal): boolean {
  const { proposalHash: _hash, ...body } = proposal;
  return proposal.proposalHash === sha256(proposalBody(body));
}

export function proposalIsCurrent(proposal: ActionProposal, now: string): boolean {
  const timestamp = parseInstant(now, "now");
  const created = parseInstant(proposal.createdAt, "proposal.createdAt");
  const expires = parseInstant(proposal.expiresAt, "proposal.expiresAt");
  return created <= timestamp && expires > timestamp;
}
