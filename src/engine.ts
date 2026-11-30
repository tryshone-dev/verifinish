import { validateApproval } from "./approval.js";
import { deepFreeze, newId, parseInstant, requireNonEmpty } from "./canonical.js";
import { determineCompletion } from "./completion.js";
import { evaluateEvidence } from "./evidence.js";
import { proposalIsCurrent, verifyProposalIntegrity } from "./proposal.js";
import { auditDetails, InMemoryCompletionStore } from "./store.js";
import type {
  ActionProposal,
  ApprovalAuthority,
  ApprovalReceipt,
  EvidenceRecord,
  ExecutionReceipt,
  Executor,
  ExternalExecutionResult,
  ExternalVerificationResult,
  OperationDecision,
  TrustedEvidenceAuthority,
  TrustedVerifier,
  VerificationReceipt,
} from "./types.js";

export interface CompletionEngineOptions {
  readonly trustedApproverIds?: readonly string[];
  readonly approvalPolicy?: (proposal: ActionProposal) => boolean;
  readonly approvalAuthority?: ApprovalAuthority;
  readonly trustedEvidenceAuthorities: readonly TrustedEvidenceAuthority[];
  readonly trustedVerifiers: readonly TrustedVerifier[];
  readonly maxEvidenceAgeMs: number;
  readonly now?: () => Date;
}

function isExecutionResult(value: unknown): value is ExternalExecutionResult {
  if (!value || typeof value !== "object") return false;
  const result = value as Record<string, unknown>;
  if (!["ACCEPTED", "REJECTED", "FAILED_BEFORE_SIDE_EFFECT", "AMBIGUOUS"].includes(String(result.status))) {
    return false;
  }
  if (typeof result.observedAt !== "string" || !Number.isFinite(Date.parse(result.observedAt))) return false;
  if (result.status === "ACCEPTED") return typeof result.providerReference === "string" && result.providerReference.trim().length > 0;
  return typeof result.reason === "string" && result.reason.trim().length > 0;
}

function isVerificationResult(value: unknown): value is ExternalVerificationResult {
  if (!value || typeof value !== "object") return false;
  const result = value as Record<string, unknown>;
  if (!["CONFIRMED", "NOT_CONFIRMED", "INCONCLUSIVE"].includes(String(result.status))) return false;
  if (typeof result.verifiedAt !== "string" || !Number.isFinite(Date.parse(result.verifiedAt))) return false;
  if (typeof result.evidenceReference !== "string" || !result.evidenceReference.trim()) return false;
  if (result.status === "CONFIRMED") {
    return typeof result.providerReference === "string" && result.providerReference.trim().length > 0;
  }
  return result.reason === undefined || (typeof result.reason === "string" && result.reason.trim().length > 0);
}

export class CompletionEngine {
  readonly #trustedApproverIds: ReadonlySet<string>;
  readonly #approvalPolicy: (proposal: ActionProposal) => boolean;
  readonly #approvalAuthority: ApprovalAuthority | undefined;
  readonly #evidenceAuthorities = new Map<string, TrustedEvidenceAuthority>();
  readonly #verifiers = new Map<string, TrustedVerifier>();
  readonly #maxEvidenceAgeMs: number;
  readonly #now: () => Date;
  readonly #store: InMemoryCompletionStore;

