# Architecture

## Design boundary

The library does not orchestrate agents, host tools, authenticate users, or provide a database. It sits around one side-effecting tool call and decides whether the action may execute and whether its outcome may be called complete.

```text
Evidence records
      │
      ▼
Immutable proposal ── exact hash ──► Approval receipt
      │                                  │
      └──────── authorization gate ◄─────┘
                        │
                 reserve idempotency key
                        │
                        ▼
                external executor
                        │
       structured / missing / ambiguous result
                        │
                        ▼
                  execution receipt
                        │
                        ▼
             configured trusted verifier
                        │
                        ▼
                verification receipt
                        │
                        ▼
           deterministic completion rule
```

## Components

### Evidence

Evidence records contain a subject, claim, explicit conclusion, source, issuer, observation time, expiry time, content hash, and contract digest. A proposal binds the exact evidence digest and accepted conclusion. No record produces `MISSING`; absence is not treated as `REFUTED`. Structural validity and freshness are necessary but insufficient: the engine also calls the host-configured authority for that `issuerId`. Missing, false, or throwing authorities fail closed.

### Proposal and approval

Action parameters are restricted to JSON-compatible values and canonicalized before SHA-256 hashing. Proposals and nested parameters are deeply frozen. The host's `approvalPolicy` decides whether an action needs approval; a proposal cannot opt itself out. Approval contains the proposal ID and exact proposal hash. Parameter changes therefore require a new approval. When required, a host-configured authority must also authenticate the receipt.

### Reservation and execution

The in-memory store synchronously reserves the idempotency key before the engine awaits the executor. A second call in the same process observes the reservation and cannot call the provider. Reusing a key with a different proposal hash is a conflict.

Missing, malformed, or thrown execution results are classified as `AMBIGUOUS`. This is intentionally conservative because the framework cannot know whether the provider performed a side effect before communication failed.

### Verification and completion

Verifier objects are registered when the engine is constructed. The public verification method accepts a verifier ID, not an arbitrary agent-supplied receipt. The engine invokes the configured verifier and constructs the trusted receipt itself.

A confirmation must be timestamped no earlier than both the reservation and the execution observation, and no later than the engine's current time. This prevents a cached result from before the current attempt from establishing completion.

Completion is accepted only when:

- an execution receipt is `ACCEPTED` or `AMBIGUOUS`;
- the verification receipt is trusted and `CONFIRMED`;
- proposal IDs and hashes match; and
- provider references match when the execution receipt contains one.

All other and unknown states fail closed.

### Audit history

Events have a monotonic in-process sequence and immutable event records. This supports explanation and testing, but it is not a durable, tamper-evident, or cryptographically signed audit log.

## Host trust boundary

The core validates structure and deterministic state transitions. It deliberately delegates identity and authoritative reads to host callbacks:

- evidence authorities authenticate evidence against an application-owned source;
- the approval authority authenticates an approval from the host's approval system;
- the approval policy decides which action types need approval; and
- verifiers read provider state independently of the executor response.

These callbacks are dependency-injection seams, not built-in authentication. A dishonest or incorrectly configured callback can defeat the contract.

## State model

```text
             ┌──────────► FAILED
             │
RESERVED ────┼──────────► EXECUTED_UNVERIFIED ── confirmed ──► COMPLETE
             │                         │
             │                         ├─ not confirmed ─────► VERIFICATION_REJECTED
             │                         └─ inconclusive ──────► remains unverified
             │
             └──────────► AMBIGUOUS ───────── confirmed ─────► COMPLETE
                                      └──── inconclusive ────► remains ambiguous
```

There is no automatic retry transition in the prototype.
