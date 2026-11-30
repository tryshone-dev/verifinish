import { deepFreeze, newId } from "./canonical.js";
import { determineCompletion } from "./completion.js";
import type {
  ActionProposal,
  ActionSnapshot,
  ActionState,
  AuditEvent,
  ExecutionReceipt,
  JsonObject,
  VerificationReceipt,
} from "./types.js";

interface MutableAction {
  proposal: ActionProposal;
  state: ActionState;
  reservedAt: string;
  updatedAt: string;
  execution?: ExecutionReceipt;
  verification?: VerificationReceipt;
}

export type ReservationResult =
  | { readonly status: "RESERVED"; readonly action: ActionSnapshot }
  | { readonly status: "DUPLICATE"; readonly action: ActionSnapshot }
  | { readonly status: "CONFLICT"; readonly action: ActionSnapshot };

export class InMemoryCompletionStore {
  readonly #actionsByKey = new Map<string, MutableAction>();
  readonly #events: AuditEvent[] = [];

  reserve(proposal: ActionProposal, now: string): ReservationResult {
    const existing = this.#actionsByKey.get(proposal.idempotencyKey);
    if (existing) {
      return {
        status: existing.proposal.proposalHash === proposal.proposalHash ? "DUPLICATE" : "CONFLICT",
        action: this.#snapshot(existing),
      };
    }
    const action: MutableAction = {
      proposal,
      state: "RESERVED",
      reservedAt: now,
      updatedAt: now,
    };
    this.#actionsByKey.set(proposal.idempotencyKey, action);
    return { status: "RESERVED", action: this.#snapshot(action) };
  }

  get(proposal: ActionProposal): ActionSnapshot | undefined {
    const action = this.#actionsByKey.get(proposal.idempotencyKey);
    if (!action || action.proposal.proposalHash !== proposal.proposalHash) return undefined;
    return this.#snapshot(action);
  }

  recordExecution(proposal: ActionProposal, receipt: ExecutionReceipt, now: string): ActionSnapshot {
    const action = this.#requireAction(proposal);
    action.execution = receipt;
    action.updatedAt = now;
    action.state = receipt.status === "ACCEPTED"
      ? "EXECUTED_UNVERIFIED"
      : receipt.status === "AMBIGUOUS"
        ? "AMBIGUOUS"
        : "FAILED";
    return this.#snapshot(action);
  }

  recordVerification(proposal: ActionProposal, receipt: VerificationReceipt, now: string): ActionSnapshot {
    const action = this.#requireAction(proposal);
    action.verification = receipt;
    action.updatedAt = now;
    const snapshot = this.#snapshot(action);
    const completion = determineCompletion(snapshot);
    if (completion.complete) action.state = "COMPLETE";
    else if (receipt.status === "NOT_CONFIRMED") action.state = "VERIFICATION_REJECTED";
    return this.#snapshot(action);
  }

  appendEvent(input: Omit<AuditEvent, "sequence" | "eventId">): AuditEvent {
    const event = deepFreeze({
      ...input,
      sequence: this.#events.length + 1,
      eventId: newId("event"),
    });
    this.#events.push(event);
    return event;
  }

  auditHistory(): readonly AuditEvent[] {
    return deepFreeze([...this.#events]);
  }

  #requireAction(proposal: ActionProposal): MutableAction {
    const action = this.#actionsByKey.get(proposal.idempotencyKey);
    if (!action || action.proposal.proposalHash !== proposal.proposalHash) {
      throw new Error("action was not reserved for this proposal");
    }
    return action;
  }

  #snapshot(action: MutableAction): ActionSnapshot {
    return deepFreeze({
      proposal: action.proposal,
      state: action.state,
      reservedAt: action.reservedAt,
      updatedAt: action.updatedAt,
      ...(action.execution ? { execution: action.execution } : {}),
      ...(action.verification ? { verification: action.verification } : {}),
    });
  }
}

export function auditDetails(details: Record<string, string | number | boolean | null>): JsonObject {
  return details;
}