  constructor(options: CompletionEngineOptions) {
    if (!Number.isFinite(options.maxEvidenceAgeMs) || options.maxEvidenceAgeMs <= 0) {
      throw new RangeError("maxEvidenceAgeMs must be positive");
    }
    this.#trustedApproverIds = new Set(options.trustedApproverIds ?? []);
    this.#approvalPolicy = options.approvalPolicy ?? (() => true);
    this.#approvalAuthority = options.approvalAuthority;
    this.#maxEvidenceAgeMs = options.maxEvidenceAgeMs;
    this.#now = options.now ?? (() => new Date());
    this.#store = new InMemoryCompletionStore();
    for (const authority of options.trustedEvidenceAuthorities) {
      const id = requireNonEmpty(authority.issuerId, "issuerId");
      if (this.#evidenceAuthorities.has(id)) throw new TypeError(`duplicate issuerId: ${id}`);
      this.#evidenceAuthorities.set(id, authority);
    }
    for (const verifier of options.trustedVerifiers) {
      const id = requireNonEmpty(verifier.verifierId, "verifierId");
      if (this.#verifiers.has(id)) throw new TypeError(`duplicate verifierId: ${id}`);
      this.#verifiers.set(id, verifier);
    }
  }

  async execute(input: {
    readonly proposal: ActionProposal;
    readonly evidence: readonly EvidenceRecord[];
    readonly approval?: ApprovalReceipt;
    readonly executor: Executor;
  }): Promise<OperationDecision> {
    const now = this.#instant();
    const blocked = await this.#authorize(input.proposal, input.evidence, input.approval, now);
    if (blocked) return blocked;
    if (!input.executor.executorId?.trim()) {
      return this.#authorizationBlocked(input.proposal, now, "EXECUTOR_ID_REQUIRED");
    }

    const reservation = this.#store.reserve(input.proposal, now);
    if (reservation.status === "CONFLICT") {
      this.#event("IDEMPOTENCY_CONFLICT", input.proposal, now, { reason: "IDEMPOTENCY_KEY_REUSED" });
      return this.#decision("BLOCKED", "IDEMPOTENCY_KEY_REUSED", reservation.action);
    }
    if (reservation.status === "DUPLICATE") {
      this.#event("DUPLICATE_BLOCKED", input.proposal, now, { state: reservation.action.state });
      return this.#decision("DUPLICATE", "EXECUTION_ALREADY_RESERVED", reservation.action);
    }
    this.#event("ACTION_RESERVED", input.proposal, now, { idempotencyKey: input.proposal.idempotencyKey });

    let result: unknown;
    try {
      result = await input.executor.execute(input.proposal);
    } catch (error) {
      result = {
        status: "AMBIGUOUS",
        reason: `executor threw after reservation: ${error instanceof Error ? error.message : "unknown error"}`,
        observedAt: this.#instant(),
      } satisfies ExternalExecutionResult;
    }
    let executionResult: ExternalExecutionResult = isExecutionResult(result)
      ? result
      : {
        status: "AMBIGUOUS",
        reason: "executor returned no valid structured result",
        observedAt: this.#instant(),
      };
    const recordedAt = this.#instant();
    if (
      executionResult.status !== "AMBIGUOUS"
      && (
        parseInstant(executionResult.observedAt, "execution.observedAt") < parseInstant(reservation.action.reservedAt, "reservedAt")
        || parseInstant(executionResult.observedAt, "execution.observedAt") > parseInstant(recordedAt, "now")
      )
    ) {
      executionResult = {
        status: "AMBIGUOUS",
        reason: "executor timestamp is outside the reserved attempt window",
        observedAt: recordedAt,
      };
    }
    const receipt = this.#executionReceipt(input.proposal, input.executor.executorId, executionResult);
    const action = this.#store.recordExecution(input.proposal, receipt, this.#instant());
    this.#event("EXECUTION_RECORDED", input.proposal, this.#instant(), { status: receipt.status });
    if (receipt.status === "AMBIGUOUS") {
      this.#event("OUTCOME_AMBIGUOUS", input.proposal, this.#instant(), { reason: receipt.reason ?? "unknown" });
      return this.#decision("AMBIGUOUS", "OUTCOME_REQUIRES_VERIFICATION", action, receipt);
    }
    if (receipt.status !== "ACCEPTED") {
      return this.#decision("FAILED", receipt.status, action, receipt);
    }
    return this.#decision("EXECUTED", "INDEPENDENT_VERIFICATION_REQUIRED", action, receipt);
  }

  async verify(proposal: ActionProposal, verifierId: string): Promise<OperationDecision> {
    const now = this.#instant();
    if (!verifyProposalIntegrity(proposal)) {
      return this.#verificationBlocked(proposal, now, "PROPOSAL_INTEGRITY_FAILED");
    }
    const action = this.#store.get(proposal);
    if (!action) return this.#verificationBlocked(proposal, now, "NO_RESERVED_EXECUTION");
    if (!action.execution) return this.#verificationBlocked(proposal, now, "NO_EXECUTION_RECEIPT", action);
    if (action.state === "COMPLETE") return this.#decision("VERIFIED", "ALREADY_VERIFIED", action);
    const verifier = this.#verifiers.get(verifierId);
    if (!verifier) return this.#verificationBlocked(proposal, now, "UNTRUSTED_VERIFIER", action);

    let result: unknown;
    try {
      result = await verifier.verify({ proposal, action });
    } catch {
      result = undefined;
    }
    if (!isVerificationResult(result)) {
      return this.#verificationBlocked(proposal, this.#instant(), "INVALID_VERIFICATION_RESULT", action);
    }
    const verifiedAt = parseInstant(result.verifiedAt, "verifiedAt");
    const checkedAt = parseInstant(this.#instant(), "now");
    if (verifiedAt > checkedAt) {
      return this.#verificationBlocked(proposal, this.#instant(), "FUTURE_DATED_VERIFICATION", action);
    }
    const verificationNotBefore = Math.max(
      parseInstant(action.reservedAt, "reservedAt"),
      parseInstant(action.execution.observedAt, "execution.observedAt"),
    );
    if (verifiedAt < verificationNotBefore) {
      return this.#verificationBlocked(proposal, this.#instant(), "STALE_VERIFICATION", action);
    }
    if (
      result.status === "CONFIRMED"
      && action.execution?.providerReference
      && action.execution.providerReference !== result.providerReference
    ) {
      return this.#verificationBlocked(proposal, this.#instant(), "PROVIDER_REFERENCE_MISMATCH", action);
    }
    const receipt: VerificationReceipt = deepFreeze({
      version: 1,
      receiptId: newId("verification"),
      proposalId: proposal.proposalId,
      proposalHash: proposal.proposalHash,
      verifierId,
      trusted: true,
      status: result.status,
      verifiedAt: result.verifiedAt,
      evidenceReference: result.evidenceReference,
      ...(result.providerReference ? { providerReference: result.providerReference } : {}),
      ...(result.reason ? { reason: result.reason } : {}),
    });
    const updated = this.#store.recordVerification(proposal, receipt, this.#instant());
    this.#event("VERIFICATION_RECORDED", proposal, this.#instant(), { status: receipt.status, verifierId });
    const completion = determineCompletion(updated);
    if (completion.complete) {
      this.#event("COMPLETION_ACCEPTED", proposal, this.#instant(), { verifierId });
      return {
        decision: "VERIFIED",
        reason: "COMPLETION_VERIFIED",
        state: updated.state,
        completion,
        verificationReceipt: receipt,
      };
    }
    return {
      decision: receipt.status === "NOT_CONFIRMED" ? "FAILED" : "BLOCKED",
      reason: receipt.status === "NOT_CONFIRMED" ? "OUTCOME_NOT_CONFIRMED" : "VERIFICATION_INCONCLUSIVE",
      state: updated.state,
      completion,
      verificationReceipt: receipt,
    };
  }

  status(proposal: ActionProposal): ReturnType<InMemoryCompletionStore["get"]> {
    return this.#store.get(proposal);
  }

  auditHistory(): ReturnType<InMemoryCompletionStore["auditHistory"]> {
    return this.#store.auditHistory();
  }

  async #authorize(
    proposal: ActionProposal,
    evidence: readonly EvidenceRecord[],
    approval: ApprovalReceipt | undefined,
    now: string,
  ): Promise<OperationDecision | undefined> {
    if (!verifyProposalIntegrity(proposal)) return this.#authorizationBlocked(proposal, now, "PROPOSAL_INTEGRITY_FAILED");
    if (!proposalIsCurrent(proposal, now)) return this.#authorizationBlocked(proposal, now, "PROPOSAL_NOT_CURRENT");
    const evidenceResult = evaluateEvidence({
      requirements: proposal.evidenceRequirements,
      evidence,
      now,
      maxAgeMs: this.#maxEvidenceAgeMs,
    });
    if (!evidenceResult.accepted) {
      return this.#authorizationBlocked(
        proposal,
        now,
        `EVIDENCE_${evidenceResult.checks.map((check) => check.code).join("_")}`,
      );
    }
    const evidenceById = new Map(evidence.map((record) => [record.evidenceId, record]));
    for (const requirement of proposal.evidenceRequirements) {
      const record = evidenceById.get(requirement.evidenceId);
      if (!record) return this.#authorizationBlocked(proposal, now, "EVIDENCE_AUTHORITY_MISSING_RECORD");
      const authority = this.#evidenceAuthorities.get(record.issuerId);
      if (!authority) return this.#authorizationBlocked(proposal, now, "UNTRUSTED_EVIDENCE_ISSUER");
      let authentic = false;
      try {
        authentic = await authority.validate(record);
      } catch {
        authentic = false;
      }
      if (!authentic) return this.#authorizationBlocked(proposal, now, "EVIDENCE_AUTHENTICATION_FAILED");
    }
    let approvalRequired = true;
    try {
      approvalRequired = this.#approvalPolicy(proposal) === true;
    } catch {
      return this.#authorizationBlocked(proposal, now, "APPROVAL_POLICY_FAILED");
    }
    const approvalResult = validateApproval({
      proposal,
      approval,
      required: approvalRequired,
      trustedApproverIds: this.#trustedApproverIds,
      now,
    });
    if (!approvalResult.accepted) return this.#authorizationBlocked(proposal, now, approvalResult.reason);
    if (approvalRequired) {
      if (!approval || !this.#approvalAuthority) {
        return this.#authorizationBlocked(proposal, now, "APPROVAL_AUTHORITY_REQUIRED");
      }
      let authenticated = false;
      try {
        authenticated = await this.#approvalAuthority.authenticate({ proposal, approval });
      } catch {
        authenticated = false;
      }
      if (!authenticated) return this.#authorizationBlocked(proposal, now, "APPROVAL_AUTHENTICATION_FAILED");
    }
    return undefined;
  }

  #authorizationBlocked(proposal: ActionProposal, now: string, reason: string): OperationDecision {
    this.#event("AUTHORIZATION_BLOCKED", proposal, now, { reason });
    return { decision: "BLOCKED", reason, completion: { complete: false, reason: "NO_EXECUTION" } };
  }

