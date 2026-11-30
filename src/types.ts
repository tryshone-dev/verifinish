export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonObject | readonly JsonValue[];
export interface JsonObject {
  readonly [key: string]: JsonValue;
}

export type EvidenceConclusion = "SUPPORTED" | "REFUTED" | "UNKNOWN";

export interface EvidenceRecord {
  readonly version: 1;
  readonly evidenceId: string;
  readonly subject: string;
  readonly claim: string;
  readonly conclusion: EvidenceConclusion;
  readonly source: {
    readonly kind: "DOCUMENT" | "PROVIDER" | "OBSERVATION";
    readonly reference: string;
  };
  readonly issuerId: string;
  readonly observedAt: string;
  readonly expiresAt: string;
  readonly contentHash: string;
  readonly digest: string;
}

export interface EvidenceRequirement {
  readonly evidenceId: string;
  readonly digest: string;
  readonly subject: string;
  readonly claim: string;
  readonly acceptedConclusions: readonly Exclude<EvidenceConclusion, "UNKNOWN">[];
}

export interface ActionProposal {
  readonly version: 1;
  readonly proposalId: string;
  readonly actionType: string;
  readonly parameters: JsonObject;
  readonly evidenceRequirements: readonly EvidenceRequirement[];
  readonly idempotencyKey: string;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly proposalHash: string;
}

export interface ApprovalReceipt {
  readonly version: 1;
  readonly approvalId: string;
  readonly proposalId: string;
  readonly proposalHash: string;
  readonly approverId: string;
  readonly decision: "APPROVED";
  readonly approvedAt: string;
  readonly expiresAt: string;
}

export type ExternalExecutionResult =
  | {
      readonly status: "ACCEPTED";
      readonly providerReference: string;
      readonly observedAt: string;
    }
  | {
      readonly status: "REJECTED" | "FAILED_BEFORE_SIDE_EFFECT";
      readonly reason: string;
      readonly observedAt: string;
    }
  | {
      readonly status: "AMBIGUOUS";
      readonly reason: string;
      readonly observedAt: string;
      readonly providerReference?: string;
    };

export interface ExecutionReceipt {
  readonly version: 1;
  readonly receiptId: string;
  readonly proposalId: string;
  readonly proposalHash: string;
  readonly executorId: string;
  readonly status: ExternalExecutionResult["status"];
  readonly observedAt: string;
  readonly providerReference?: string;
  readonly reason?: string;
}

export type VerificationStatus = "CONFIRMED" | "NOT_CONFIRMED" | "INCONCLUSIVE";

export interface ExternalVerificationResult {
  readonly status: VerificationStatus;
  readonly verifiedAt: string;
  readonly evidenceReference: string;
  readonly providerReference?: string;
  readonly reason?: string;
}

export interface VerificationReceipt extends ExternalVerificationResult {
  readonly version: 1;
  readonly receiptId: string;
  readonly proposalId: string;
  readonly proposalHash: string;
  readonly verifierId: string;
  readonly trusted: true;
}

export type ActionState =
  | "RESERVED"
  | "EXECUTED_UNVERIFIED"
  | "AMBIGUOUS"
  | "FAILED"
  | "VERIFICATION_REJECTED"
  | "COMPLETE";

export interface ActionSnapshot {
  readonly proposal: ActionProposal;
  readonly state: ActionState;
  readonly reservedAt: string;
  readonly updatedAt: string;
  readonly execution?: ExecutionReceipt;
  readonly verification?: VerificationReceipt;
}

export interface AuditEvent {
  readonly sequence: number;
  readonly eventId: string;
  readonly type:
    | "AUTHORIZATION_BLOCKED"
    | "ACTION_RESERVED"
    | "DUPLICATE_BLOCKED"
    | "IDEMPOTENCY_CONFLICT"
    | "EXECUTION_RECORDED"
    | "OUTCOME_AMBIGUOUS"
    | "VERIFICATION_BLOCKED"
    | "VERIFICATION_RECORDED"
    | "COMPLETION_ACCEPTED";
  readonly proposalId: string;
  readonly proposalHash: string;
  readonly recordedAt: string;
  readonly details: JsonObject;
}

export interface Executor {
  readonly executorId: string;
  execute(proposal: ActionProposal): Promise<unknown>;
}

export interface TrustedVerifier {
  readonly verifierId: string;
  verify(input: {
    readonly proposal: ActionProposal;
    readonly action: ActionSnapshot;
  }): Promise<unknown>;
}

export interface TrustedEvidenceAuthority {
  readonly issuerId: string;
  validate(record: EvidenceRecord): Promise<boolean>;
}

export interface ApprovalAuthority {
  authenticate(input: {
    readonly proposal: ActionProposal;
    readonly approval: ApprovalReceipt;
  }): Promise<boolean>;
}

export interface CompletionDecision {
  readonly complete: boolean;
  readonly reason:
    | "VERIFIED"
    | "NO_EXECUTION"
    | "EXECUTION_NOT_ELIGIBLE"
    | "NO_VERIFICATION"
    | "UNTRUSTED_VERIFIER"
    | "VERIFICATION_NOT_CONFIRMED"
    | "RECEIPT_MISMATCH"
    | "UNKNOWN_STATE";
}

export interface OperationDecision {
  readonly decision: "EXECUTED" | "BLOCKED" | "DUPLICATE" | "AMBIGUOUS" | "FAILED" | "VERIFIED";
  readonly reason: string;
  readonly state?: ActionState;
  readonly completion: CompletionDecision;
  readonly executionReceipt?: ExecutionReceipt;
  readonly verificationReceipt?: VerificationReceipt;
}
