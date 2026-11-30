# Known limitations draft

- State, reservations, receipts, and audit events exist only in process memory.
- Restarting the process can execute the same operation again.
- Concurrent protection applies only within one live `CompletionEngine` instance.
- There is no exactly-once guarantee.
- The host must choose stable idempotency keys and use provider-native idempotency when available.
- Authority and verifier callbacks are trusted host code; the core does not authenticate identities or isolate credentials.
- Hashes detect contract mutation but do not authenticate the author or approver.
- A compromised or dishonest host can bypass the library.
- The event history is neither durable nor tamper-evident.
- There is no automatic retry, reconciliation scheduler, lease, or fencing mechanism.
- There are no production provider adapters, database adapters, migrations, or published wire schemas.
- Provider behavior, network partitions, clock skew, multiple processes, and operating-system termination are not simulated realistically.
- The 1,000-case simulation checks deterministic state combinations, not distributed load or crash recovery.
- Inputs and audit metadata have no secret-redaction or encryption facility.
- Node.js 22+ and ESM are the only currently tested environment.
- The API and receipt schema may change before `1.0`.

These limitations are compatible with an experimental alpha only when they are prominent. They are not compatible with a production-readiness claim.