  #verificationBlocked(
    proposal: ActionProposal,
    now: string,
    reason: string,
    action = this.#store.get(proposal),
  ): OperationDecision {
    this.#event("VERIFICATION_BLOCKED", proposal, now, { reason });
    return {
      decision: "BLOCKED",
      reason,
      ...(action ? { state: action.state, completion: determineCompletion(action) } : {
        completion: { complete: false, reason: "NO_EXECUTION" as const },
      }),
    };
  }

  #executionReceipt(
    proposal: ActionProposal,
    executorId: string,
    result: ExternalExecutionResult,
  ): ExecutionReceipt {
    return deepFreeze({
      version: 1,
      receiptId: newId("execution"),
      proposalId: proposal.proposalId,
      proposalHash: proposal.proposalHash,
      executorId,
      status: result.status,
      observedAt: result.observedAt,
      ...(result.status === "ACCEPTED" ? { providerReference: result.providerReference } : {}),
      ...(result.status === "AMBIGUOUS" && result.providerReference
        ? { providerReference: result.providerReference }
        : {}),
      ...(result.status !== "ACCEPTED" ? { reason: result.reason } : {}),
    });
  }

  #decision(
    decision: OperationDecision["decision"],
    reason: string,
    action: NonNullable<ReturnType<InMemoryCompletionStore["get"]>>,
    executionReceipt?: ExecutionReceipt,
  ): OperationDecision {
    return {
      decision,
      reason,
      state: action.state,
      completion: determineCompletion(action),
      ...(executionReceipt ? { executionReceipt } : {}),
    };
  }

  #event(
    type: Parameters<InMemoryCompletionStore["appendEvent"]>[0]["type"],
    proposal: ActionProposal,
    recordedAt: string,
    details: Record<string, string | number | boolean | null>,
  ): void {
    this.#store.appendEvent({
      type,
      proposalId: proposal.proposalId,
      proposalHash: proposal.proposalHash,
      recordedAt,
      details: auditDetails(details),
    });
  }

  #instant(): string {
    return this.#now().toISOString();
  }
}
